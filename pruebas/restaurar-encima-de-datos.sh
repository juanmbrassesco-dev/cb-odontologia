#!/bin/bash
#
# EL PROCEDIMIENTO DEL DÍA MALO — restaurar el respaldo ENCIMA de una base que
# ya tiene filas. Es el escenario MÁS PROBABLE: un error nuestro, no un desastre.
#
#   Uso:  PRUEBA_CONEXION='postgresql://…' bash pruebas/restaurar-encima-de-datos.sh
#
# 🔴 ESTE SCRIPT BORRA FILAS. Pide confirmación tipeada antes de tocar nada.
#
# Los dos recaudos del plan, los dos puestos acá y no en la memoria de nadie:
#   ① CORTAR LAS ESCRITURAS antes de empezar. Mientras se vacía y se recarga el
#      portero sigue vivo: una reserva que entra en el medio se pierde o choca,
#      y es una paciente real que ya tiene el aviso en el correo.
#   ② VOLCAR EL ESTADO ROTO ANTES DE PISARLO. Si el respaldo también estuviera
#      mal, el estado actual —aunque roto— es la única copia de las últimas
#      24 horas, y este procedimiento la destruye.

set -u

PSQL=/opt/homebrew/opt/libpq/bin/psql
PGDUMP=/opt/homebrew/opt/libpq/bin/pg_dump
REPO_RESPALDOS="$HOME/cb-respaldos-local/cb-respaldos"
LLAVE="$HOME/.cb-respaldo/llave-privada-respaldo.txt"
REF_DE_PRODUCCION=jnktefjqtvqdrljqfpsj
ANTES_DE_PISAR="$HOME/.cb-respaldo/estado-roto-$( date '+%Y%m%d-%H%M%S' ).sql"

# 🔴 EL ORDEN DE VACIADO. Está ESCRITO, no se deduce el día malo.
# Sale de las 9 claves foráneas del volcado, todas ON DELETE RESTRICT: las
# cuatro primeras no son referenciadas por nadie; las cuatro últimas sí.
# Borrar 'profesionales' antes que 'turnos' falla con error de FK.
ORDEN_DE_VACIADO="turnos profesional_tratamientos excepciones horarios_base
                  pacientes obras_sociales tratamientos profesionales"

TRABAJO="$( mktemp -d )"
trap 'rm -rf "$TRABAJO"' EXIT

paso () {
  echo
  echo "━━━ $1"
}

if [ -z "${PRUEBA_CONEXION:-}" ]
then
  echo "✗ Falta la cadena de conexión:"
  echo "    PRUEBA_CONEXION='postgresql://…' bash $0"
  exit 1
fi

# ══ A QUÉ BASE, Y LA CONFIRMACIÓN QUE CAMBIA SEGÚN CUÁL SEA ═════════

paso "A QUÉ BASE"

DESTINO="$( printf '%s' "$PRUEBA_CONEXION" | sed -E 's|^[a-z]+://([^:]+):[^@]*@([^/?]+).*|\1 en \2|' )"
echo "  $DESTINO"

case "$PRUEBA_CONEXION" in
  *"$REF_DE_PRODUCCION"*)
    echo
    echo "  🔴 ES PRODUCCIÓN. La base con las pacientes reales."
    echo
    echo "  Antes de seguir, las escrituras tienen que estar CORTADAS."
    echo "  Si el portero sigue aceptando reservas, una que entre ahora se pierde."
    echo
    echo "  Escribí exactamente:  RESTAURAR ENCIMA DE PRODUCCION"
    printf '  > '
    read -r CONFIRMACION
    if [ "$CONFIRMACION" != "RESTAURAR ENCIMA DE PRODUCCION" ]
    then
      echo "  ✗ No coincide. No se tocó nada."
      exit 1
    fi
    ;;
  *)
    echo "  (no es producción: sigue sin confirmación)"
    ;;
esac

# ══ RECAUDO ② — el estado roto, antes de pisarlo ════════════════════

paso "RECAUDO ② — volcar el estado actual ANTES de destruirlo"

if ! "$PGDUMP" --data-only --schema=public --no-owner --no-privileges \
     --file "$ANTES_DE_PISAR" \
     --dbname "$PRUEBA_CONEXION"
then
  echo "  ✗ No se pudo volcar el estado actual. SE CORTA ACÁ."
  echo "    Pisar la base sin esta copia es destruir la única versión"
  echo "    de las últimas 24 horas, aunque esté rota."
  exit 1
fi

chmod 600 "$ANTES_DE_PISAR"
echo "  ✓ Guardado: $ANTES_DE_PISAR"
echo "    ($( wc -c < "$ANTES_DE_PISAR" | tr -d ' ') bytes, permisos de dueño)"

# ══ EL ARTEFACTO ════════════════════════════════════════════════════

paso "EL ARTEFACTO — el último respaldo que produjo la tarea diaria"

CIFRADO="$( ls -t "$REPO_RESPALDOS"/respaldos/*.tar.gz.age 2>/dev/null | head -1 )"

if [ -z "$CIFRADO" ]
then
  echo "✗ No hay respaldos en $REPO_RESPALDOS/respaldos/"
  exit 1
fi

echo "  $( basename "$CIFRADO" )"
age -d -i "$LLAVE" "$CIFRADO" > "$TRABAJO/respaldo.tar.gz"
tar -xzf "$TRABAJO/respaldo.tar.gz" -C "$TRABAJO"
DATOS="$TRABAJO/datos.sql"
echo "  ✓ Descifrado"

# ══ VACIAR EN EL ORDEN ESCRITO ══════════════════════════════════════

paso "VACIAR — en el orden de las claves foráneas"

# El `delete` se envuelve en un `with … returning` para que el número de filas
# vuelva como DATO y no como el mensaje "DELETE n": con --quiet, psql silencia
# ese mensaje y el script no tenía con qué distinguir "borró 0" de "falló".
# (Medido el 4-nov-2026: así cortaba en la primera tabla con el error vacío.)

for TABLA in $ORDEN_DE_VACIADO
do
  BORRADAS="$( "$PSQL" --quiet --tuples-only --no-align \
    --variable ON_ERROR_STOP=1 \
    --command "with borradas as ( delete from public.$TABLA returning 1 )
               select count(*) from borradas" \
    --dbname "$PRUEBA_CONEXION" 2>&1 )"

  case "$BORRADAS" in
    ''|*[!0-9]*)
      echo "  ✗ $TABLA — no devolvió un número:"
      printf '%s\n' "$BORRADAS" | head -3 | sed 's/^/      /'
      echo
      echo "    SE CORTA. La base quedó a medio vaciar, y eso es recuperable:"
      echo "    el estado de antes está en $ANTES_DE_PISAR"
      exit 1
      ;;
    *)
      printf '  ✓ %-26s %s filas borradas\n' "$TABLA" "$BORRADAS"
      ;;
  esac
done

# ══ RECARGAR ════════════════════════════════════════════════════════

paso "RECARGAR — los datos del respaldo, todo o nada"

if ! "$PSQL" --quiet \
     --single-transaction \
     --variable ON_ERROR_STOP=1 \
     --command 'SET session_replication_role = replica' \
     --file "$DATOS" \
     --dbname "$PRUEBA_CONEXION"
then
  echo "  ✗ LA RECARGA ABORTÓ. Las tablas quedaron VACÍAS."
  echo "    El estado de antes está en $ANTES_DE_PISAR — se puede volver."
  exit 1
fi

echo "  ✓ Recargado"

# ══ VERIFICAR CONTRA EL VOLCADO ═════════════════════════════════════

paso "VERIFICAR — las filas contra lo que trae el respaldo"

FALLAS=0

for TABLA in $ORDEN_DE_VACIADO
do
  ESPERADO="$( awk -v t="public.$TABLA" '
    $0 ~ "^COPY " t " " { dentro = 1; n = 0; next }
    dentro && /^\\\.$/   { print n; exit }
    dentro               { n++ }
  ' "$DATOS" )"

  OBTENIDO="$( "$PSQL" --quiet --tuples-only --no-align \
    --command "select count(*) from public.$TABLA" \
    --dbname "$PRUEBA_CONEXION" )"

  if [ "${ESPERADO:-0}" = "$OBTENIDO" ]
  then
    printf '  ✓ %-26s %s\n' "$TABLA" "$OBTENIDO"
  else
    printf '  ✗ %-26s respaldo: %s · base: %s\n' "$TABLA" "${ESPERADO:-0}" "$OBTENIDO"
    FALLAS=$(( FALLAS + 1 ))
  fi
done

paso "VEREDICTO"

if [ "$FALLAS" -eq 0 ]
then
  echo "  ✅ La base quedó igual al respaldo."
  echo
  echo "  🔴 LO QUE SE PERDIÓ, Y HAY QUE DECIRLO: todo lo que entró DESPUÉS"
  echo "     del respaldo. Eso es el RPO de 24 h, no una falla del procedimiento."
  echo "     Lo que había antes de pisar está en:"
  echo "       $ANTES_DE_PISAR"
  echo
  echo "  ⬜ Y si esto fue producción: volver a habilitar las escrituras."
else
  echo "  🔴 $FALLAS tabla(s) no coinciden. El estado de antes está en:"
  echo "       $ANTES_DE_PISAR"
  exit 1
fi

echo
