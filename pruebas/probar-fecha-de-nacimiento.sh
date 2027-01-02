#!/usr/bin/env bash
#
# BATERÍA DE LA FECHA DE NACIMIENTO Y LA EDAD — el tramo B de la fase ⑧
#
# Qué mide: que `ficha-del-paciente` devuelva la fecha y una edad CORRECTA, y
# —lo que de verdad importa— que con ese endpoint puesto la corrección de una
# ficha ya NO borre la fecha en silencio.
#
# 🔴 POR QUÉ EXISTE, y es el motivo de toda la fase, no un caso más. Hasta el
# tramo B el panel llenaba el formulario de corrección con lo que devolvía el
# BUSCADOR, que no trae la fecha. `corregir-paciente` lee un campo ausente como
# «borrá lo que había» —está así a propósito, es lo que permite vaciar un
# correo—, así que el primer guardado de cualquier ficha BORRABA la fecha y
# contestaba 200. El modo de falla es el peor que hay: nadie se entera.
#
# 🔴 LAS CERRADURAS NO SE PRUEBAN ACÁ: viven en
# `probar-permisos-de-pacientes.sh`, que ya tiene la maquinaria del profesional
# no-admin —el alta de la fila, el `trap` que la borra, los controles
# positivos—. El 403 de `ficha-del-paciente` se sumó allá como cuarta puerta
# cerrada. **Copiar esa maquinaria a este archivo la desincronizaría el día que
# cambie**, que es la lección que dejó el buscador de pacientes: un arreglo
# copiado no se rompe, se desincroniza.
#
# 🔴 Y EL CASO QUE HAY QUE LEER ANTES DE TOCAR NADA ES EL CONTROL NEGATIVO DE LA
# TRAMPA (el caso 6). Mide que la fecha SÍ SE BORRE cuando el cuerpo no la
# lleva. Si ese caso diera verde al revés —la fecha sobrevive igual—, entonces
# el endpoint del tramo B no está arreglando nada y los cinco verdes de arriba
# no significan nada. *El experimento se diseña para REFUTAR: sin este caso, la
# batería sólo sabría medir lo que ya cree.*
#
# Qué hace falta en el `.env`:
#   - SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY
#   - SOPORTE_EMAIL / SOPORTE_PASSWORD    la cuenta de panel (es admin)
#
# 🔑 Y NO hace falta `CORREO_DE_PRUEBA`: esta batería APAGA los avisos en vez de
# desviarlos, así que no hay a dónde mandarlos. Un requisito menos en el `.env`.
#
# ⏰ Esa cuenta se borra ANTES DE PRODUCCIÓN: es una credencial de larga vida
# (long-lived credential) viva en el mismo proyecto que guarda datos de salud.
# Es la fila 5 de la § 14 y está esperando una decisión de Juan.

set -u

set -a
source .env
set +a

FUNCIONES="$SUPABASE_URL/functions/v1"

# El apellido es raro a propósito, igual que en la batería de permisos: con un
# apellido que no existe en ningún lado el resultado es el mismo hoy con la base
# vacía y el día que el consultorio tenga mil fichas.
APELLIDO_DE_PRUEBA='Zzzfechas'

BIEN=0
MAL=0


if [ -z "${SOPORTE_EMAIL:-}" ] || [ -z "${SOPORTE_PASSWORD:-}" ]; then
  echo "❌ Faltan SOPORTE_EMAIL / SOPORTE_PASSWORD en el .env."
  exit 1
fi


# 🔴 EL `sed` NO ES DECORACIÓN: la CLI imprime `Initialising login role...` en la
# MISMA salida, ANTES del JSON, y con eso adelante `jq` no parsea nada y devuelve
# `null`. Se corta desde la primera línea que ABRE un JSON, no por el texto del
# saludo: el día que la CLI salude distinto, esto sigue andando.
# 🔴 Y UN ERROR DE SQL NO PUEDE SALIR COMO `null` — 2-ene-2027, y costó dos
# casos en rojo que señalaban al endpoint equivocado. La CLI contesta los
# errores como un OBJETO JSON (`{"_tag":"Error", …}`), así que el `jq` de abajo
# le buscaba `.rows`, no lo encontraba y devolvía `null`: el insert del turno
# había fallado por un `check` y la batería siguió como si nada, midiendo una
# agenda en la que ese turno nunca entró.
#
# ⚠️ ES EL MISMO MODO DE FALLA QUE YA ESTÁ ESCRITO MÁS ABAJO para el
# `::date::text`: un rojo que acusa al código cuando el que está mal es el
# instrumento cuesta lo mismo que un verde falso.
consultar () {

  CRUDO=$(
    supabase db query --linked --output-format json --agent no "$1" \
    | sed -n '/^[[{]/,$p'
  )

  FILAS=$( echo "$CRUDO" | jq 'if type == "array" then . else .rows end' )

  if [ "$FILAS" = "null" ]; then
    echo "🔴 LA CONSULTA NO DEVOLVIÓ FILAS. La base contestó esto:"
    echo "$CRUDO"
    return 1
  fi

  echo "$FILAS"
}


token_de () {

  curl -s "$SUPABASE_URL/auth/v1/token?grant_type=password" \
    -H "apikey: $SUPABASE_PUBLISHABLE_KEY" \
    -H 'Content-Type: application/json' \
    -d "{ \"email\": \"$1\", \"password\": \"$2\" }" \
  | jq -r '.access_token'
}


# Lee la ficha con el endpoint del tramo B. Devuelve el objeto `paciente` pelado.
ficha_del_endpoint () {

  curl -s "$FUNCIONES/ficha-del-paciente?id=$ID_DE_PRUEBA" \
    -H "apikey: $SUPABASE_PUBLISHABLE_KEY" \
    -H "Authorization: Bearer $TOKEN_ADMIN" \
  | jq -c '.paciente'
}


# Lee la fecha DE LA BASE, no del endpoint.
#
# 🔴 POR QUÉ CONTRA LA BASE Y NO CONTRA LA RESPUESTA, y es lo que hace que el
# caso de la trampa signifique algo: el endpoint es JUSTO la pieza que se está
# probando. Preguntarle a él si la fecha sigue ahí es pedirle al sospechoso que
# se tome declaración.
fecha_en_la_base () {

  consultar "
    select fecha_nacimiento
      from public.pacientes
     where id = $ID_DE_PRUEBA;
  " \
  | jq -r '.[0].fecha_nacimiento'
}


# Escribe una fecha en la base, sin pasar por ningún endpoint.
poner_la_fecha () {

  consultar "
    update public.pacientes
       set fecha_nacimiento = date '$1'
     where id = $ID_DE_PRUEBA;
  " > /dev/null
}


# $1 = qué se prueba · $2 = esperado · $3 = obtenido
comparar () {

  echo "───────────────────────────────────────────────────────────────"
  echo "▶ $1"
  echo "  esperado: $2"

  if [ "$3" = "$2" ]; then
    echo "  obtenido: $3 ✅"
    BIEN=$(( BIEN + 1 ))
  else
    echo "  obtenido: $3 ❌"
    MAL=$(( MAL + 1 ))
  fi

  echo
}


# $1 = qué se prueba · $2 = código esperado · $3 = método · $4 = endpoint
# $5 = cuerpo (vacío en los GET). Siempre con el token de admin.
probar_codigo () {

  echo "───────────────────────────────────────────────────────────────"
  echo "▶ $1"
  echo "  esperado: $2"

  if [ "$3" = "GET" ]; then

    RESPUESTA=$(
      curl -s -w '\n%{http_code}' "$FUNCIONES/$4" \
        -H "apikey: $SUPABASE_PUBLISHABLE_KEY" \
        -H "Authorization: Bearer $TOKEN_ADMIN"
    )
  else

    RESPUESTA=$(
      curl -s -w '\n%{http_code}' -X POST "$FUNCIONES/$4" \
        -H "apikey: $SUPABASE_PUBLISHABLE_KEY" \
        -H "Authorization: Bearer $TOKEN_ADMIN" \
        -H "Content-Type: application/json" \
        --data-binary "$5"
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


# ── El desvío de los avisos y la limpieza, en UN SOLO `trap` ─────────────────
#
# 🔴 LOS `trap … EXIT` SE PISAN ENTRE SÍ: el último que se instala es el único
# que corre. `apagar_los_avisos` instala el suyo como primera línea —y tiene
# que hacerlo, porque la red va antes de crear el peligro—, así que acá hay que
# instalar UNO que haga las dos cosas, DESPUÉS de llamarla. Dos `trap` sueltos
# dejarían el desvío puesto en producción o la ficha de prueba viva, según cuál
# ganara.
#
# ⚠️ Entre la llamada y la instalación de este `trap` no se crea nada: si algo
# se cortara justo ahí, el `trap` de `apagar_los_avisos` sigue puesto y saca el
# modo, que es el único daño posible en esa ventana.

source "$( dirname "$0" )/desviar-los-avisos.sh"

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


limpiar_todo () {

  echo "───────────────────────────────────────────────────────────────"
  echo "▶ Limpieza: se borra la ficha de prueba"

  # 🔴 EL TURNO VA PRIMERO, y el orden no es estético: la clave foránea de
  # `turnos` hacia `pacientes` es `restrict` —regla dura de este proyecto, no
  # se borran filas con algo colgando— así que con el turno vivo el borrado de
  # la ficha se RECHAZA y la ficha de prueba queda en producción.
  consultar "
    delete from public.turnos
     where paciente_id in (
       select id from public.pacientes
        where apellido = '$APELLIDO_DE_PRUEBA'
     )
     returning id, paciente_id;
  "

  consultar "
    delete from public.pacientes
     where apellido = '$APELLIDO_DE_PRUEBA'
     returning id, nombre, apellido;
  "

  reponer_los_avisos
}

trap limpiar_todo EXIT


TOKEN_ADMIN=$( token_de "$SOPORTE_EMAIL" "$SOPORTE_PASSWORD" )

if [ "$TOKEN_ADMIN" = "null" ] || [ -z "$TOKEN_ADMIN" ]; then
  echo "❌ No se pudo obtener el token de soporte. ¿Existe esa cuenta en Auth?"
  exit 1
fi


# ══════════════════════════════════════════════════════════════════════
#  LAS TRES FECHAS, Y POR QUÉ LAS CALCULA POSTGRES
# ══════════════════════════════════════════════════════════════════════
#
# 🔴 "HOY" SALE DEL RELOJ DE SANTA FE, NO DEL DE LA BASE, y esa diferencia es
# justo lo que la batería tiene que poder ver: la base corre en UTC, así que
# preguntarle `current_date` mediría el mismo huso que el portero podría estar
# equivocando. Con `TZ=` adelante, `date` contesta el día del CONSULTORIO.
#
# 🔑 Y LA ARITMÉTICA DE ALMANAQUE LA HACE POSTGRES, que sabe de meses de 28, 30
# y 31 días y de bisiestos. `date -v-1d` sería más corto y sólo existe en macOS.
#
# 🔴 EL `::date::text` NO ES UN CAST DE MÁS, y costó un caso en rojo en la
# primera corrida (2-ene-2027): `date '…' - interval '40 years'` NO devuelve una
# fecha, devuelve un TIMESTAMP. Con `::text` a secas sale `1987-01-01 00:00:00`,
# y la columna de la base contesta `1987-01-01`. El valor era el correcto en las
# dos puntas: lo que no empataba era el TEXTO.
#
# ⚠️ Y el modo de falla es el que hay que reconocer: el caso se puso en rojo
# señalando a la pieza equivocada. Un rojo que acusa al código cuando el que
# está mal es el instrumento cuesta lo mismo que un verde falso — manda a
# arreglar donde no hay nada roto.

HOY_EN_SANTA_FE=$( TZ=America/Argentina/Cordoba date +%F )

echo "═══════════════════════════════════════════════════════════════"
echo "  Hoy en Santa Fe: $HOY_EN_SANTA_FE"
echo "═══════════════════════════════════════════════════════════════"
echo

FECHAS=$(
  consultar "
    select
      ( date '$HOY_EN_SANTA_FE'                      - interval '40 years' )::date::text as cumple_hoy,
      ( date '$HOY_EN_SANTA_FE' - interval '1 day'   - interval '40 years' )::date::text as cumplio_ayer,
      ( date '$HOY_EN_SANTA_FE' + interval '1 day'   - interval '40 years' )::date::text as cumple_manana;
  "
)

CUMPLE_HOY=$(    echo "$FECHAS" | jq -r '.[0].cumple_hoy'    )
CUMPLIO_AYER=$(  echo "$FECHAS" | jq -r '.[0].cumplio_ayer'  )
CUMPLE_MANANA=$( echo "$FECHAS" | jq -r '.[0].cumple_manana' )

if [ "$CUMPLE_HOY" = "null" ] || [ -z "$CUMPLE_HOY" ]; then
  echo "❌ No se pudieron calcular las tres fechas de prueba."
  exit 1
fi

echo "  cumple hoy:    $CUMPLE_HOY   → tiene que dar 40"
echo "  cumplió ayer:  $CUMPLIO_AYER   → tiene que dar 40"
echo "  cumple mañana: $CUMPLE_MANANA   → tiene que dar 39"
echo
echo "  🔑 Los tres salen de la MISMA resta de 40 años. Lo único que cambia es"
echo "     un día. Un portero con la cuenta corrida por uno rompe EXACTAMENTE"
echo "     uno de los tres, y por eso van los tres y no uno."
echo


# ══════════════════════════════════════════════════════════════════════
#  LA FICHA DE PRUEBA
# ══════════════════════════════════════════════════════════════════════
#
# 🔑 VA POR SQL Y NO POR `paciente-del-panel`, igual que en la batería de
# permisos: acá la ficha no es el objeto de la prueba, es el dato sobre el que
# el endpoint tiene que contestar. Y el alta manda un correo de verdad.
#
# ⚠️ `telefono` es NOT NULL desde el 31-dic-2026: va sí o sí. Es el mismo
# tropiezo que rompió nueve inserts de prueba el 1-ene.

echo "═══════════════════════════════════════════════════════════════"
echo "  Alta de la ficha de prueba"
echo "═══════════════════════════════════════════════════════════════"

FICHA_DE_PRUEBA=$(
  consultar "
    insert into public.pacientes
                ( nombre, apellido, email, telefono, dni, fecha_nacimiento )
         values ( 'Fecha', '$APELLIDO_DE_PRUEBA',
                  'zzzfechas@ejemplo.invalid', '3420000001', '30111222',
                  date '$CUMPLIO_AYER' )
      returning id, nombre, apellido, fecha_nacimiento;
  "
)

echo "$FICHA_DE_PRUEBA"

ID_DE_PRUEBA=$( echo "$FICHA_DE_PRUEBA" | jq -r '.[0].id' )

if [ "$ID_DE_PRUEBA" = "null" ] || [ -z "$ID_DE_PRUEBA" ]; then
  echo "❌ El alta de la ficha de prueba no devolvió ningún id."
  exit 1
fi

echo


# ══════════════════════════════════════════════════════════════════════
#  CASOS 1 a 3 — los que tienen que ROMPER
# ══════════════════════════════════════════════════════════════════════

probar_codigo "Sin \`id\` en la dirección → 400" \
  "400" "GET" "ficha-del-paciente" ""

# 🔑 POR QUÉ ESTE CASO ESTÁ, y no es redundante con el de arriba: `Number( '' )`
# y `Number( null )` dan CERO, no NaN. Sin el chequeo de presencia, un pedido sin
# id se convertiría en «la ficha 0» y saldría por el 404 — una respuesta que
# manda a buscar el problema en el id y no en la forma del pedido.
probar_codigo "Un \`id\` que no es un número → 400" \
  "400" "GET" "ficha-del-paciente?id=tres" ""

# Un id que no existe. Se usa un número absurdo a propósito: la tabla usa
# `generated by default as identity` desde 1, así que 999999999 no va a existir
# nunca en este consultorio.
probar_codigo "Un \`id\` que no existe → 404" \
  "404" "GET" "ficha-del-paciente?id=999999999" ""


# ══════════════════════════════════════════════════════════════════════
#  CASOS 4 a 6 — LA EDAD, y los tres están a un día de distancia
# ══════════════════════════════════════════════════════════════════════

comparar "Cumplió AYER ($CUMPLIO_AYER) → 40 años" \
  "40" "$( ficha_del_endpoint | jq -r '.edad' )"

poner_la_fecha "$CUMPLE_HOY"

# 🔴 EL CASO QUE MÁS VALE DE LOS TRES: es el único día del año en que la cuenta
# se decide por un `<` y no por un `<=`, y es el que el plan de la fase pidió con
# todas las letras — «la edad de alguien que cumple años HOY → el número
# correcto, no uno menos».
comparar "Cumple HOY ($CUMPLE_HOY) → 40 años, no 39" \
  "40" "$( ficha_del_endpoint | jq -r '.edad' )"

poner_la_fecha "$CUMPLE_MANANA"

comparar "Cumple MAÑANA ($CUMPLE_MANANA) → 39 años, todavía no cumplió" \
  "39" "$( ficha_del_endpoint | jq -r '.edad' )"


# ══════════════════════════════════════════════════════════════════════
#  CASO 7 — la ficha SIN fecha: `edad` viene en null, no en cero
# ══════════════════════════════════════════════════════════════════════
#
# 🔴 POR QUÉ IMPORTA LA DIFERENCIA: hoy casi ninguna ficha tiene la fecha
# cargada. Un cero se dibujaría en la agenda como «0 años» y llenaría el día de
# recién nacidos; `null` es lo que la pantalla puede leer como «todavía no la
# sabemos» y no dibujar nada.

consultar "
  update public.pacientes
     set fecha_nacimiento = null
   where id = $ID_DE_PRUEBA;
" > /dev/null

comparar "Ficha sin fecha → \`edad\` en null" \
  "null" "$( ficha_del_endpoint | jq -r '.edad' )"


# ══════════════════════════════════════════════════════════════════════
#  CASO 8 — 🔴 LA TRAMPA, que es el motivo de toda la fase
# ══════════════════════════════════════════════════════════════════════
#
# El recorrido completo, con la ficha que devuelve el endpoint del tramo B:
#   ① se carga una fecha en la base
#   ② se LEE la ficha con `ficha-del-paciente`
#   ③ se manda esa ficha entera a `corregir-paciente`, cambiando SÓLO el teléfono
#   ④ se vuelve a leer la fecha CONTRA LA BASE
#
# Antes del tramo B, el paso ③ la borraba y contestaba 200.

poner_la_fecha "$CUMPLIO_AYER"

LEIDA=$( ficha_del_endpoint )

# 🔑 EL CUERPO SE ARMA CON `jq` A PARTIR DE LA RESPUESTA, no a mano. Escribirlo a
# mano mandaría la fecha porque el que escribe el script SABE que tiene que ir —y
# eso mediría al script, no al panel. Así se mide lo que la pantalla va a hacer:
# tomar lo que el endpoint devolvió y devolvérselo.
CUERPO_CON_FECHA=$(
  echo "$LEIDA" \
  | jq -c '{
      paciente_id:      .id,
      nombre:           .nombre,
      apellido:         .apellido,
      email:            .email,
      telefono:         "3420000002",
      dni:              .dni,
      fecha_nacimiento: .fecha_nacimiento
    }'
)

probar_codigo "Corregir SÓLO el teléfono, con la ficha que devolvió el endpoint" \
  "200" "POST" "corregir-paciente" "$CUERPO_CON_FECHA"

comparar "Y la fecha SIGUE EN LA BASE después de guardar" \
  "$CUMPLIO_AYER" "$( fecha_en_la_base )"


# ══════════════════════════════════════════════════════════════════════
#  CASO 9 — 🔴 EL CONTROL NEGATIVO: sin la fecha en el cuerpo, SE BORRA
# ══════════════════════════════════════════════════════════════════════
#
# 🔴 ESTE ES EL CASO QUE HACE QUE EL DE ARRIBA SIGNIFIQUE ALGO. Mide que la
# fecha SÍ desaparece cuando el cuerpo no la lleva — o sea, que la trampa
# EXISTE y que lo que la evita es haber leído la ficha con el endpoint nuevo.
#
# Si este caso diera verde al revés —la fecha sobrevive igual—, el caso 8 no
# probaría nada: estaría pasando por un motivo que no es el que se cree, y el
# endpoint del tramo B no estaría arreglando nada.

poner_la_fecha "$CUMPLIO_AYER"

CUERPO_SIN_FECHA=$(
  echo "$LEIDA" \
  | jq -c '{
      paciente_id: .id,
      nombre:      .nombre,
      apellido:    .apellido,
      email:       .email,
      telefono:    "3420000003",
      dni:         .dni
    }'
)

probar_codigo "La MISMA corrección sin \`fecha_nacimiento\` en el cuerpo" \
  "200" "POST" "corregir-paciente" "$CUERPO_SIN_FECHA"

comparar "Y la fecha DESAPARECIÓ — la trampa existe, y es la que B evita" \
  "null" "$( fecha_en_la_base )"


# ══════════════════════════════════════════════════════════════════════
#  CASO 10 — vaciar la fecha A PROPÓSITO sigue andando
# ══════════════════════════════════════════════════════════════════════
#
# 🔑 El camino de VACIAR no se puede perder arreglando el de CONSERVAR. Una
# fecha mal cargada tiene que poder borrarse: es parte de lo que `/privacidad`
# promete por escrito.

poner_la_fecha "$CUMPLIO_AYER"

CUERPO_VACIANDO=$(
  echo "$LEIDA" \
  | jq -c '{
      paciente_id:      .id,
      nombre:           .nombre,
      apellido:         .apellido,
      email:            .email,
      telefono:         "3420000004",
      dni:              .dni,
      fecha_nacimiento: ""
    }'
)

probar_codigo "Mandar la fecha VACÍA a propósito" \
  "200" "POST" "corregir-paciente" "$CUERPO_VACIANDO"

comparar "Y la fecha se borró, que es lo pedido" \
  "null" "$( fecha_en_la_base )"


# ══════════════════════════════════════════════════════════════════════
#  CASO 11 — una fecha con forma inválida rebota
# ══════════════════════════════════════════════════════════════════════

CUERPO_FECHA_ROTA=$(
  echo "$LEIDA" \
  | jq -c '{
      paciente_id:      .id,
      nombre:           .nombre,
      apellido:         .apellido,
      email:            .email,
      telefono:         "3420000005",
      dni:              .dni,
      fecha_nacimiento: "2027-13-45"
    }'
)

probar_codigo "Una fecha que no existe (2027-13-45) → 400" \
  "400" "POST" "corregir-paciente" "$CUERPO_FECHA_ROTA"


# ══════════════════════════════════════════════════════════════════════
#  EL RANGO — tramo C (2-ene-2027)
# ══════════════════════════════════════════════════════════════════════
#
# 🔴 ESTOS CASOS SON LA DEUDA QUE EL TRAMO B DEJÓ ESCRITA ACÁ MISMO: hasta hoy
# `corregir-paciente` validaba la FORMA y no el RANGO, así que un `1850-03-04`
# entraba sin una queja. La validación quedó en TRES capas —el `check` de la
# base pone el piso, el portero las dos mitades, la pantalla el aviso donde se
# tipeó— y acá se mide la del medio, que es la única que no se puede saltear.
#
# 🔑 LAS DOS FECHAS LAS CALCULA POSTGRES, por lo mismo que las tres de arriba:
# sabe de bisiestos y de meses de distinto largo, y `date -v` sólo existe en
# macOS.

BORDES=$(
  consultar "
    select
      ( date '$HOY_EN_SANTA_FE' + interval '1 day'   )::date::text as manana,
      ( date '$HOY_EN_SANTA_FE' - interval '130 years' )::date::text as hace_130,
      ( date '$HOY_EN_SANTA_FE' - interval '120 years' )::date::text as hace_120;
  "
)

MANANA=$(   echo "$BORDES" | jq -r '.[0].manana' )
HACE_130=$( echo "$BORDES" | jq -r '.[0].hace_130' )
HACE_120=$( echo "$BORDES" | jq -r '.[0].hace_120' )

echo "═══════════════════════════════════════════════════════════════"
echo "  Mañana: $MANANA · hace 130 años: $HACE_130 · hace 120: $HACE_120"
echo "═══════════════════════════════════════════════════════════════"
echo


cuerpo_con_fecha () {

  echo "$LEIDA" \
  | jq -c --arg f "$1" '{
      paciente_id:      .id,
      nombre:           .nombre,
      apellido:         .apellido,
      email:            .email,
      telefono:         "3420000005",
      dni:              .dni,
      fecha_nacimiento: $f
    }'
}


probar_codigo "Corregir con una fecha FUTURA ($MANANA) → 400" \
  "400" "POST" "corregir-paciente" "$( cuerpo_con_fecha "$MANANA" )"

probar_codigo "Corregir con una fecha de hace 130 años ($HACE_130) → 400" \
  "400" "POST" "corregir-paciente" "$( cuerpo_con_fecha "$HACE_130" )"


# 🔴 EL CONTROL POSITIVO DEL BORDE, y sin él los dos casos de arriba no
# significan nada: un portero que rechazara TODA fecha los pondría en verde a
# los dos. Éste mide que 120 años CUMPLIDOS todavía entran — el `>` de
# `motivoDeFechaDeNacimientoInvalida` es lo que decide este borde, y si alguien
# lo cambiara por `>=` este caso es el único que se enteraría.
probar_codigo "Corregir con EXACTAMENTE 120 años ($HACE_120) → 200" \
  "200" "POST" "corregir-paciente" "$( cuerpo_con_fecha "$HACE_120" )"


# ══════════════════════════════════════════════════════════════════════
#  EL ALTA CON FECHA — la otra puerta del portero (tramo C)
# ══════════════════════════════════════════════════════════════════════
#
# 🔴 POR QUÉ NO ALCANZA CON MEDIR `corregir-paciente`: son DOS endpoints que
# crean o tocan fichas, y cada uno tiene su propia copia de la validación
# —importada, no copiada, pero cada función se lleva su propio despliegue—.
# Medir uno y dar por bueno el otro es exactamente el agujero del 31-dic, cuando
# dos endpoints contestaban verdades distintas sobre el mismo dato.

ALTA_CON_FECHA=$(
  jq -n --arg a "$APELLIDO_DE_PRUEBA" --arg f "$CUMPLIO_AYER" '{
    nombre:           "Alta",
    apellido:         $a,
    telefono:         "3420000007",
    email:            "zzzalta@ejemplo.invalid",
    email_repetido:   "zzzalta@ejemplo.invalid",
    fecha_nacimiento: $f
  }'
)

ALTA_FUTURA=$(
  jq -n --arg a "$APELLIDO_DE_PRUEBA" --arg f "$MANANA" '{
    nombre:           "Alta",
    apellido:         $a,
    telefono:         "3420000008",
    email:            "zzzalta2@ejemplo.invalid",
    email_repetido:   "zzzalta2@ejemplo.invalid",
    fecha_nacimiento: $f
  }'
)

probar_codigo "Alta con una fecha FUTURA → 400" \
  "400" "POST" "paciente-del-panel" "$ALTA_FUTURA"

probar_codigo "Alta con fecha válida → 201" \
  "201" "POST" "paciente-del-panel" "$ALTA_CON_FECHA"


# 🔴 Y LO QUE DE VERDAD SE VINO A MEDIR ACÁ NO ES EL 201: es que la ficha haya
# quedado con la fecha Y que la respuesta traiga la EDAD. Un 201 solo diría que
# el endpoint no se cayó.
EDAD_DEL_ALTA=$( echo "$CUERPO" | jq -r '.paciente.edad' )

echo "───────────────────────────────────────────────────────────────"
echo "▶ El alta contesta la edad de quien cumplió ayer"
echo "  esperado: 40"
echo "  obtenido: $EDAD_DEL_ALTA"

if [ "$EDAD_DEL_ALTA" = "40" ]; then
  echo "  ✅"
  BIEN=$(( BIEN + 1 ))
else
  echo "  ❌"
  MAL=$(( MAL + 1 ))
fi

echo


# ══════════════════════════════════════════════════════════════════════
#  EL TRAMO D — LA EDAD EN LA AGENDA DEL DÍA
# ══════════════════════════════════════════════════════════════════════
#
# 🔴 EL TURNO SE INSERTA POR SQL Y NO POR EL ENDPOINT, a propósito: cargarlo
# por `turno-del-panel` exigiría que HOY sea un día que el consultorio atiende
# y que la hora esté libre. La batería mediría entonces la disponibilidad —que
# ya tiene la suya— y quedaría en rojo todos los sábados, señalando a un código
# que no tiene nada roto. Acá lo único que se viene a medir es qué DEVUELVE la
# agenda, así que el turno se pone a mano.
#
# ⚠️ Y queda colgando de la ficha de prueba, así que `limpiar_todo` lo borra
# ANTES que al paciente: la clave foránea es `restrict` y el borrado de la
# ficha fallaría en silencio para quien no lea la salida.

echo "───────────────────────────────────────────────────────────────"
echo "▶ Se carga un turno de hoy para la ficha de prueba (por SQL)"

consultar "
  insert into public.turnos (
    paciente_id,
    profesional_id,
    obra_social_id,
    tratamiento_id,
    inicio,
    duracion_min,
    canal
  )
  select
    p.id,
    ( select id from public.profesionales where activo order by id limit 1 ),
    ( select id from public.obras_sociales order by id limit 1 ),
    ( select id from public.tratamientos order by id limit 1 ),
    '$HOY_EN_SANTA_FE 10:00:00-03',
    30,
    -- 🔴 'manual' Y NO 'panel': la columna tiene un `check` con DOS valores
    -- —`20260828135023_restringir_canal_de_turnos`— y 'manual' es el que
    -- nombra al turno que carga una persona en el consultorio. Con 'panel' el
    -- insert se rechaza entero.
    'manual'
    from public.pacientes p
   where p.apellido = '$APELLIDO_DE_PRUEBA'
     and p.fecha_nacimiento is not null
   order by p.id desc
   limit 1
  returning id, paciente_id, inicio;
"

AGENDA_DE_HOY=$(
  curl -s "$FUNCIONES/agenda-del-dia?fecha=$HOY_EN_SANTA_FE" \
    -H "apikey: $SUPABASE_PUBLISHABLE_KEY" \
    -H "Authorization: Bearer $TOKEN_ADMIN"
)

# El turno recién puesto, buscado por el apellido de prueba y no por posición:
# la agenda puede traer otros turnos del día y el orden es por hora.
TURNO_DE_PRUEBA=$(
  echo "$AGENDA_DE_HOY" \
    | jq -c --arg a "$APELLIDO_DE_PRUEBA" \
        '.turnos[] | select( .paciente.apellido == $a )'
)

EDAD_EN_LA_AGENDA=$( echo "$TURNO_DE_PRUEBA" | jq -r '.paciente.edad' )

echo "───────────────────────────────────────────────────────────────"
echo "▶ La agenda del día trae la EDAD del paciente"
echo "  esperado: 40"
echo "  obtenido: $EDAD_EN_LA_AGENDA"

if [ "$EDAD_EN_LA_AGENDA" = "40" ]; then
  echo "  ✅"
  BIEN=$(( BIEN + 1 ))
else
  echo "  ❌"
  MAL=$(( MAL + 1 ))
fi

echo

# 🔴 ÉSTE ES EL CASO QUE HACE VALER AL DE ARRIBA, y mide por AUSENCIA: la
# agenda devuelve la edad CONTADA y NO la fecha de nacimiento cruda. Sin este
# control, el de arriba seguiría en verde el día que alguien sumara la columna
# entera al `select` "para no calcular dos veces" — y la fecha exacta de
# nacimiento de cada paciente quedaría viajando a una pantalla que no la pide.
FECHA_EN_LA_AGENDA=$( echo "$TURNO_DE_PRUEBA" | jq -r '.paciente.fecha_nacimiento' )

echo "───────────────────────────────────────────────────────────────"
echo "▶ Y NO trae la fecha de nacimiento cruda"
echo "  esperado: null"
echo "  obtenido: $FECHA_EN_LA_AGENDA"

if [ "$FECHA_EN_LA_AGENDA" = "null" ]; then
  echo "  ✅"
  BIEN=$(( BIEN + 1 ))
else
  echo "  ❌"
  MAL=$(( MAL + 1 ))
fi

echo


# ══════════════════════════════════════════════════════════════════════
#  LO QUE ESTA BATERÍA TODAVÍA NO MIDE — se escribe para que no se olvide
# ══════════════════════════════════════════════════════════════════════
#
# ⬜ La fecha en el formulario del SITIO (`reservar`): es el tramo E.
#    ⚠️ Cuando entre, hay que volver a correr `probar-reservar.sh` entera.

echo "═══════════════════════════════════════════════════════════════"
echo "  $BIEN en verde · $MAL en rojo"
echo "═══════════════════════════════════════════════════════════════"
echo
