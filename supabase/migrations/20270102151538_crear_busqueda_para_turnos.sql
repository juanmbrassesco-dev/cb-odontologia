-- BUSCAR UN PACIENTE PARA CARGARLE UN TURNO — la versión MÍNIMA, para todo el
-- plantel.
--
-- 🔒 POR QUÉ EXISTE, y es una decisión de permisos, no de rendimiento. El
-- 2-ene-2027 las tres puertas de la solapa «Pacientes» se cerraron a admin, y
-- `buscar_pacientes` —la de arriba— devuelve CORREO y TELÉFONO de cualquier
-- persona de la tabla con dos letras tipeadas. Pero el buscador no se usa sólo
-- ahí: la pantalla de CARGAR UN TURNO empieza eligiendo al paciente de esa
-- misma lista, y cargar turnos lo hace cualquier profesional del plantel.
--
-- Cerrar una y dejar la otra rompía la carga de turnos para todo el que no sea
-- Cecilia. Aflojar el permiso devolvía el correo de todos los pacientes a todo
-- el plantel. Esta función es la tercera salida, elegida por Juan: el que carga
-- un turno puede ENCONTRAR al paciente, y no puede LEERLE nada.
--
-- 🔑 POR QUÉ UNA FUNCIÓN NUEVA Y NO UN FILTRO EN EL PORTERO. Sacar ahí las dos
-- columnas anda igual hoy, pero deja la cerradura en una línea de JavaScript
-- que no falla si alguien la borra: el endpoint seguiría contestando 200, con
-- dos columnas de más. Acá el portero no puede devolver el correo porque no lo
-- recibe. Es el mismo criterio que ya está escrito en `mis-pacientes`: «un dato
-- que no sale no se puede filtrar por accidente mañana».
--
-- 🔴 Y NO BUSCA POR CORREO, al contrario de `buscar_pacientes`. No es un olvido:
-- quien llama a esta función no ve correos en ninguna pantalla, así que no tiene
-- de dónde sacar uno para tipearlo. Aceptarlo convertiría la puerta en un
-- verificador de «¿esta dirección está en la base?», que es justo lo que este
-- permiso viene a no dar.
--
-- Lo DEMÁS es idéntico a `buscar_pacientes` a propósito —los dos órdenes, el
-- `ilike`, el tope de 20, el `stable`— porque las dos pantallas tienen que
-- encontrar a la misma gente con lo mismo tipeado. Lo único que cambia es qué
-- se lleva de vuelta. El porqué de cada una de esas decisiones está escrito en
-- `20261009160141_crear_busqueda_de_pacientes`, y no se repite acá.


create function public.buscar_pacientes_para_turno( termino text )
  returns table (
    id       bigint,
    nombre   text,
    apellido text
  )
  language sql
  stable
as $$

  select p.id,
         p.nombre,
         p.apellido
    from public.pacientes p
   where ( p.nombre || ' ' || p.apellido ) ilike '%' || termino || '%'
      or ( p.apellido || ' ' || p.nombre ) ilike '%' || termino || '%'

   order by p.apellido,
            p.nombre

   limit 20;

$$;


-- 🔒 LAS DOS LÍNEAS QUE NO SON OPCIONALES: `create function` le da `execute` a
-- `public` POR DEFECTO, así que una función nueva nace ejecutable por cualquiera
-- — valor por defecto inseguro (insecure default). Mismo tratamiento que
-- `buscar_pacientes` y `reclamar_avisos_pendientes`.

revoke execute
  on function public.buscar_pacientes_para_turno ( text )
  from public;

grant execute
  on function public.buscar_pacientes_para_turno ( text )
  to service_role;
