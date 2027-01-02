-- AGREGAR EL ESTADO A `pacientes` — la regla del proyecto llega a la última
-- tabla que le faltaba.
--
-- QUÉ HABILITA: que una ficha de paciente se pueda APAGAR. Hasta hoy no se
-- podía. `pacientes` nació sin columna de estado, así que una ficha creada era
-- permanente e inmutable: la regla dura del proyecto -- «no borrar filas, apagar
-- estado» -- gobierna los turnos, los profesionales, las parejas y las
-- excepciones, y a ESTA tabla nunca se le aplicó.
--
-- 🔴 POR QUÉ APARECE RECIÉN AHORA, y no es que nadie lo haya pensado: el panel
-- (fase ⑤) dio de alta pacientes y nunca necesitó darlos de baja, porque un
-- paciente que no vuelve no molesta a nadie -- a diferencia de un profesional
-- que renunció, que sigue apareciendo en el desplegable del sitio. Lo destapó
-- Juan el 1-ene-2027 preguntando si Cecilia puede eliminar pacientes.
--
-- 🔑 LAS DOS COLUMNAS SON EL ESPEJO DE `profesionales`, a propósito: `activo`
-- dice si la ficha sigue en uso, `fecha_baja` dice desde cuándo no. Dos tablas
-- que guardan lo mismo tienen que guardarlo de la misma forma, o el que lea una
-- va a suponer mal sobre la otra.
--
-- 🔴 Y ESTA MIGRACIÓN SOLA NO HACE NADA: UNA COLUMNA QUE NADIE MIRA ES
-- DECORACIÓN. Hoy ningún endpoint filtra por `activo` en esta tabla, así que
-- apagar una ficha todavía no cambia el comportamiento de nada. Quién la mira
-- se decide endpoint por endpoint:
--
--   · `buscar-pacientes` (panel) -- NO filtra: muestra las apagadas con el
--     estado a la vista. Si las escondiera, nadie podría volver a prenderlas
--     desde el panel y habría que entrar al Table Editor, que es el rodeo que
--     el panel existe para eliminar.
--   · `reservar`, `mis-pacientes` y `mis-turnos` (el sitio) -- SÍ filtran, y
--     `reservar` es el caso fino: una ficha apagada no tiene que poder
--     reservar, y tampoco tiene que terminar generando una ficha DUPLICADA.
--
-- ⚠ PARA QUÉ ESTÁ EL `default`, y la primera versión de este comentario LO
-- DIJO MAL: decía «es obligatorio porque la tabla ya tiene filas». **La tabla
-- tiene CERO filas** -- contado contra la base, no supuesto -- así que por las
-- filas viejas el default no haría falta.
--
-- 🔑 ESTÁ PARA LAS FICHAS NUEVAS. `paciente-del-panel` no manda `activo` en su
-- `insert`, y `reservar` tampoco: sin `default`, cada alta intentaría escribir
-- null, el `not null` la rechazaría y **el alta entera dejaría de funcionar**.
-- Agregarlo después, cuando ya hubiera filas, sería el otro caso -- el
-- `alter table` que falla ruidoso con `column … contains null values`.

alter table public.pacientes
  add column activo boolean not null default true;

alter table public.pacientes
  add column fecha_baja timestamptz;

-- 🔑 `fecha_baja` NO LLEVA `not null`, Y NO ES UN OLVIDO: una ficha activa no
-- tiene fecha de baja. Es la misma forma que `profesionales`, donde la columna
-- se limpia al volver a prender a alguien -- si quedara puesta, la fila diría
-- «en uso» y «dada de baja el 2 de enero» a la vez.

comment on column public.pacientes.activo is
  'Si la ficha sigue en uso. Apagarla NO borra nada ni cancela sus turnos: la saca de circulación. Un pedido legal de supresión (art. 16 de la Ley 25.326) es OTRO caso y borra de verdad.';

comment on column public.pacientes.fecha_baja is
  'Desde cuándo la ficha está apagada. Se limpia al volver a prenderla. Nula mientras activo = true.';
