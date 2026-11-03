-- CREAR EL ROL DE RESPALDO — paso 2 del plan de respaldo de la base.
--
-- QUÉ HABILITA: que la tarea diaria del respaldo lea la base con una credencial
-- que SÓLO PUEDE LEER. Hasta hoy la única forma de volcar la base era con la
-- llave maestra, y esa credencial va a quedar guardada en un repositorio de
-- GitHub: quien entrara ahí podría borrar la base entera. Mismo criterio de
-- mínimo privilegio con el que la clave de Resend quedó restringida a enviar.
--
-- 🔑 LAS TRES LÍNEAS HACEN FALTA Y NINGUNA ES DECORATIVA:
--
-- `bypassrls` — las OCHO tablas de `public` tienen Row Level Security habilitado
-- y el proyecto no tiene ni una política: medido el 3-nov-2026 contra el volcado
-- del esquema. RLS prendido sin políticas significa que NO LEE NADIE, salvo el
-- dueño de la tabla o un rol que atraviese RLS. Sin esta palabra `pg_dump`
-- cortaría en la primera tabla y el respaldo saldría vacío.
--
-- `pg_read_all_data` — rol predefinido de Postgres que da lectura sobre tablas,
-- vistas Y SECUENCIAS. Lo segundo importa: sin las secuencias, una base
-- restaurada cuenta bien, rechaza los turnos solapados… y la primera alta choca
-- contra una clave primaria que ya existe. Y cubre las TABLAS FUTURAS solo, que
-- acá hace falta de verdad: la base tiene un event trigger de plataforma
-- (`rls_auto_enable`) que prende RLS en cada tabla nueva de `public`.
--
-- `default_transaction_read_only` — la red de seguridad real. Aunque la
-- credencial se filtre, las sesiones de este rol no pueden escribir.
--
-- 🔴 LA CONTRASEÑA NO VA ACÁ: ESTE REPOSITORIO ES PÚBLICO. Se pone aparte, una
-- sola vez. Un rol con `login` y sin contraseña no es un agujero: es un rol que
-- no entra.
--
-- ⚠️ EL COSTO QUE SE ASUME, dicho y no omitido: `pg_read_all_data` lee TODOS los
-- esquemas, `auth` incluido. Lo que lo acota es por dónde se usa: el volcado
-- diario pide sólo `public`, así que el respaldo no se lleva datos que no
-- necesita. Copiar lo mínimo es parte del cuidado de datos de salud, no una
-- optimización.
--
-- REVERSA: `drop role respaldo;` en una migración NUEVA. Una migración aplicada
-- es historia: no se edita.


create role respaldo
  login
  bypassrls;


grant pg_read_all_data
  to respaldo;


alter role respaldo
  set default_transaction_read_only = on;
