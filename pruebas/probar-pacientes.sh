#!/usr/bin/env bash
#
# BATERÍA DE LA FICHA DE PACIENTE — `POST /corregir-paciente`
#
# Qué mide: que la corrección de una ficha haga lo que dice Y QUE REBOTE DONDE
# TIENE QUE REBOTAR. Los casos están escritos al revés de como se cuenta la
# funcionalidad: primero los que TIENEN QUE FALLAR, y el camino feliz al final.
# Un caso que pasa por el motivo equivocado es peor que uno que falla.
#
# 🔴 POR QUÉ ES UNA BATERÍA PROPIA Y NO DOS CASOS DENTRO DE `probar-panel.sh`:
# ésta CREA y MODIFICA filas de la tabla de pacientes, y al terminar las borra
# por SQL. Conviene poder correrla sola, y sobre todo poder LEER sola la lista
# de lo que dejó.
#
# ✅ ESTA BATERÍA YA NO LE MANDA NINGÚN CORREO AL CONSULTORIO (2-ene-2027): se
# desvía sola, con el andamio de abajo. Los CUATRO que manda —uno por el alta de
# la ficha y uno por cada corrección que se guarda de verdad, casos 11, 13 y 14—
# van a la casilla de prueba, con el destinatario real escrito en el asunto.
# 🔴 ACÁ HABÍA UNA INSTRUCCIÓN QUE NO FUNCIONABA, medida el 2-ene-2027: decía
# «si eso molesta, se pone `CORREO_DE_PRUEBA` antes de correrla y se saca
# después». Ponerlo EN EL `.env` NO DESVÍA NADA: el `.env` lo leen los scripts
# que corren acá, y el desvío lo decide la Edge Function DESPLEGADA, que lee los
# secretos de Supabase y no este archivo. El modo de falla era silencioso — el
# que lo ponía creyendo que se había protegido mandaba los correos igual.
#
# ✅ Ya no hay que acordarse de nada: `desviar-los-avisos.sh` pone el secreto de
# verdad, verifica que quedó puesto y lo saca con un `trap`. El porqué completo
# está en el encabezado de ese archivo.
#
# Qué hace falta en el `.env`:
#   - SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY
#   - PRUEBA_EMAIL / PRUEBA_PASSWORD      el paciente de prueba (caso 2)
#   - SOPORTE_EMAIL / SOPORTE_PASSWORD    el admin de soporte  (el resto)
#
# ⏰ Igual que las otras cuatro: esas dos cuentas se borran ANTES DE
# PRODUCCIÓN. Son credenciales de larga vida (long-lived credentials) vivas en
# el mismo proyecto que guarda datos de salud.

set -u

set -a
source .env
set +a

# 🔒 EL MODO DE PRUEBA DE LOS AVISOS, ANTES DE CUALQUIER PEDIDO. Esta batería crea datos
# de mentira, y cada uno dispara un correo de verdad. El andamio pone el secreto
# `CORREO_DE_PRUEBA` —el mismo para los dos modos—, verifica que quedó puesto
# —y si no quedó, CORTA en vez de
# probar— y el `trap` lo saca aunque la corrida se interrumpa a la mitad.
#
# ⚠️ `$( dirname "$0" )` y no una ruta fija: así la batería se puede correr desde
# la raíz del repo o desde `pruebas/`, y encuentra el andamio igual.
source "$( dirname "$0" )/desviar-los-avisos.sh"

# 🔑 El `trap` que saca el modo NO se pone acá: lo instala `apagar_los_avisos`
# como su primera línea, antes de tocar nada. Puesto desde afuera, una falla
# entre el modo y esta línea dejaba el modo vivo en producción — pasó.
# 🔴 APAGADOS, NO DESVIADOS (2-ene-2027). Esta batería NO afirma nada sobre
# `avisoSalio` —se verificó con `grep` sobre las siete baterías: NINGUNA lo
# afirma— así que no necesita que los avisos salgan. Desviarlos gastaba cupo de
# Resend para llenar una casilla que nadie mira: el plan gratuito son 100
# correos por día calendario UTC, y el día que se acaban, un aviso de un turno
# REAL recibe un 429 que Resend no encola ni reintenta.
#
# ⚠️ EL DÍA QUE ESTA BATERÍA MIDA EL CORREO hay que volver a `desviar_los_avisos`:
# con los avisos apagados ese campo devuelve `true` sin que salga nada.
apagar_los_avisos

FUNCIONES="$SUPABASE_URL/functions/v1"


# ── Las credenciales, chequeadas antes de empezar ────────────────────────────
#
# Sin esto, un `.env` incompleto hace que TODOS los casos den 403 y se lea como
# "la cerradura está mal", que es el diagnóstico equivocado.

if [ -z "${SOPORTE_EMAIL:-}" ] || [ -z "${SOPORTE_PASSWORD:-}" ]; then
  echo "❌ Faltan SOPORTE_EMAIL / SOPORTE_PASSWORD en el .env."
  exit 1
fi

if [ -z "${PRUEBA_EMAIL:-}" ] || [ -z "${PRUEBA_PASSWORD:-}" ]; then
  echo "❌ Faltan PRUEBA_EMAIL / PRUEBA_PASSWORD en el .env."
  exit 1
fi


token_de () {

  curl -s "$SUPABASE_URL/auth/v1/token?grant_type=password" \
    -H "apikey: $SUPABASE_PUBLISHABLE_KEY" \
    -H 'Content-Type: application/json' \
    -d "{ \"email\": \"$1\", \"password\": \"$2\" }" \
  | jq -r '.access_token'
}


# 🔴 EL `sed` NO ES DECORACIÓN: la CLI imprime `Initialising login role...` en
# la MISMA salida, ANTES del JSON, y con eso adelante `jq` no parsea nada y
# devuelve `null`. Se corta desde la primera línea que ABRE un JSON, no por el
# texto del saludo: el día que la CLI salude distinto, esto sigue andando.
# (Es la red que faltó el 1-ene en las otras tres baterías.)
consultar () {

  supabase db query --linked --output-format json --agent no "$1" \
  | sed -n '/^[[{]/,$p' \
  | jq 'if type == "array" then . else .rows end'
}


TOKEN_PACIENTE=$( token_de "$PRUEBA_EMAIL" "$PRUEBA_PASSWORD" )

if [ "$TOKEN_PACIENTE" = "null" ] || [ -z "$TOKEN_PACIENTE" ]; then
  echo "❌ No se pudo obtener el token del paciente."
  exit 1
fi

TOKEN=$( token_de "$SOPORTE_EMAIL" "$SOPORTE_PASSWORD" )

if [ "$TOKEN" = "null" ] || [ -z "$TOKEN" ]; then
  echo "❌ No se pudo obtener el token de soporte. ¿Existe esa cuenta en Auth?"
  exit 1
fi


# $1 = qué se prueba · $2 = qué tiene que dar · $3 = el cuerpo del pedido
probar () {

  echo "───────────────────────────────────────────────────────────────"
  echo "▶ $1"
  echo "  esperado: $2"

  RESPUESTA=$(
    curl -s -w '\n%{http_code}' -X POST "$FUNCIONES/corregir-paciente" \
      -H "apikey: $SUPABASE_PUBLISHABLE_KEY" \
      -H "Authorization: Bearer $TOKEN" \
      -H "Content-Type: application/json" \
      -d "$3"
  )

  echo "  obtenido: $( echo "$RESPUESTA" | tail -1 )   $( echo "$RESPUESTA" | sed '$d' )"
  echo
}


# ── La ficha de prueba, creada por el endpoint de verdad ─────────────────────
#
# 🔑 SE CREA CON `paciente-del-panel` Y NO CON UN `insert` SQL, y es a propósito:
# así la ficha nace exactamente como nacen las de verdad —con el teléfono
# normalizado y el correo en minúsculas por el disparador—. Un `insert` a mano
# puede dejarla en un estado que el sistema nunca produce, y entonces la
# corrección se prueba contra algo que no existe.
#
# ⚠ Y ACÁ SALE EL PRIMERO DE LOS CUATRO CORREOS.

echo
echo "═══════════════════════════════════════════════════════════════"
echo "  PREPARACIÓN — se crea la ficha de prueba"
echo "═══════════════════════════════════════════════════════════════"
echo

ALTA=$(
  curl -s -X POST "$FUNCIONES/paciente-del-panel" \
    -H "apikey: $SUPABASE_PUBLISHABLE_KEY" \
    -H "Authorization: Bearer $TOKEN" \
    -H "Content-Type: application/json" \
    -d '{
      "nombre": "Prueba",
      "apellido": "DeLaBateria",
      "email": "prueba.bateria@ejemplo.com",
      "email_repetido": "prueba.bateria@ejemplo.com",
      "telefono": "3425550000",
      "dni": "11111111"
    }'
)

ID=$( echo "$ALTA" | jq -r '.paciente.id' )

if [ "$ID" = "null" ] || [ -z "$ID" ]; then
  echo "❌ No se pudo crear la ficha de prueba. Respuesta:"
  echo "   $ALTA"
  exit 1
fi

echo "  ✓ ficha de prueba creada — id $ID"
echo


echo "═══════════════════════════════════════════════════════════════"
echo "  LO QUE TIENE QUE REBOTAR"
echo "═══════════════════════════════════════════════════════════════"
echo

# ── 1 y 2 · La cerradura ─────────────────────────────────────────────────────
#
# 🔑 EL CASO 2 ES EL QUE VALE. Un 403 ahí prueba que un paciente logueado —con
# un token tan válido como el de Cecilia— no puede editar la ficha de nadie.
# Sin ese caso esta batería no mide nada: el 401 lo da la plataforma sola.

echo "───────────────────────────────────────────────────────────────"
echo "▶ 1. Sin token"
echo "  esperado: 401   (lo contesta la PLATAFORMA, antes de la función)"

curl -s -o /dev/null -w "  obtenido: %{http_code}\n" \
  -X POST "$FUNCIONES/corregir-paciente" \
  -H "apikey: $SUPABASE_PUBLISHABLE_KEY"

echo

echo "───────────────────────────────────────────────────────────────"
echo "▶ 2. Token de un PACIENTE — el caso que justifica la cerradura"
echo "  esperado: 403"

curl -s -o /dev/null -w "  obtenido: %{http_code}\n" \
  -X POST "$FUNCIONES/corregir-paciente" \
  -H "apikey: $SUPABASE_PUBLISHABLE_KEY" \
  -H "Authorization: Bearer $TOKEN_PACIENTE" \
  -H "Content-Type: application/json" \
  -d "{ \"paciente_id\": $ID, \"nombre\": \"Intruso\" }"

echo

# ── 3 a 5 · A quién se corrige ───────────────────────────────────────────────

probar "3. Sin paciente_id" \
  "400 — falta paciente_id" \
  '{ "nombre": "Prueba", "apellido": "DeLaBateria", "telefono": "3425550000" }'

# 🔴 ESTE CASO EXISTE POR `Number( null )`, QUE DA CERO Y NO NaN. Sin el chequeo
# de presencia antes de convertir, un `null` se colaría como id 0.
probar "4. paciente_id en null" \
  "400 — falta paciente_id, NO un 404" \
  '{ "paciente_id": null, "nombre": "Prueba", "apellido": "DeLaBateria", "telefono": "3425550000" }'

probar "5. paciente_id que no existe" \
  "404 — el pedido está bien, la ficha no existe" \
  '{ "paciente_id": 999999999, "nombre": "Prueba", "apellido": "DeLaBateria", "telefono": "3425550000" }'

# ── 6 a 8 · Los obligatorios ─────────────────────────────────────────────────

# 🔴 DE ACÁ EN ADELANTE CADA CASO MANDA LA FICHA ENTERA, con UN SOLO valor
# distinto: el que se está probando. No es verborragia — es lo que la primera
# corrida enseñó. Con los campos de menos, un caso que pasa cuando no debía
# además BORRA lo que no mandó, y los casos que vienen atrás fallan por el
# estado que ése dejó, no por lo suyo. Así se leyeron TRES fallas donde había
# UNA.
probar "6. Nombre vacío" \
  "400 — el nombre es obligatorio" \
  "{ \"paciente_id\": $ID, \"nombre\": \"   \", \"apellido\": \"DeLaBateria\", \"email\": \"prueba.bateria@ejemplo.com\", \"telefono\": \"3425550000\", \"dni\": \"11111111\" }"

# 🔴 EL CASO QUE PRUEBA LA REGLA DEL 31-dic: el teléfono se corrige pero NO se
# vacía. La columna es `not null`, así que sin este rebote el error lo daría la
# base con un mensaje feo.
probar "7. Teléfono vaciado" \
  "400 — el teléfono no se puede vaciar" \
  "{ \"paciente_id\": $ID, \"nombre\": \"Prueba\", \"apellido\": \"DeLaBateria\", \"email\": \"prueba.bateria@ejemplo.com\", \"telefono\": \"\", \"dni\": \"11111111\" }"

# El 15 agrega dos dígitos, así que el número NO suma diez y el conteo lo caza
# solo, sin que el portero tenga que saber dónde termina el código de área.
#
# 🔴 ESTE CASO NACIÓ MAL Y LA PRIMERA CORRIDA LO DESTAPÓ (2-ene-2027): decía
# `3421555000`, que son DIEZ dígitos, o sea un número VÁLIDO — y el endpoint lo
# aceptó con toda la razón. El número tiene que tener ONCE para que el conteo lo
# cace. 🔑 La lección, y por eso queda escrita acá: un caso de prueba mal armado
# no falla solo. Dio 200, se leyó como «el portero no valida» y el portero estaba
# bien.
probar "8. Teléfono con el 15 adentro — 342 + 15 + 550000, ONCE dígitos" \
  "400 — no suma diez dígitos" \
  "{ \"paciente_id\": $ID, \"nombre\": \"Prueba\", \"apellido\": \"DeLaBateria\", \"email\": \"prueba.bateria@ejemplo.com\", \"telefono\": \"34215550000\", \"dni\": \"11111111\" }"

# ── 9 a 11 · El correo y su repetición ───────────────────────────────────────

probar "9. Correo sin forma de correo" \
  "400 — no tiene forma de correo" \
  "{ \"paciente_id\": $ID, \"nombre\": \"Prueba\", \"apellido\": \"DeLaBateria\", \"telefono\": \"3425550000\", \"dni\": \"11111111\", \"email\": \"prueba.bateria\" }"

# 🔴 EL CORREO CAMBIA Y NO VIENE REPETIDO. Éste es el caso que prueba que la
# repetición sigue siendo un control y no un campo decorativo.
probar "10. Correo NUEVO sin repetir" \
  "400 — los dos correos no coinciden" \
  "{ \"paciente_id\": $ID, \"nombre\": \"Prueba\", \"apellido\": \"DeLaBateria\", \"telefono\": \"3425550000\", \"dni\": \"11111111\", \"email\": \"otro@ejemplo.com\" }"

probar "11. Correo NUEVO mal repetido" \
  "400 — los dos correos no coinciden" \
  "{ \"paciente_id\": $ID, \"nombre\": \"Prueba\", \"apellido\": \"DeLaBateria\", \"telefono\": \"3425550000\", \"dni\": \"11111111\", \"email\": \"otro@ejemplo.com\", \"email_repetido\": \"ootro@ejemplo.com\" }"


echo "───────────────────────────────────────────────────────────────"
echo "▶ LA FICHA TIENE QUE ESTAR INTACTA después de los once rebotes"
echo "  esperado: apellido DeLaBateria · telefono 3425550000"
echo "            email prueba.bateria@ejemplo.com · dni 11111111"
echo "            actualizado_en en NULL  ← ninguno de los once escribió nada"
echo
echo "  🔴 ESTE CHEQUEO NO ESTABA Y TENDRÍA QUE HABER ESTADO. Sin él, un caso"
echo "     que pasa cuando debía rebotar ESCRIBE en la base y nadie lo ve: lo"
echo "     que se ve es que fallan los casos de más abajo, o sea el síntoma en"
echo "     el lugar equivocado. Pasó en la primera corrida, el 2-ene-2027."
echo

consultar "
  select apellido, email, telefono, dni, actualizado_en, actualizado_por
  from public.pacientes
  where id = $ID;
"

echo
echo "═══════════════════════════════════════════════════════════════"
echo "  LO QUE TIENE QUE ANDAR"
echo "═══════════════════════════════════════════════════════════════"
echo

# 🔴 EL CASO QUE PRUEBA LA DECISIÓN DE DISEÑO DE ESTE ENDPOINT: el correo NO
# cambió, así que NO se pide repetido. Si esto diera 400, la pantalla estaría
# obligando a retipear un correo que nadie tocó para poder arreglar un apellido
# — y un control que se pide de gusto se contesta copiando y pegando, o sea que
# deja de ser un control.
# ⚠ Y SALE UN CORREO: el apellido cambia de verdad.
probar "12. Se corrige el APELLIDO y el correo queda igual, sin repetirlo" \
  "200 — sinCambios: false, y el aviso lleva SÓLO el apellido" \
  "{ \"paciente_id\": $ID, \"nombre\": \"Prueba\", \"apellido\": \"DeLaBateriaDos\", \"telefono\": \"3425550000\", \"email\": \"prueba.bateria@ejemplo.com\", \"dni\": \"11111111\" }"

# 🔑 EL CASO QUE PRUEBA QUE SE COMPARA ANTES DE ESCRIBIR. Se manda exactamente
# lo mismo que quedó guardado recién. Tiene que contestar 200 con
# `sinCambios: true`, NO tocar la base y NO mandar ningún correo.
probar "13. Se guarda el mismo formulario sin editar nada" \
  "200 — sinCambios: TRUE, y no sale ningún aviso" \
  "{ \"paciente_id\": $ID, \"nombre\": \"Prueba\", \"apellido\": \"DeLaBateriaDos\", \"telefono\": \"3425550000\", \"email\": \"prueba.bateria@ejemplo.com\", \"dni\": \"11111111\" }"

# ⚠ SALE UN CORREO. Y el aviso tiene que decir «DNI: se corrigió», SIN el
# número: es la regla de privacidad del aviso, y este caso la mide.
probar "14. Corrección de verdad — correo nuevo bien repetido, teléfono y DNI" \
  "200 — sinCambios: false" \
  "{ \"paciente_id\": $ID, \"nombre\": \"Prueba\", \"apellido\": \"DeLaBateriaDos\", \"telefono\": \"3425559999\", \"email\": \"corregido@ejemplo.com\", \"email_repetido\": \"corregido@ejemplo.com\", \"dni\": \"22222222\" }"

# ⚠ SALE UN CORREO. Una ficha sin correo es válida: Cecilia carga gente que
# sólo dejó un teléfono. Borrarlo es un cambio legítimo, no un error.
probar "15. Se VACÍA el correo" \
  "200 — sinCambios: false, y el aviso dice «Correo: se borró»" \
  "{ \"paciente_id\": $ID, \"nombre\": \"Prueba\", \"apellido\": \"DeLaBateriaDos\", \"telefono\": \"3425559999\", \"email\": \"\", \"dni\": \"22222222\" }"


echo "═══════════════════════════════════════════════════════════════"
echo "  CONTRA LA BASE — lo que el endpoint dice que escribió"
echo "═══════════════════════════════════════════════════════════════"
echo
echo "▶ La ficha, con su rastro. Tiene que decir:"
echo "    apellido = DeLaBateriaDos · telefono = 3425559999 · email = null"
echo "    dni = 22222222 · activo = true"
echo "    actualizado_en CON FECHA y actualizado_por = el id de soporte"
echo "  🔑 Sin estas dos últimas el rastro no existe, y el endpoint habría"
echo "     contestado 200 igual."
echo

consultar "
  select
    id, nombre, apellido, email, telefono, dni,
    activo, fecha_baja, actualizado_en, actualizado_por
  from public.pacientes
  where id = $ID;
"

echo
echo "───────────────────────────────────────────────────────────────"
echo '▶ CONTROL POSITIVO, Y VA PRIMERO — `service_role` SÍ puede tocar `nombre`'
echo "  esperado: que NO dé error."
echo "  🔴 POR QUÉ VA ANTES DEL NEGATIVO, y es lo que hace que el 42501 de abajo"
echo "     signifique algo: sin este control, un 42501 podría venir de que el"
echo "     cambio de rol no funciona en este contexto, o de que al rol le falta"
echo "     el update ENTERO. Ahí el verde sería por el motivo equivocado — que"
echo "     es justo la familia de error que este proyecto ya pagó."
echo

supabase db query --linked --agent no "
  set local role service_role;
  update public.pacientes set nombre = 'Prueba' where id = $ID;
" 2>&1 | tail -3

echo
echo "───────────────────────────────────────────────────────────────"
echo "▶ EL CONTROL DEL GRANT POR COLUMNA — tiene que dar 42501"
echo "  🔴 Es el caso que prueba que la protección de la migración existe:"
echo '     `created_at` e `id` quedaron AFUERA del grant a propósito, así que'
echo "     un error de programación en cualquier endpoint no puede reescribir"
echo "     la identidad de una ficha. La base lo rechaza antes."
echo '  ⚠ Esto se corre como `service_role`, que es el rol del portero: si'
echo "     diera 0 filas en vez de error, el grant estaría de más."
echo

supabase db query --linked --agent no "
  set local role service_role;
  update public.pacientes set created_at = now() where id = $ID;
" 2>&1 | tail -5

echo
echo "───────────────────────────────────────────────────────────────"
echo '▶ Y QUE `service_role` SIGA SIN PODER BORRAR, que es el estado que el'
echo '  proyecto conserva: hasta el tramo 3 no hay ningún `grant delete`.'
echo "  esperado: cero filas"
echo

consultar "
  select table_name, privilege_type
  from information_schema.role_table_grants
  where grantee = 'service_role'
    and privilege_type = 'DELETE'
    and table_schema = 'public';
"


echo
echo "═══════════════════════════════════════════════════════════════"
echo "  LIMPIEZA"
echo "═══════════════════════════════════════════════════════════════"
echo
echo "🔴 SE BORRA POR SQL Y NO POR UN ENDPOINT porque todavía no existe: el"
echo "   borrado es el tramo 3 de esta fase. El día que exista, este bloque se"
echo '   reemplaza por una llamada a `suprimir-paciente` — y ahí la limpieza'
echo "   pasa a ser OTRO caso de la batería, no un rodeo."
echo

# 🔴 BORRA POR APELLIDO Y NO SÓLO POR EL ID DE ESTA CORRIDA, y es el arreglo
# del 2-ene-2027: si una corrida se corta antes de llegar acá —alcanza con
# mandarla por una tubería a `head`, que la mata con SIGPIPE—, su ficha queda
# viva en PRODUCCIÓN y la corrida siguiente borra la suya y deja la huérfana.
# Pasó. Con el `like`, cualquier corrida limpia también lo que dejó la anterior.
consultar "
  delete from public.pacientes
  where apellido like 'DeLaBateria%'
  returning id, apellido;
"

echo
echo "▶ Que no haya quedado nada: tiene que dar cero filas"
echo

consultar "
  select id, nombre, apellido
  from public.pacientes
  where apellido like 'DeLaBateria%';
"

echo
echo "───────────────────────────────────────────────────────────────"
echo "✓ Batería terminada — 15 casos."
echo "  ⚠ El verde NO lo declara el script: comparar «esperado» contra"
echo "    «obtenido» caso por caso, y mirar las tres consultas del final."
echo "  ⚠ Y faltan los CUATRO CORREOS: este script no los puede ver. Hay que"
echo "    abrir la casilla del consultorio y chequear que el del caso 13 NO"
echo "    esté, que es el único que se prueba por AUSENCIA."
echo "───────────────────────────────────────────────────────────────"
