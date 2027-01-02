# EL ANDAMIO QUE MANDA LOS AVISOS DE PRUEBA A OTRA CASILLA
#
# ⚠️ ESTE ARCHIVO NO SE EJECUTA SOLO: se hace `source` desde una batería.
# No tiene `#!/usr/bin/env bash` a propósito — correrlo suelto pondría el desvío
# y se iría sin sacarlo.
#
# 🔴 QUÉ PROBLEMA RESUELVE. Las baterías crean fichas y turnos de mentira, y el
# sistema manda un correo de verdad por cada uno. Desde que el dominio quedó
# verificado esos correos van a la casilla REAL del consultorio: probar el panel
# le llena la bandeja a la dueña del consultorio con pacientes que no existen.
#
# 🔑 EL MECANISMO YA ESTABA EN EL PORTERO, no se inventa acá. `avisos.ts` tiene
# la REDIRECCIÓN DE DESTINATARIOS (recipient override): si el secreto
# `CORREO_DE_PRUEBA` está cargado, TODOS los avisos van a esa casilla, con el
# destinatario real escrito adelante del asunto —`[para: …]`— para poder
# distinguirlos. Lo que faltaba no era código: era ponerlo y sacarlo sin
# olvidarse.
#
# 🔴 Y POR QUÉ SE PONE UN SECRETO EN VEZ DE PISAR AL DESTINATARIO REAL, que era
# la primera idea: `CORREO_DEL_CONSULTORIO` NO se puede leer. `supabase secrets
# list` devuelve un hash, no el valor, y ese correo tampoco está en el `.env`.
# Pisado, no habría de dónde reponerlo: la vuelta atrás dependería de que
# alguien se acuerde de memoria de la casilla. AGREGAR y BORRAR un secreto, en
# cambio, se deshace sin conocer ningún valor ajeno.
#
# 🔴 EL RIESGO QUE QUEDA, y hay que leerlo antes de usar esto: mientras el
# desvío está puesto, los avisos de PACIENTES REALES también se desvían. Hoy la
# base tiene cero pacientes, así que la ventana no cuesta nada; el día que haya
# pacientes de verdad, esto se corre cuando el consultorio está cerrado, o no se
# corre. *El código lo dice con todas las letras: «si queda puesto en
# producción, nadie recibe nada y NO FALLA CON ERROR».*


# Lee la lista de secretos y contesta si uno está cargado.
#
# El `sed` es la misma red que en las baterías: la CLI puede imprimir
# `Initialising login role...` antes del JSON, y con eso adelante `jq` devuelve
# `null` — que acá se leería como «el secreto no está» y es el diagnóstico
# exactamente al revés del verdadero.
#
# 🔴 Y LA LÍNEA DE `jq` ACEPTA LAS DOS FORMAS DEL JSON, medido el 2-ene-2027
# después de que esta función diera un FALSO NEGATIVO en la primera corrida:
#
#     supabase secrets list --output-format json  →  { "secrets": [ … ] }
#     supabase secrets list --output json         →  [ … ]   (array pelado)
#
# Son dos banderas distintas que suenan igual, y la salida CAMBIA de forma
# —además de cambiar según si la CLI cree que la corre una persona o un
# programa—. Pedir sólo `.secrets` contra un array pelado devuelve `null`, y
# `null` acá significaba «el secreto no está»: el script dijo que el desvío no
# se había puesto cuando SÍ se había puesto. Es exactamente la misma red que
# este proyecto ya tenía escrita para `db query` —«venga pelado o venga
# envuelto»—, y acá se volvió a escribir mal.
hay_secreto () {

  supabase secrets list --output-format json 2>/dev/null \
  | sed -n '/^[[{]/,$p' \
  | jq -e --arg n "$1" '
      ( if type == "array" then . else .secrets end )
      | map( .name )
      | index( $n ) != null
    ' \
  > /dev/null 2>&1
}


desviar_los_avisos () {

  # 🔴 LA RED SE PONE ANTES DE CREAR EL PELIGRO, y esto se aprendió rompiéndolo
  # el 2-ene-2027. El `trap` lo instalaba la batería DESPUÉS de llamar a esta
  # función: cuando el `secrets set` funcionó y la verificación falló por el bug
  # de arriba, el script salió por el `exit 1` de abajo SIN SACAR EL DESVÍO —y
  # el desvío quedó puesto en producción, que es justo el estado que este
  # archivo existe para que no ocurra.
  #
  # 🔑 Instalarlo acá adentro, como primera línea, hace que el orden no dependa
  # de que quien llama se acuerde. Es el mismo principio que la limpieza de
  # `probar-permisos-de-pacientes.sh`: «VA ANTES DEL ALTA, no después».
  trap reponer_los_avisos EXIT

  if [ -z "${CORREO_DE_PRUEBA:-}" ]; then
    echo "❌ Falta CORREO_DE_PRUEBA en el .env: sin eso no hay a dónde desviar,"
    echo "   y correr la batería le manda los correos a la casilla real."
    exit 1
  fi

  echo "───────────────────────────────────────────────────────────────"
  echo "▶ Desviando los avisos a la casilla de prueba"

  supabase secrets set "CORREO_DE_PRUEBA=$CORREO_DE_PRUEBA" > /dev/null

  # 🔴 LA VERIFICACIÓN NO ES UN ADORNO, Y ES LA QUE DECIDE SI LA BATERÍA CORRE.
  # Un `secrets set` que falla sin romper deja la batería mandándole los correos
  # a la casilla real, y el verde de la batería se leería como «no molestamos a
  # nadie». Si el desvío no quedó puesto, acá se corta y no se prueba nada.
  if hay_secreto CORREO_DE_PRUEBA; then
    echo "  ✅ puesto y verificado contra la lista de secretos"
  else
    echo "  ❌ NO quedó puesto. La batería NO corre: con el desvío ausente,"
    echo "     cada ficha de prueba le dispara un correo a la casilla real."
    exit 1
  fi

  echo
}


reponer_los_avisos () {

  echo "───────────────────────────────────────────────────────────────"
  echo "▶ Sacando el desvío: los avisos vuelven a sus destinatarios"

  supabase secrets unset CORREO_DE_PRUEBA > /dev/null

  if hay_secreto CORREO_DE_PRUEBA; then
    echo
    echo "  🔴🔴 ATENCIÓN: EL DESVÍO SIGUE PUESTO EN PRODUCCIÓN."
    echo
    echo "  Mientras siga así, NINGÚN aviso llega a su destinatario real y el"
    echo "  sistema NO DA ERROR: los correos salen, a la casilla equivocada."
    echo "  Sacalo a mano antes de cerrar la sesión:"
    echo
    echo "      supabase secrets unset CORREO_DE_PRUEBA"
    echo
    return 1
  fi

  echo "  ✅ sacado y verificado: ya no está en la lista de secretos"
  echo
}
