-- EL RECLAMO DEVUELVE TAMBIÉN EL TELÉFONO DEL PACIENTE.
--
-- Un renglón más en lo que la función devuelve —`paciente_telefono`— y nada
-- más. Sale de `pacientes.telefono`, que es `not null` desde la migración
-- 20261231220728.
--
-- 🔴 QUÉ ARREGLA, y el motivo no es cosmético. El plan Free de Supabase no trae
-- respaldos ni PITR (Point-In-Time Recovery), así que el respaldo propio es un
-- volcado diario: su RPO (Recovery Point Objective) es de 24 h. Si hay que
-- restaurar, todo lo que pasó desde el último volcado se pierde — y lo que
-- queda de esas horas son los CORREOS que el sistema ya le mandó a Cecilia.
--
-- Para reconstruir la agenda con esos correos hacen falta tres datos: quién,
-- cuándo y CÓMO LLAMARLO. Los dos primeros ya viajaban; el tercero no. Con el
-- nombre y sin el teléfono se sabe quién tenía turno y no se lo puede llamar,
-- que es justo lo que hay que hacer el día malo.
--
-- 🔑 Y POR QUÉ LA REPESCA TAMBIÉN, aunque no cree turnos: porque un turno
-- CANCELADO vuelve a estar activo después de una restauración —lo que se pierde
-- es la cancelación, no el turno—, así que Cecilia queda esperando a alguien que
-- canceló, con el hueco bloqueado. Todos los avisos sirven para reconstruir, no
-- sólo los de alta.
--
-- ⚠ VA `drop` Y NO `create or replace` porque cambia el tipo de retorno, y
-- Postgres no admite cambiar la firma de una función con `replace`. Es el mismo
-- camino que ya recorrieron `agregar_canal_al_reclamo`,
-- `agregar_observaciones_al_reclamo` y `agregar_cobertura_al_reclamo`: esta
-- migración copia su forma, no inventa una nueva.


drop function public.reclamar_avisos_pendientes ( integer );


create function public.reclamar_avisos_pendientes ( tope integer )
  returns table (
    turno_id             bigint,
    turno_inicio         timestamptz,
    -- Las dos horas van pegadas a propósito: la que el turno ES y la que el
    -- paciente CREE. Todo el sentido de la columna está en compararlas, así que
    -- separarlas en la lista sería esconder de qué se trata.
    turno_inicio_avisado timestamptz,
    turno_duracion_min   integer,
    turno_activo         boolean,
    -- Cómo entró el turno: 'web' o 'manual'. Es lo único que separa un aviso
    -- que puede decir «entró por la web» de uno que estaría mintiendo.
    turno_canal          text,
    paciente_nombre      text,
    paciente_apellido    text,
    paciente_email       text,
    -- Cómo se lo llama. Va pegado al correo porque los dos contestan la misma
    -- pregunta —por dónde se contacta a esta persona— y porque así el renglón
    -- del correo sale al lado de `Contacto`, sin reordenar nada en el portero.
    --
    -- 🔴 NO VIAJA AL CORREO DEL PACIENTE, y no es un descuido de acá: el
    -- portero lo pone sólo en la ficha del aviso OPERATIVO. El paciente ya sabe
    -- su propio teléfono, y el suyo es el correo que más viaja.
    paciente_telefono    text,
    profesional_nombre   text,
    profesional_apellido text,
    profesional_email    text,
    tratamiento_nombre   text,
    motivo_nombre        text,
    -- Con qué cobertura se sacó el turno. Va junto al tratamiento y al motivo
    -- porque los tres contestan la misma pregunta —a qué viene esta persona y
    -- bajo qué concepto—, y porque así el renglón del correo sale agrupado con
    -- ellos sin tener que reordenar nada en el portero.
    obra_social_nombre   text,
    tiene_observaciones  boolean
  )
  language sql
as $$

  with reclamados as (

    update public.turnos
       set aviso_estado = 'enviando',
           aviso_at     = now()
     where id in (

       select t.id
         from public.turnos t
         join public.pacientes p
           on p.id = t.paciente_id

        -- ── A QUIÉN HAY QUE AVISARLE ────────────────────────────────────────
        --
        -- Compara lo que el turno ES (`activo`) contra lo que el paciente SABE
        -- (`aviso_estado`), y deja entrar sólo a los que no coinciden. Un
        -- `where` no dice a quién deja afuera: dice a quién deja entrar, así
        -- que todo lo que no está nombrado acá ya está excluido.
        --
        -- Los dos casos que NO figuran, y es a propósito: el turno activo que
        -- ya sabe `reservado`, y el cancelado del que nadie supo nunca —
        -- avisarle de una cancelación sería contarle de un turno que ignoraba.
        --
        -- El tercer renglón es el turno que cancelaron MIENTRAS le salía el
        -- primer correo: queda apagado con la marca trabada en `enviando`, y
        -- sin esta línea no lo levanta nadie nunca más.
        where t.inicio > now()
          and p.email is not null
          and (
                (     t.activo and t.aviso_estado is distinct from 'reservado' )
             or ( not t.activo and t.aviso_estado = 'reservado' )
             or ( not t.activo and t.aviso_estado = 'enviando'  )
              )

        -- ── LO QUE YA ESTÁ SALIENDO NO SE VUELVE A TOMAR ────────────────────
        --
        -- Salvo que lleve más de diez minutos ahí: eso ya no es un envío en
        -- curso, es un envío que se murió. Acá es donde `aviso_at` deja de ser
        -- decoración.
          and (
                t.aviso_estado is distinct from 'enviando'
             or t.aviso_at < now() - interval '10 minutes'
              )

        order by t.inicio
        limit tope

        -- 🔴 LO QUE HACE AL RECLAMO A PRUEBA DE CARRERAS. La segunda corrida
        -- SALTEA las filas que la primera ya tomó, en vez de esperarlas: dos
        -- corridas nunca se llevan el mismo turno y ninguna queda trabada.
        --
        -- ⚠ EL `of t` NO ES ADORNO: sin él, el bloqueo alcanza a TODAS las
        -- tablas del `from`, y trabar una fila exige permiso de ESCRITURA sobre
        -- ella. El portero no lo tiene sobre `pacientes` —ni debe tenerlo—, así
        -- que la función entera moría con un 42501. Se traban los turnos, que
        -- son los que se reclaman; `pacientes` sólo se lee.
        for update of t skip locked
     )

    returning *
  )

  -- Los datos del correo, ya con el turno reclamado. Las dos referencias a
  -- `tratamientos` son distintas —lo que se agenda y a qué vino— y en SQL se
  -- distinguen solas por el alias, sin nombrar ninguna constraint.
  --
  -- Van con `left join` porque las dos columnas pueden estar vacías: un turno
  -- cargado a mano puede no tener tratamiento, y el motivo sólo existe si la
  -- reserva entró por el sitio. Con un `join` a secas, esos turnos no volverían.
  --
  -- 🔴 Y LA COBERTURA TAMBIÉN VA CON `left join`, AUNQUE SU COLUMNA SEA
  -- `not null` DESDE EL 18-sep-2026. No es por si falta el dato: es por lo que
  -- pasaría si faltara. Un `join` a secas no devuelve una cobertura vacía —
  -- hace DESAPARECER el turno del reclamo, y un paciente que no se entera de su
  -- turno es un daño mucho peor que un correo al que le falta un renglón.
  -- Cuando una tabla sólo aporta un adorno al resultado, el `left join` elige
  -- el modo de falla barato.
  --
  -- 🔑 EL TELÉFONO NO NECESITA ESE CUIDADO, y conviene decir por qué para que
  -- nadie lo "arregle" después: no viene de una tabla emparentada, viene de
  -- `pacientes`, que ya está unida con un `join` a secas porque SIN paciente no
  -- hay aviso posible. No agrega ninguna forma nueva de perder un turno.
  --
  -- ⚠ EL ORDEN DE ESTA LISTA ES EL DE LA TABLA DE ARRIBA, columna por columna.
  -- No hay nombres que las emparejen: se emparejan por POSICIÓN, así que meter
  -- una en el medio de un lado obliga a meterla en el mismo lugar del otro.
  select r.id,
         r.inicio,
         r.inicio_avisado,
         r.duracion_min,
         r.activo,
         r.canal,
         p.nombre,
         p.apellido,
         p.email,
         p.telefono,
         pr.nombre,
         pr.apellido,
         pr.email,
         tr.nombre,
         mo.nombre,
         os.nombre,
         ( r.observaciones_paciente is not null )
    from reclamados r
    join public.pacientes p
      on p.id = r.paciente_id
    join public.profesionales pr
      on pr.id = r.profesional_id
    left join public.tratamientos tr
      on tr.id = r.tratamiento_id
    left join public.tratamientos mo
      on mo.id = r.motivo_consulta_id
    left join public.obras_sociales os
      on os.id = r.obra_social_id;

$$;


-- 🔒 A DIFERENCIA DE LOS TRIGGERS, ÉSTA SÍ SE LLAMA POR HTTP: es el caso exacto
-- que cubre `herramientas/auditar-base-supabase.md` § 3.b. Se le quita el
-- `execute` a todo el mundo y se le devuelve SOLO al portero, que es el único
-- que la invoca.
--
-- Y se vuelve a escribir porque la función se borró: los permisos se van con
-- ella. Una función recreada sin estas dos líneas queda ejecutable por
-- cualquiera y el portero sin poder llamarla.

revoke execute
  on function public.reclamar_avisos_pendientes ( integer )
  from public;

grant execute
  on function public.reclamar_avisos_pendientes ( integer )
  to service_role;
