#!/bin/bash
#
# ENSAYO del procedimiento del día malo, en el proyecto de PRUEBA.
#
#   Uso:  PRUEBA_CONEXION='postgresql://…' bash pruebas/ensayar-restaurar-encima.sh
#
# Rompe la base a propósito, corre el procedimiento y mide TRES cosas distintas.
# 🔴 La prueba está diseñada para REFUTAR, no para confirmar: si el procedimiento
#    no sirve, el daño ① o el ② siguen ahí al final.
#
#   ① BORRADO      — se borran los 70 turnos          ⇒ tienen que volver
#   ② MODIFICADO   — se cambia el apellido de un paciente ⇒ tiene que volver al original
#   ③ AGREGADO     — se da de alta un paciente que NO está en el respaldo
#                    ⇒ tiene que DESAPARECER. Eso no es una falla: es el RPO.
#
# El ③ es el que enseña: restaurar no «arregla», VUELVE AL PASADO.

set -u

PSQL=/opt/homebrew/opt/libpq/bin/psql
REF_DE_PRODUCCION=jnktefjqtvqdrljqfpsj
AQUI="$( cd "$( dirname "$0" )" && pwd )"

if [ -z "${PRUEBA_CONEXION:-}" ]
then
  echo "✗ Falta PRUEBA_CONEXION"
  exit 1
fi

case "$PRUEBA_CONEXION" in
  *"$REF_DE_PRODUCCION"*)
    echo "✗ CORTADO: esto rompe la base a propósito. No se ensaya en producción."
    exit 1
    ;;
esac

consultar () {
  "$PSQL" --quiet --tuples-only --no-align --command "$1" --dbname "$PRUEBA_CONEXION"
}

echo "━━━ ANTES — el estado bueno"

PACIENTE_ID="$( consultar 'select id from public.pacientes order by id limit 1' )"
APELLIDO_BUENO="$( consultar "select apellido from public.pacientes where id = $PACIENTE_ID" )"
TURNOS_BUENOS="$( consultar 'select count(*) from public.turnos' )"
PACIENTES_BUENOS="$( consultar 'select count(*) from public.pacientes' )"

echo "  turnos: $TURNOS_BUENOS · pacientes: $PACIENTES_BUENOS"
echo "  paciente $PACIENTE_ID: apellido guardado para comparar (no se imprime)"

echo
echo "━━━ ROMPER — los tres daños"

consultar 'delete from public.turnos' | sed 's/^/  ① /'

consultar "update public.pacientes
             set apellido = 'APELLIDO-PISADO-POR-ERROR'
             where id = $PACIENTE_ID" | sed 's/^/  ② /'

consultar "insert into public.pacientes ( nombre, apellido, telefono )
             values ( 'Entro', 'DespuesDelRespaldo', '3425550006' )" | sed 's/^/  ③ /'

ROTO_TURNOS="$( consultar 'select count(*) from public.turnos' )"
ROTO_PACIENTES="$( consultar 'select count(*) from public.pacientes' )"
echo "  estado roto → turnos: $ROTO_TURNOS · pacientes: $ROTO_PACIENTES"

if [ "$ROTO_TURNOS" != "0" ] || [ "$ROTO_PACIENTES" = "$PACIENTES_BUENOS" ]
then
  echo "  ✗ El daño no se aplicó como se esperaba. El ensayo no mediría nada."
  exit 1
fi

echo
echo "━━━ EL PROCEDIMIENTO"
echo

if ! bash "$AQUI/restaurar-encima-de-datos.sh"
then
  echo
  echo "✗ El procedimiento falló. El ensayo termina acá: la base quedó rota"
  echo "  a propósito y el procedimiento no la recuperó."
  exit 1
fi

echo
echo "━━━ DESPUÉS — ¿se revirtieron los tres daños?"

FALLAS=0

TURNOS_AHORA="$( consultar 'select count(*) from public.turnos' )"
if [ "$TURNOS_AHORA" = "$TURNOS_BUENOS" ]
then
  echo "  ✓ ① lo BORRADO volvió: $TURNOS_AHORA turnos"
else
  echo "  ✗ ① turnos: esperaba $TURNOS_BUENOS, hay $TURNOS_AHORA"
  FALLAS=$(( FALLAS + 1 ))
fi

APELLIDO_AHORA="$( consultar "select apellido from public.pacientes where id = $PACIENTE_ID" )"
if [ "$APELLIDO_AHORA" = "$APELLIDO_BUENO" ]
then
  echo "  ✓ ② lo MODIFICADO volvió a su valor original"
elif [ "$APELLIDO_AHORA" = "APELLIDO-PISADO-POR-ERROR" ]
then
  echo "  ✗ ② el apellido pisado SIGUE PISADO: la restauración no revirtió el update"
  FALLAS=$(( FALLAS + 1 ))
else
  echo "  ✗ ② el apellido no es ni el original ni el pisado"
  FALLAS=$(( FALLAS + 1 ))
fi

AGREGADO="$( consultar "select count(*) from public.pacientes
                        where apellido = 'DespuesDelRespaldo'" )"
if [ "$AGREGADO" = "0" ]
then
  echo "  ✓ ③ lo que entró DESPUÉS del respaldo desapareció — eso es el RPO de 24 h"
else
  echo "  ⚠ ③ el paciente posterior al respaldo SOBREVIVIÓ."
  echo "      No es un verde: significa que el vaciado no lo alcanzó."
  FALLAS=$(( FALLAS + 1 ))
fi

echo
if [ "$FALLAS" -eq 0 ]
then
  echo "✅ ENSAYO EN VERDE — el procedimiento del día malo funciona."
else
  echo "🔴 $FALLAS de 3 en rojo."
  exit 1
fi
echo
