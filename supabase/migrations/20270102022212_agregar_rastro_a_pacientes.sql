-- EL RASTRO DE QUIÉN TOCÓ LA FICHA — `actualizado_en` y `actualizado_por`.
--
-- QUÉ HABILITA: que una ficha corregida diga CUÁNDO se corrigió y QUIÉN la
-- corrigió. Hasta hoy `pacientes` sólo tenía `created_at`: contestaba cuándo
-- nació la ficha y nada más.
--
-- 🔴 POR QUÉ VA, Y ES DECISIÓN DE JUAN DEL 1-ene-2027: la corrección y el
-- rastro entran JUNTOS, en la misma fase. Una tabla que se puede editar sin
-- dejar constancia es una tabla donde un dato aparece cambiado y no hay forma
-- de reconstruir cuándo ni por quién. Con datos de salud al lado --
-- `turnos.observaciones_paciente` -- eso no es una comodidad que falta: es el
-- rastro de auditoría (audit trail) mínimo.
--
-- ⚠ LO QUE ESTO **NO** ES, para que nadie lo lea de más: NO es un historial.
-- Guarda el ÚLTIMO cambio, no la serie. Dos correcciones seguidas dejan una
-- sola marca, y la anterior se pisa. El camino limpio para el ir y venir
-- completo sería una tabla de eventos, y está descartado a propósito en esta
-- fase: duplicaría los datos personales en otra tabla que después también hay
-- que saber borrar cuando alguien pide la supresión.
--
-- 🔑 POR QUÉ NO LO ESCRIBE UN TRIGGER, que es lo primero que uno piensa: un
-- trigger sabe CUÁNDO pasó algo, pero no sabe QUIÉN lo pidió -- esa identidad
-- vive en el token de la sesión, del lado del portero, y a la base no le
-- llega. Partirlo en dos mecanismos -- la fecha por trigger, la persona por el
-- endpoint -- dejaría dos maneras de escribir una sola marca. Las dos columnas
-- las escribe el endpoint, en el mismo `update`.
--
-- ⚠ LAS DOS SON NULAS AL PRINCIPIO, y eso ES el dato: una ficha con
-- `actualizado_en` en null NUNCA se corrigió. No hace falta inventar una marca
-- para «sin cambios»; la ausencia ya lo dice.

alter table public.pacientes
  add column actualizado_en timestamptz;

alter table public.pacientes
  add column actualizado_por bigint
    references public.profesionales (id)
    on delete restrict;

-- 🔴 EL `on delete restrict` ACÁ PROTEGE AL RASTRO, no a la ficha: mientras una
-- corrección apunte a un profesional, la base NO deja borrar a ese profesional.
-- No es una restricción nueva del proyecto -- son las mismas ocho FK, todas con
-- `restrict` -- y de todos modos los profesionales no se borran: se apagan con
-- `activo`, que es lo que hace `baja-de-profesional`.
--
-- ⚠ Y UNA CONSECUENCIA QUE CONVIENE VER AHORA: la supresión legal de un
-- paciente (la migración que viene en el tramo 3) borra su FICHA, y con ella se
-- va su `actualizado_por`. Eso está bien -- el rastro es de la ficha, no del
-- profesional -- pero significa que **después de una supresión no queda
-- constancia en la base de que esa ficha existió**. Por eso la supresión avisa
-- por correo: el registro de haber cumplido el pedido vive ahí, no acá.

comment on column public.pacientes.actualizado_en is
  'Cuándo se corrigió la ficha por última vez. Nula si nunca se tocó desde el alta. Guarda el último cambio, no la serie.';

comment on column public.pacientes.actualizado_por is
  'Qué profesional hizo la última corrección. Sale del token de la sesión, nunca del cuerpo del pedido.';
