#!/bin/bash
#
# LA BATERÍA DEL LÍMITE DE TURNOS (fase 4, B2)
#
# Verifica lo único que promete el trigger `turnos_limite_por_paciente`: que un
# paciente no puede tener más de UN turno web abierto con el mismo profesional,
# que ese cupo SE LIBERA cuando pasa la hora de inicio del turno que ya tenía, y
# que los turnos que carga el consultorio NO cuentan para el tope.
#
# 🔴 EL TOPE BAJÓ DE DOS A UNO el 17-sep-2026 (migración `limitar_a_un_turno`).
# El motivo es de agenda: un paciente que todavía no fue al turno que ya tiene no
# debería ocupar un segundo lugar con ese mismo profesional.
#
# 🔴 EL CASO 4 ES EL QUE MÁS IMPORTA Y ES EL MENOS OBVIO. Los tres primeros
# prueban que el límite existe; el cuarto prueba que NO se pasó de la raya. Un
# trigger que cuente también los turnos manuales dejaría sin poder reservar por la
# web a cualquier paciente de tratamiento largo —el que tiene controles cargados a
# mano—, y eso no fallaría con error: simplemente no podría sacar turno nunca.
#
# QUÉ NECESITA:
#   - el `.env` en la raíz del repo (claves y usuario de prueba)
#   - `jq` y la CLI de Supabase con el proyecto enlazado
#
# CÓMO SE CORRE, parado en la raíz del repo:
#
#   bash pruebas/probar-limite.sh
#
# DEJA RASTRO: turnos y un paciente de prueba. El comando para borrarlos se
# imprime al final; no se ejecuta solo.

set -u

set -a
source .env
set +a

# 🔒 LOS AVISOS SE APAGAN ANTES DE CUALQUIER PEDIDO — agregado el 2-ene-2027.
#
# 🔴 HASTA HOY ESTA BATERÍA NO TENÍA NINGÚN ANDAMIO: cada caso que terminaba en
# 200 mandaba correos DE VERDAD a los destinatarios DE VERDAD, la casilla del
# consultorio incluida. Probar el sistema le llenaba la bandeja a la dueña con
# turnos de pacientes que no existen. *No se rompió hoy: estaba así desde que la
# batería existe, y apareció al revisar las siete para decidir cuál iba a qué
# modo.*
#
# 🔑 Y EL OTRO COSTO, que es el que apuraba: el plan gratuito de Resend son 100
# correos por DÍA CALENDARIO UTC, contando los recibidos y contando CADA
# destinatario de copia oculta como uno aparte. El día que se acaban, el aviso de
# un turno REAL recibe un 429 — y Resend no lo encola ni lo reintenta: se pierde.
#
# 📏 LO QUE ESTA BATERÍA GASTABA: DOS casos terminan en 200 —«primer turno web» y
# «otro turno web»—, o sea entre 8 y 12 unidades de cupo por vuelta.
#
# ⚠️ SE APAGAN, NO SE DESVÍAN, y la pregunta que lo decide es una sola: esta
# batería NO afirma nada sobre `avisoSalio` *(verificado con `grep` sobre las
# siete: ninguna lo hace)*, así que no necesita que los avisos salgan. El día que
# mida el correo hay que volver a `desviar_los_avisos` — con los avisos apagados
# ese campo devuelve `true` sin que salga nada.
#
# ⚠️ `$( dirname "$0" )` y no una ruta fija: así la batería se puede correr desde
# la raíz del repo o desde `pruebas/`, y encuentra el andamio igual.
source "$( dirname "$0" )/desviar-los-avisos.sh"

# 🔑 El `trap` que saca el modo NO se pone acá: lo instala `apagar_los_avisos`
# como su primera línea, antes de tocar nada. Puesto desde afuera, una falla
# entre el modo y esta línea lo dejaría vivo en producción — ya pasó una vez.
apagar_los_avisos

FUNCIONES="$SUPABASE_URL/functions/v1"

CONSULTA=1
PROFESIONAL=1

# La cobertura es obligatoria en `POST /reservar` desde el 18-sep-2026, así que
# todos los cuerpos de acá abajo la llevan. No se clava el número: se le
# pregunta al endpoint, que devuelve `Particular` primera.
OBRA_SOCIAL=$(
  curl -s "$FUNCIONES/obras-sociales" \
    -H "apikey: $SUPABASE_PUBLISHABLE_KEY" | jq '.[0].id'
)

consultar () {
  # 🔴 EL `sed` NO ES DECORACIÓN: la CLI imprime `Initialising login role...` en
  # la MISMA salida, ANTES del JSON, y con eso adelante `jq` no parsea nada y
  # devuelve `null`. La red del `if type == "array"` de abajo cubre que el JSON
  # venga pelado o venga envuelto — NO cubre una línea de ruido adelante, y por
  # eso el 1-ene los casos 7.b, 14 y 18 dieron `null` sin decir por qué.
  # Se corta desde la primera línea que ABRE un JSON, no por el texto del
  # mensaje: el día que la CLI salude distinto, esto sigue andando.
  supabase db query --linked --output-format json --agent no "$1" \
  | sed -n '/^[[{]/,$p' \
  | jq 'if type == "array" then . else .rows end'
}

# $1 = qué se prueba · $2 = qué tiene que dar · $3 = el cuerpo del pedido
probar () {

  echo "───────────────────────────────────────────────────────────────"
  echo "▶ $1"
  echo "  esperado: $2"

  RESPUESTA=$(
    curl -s -w '\n%{http_code}' -X POST "$FUNCIONES/reservar" \
      -H "Authorization: Bearer $TOKEN" \
      -H "Content-Type: application/json" \
      -d "$3"
  )

  echo "  obtenido: $( echo "$RESPUESTA" | tail -1 )   $( echo "$RESPUESTA" | sed '$d' )"
  echo
}


# ── El token de la sesión de prueba ──────────────────────────────────────────

TOKEN=$(
  curl -s "$SUPABASE_URL/auth/v1/token?grant_type=password" \
    -H "apikey: $SUPABASE_PUBLISHABLE_KEY" \
    -H "Content-Type: application/json" \
    -d "{ \"email\": \"$PRUEBA_EMAIL\", \"password\": \"$PRUEBA_PASSWORD\" }" \
  | jq -r '.access_token'
)

if [ "$TOKEN" = "null" ] || [ -z "$TOKEN" ]; then
  echo "❌ No se pudo obtener el token. Revisá PRUEBA_EMAIL / PRUEBA_PASSWORD en el .env"
  exit 1
fi

echo "✅ Token obtenido"


# ── El consentimiento, que `reservar` exige antes que nada ───────────────────
#
# 🔴 SIN ESTE PASO TODOS LOS CASOS QUE RESERVAN REBOTAN CON 403. El muro de
# consentimiento entró el 31-dic-2026, después de esta batería, y `reservar` lo
# chequea ANTES de mirar el cuerpo del pedido. El porqué largo, con el detalle
# de por qué aceptar dos veces no es un error, está en `probar-reservar.sh`.

CODIGO_TERMINOS=$(
  curl -s -o /dev/null -w '%{http_code}' -X POST "$FUNCIONES/aceptar-terminos" \
    -H "Authorization: Bearer $TOKEN"
)

if [ "$CODIGO_TERMINOS" != "204" ]; then
  echo "❌ No se pudieron aceptar los términos: contestó $CODIGO_TERMINOS y tenía que dar 204."
  echo "   Se corta acá: sin los términos los casos de abajo dan 403 y la corrida"
  echo "   entera se lee como un bug que no existe."
  exit 1
fi

echo "✅ Términos aceptados (204)"


# ── El escenario: tres huecos libres, sin escribir una sola fecha a mano ─────

HOY=$( date +%F )
HASTA=$( date -u -v+40d '+%F' )

GRILLA=$(
  curl -s "$FUNCIONES/horarios-disponibles?profesional=$PROFESIONAL&tratamiento=$CONSULTA&desde=$HOY&hasta=$HASTA" \
    -H "apikey: $SUPABASE_PUBLISHABLE_KEY" \
    -H "Authorization: Bearer $TOKEN"
)

LIBRES=$( echo "$GRILLA" | jq -r '[ .dias[].bloques[] | select( .estado == "libre" ) ][0:3] | .[].inicio' )

HORA_1=$( echo "$LIBRES" | sed -n 1p )
HORA_2=$( echo "$LIBRES" | sed -n 2p )
HORA_3=$( echo "$LIBRES" | sed -n 3p )

if [ -z "$HORA_3" ]; then
  echo "❌ La grilla no devolvió tres huecos libres. Sin escenario no hay prueba."
  exit 1
fi

echo "✅ Escenario armado: $HORA_1 · $HORA_2 · $HORA_3"
echo


# ── Los tres turnos web ──────────────────────────────────────────────────────

probar "1. Primer turno web" \
  "201 — el primero entra" \
  "{ \"profesional\": $PROFESIONAL, \"tratamiento\": $CONSULTA, \"obra_social\": $OBRA_SOCIAL, \"inicio\": \"$HORA_1\", \"paciente_nuevo\": { \"nombre\": \"Tope\", \"apellido\": \"DePrueba\", \"telefono\": \"342-1234567\" } }"

PACIENTE=$( consultar "select id from pacientes order by id desc limit 1;" | jq -r '.[0].id' )
echo "  (el paciente de prueba quedó con id $PACIENTE)"
echo

TURNO_1=$( consultar "select id from turnos order by id desc limit 1;" | jq -r '.[0].id' )

probar "2. Segundo turno web, con el primero todavía por venir" \
  "409 — 'Ya tenés un turno con este profesional'" \
  "{ \"profesional\": $PROFESIONAL, \"tratamiento\": $CONSULTA, \"obra_social\": $OBRA_SOCIAL, \"inicio\": \"$HORA_2\", \"paciente_id\": $PACIENTE }"


# ── El caso que prueba CUÁNDO se libera el cupo ───────────────────────────────
#
# La regla no es "un turno activo y nada más": es que el cupo se libera cuando
# PASA LA HORA DE INICIO del turno que ya tenía —no cuando el turno termina, y no
# sólo si el paciente lo cancela—. Eso lo hace el `inicio > now()` del conteo.
#
# Para probarlo sin esperar a que pase una hora real, el turno 1 se corre al
# pasado ESCRIBIENDO DIRECTO EN LA BASE. Es lo único que ocurre por fuera del
# portero, igual que el turno manual de la prueba 4, y va dicho acá para que
# nadie lo lea como un camino que la web habilita: la web no deja reservar en el
# pasado ni mover un turno.

echo "───────────────────────────────────────────────────────────────"
echo "▶ (preparación) El turno 1 pasa a estar en el pasado"

consultar "update turnos
              set inicio = now() - interval '1 hour'
            where id = $TURNO_1
        returning id, inicio;"

echo

probar "3. Otro turno web, con la hora del primero YA PASADA" \
  "201 — el cupo se liberó al pasar la hora de inicio, sin cancelar nada" \
  "{ \"profesional\": $PROFESIONAL, \"tratamiento\": $CONSULTA, \"obra_social\": $OBRA_SOCIAL, \"inicio\": \"$HORA_3\", \"paciente_id\": $PACIENTE }"


# ── El caso que prueba que el límite NO se pasó de la raya ───────────────────

echo "───────────────────────────────────────────────────────────────"
echo "▶ 4. El consultorio carga un turno a mano para ese mismo paciente"
echo "  esperado: entra. El tope es del formulario, no del consultorio."

SALIDA_MANUAL=$(
  consultar "insert into turnos ( paciente_id, profesional_id, obra_social_id, inicio, canal, duracion_min )
             values ( $PACIENTE, $PROFESIONAL, ( select id from obras_sociales where nombre = 'Particular' ), now() + interval '35 days', 'manual', 30 )
             returning id, canal;" 2>&1
)

echo "  obtenido: $SALIDA_MANUAL"
echo


# ── Lo que quedó ─────────────────────────────────────────────────────────────

echo "───────────────────────────────────────────────────────────────"
echo "▶ 5. Lo que quedó en la base"

consultar "select canal, count(*) as cuantos from turnos group by canal order by canal;"

echo
echo "🔴 PARA LIMPIAR, cuando termines de mirar:"
echo "   supabase db query --linked \"delete from turnos; delete from pacientes;\""
