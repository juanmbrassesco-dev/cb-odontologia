#!/usr/bin/env bash
#
# BATERÍA DE LAS CERRADURAS DE LA SOLAPA «PACIENTES» — el tramo A de la fase ⑧
#
# Qué mide: que las CUATRO puertas de fichas de pacientes RECHACEN a un
# profesional que no es admin, y que la quinta —el buscador mínimo— lo DEJE
# pasar sin entregarle ningún dato de contacto.
#
# 🔑 ERAN TRES + UNA HASTA EL 2-ene-2027. `ficha-del-paciente` se sumó como
# cuarta puerta cerrada al construirse el tramo B de la fase ⑧. El número vive
# en este encabezado y en el título de los casos: si vuelven a no coincidir, lo
# que está mal es el encabezado.
#
# 🔴 POR QUÉ EXISTE ESTA BATERÍA, y es el problema que el plan de la fase dejó
# escrito sin resolver: el 2-ene-2027 las tres puertas se cerraron a admin, pero
# EN LA BASE NO HABÍA NINGÚN PROFESIONAL NO-ADMIN con quien sacar el 403 —
# `profesionales` tenía dos filas y las dos con `es_admin = true`. Un cierre que
# nunca se vio rechazar a nadie no está verificado: es una línea de código y una
# creencia.
#
# 🔑 CÓMO SE RESUELVE SIN CREAR NINGUNA CUENTA NUEVA EN `auth`: `quienPide`
# identifica al profesional por el CORREO DEL TOKEN. El paciente de prueba ya
# tiene cuenta, así que alcanza con darle de alta una fila en `profesionales`
# con ese mismo correo en `email_de_acceso` y `es_admin = false`. Durante la
# corrida, ese token ES un profesional no-admin. Se crea al empezar y se borra al
# terminar, con `trap`, para que no quede vivo ni si el script se corta.
#
# 🔴 EL ORDEN DE LOS CASOS NO ES COSMÉTICO: el caso 1 usa el token del paciente
# cuando TODAVÍA no es profesional, y por eso va antes del alta. Corrido después,
# mediría otra cosa y daría verde igual.
#
# ⚠️ ESTA BATERÍA NO MANDA NINGÚN CORREO: las tres puertas que escriben rebotan
# antes de tocar la base, y las dos que pasan son de lectura.
#
# Qué hace falta en el `.env`:
#   - SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY
#   - PRUEBA_EMAIL / PRUEBA_PASSWORD      el que hace de profesional no-admin
#   - SOPORTE_EMAIL / SOPORTE_PASSWORD    el admin, para los controles positivos
#
# ⏰ Igual que las otras: esas dos cuentas se borran ANTES DE PRODUCCIÓN. Son
# credenciales de larga vida (long-lived credentials) vivas en el mismo proyecto
# que guarda datos de salud.

set -u

set -a
source .env
set +a

FUNCIONES="$SUPABASE_URL/functions/v1"

# El correo de acceso de la fila de prueba. Se escribe una sola vez acá porque
# lo usan el alta, el borrado y la red del `trap`.
ACCESO_DE_PRUEBA="$PRUEBA_EMAIL"

# 🔴 EL APELLIDO DE LA FICHA DE PRUEBA ES RARO A PROPÓSITO, y el término de
# búsqueda sale de él. Buscar 'ra' o 'a' hace que el resultado dependa de qué
# más haya en la tabla ese día: con la base vacía devuelve cero y la prueba no
# mide nada; con 500 pacientes devuelve veinte y tampoco se sabe cuál se miró.
# Con un apellido que no existe en ningún lado, el resultado es el mismo hoy y
# el día que el consultorio tenga mil fichas.
APELLIDO_DE_PRUEBA='Zzzpermisos'
TERMINO="zzzpermisos"

BIEN=0
MAL=0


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


# 🔴 EL `sed` NO ES DECORACIÓN: la CLI imprime `Initialising login role...` en la
# MISMA salida, ANTES del JSON, y con eso adelante `jq` no parsea nada y devuelve
# `null`. Se corta desde la primera línea que ABRE un JSON, no por el texto del
# saludo: el día que la CLI salude distinto, esto sigue andando.
consultar () {

  supabase db query --linked --output-format json --agent no "$1" \
  | sed -n '/^[[{]/,$p' \
  | jq 'if type == "array" then . else .rows end'
}


TOKEN_NO_ADMIN=$( token_de "$PRUEBA_EMAIL" "$PRUEBA_PASSWORD" )

if [ "$TOKEN_NO_ADMIN" = "null" ] || [ -z "$TOKEN_NO_ADMIN" ]; then
  echo "❌ No se pudo obtener el token del que va a hacer de no-admin."
  exit 1
fi

TOKEN_ADMIN=$( token_de "$SOPORTE_EMAIL" "$SOPORTE_PASSWORD" )

if [ "$TOKEN_ADMIN" = "null" ] || [ -z "$TOKEN_ADMIN" ]; then
  echo "❌ No se pudo obtener el token de soporte. ¿Existe esa cuenta en Auth?"
  exit 1
fi


# $1 = qué se prueba · $2 = código esperado · $3 = método · $4 = endpoint
# $5 = token · $6 = cuerpo (vacío en los GET)
probar () {

  echo "───────────────────────────────────────────────────────────────"
  echo "▶ $1"
  echo "  esperado: $2"

  if [ "$3" = "GET" ]; then

    RESPUESTA=$(
      curl -s -w '\n%{http_code}' "$FUNCIONES/$4" \
        -H "apikey: $SUPABASE_PUBLISHABLE_KEY" \
        -H "Authorization: Bearer $5"
    )
  else

    RESPUESTA=$(
      curl -s -w '\n%{http_code}' -X POST "$FUNCIONES/$4" \
        -H "apikey: $SUPABASE_PUBLISHABLE_KEY" \
        -H "Authorization: Bearer $5" \
        -H "Content-Type: application/json" \
        --data-binary "$6"
    )
  fi

  CODIGO=$( echo "$RESPUESTA" | tail -1 )
  CUERPO=$( echo "$RESPUESTA" | sed '$d' )

  if [ "$CODIGO" = "$2" ]; then
    echo "  obtenido: $CODIGO ✅   $CUERPO"
    BIEN=$(( BIEN + 1 ))
  else
    echo "  obtenido: $CODIGO ❌   $CUERPO"
    MAL=$(( MAL + 1 ))
  fi

  echo
}


# ── La red: la fila de prueba no sobrevive al script ─────────────────────────
#
# 🔴 VA ANTES DEL ALTA, no después: si se pusiera después, un corte entre el
# alta y esta línea dejaría viva una fila de profesional con el correo del
# paciente de prueba — o sea, una cuenta de paciente con acceso al panel.

limpiar () {

  echo "───────────────────────────────────────────────────────────────"
  echo "▶ Limpieza: se borra la fila de prueba de \`profesionales\`"

  consultar "
    delete from public.profesionales
     where email_de_acceso = '$ACCESO_DE_PRUEBA'
     returning id, nombre, es_admin;
  "

  echo "▶ Limpieza: se borra la ficha de paciente de prueba"

  consultar "
    delete from public.pacientes
     where apellido = '$APELLIDO_DE_PRUEBA'
     returning id, nombre, apellido;
  "
}

trap limpiar EXIT


# ══════════════════════════════════════════════════════════════════════
# CASO 1 — el token de un PACIENTE, antes de que exista la fila
# ══════════════════════════════════════════════════════════════════════
#
# Tiene que ir PRIMERO. Es el caso que mide que la puerta nueva no se abrió de
# más: `buscar-pacientes-para-turno` es la única de las cuatro que no pide
# admin, así que es la que hay que probar con alguien de afuera del plantel.

probar "Paciente (no está en \`profesionales\`) → buscador para turno" \
  "403" "GET" "buscar-pacientes-para-turno?q=$TERMINO" "$TOKEN_NO_ADMIN" ""


# ══════════════════════════════════════════════════════════════════════
# EL ALTA DE LA FILA DE PRUEBA — de acá en más ese token es un no-admin
# ══════════════════════════════════════════════════════════════════════
#
# 🔑 VA POR SQL Y NO POR `alta-de-profesional`, al revés que la ficha de paciente
# de `probar-pacientes.sh`. El motivo: ese endpoint NO puede escribir `es_admin`
# en false y true con la misma llamada sin que el caso dependa de su default, y
# lo que acá se necesita es exactamente un `es_admin = false` explícito. La fila
# no se usa para probar el alta: se usa para tener un token con menos permiso.

echo "═══════════════════════════════════════════════════════════════"
echo "  Alta de la fila de prueba (es_admin = false)"
echo "═══════════════════════════════════════════════════════════════"

consultar "
  insert into public.profesionales
              ( nombre, apellido, email, email_de_acceso, es_admin )
       values ( 'Prueba', 'Sin Permiso',
                'prueba-sin-permiso@ejemplo.invalid',
                '$ACCESO_DE_PRUEBA', false )
    returning id, nombre, es_admin, activo;
"

echo


# ══════════════════════════════════════════════════════════════════════
# LA FICHA DE PACIENTE QUE HACE QUE LA BATERÍA MIDA ALGO
# ══════════════════════════════════════════════════════════════════════
#
# 🔴 POR QUÉ ESTÁ, y se agregó DESPUÉS DE LA PRIMERA CORRIDA: sin ella los ocho
# casos corrían contra una tabla VACÍA —la base quedó en 0 pacientes el 1-ene— y
# los dos controles positivos daban `200 {"pacientes":[]}`. Ese verde dice «la
# cerradura te deja pasar» y NO dice «la búsqueda anda»: un endpoint con la
# consulta rota contesta exactamente igual.
#
# 🔑 VA POR SQL Y NO POR `paciente-del-panel`, al revés que en
# `probar-pacientes.sh`, por dos motivos: ese endpoint ahora pide admin —o sea
# que crear la ficha sería probar otra cosa— y además MANDA UN CORREO de verdad
# al consultorio por cada alta. Acá la ficha no es el objeto de la prueba: es el
# dato sobre el que las dos puertas tienen que contestar distinto.
#
# ⚠️ `telefono` es NOT NULL desde el 31-dic-2026, así que va sí o sí. Es el
# mismo tropiezo que rompió nueve inserts de prueba el 1-ene.

echo "═══════════════════════════════════════════════════════════════"
echo "  Alta de la ficha de paciente de prueba"
echo "═══════════════════════════════════════════════════════════════"

# 🔑 EL `id` SE GUARDA, y hace falta desde el 2-ene-2027: `ficha-del-paciente`
# se pide POR id, no por término de búsqueda, así que sin esto no hay cómo
# probar su control positivo. El `returning` ya lo traía; lo que faltaba era
# agarrarlo.
FICHA_DE_PRUEBA=$(
  consultar "
    insert into public.pacientes ( nombre, apellido, email, telefono )
         values ( 'Permiso', '$APELLIDO_DE_PRUEBA',
                  'zzzpermisos@ejemplo.invalid', '3420000000' )
      returning id, nombre, apellido;
  "
)

echo "$FICHA_DE_PRUEBA"

ID_DE_PRUEBA=$( echo "$FICHA_DE_PRUEBA" | jq -r '.[0].id' )

# 🔴 SI EL ALTA NO DEVOLVIÓ UN id, LA BATERÍA NO CORRE. Sin ficha, los dos casos
# de `ficha-del-paciente` le pegarían a un id vacío y contestarían 400 o 404: dos
# respuestas que NO son la que se quiere medir, y una de ellas —el 404— se lee
# como «anduvo» si nadie mira el número.
if [ "$ID_DE_PRUEBA" = "null" ] || [ -z "$ID_DE_PRUEBA" ]; then
  echo "❌ El alta de la ficha de prueba no devolvió ningún id."
  exit 1
fi

echo


# ══════════════════════════════════════════════════════════════════════
# CASOS 2 a 5 — las CUATRO puertas que se cerraron
# ══════════════════════════════════════════════════════════════════════
#
# 🔑 ERAN TRES HASTA EL 2-ene-2027 y pasaron a CUATRO con `ficha-del-paciente`,
# el endpoint de lectura del tramo B. **Entra acá y no en su propia batería a
# propósito:** la maquinaria del profesional no-admin —el alta de la fila, el
# `trap` que la borra, los controles positivos con el token de admin— ya vive en
# este archivo. Copiarla a un segundo script la desincronizaría el día que
# cambie, que es exactamente la lección que dejó el buscador de pacientes.

probar "No-admin → buscar-pacientes (la solapa Pacientes)" \
  "403" "GET" "buscar-pacientes?q=$TERMINO" "$TOKEN_NO_ADMIN" ""

probar "No-admin → paciente-del-panel (el alta en el acto)" \
  "403" "POST" "paciente-del-panel" "$TOKEN_NO_ADMIN" \
  '{ "nombre": "No", "apellido": "Deberia", "telefono": "3424000000" }'

probar "No-admin → corregir-paciente (la corrección de ficha)" \
  "403" "POST" "corregir-paciente" "$TOKEN_NO_ADMIN" \
  '{ "id": 1, "nombre": "No", "apellido": "Deberia", "telefono": "3424000000" }'

# 🔴 LA CUARTA PUERTA, y es la que más datos entrega de las cuatro: devuelve la
# ficha COMPLETA de una persona —correo, teléfono, DNI y fecha de nacimiento— a
# cambio de un número en la dirección. Sin esta cerradura, cualquier profesional
# con sesión válida recorre la tabla entera probando ids.
#
# ⚠️ Se le pega al id REAL de la ficha de prueba, no a un número inventado: con
# un id inexistente el 403 sería correcto igual —la cerradura corre antes de
# tocar la base— y el caso daría verde sin haber medido que la ficha existe.

probar "No-admin → ficha-del-paciente (la ficha completa, por id)" \
  "403" "GET" "ficha-del-paciente?id=$ID_DE_PRUEBA" "$TOKEN_NO_ADMIN" ""


# ══════════════════════════════════════════════════════════════════════
# CASO 5 — la puerta que SÍ se le abre, y qué le entrega
# ══════════════════════════════════════════════════════════════════════

probar "No-admin → buscador para turno (tiene que PASAR)" \
  "200" "GET" "buscar-pacientes-para-turno?q=$TERMINO" "$TOKEN_NO_ADMIN" ""


# 🔴 EL CASO QUE DE VERDAD IMPORTA, y no se mide con un código de estado: que la
# respuesta NO TRAIGA correo ni teléfono. Un 200 con la fila entera adentro sería
# verde en el caso de arriba y un agujero acá.
#
# ⚠️ Y se mide sobre las CLAVES del objeto, no buscando un correo conocido: una
# búsqueda que no encuentre a nadie devolvería lista vacía y "ningún correo
# adentro" daría verde por ausencia. Por eso se cuenta cuántas filas vinieron.

echo "───────────────────────────────────────────────────────────────"
echo "▶ Y esa respuesta NO trae correo ni teléfono"
echo "  esperado: al menos 1 fila, y sus claves exactamente id/nombre/apellido"

CRUDO=$(
  curl -s "$FUNCIONES/buscar-pacientes-para-turno?q=$TERMINO" \
    -H "apikey: $SUPABASE_PUBLISHABLE_KEY" \
    -H "Authorization: Bearer $TOKEN_NO_ADMIN"
)

FILAS=$( echo "$CRUDO" | jq '.pacientes | length' )
CLAVES=$( echo "$CRUDO" | jq -c '[ .pacientes[0] // {} | keys[] ] | sort' )

echo "  obtenido: $FILAS fila(s), claves $CLAVES"

if [ "$FILAS" -gt 0 ] && [ "$CLAVES" = '["apellido","id","nombre"]' ]; then
  echo "  ✅"
  BIEN=$(( BIEN + 1 ))
else
  echo "  ❌ — o no vino ninguna fila (no se midió nada), o vino un dato de más"
  MAL=$(( MAL + 1 ))
fi

echo


# ══════════════════════════════════════════════════════════════════════
# CASOS 7 y 8 — LOS CONTROLES POSITIVOS
# ══════════════════════════════════════════════════════════════════════
#
# 🔴 SIN ESTO LA BATERÍA NO VALE. Tres 403 seguidos también se obtienen con un
# endpoint caído, un token vencido o un `.env` incompleto. Lo que separa «la
# cerradura funciona» de «nada funciona» es que la MISMA llamada, con el token de
# un admin, pase.

probar "Admin → buscar-pacientes (control positivo del caso 2)" \
  "200" "GET" "buscar-pacientes?q=$TERMINO" "$TOKEN_ADMIN" ""

probar "Admin → buscador para turno (las dos puertas abiertas para ella)" \
  "200" "GET" "buscar-pacientes-para-turno?q=$TERMINO" "$TOKEN_ADMIN" ""

probar "Admin → ficha-del-paciente (control positivo de la cuarta puerta)" \
  "200" "GET" "ficha-del-paciente?id=$ID_DE_PRUEBA" "$TOKEN_ADMIN" ""


# 🔴 Y EL CONTROL POSITIVO DE VERDAD, que es el que cierra la afirmación entera:
# la MISMA ficha, buscada con el MISMO término, por las DOS puertas, tiene que
# volver con forma distinta. Sin esto, «el buscador mínimo no trae el correo»
# podría ser cierto porque esa ficha no tiene correo, o porque la búsqueda no
# encontró nada — dos maneras de dar verde sin haber medido nada.

echo "───────────────────────────────────────────────────────────────"
echo "▶ La MISMA ficha por las DOS puertas, con el token de admin"
echo "  esperado: la completa trae correo y teléfono; la mínima, no"

COMPLETA=$(
  curl -s "$FUNCIONES/buscar-pacientes?q=$TERMINO" \
    -H "apikey: $SUPABASE_PUBLISHABLE_KEY" \
    -H "Authorization: Bearer $TOKEN_ADMIN" \
  | jq -c '[ .pacientes[0] // {} | keys[] ] | sort'
)

MINIMA=$(
  curl -s "$FUNCIONES/buscar-pacientes-para-turno?q=$TERMINO" \
    -H "apikey: $SUPABASE_PUBLISHABLE_KEY" \
    -H "Authorization: Bearer $TOKEN_ADMIN" \
  | jq -c '[ .pacientes[0] // {} | keys[] ] | sort'
)

echo "  completa: $COMPLETA"
echo "  mínima:   $MINIMA"

if [ "$COMPLETA" = '["apellido","email","id","nombre","telefono"]' ] \
   && [ "$MINIMA" = '["apellido","id","nombre"]' ]; then
  echo "  ✅"
  BIEN=$(( BIEN + 1 ))
else
  echo "  ❌ — las dos puertas no contestan lo que tienen que contestar"
  MAL=$(( MAL + 1 ))
fi

echo


# ══════════════════════════════════════════════════════════════════════

echo "═══════════════════════════════════════════════════════════════"
echo "  $BIEN en verde · $MAL en rojo"
echo "═══════════════════════════════════════════════════════════════"
echo
