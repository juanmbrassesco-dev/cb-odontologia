-- EL TELÉFONO DEL PACIENTE PASA A SER OBLIGATORIO.
--
-- 🔴 QUÉ PROBLEMA RESUELVE, y es operativo antes que técnico: Cecilia necesita
-- poder llamar al paciente para reacomodar un turno. Sin teléfono el sistema la
-- deja con un turno que hay que mover y nadie a quien avisarle. Lo pidió ella y
-- lo decidió Juan el 31-dic-2026: «todos tienen que tener teléfono».
--
-- 🔑 POR QUÉ LA REGLA VIVE TAMBIÉN ACÁ Y NO SÓLO EN EL PORTERO. El portero ya
-- lo exige en las dos puertas que crean pacientes —`reservar` y
-- `paciente-del-panel`—, y eso alcanza mientras todo pase por el código. Lo que
-- no cubre es lo que entra por un costado: una importación, un `insert` a mano
-- desde el editor SQL, un endpoint nuevo que alguien escriba en seis meses sin
-- acordarse de esto. Una regla que vive en un solo lado se saltea sin que nada
-- avise; en la columna, la base la hace cumplir siempre.
--
-- ⚠️ EL FORMATO NO VIENE CON ESTA MIGRACIÓN, Y NO ES UN OLVIDO. «Tiene que
-- haber un teléfono» no tiene excepciones imaginables, así que va en la
-- columna. «Son diez dígitos, código de área sin el 0 y número sin el 15» sí
-- las tiene —un número del exterior, un fijo raro—, y un `check` convertiría esa
-- excepción en un error de base que nadie puede resolver sin escribir otra
-- migración. El formato vive en `_shared/telefono.ts`, donde se afina sin tocar
-- el esquema.
--
-- 🔒 ESTA MIGRACIÓN NO SE PUEDE APLICAR SOBRE UNA TABLA CON FILAS VACÍAS: el
-- motor la rechaza, ruidoso. Eso es exactamente lo que se quiere —falla cerrado
-- (fail closed)—, pero obliga a resolver antes las filas que no tengan número.
-- Al escribirla había dos, las dos de prueba, y se resolvieron a mano.

alter table public.pacientes
  alter column telefono set not null;

comment on column public.pacientes.telefono is
  'Teléfono de contacto, obligatorio. Diez dígitos: código de área sin el 0 y número sin el 15 (342 512 3456). Lo valida _shared/telefono.ts en las dos puertas que crean pacientes. NO viaja en ningún correo: es un dato del panel.';
