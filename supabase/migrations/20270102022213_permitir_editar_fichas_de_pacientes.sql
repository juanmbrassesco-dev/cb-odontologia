-- PERMITIR CORREGIR UNA FICHA DE PACIENTE — el `update` que faltaba.
--
-- QUÉ HABILITA: que el portero pueda reescribir los datos de una ficha ya
-- creada, apagarla, y dejar el rastro de quién lo hizo.
--
-- 🏁 ESTE ES EL DÍA QUE `20260823000448_normalizar_permisos_de_pacientes` DEJÓ
-- ANUNCIADO, y conviene leerlo de ahí antes que de acá. Esa migración decidió
-- los permisos de esta tabla en vez de heredarlos, y dejó escrito:
--
--     «`update` NO se da todavía, aunque se sepa que el panel (⑤) va a
--      necesitarlo: entra con su migración el día que exista la pantalla que
--      edita un paciente.»
--
-- La pantalla existe a partir de esta fase. El permiso entra con ella, no antes.
--
-- ⚠ Y LA OTRA MITAD DE AQUEL RENGLÓN -- «`delete` no se va a dar nunca» -- SE
-- CUMPLE, aunque esta fase construya un borrado. No hay `grant delete` acá ni
-- lo va a haber: la supresión legal va a entrar por una FUNCIÓN, en su propia
-- migración del tramo 3, y el permiso de borrar va a vivir adentro de esa
-- función en vez de quedar suelto sobre la tabla. **`service_role` sigue sin
-- poder borrar una fila de ninguna tabla de este proyecto.**

grant update (
  nombre,
  apellido,
  email,
  telefono,
  dni,
  fecha_nacimiento,
  activo,
  fecha_baja,
  actualizado_en,
  actualizado_por
) on public.pacientes to service_role;

-- 🔴 QUEDAN AFUERA `id` Y `created_at`, y ésa es toda la protección de esta
-- migración. Con un `grant update on public.pacientes` a secas, cualquier error
-- de programación en cualquier endpoint podría reescribir la identidad de una
-- ficha -- y el `id` es de lo que cuelgan los turnos. Nombrando las columnas, la
-- base rechaza ese error antes de que exista: da `42501`, que es ruidoso.
--
-- ⚠ LO QUE ESTE GRANT **NO** HACE, dicho para que nadie se confíe de más: un
-- `grant` es por ROL, no por endpoint. `service_role` es el mismo rol para los
-- treinta y pico de endpoints del portero, así que esta lista **no impide que
-- `corregir-paciente` escriba `activo`**, que es una acción de admin. Lo que
-- impide es que CUALQUIERA de ellos toque una columna que NINGUNO debería tocar.
--
-- 🔑 La separación «corregir la puede hacer cualquier profesional, apagar sólo
-- admin» vive en el portero, en el chequeo de `quienPide( … )`. Son dos capas
-- distintas y hay que saber cuál es cuál: la base acota el CONJUNTO de columnas
-- escribibles, el portero acota QUIÉN escribe cuál.
--
-- 📌 `email` entra a la lista y el disparador lo sigue cuidando:
-- `pacientes_email_en_minusculas` ya corre `before insert or update`, y su
-- migración explica por qué incluyó el `update` -- «el agujero no se cierra en
-- el alta: una corrección posterior lo reabriría igual». Ese trigger se escribió
-- el 23-ago-2026 pensando exactamente en esta pantalla, dos fases antes de que
-- existiera.
