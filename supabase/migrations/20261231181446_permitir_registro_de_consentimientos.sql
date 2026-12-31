-- El portero pasa a poder leer y anotar en `consentimientos`.
--
-- Son los dos verbos que el muro necesita y ni uno más:
--
--   · `select` -- lo usa `GET /ya-acepte` para contestar si esta cuenta ya
--     aceptó LA VERSIÓN VIGENTE. Sin él la consulta falla con el error ruidoso
--     de la primera cerradura:
--
--         ERROR: 42501: permission denied for table consentimientos
--
--   · `insert` -- lo usa `POST /aceptar-terminos` para dejar la constancia.

grant select, insert
  on public.consentimientos
  to service_role;

-- 🔴 NO SE DA `update`, Y NO ES QUE "TODAVÍA NO HAGA FALTA": NO VA A HACER
-- FALTA NUNCA. Una constancia de consentimiento es un hecho con su momento,
-- igual que `turnos.confirmado_en`. Editarla es cambiar lo que alguien declaró
-- haber aceptado, que es exactamente la conducta que castiga el art. 157 bis
-- inc. 3 del Código Penal -- "insertare o hiciere insertar datos en un archivo
-- de datos personales". El registro que se puede editar no prueba nada.
--
-- Cuando el texto cambie, lo que entra es una FILA NUEVA con la versión nueva.
-- La vieja sigue diciendo la verdad de su momento.
--
-- 🔴 NO SE DA `delete`, por la regla del proyecto y además por lo mismo de
-- arriba. ⚠️ Ojo con la excepción que ya se decidió y que NO aplica acá: ante
-- un pedido legal de supresión de datos, en este proyecto "borrar es borrar" y
-- se eliminan las filas de la persona. La constancia es el caso aparte -- es
-- la prueba de que el tratamiento era lícito -- y su baja, si alguna vez hace
-- falta, la hace una persona desde el Table Editor, no un endpoint.
--
-- ⚠ Y UNA COSA QUE NO HACE FALTA AGREGAR, para que nadie la sume "por las
-- dudas": no va ningún `grant execute` sobre `public.email_en_minusculas()`.
-- El disparador de esta tabla la evalúa con los permisos de quien escribe, y
-- `service_role` ya los tiene desde la migración 20260823204107. Darlo otra vez
-- no cambia nada y hace creer que son dos permisos distintos.
--
-- 🔴 Y NADA PARA `anon` NI PARA `authenticated`. Es la regla dura del proyecto
-- -- modelo portero-only, el navegador no toca la base -- y acá pesa el doble:
-- una tabla donde el navegador pudiera escribir sería una tabla donde cualquiera
-- se asienta a sí mismo el consentimiento que nunca dio.
