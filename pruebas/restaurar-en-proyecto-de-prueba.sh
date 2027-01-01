#!/bin/bash
#
# PRUEBA DE RESTAURACIÓN — escenario B del paso 5: restaurar en una base vacía.
#
#   Uso:  PRUEBA_CONEXION='postgresql://…' bash pruebas/restaurar-en-proyecto-de-prueba.sh
#
# Qué hace: toma el ÚLTIMO respaldo que produjo la tarea diaria, lo descifra,
# lo restaura en el proyecto de prueba y corre los cuatro chequeos del plan.
#
# 🔴 Un respaldo que nunca se restauró no es un respaldo: es un archivo.
# 🔴 Se restaura EL ARCHIVO QUE PRODUJO LA TAREA, no uno armado a mano. Si se
#    prueba con otro artefacto, se prueba otra cosa.
#
# Lo que NO hace: tocar producción. Hay una guarda que corta si la cadena de
# conexión apunta al proyecto real, y no depende de que alguien lea un cartel.

set -u

PSQL=/opt/homebrew/opt/libpq/bin/psql
REPO_RESPALDOS="$HOME/cb-respaldos-local/cb-respaldos"
LLAVE="$HOME/.cb-respaldo/llave-privada-respaldo.txt"
REF_DE_PRODUCCION=jnktefjqtvqdrljqfpsj

TRABAJO="$( mktemp -d )"
trap 'rm -rf "$TRABAJO"' EXIT

paso () {
  echo
  echo "━━━ $1"
}

# ══ GUARDA: nunca contra producción ═══════════════════════════════════

paso "GUARDA — ¿a qué base apunta esta cadena?"

if [ -z "${PRUEBA_CONEXION:-}" ]
then
  echo "✗ Falta la cadena de conexión. Se pasa así:"
  echo "    PRUEBA_CONEXION='postgresql://…' bash $0"
  exit 1
fi

case "$PRUEBA_CONEXION" in
  *"$REF_DE_PRODUCCION"*)
    echo "✗ CORTADO: esa cadena apunta al proyecto de PRODUCCIÓN ($REF_DE_PRODUCCION)."
    echo "  Este script vacía y recarga tablas. No se corre contra la base real."
    exit 1
    ;;
esac

DESTINO="$( printf '%s' "$PRUEBA_CONEXION" | sed -E 's|^[a-z]+://([^:]+):[^@]*@([^/?]+).*|\1 en \2|' )"
echo "  ✓ No es producción. Restaura en: $DESTINO"

if ! "$PSQL" --quiet --tuples-only --command 'select 1' --dbname "$PRUEBA_CONEXION" >/dev/null 2>&1
then
  echo "✗ No se pudo conectar. Revisá la cadena (o la contraseña que lleva adentro)."
  exit 1
fi

echo "  ✓ Conecta."

# ══ EL ARTEFACTO: el último respaldo de la tarea ══════════════════════

paso "EL ARTEFACTO — el último respaldo que produjo la tarea diaria"

CIFRADO="$( ls -t "$REPO_RESPALDOS"/respaldos/*.tar.gz.age 2>/dev/null | head -1 )"

if [ -z "$CIFRADO" ]
then
  echo "✗ No hay ningún respaldo en $REPO_RESPALDOS/respaldos/"
  exit 1
fi

echo "  Archivo: $( basename "$CIFRADO" )  ($( wc -c < "$CIFRADO" | tr -d ' ' ) bytes)"
echo "  Commit:  $( cd "$REPO_RESPALDOS" && git log -1 --format='%h %s' -- "respaldos/$( basename "$CIFRADO" )" )"

age -d -i "$LLAVE" "$CIFRADO" > "$TRABAJO/respaldo.tar.gz"
tar -xzf "$TRABAJO/respaldo.tar.gz" -C "$TRABAJO"

ESQUEMA="$TRABAJO/esquema.sql"
DATOS="$TRABAJO/datos.sql"

echo "  ✓ Descifrado y desempacado: esquema.sql + datos.sql"

# ══ LA TRAMPA MEDIDA: btree_gist no viene en el volcado ══════════════

paso "LA EXTENSIÓN — va ANTES del esquema y en su propia conexión"

if grep -qi "create extension if not exists btree_gist" "$ESQUEMA"
then
  echo "  (el volcado ya la trae: igual se pide, es idempotente)"
else
  echo "  El volcado NO la trae — medido. Sin esto el esquema falla en 'turnos',"
  echo "  que es la tabla más importante del sistema."
fi

"$PSQL" --quiet \
  --variable ON_ERROR_STOP=1 \
  --command 'create extension if not exists btree_gist' \
  --dbname "$PRUEBA_CONEXION"

echo "  ✓ btree_gist disponible"

# ══ LA RESTAURACIÓN ══════════════════════════════════════════════════

paso "RESTAURAR — esquema y después datos, todo o nada"

# 🔴 LAS DOS COSAS QUE EL VOLCADO TRAE Y EL ROL DE RESTAURACIÓN NO PUEDE
# EJECUTAR. Las dos se midieron el 4-nov-2026, en la primera restauración real,
# y las dos abortaban TODO con --single-transaction y ON_ERROR_STOP=1:
#
#   ① `CREATE SCHEMA public;` — Supabase ya lo creó. Moría en la línea 26,
#      antes de crear una sola tabla.
#   ② `ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin …` — `postgres` no es
#      miembro de ese rol, así que no puede tocar sus privilegios por defecto.
#      Moría en la 1282. Las que son `FOR ROLE postgres` sí pasan.
#
# ⚠️ LO QUE SE PIERDE AL SALTAR ②, dicho y no escondido: los privilegios POR
#    DEFECTO de `supabase_admin` para objetos FUTUROS. No afecta ni una fila ni
#    un grant de los que se restauran, y en CB los grants de cada tabla son
#    explícitos y versionados en supabase/migrations/. Pero queda escrito.
#
# El ARTEFACTO no se toca: los filtros van sobre una copia en el temporal.

sed -e 's|^CREATE SCHEMA public;|-- (SALTADO: lo crea Supabase) &|' \
    -e 's|^ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin |-- (SALTADO: sin permiso) &|' \
  "$ESQUEMA" > "$TRABAJO/esquema-restaurable.sql"

echo "  Saltadas $( grep -c '^-- (SALTADO' "$TRABAJO/esquema-restaurable.sql" ) sentencias que la plataforma no deja ejecutar"

if ! "$PSQL" --quiet \
  --single-transaction \
  --variable ON_ERROR_STOP=1 \
  --file "$TRABAJO/esquema-restaurable.sql" \
  --command 'SET session_replication_role = replica' \
  --file "$DATOS" \
  --dbname "$PRUEBA_CONEXION"
then
  echo
  echo "  ✗ LA RESTAURACIÓN ABORTÓ. Nada quedó cargado (era todo o nada)."
  echo "    El error de psql está arriba: ésa es la causa, no los chequeos."
  exit 1
fi

echo "  ✓ Restaurado sin abortar"

# ══ CHEQUEO 1 — las filas coinciden con el VOLCADO, no con producción ═

paso "CHEQUEO 1 de 4 — ¿están todas las filas?"

FALLAS=0

for TABLA in profesionales excepciones horarios_base obras_sociales \
             pacientes tratamientos profesional_tratamientos turnos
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
    printf '  ✗ %-26s volcado: %s · base: %s\n' "$TABLA" "${ESPERADO:-0}" "$OBTENIDO"
    FALLAS=$(( FALLAS + 1 ))
  fi
done

# ══ CHEQUEO 2 — la restricción de solapamiento FUNCIONA ══════════════

paso "CHEQUEO 2 de 4 — ¿rechaza dos turnos pisados?"

# Dos PACIENTES distintos a propósito: hay un disparador
# `turnos_limite_por_paciente` que corta por cantidad, y si los dos turnos
# fueran del mismo paciente el rechazo podría venir de ahí y no del
# solapamiento — se mediría otra cosa. La restricción es por PROFESIONAL.
# Todo corre dentro de un bloque que termina en excepción: no deja basura.

SOLAPADO="$( "$PSQL" --quiet --tuples-only --no-align \
  --dbname "$PRUEBA_CONEXION" 2>&1 <<'SQL'
do $$
declare
  un_profesional  bigint;
  un_tratamiento  bigint;
  una_obra_social bigint;
  paciente_uno    bigint;
  paciente_dos    bigint;
begin
  select id into un_profesional  from public.profesionales  limit 1;
  select id into un_tratamiento  from public.tratamientos   limit 1;
  select id into una_obra_social from public.obras_sociales limit 1;

  insert into public.pacientes ( nombre, apellido, telefono )
  values ( 'Solape', 'Uno', '3425550003' )
  returning id into paciente_uno;

  insert into public.pacientes ( nombre, apellido, telefono )
  values ( 'Solape', 'Dos', '3425550004' )
  returning id into paciente_dos;

  insert into public.turnos
    ( profesional_id, tratamiento_id, paciente_id, obra_social_id,
      inicio, duracion_min, canal )
  values
    ( un_profesional, un_tratamiento, paciente_uno, una_obra_social,
      '2099-01-01 10:00+00', 60, 'manual' );

  insert into public.turnos
    ( profesional_id, tratamiento_id, paciente_id, obra_social_id,
      inicio, duracion_min, canal )
  values
    ( un_profesional, un_tratamiento, paciente_dos, una_obra_social,
      '2099-01-01 10:30+00', 60, 'manual' );

  raise exception 'ACEPTO_EL_SOLAPADO';
end $$;
SQL
)"

case "$SOLAPADO" in
  *ACEPTO_EL_SOLAPADO*)
    echo "  ✗ LA BASE ACEPTÓ DOS TURNOS PISADOS. La restricción no viajó."
    FALLAS=$(( FALLAS + 1 ))
    ;;
  *turnos_sin_solapar*|*conflicting*|*exclusion*)
    echo "  ✓ Rechazado por la restricción de solapamiento"
    ;;
  *)
    echo "  ⚠ Falló por otro motivo — hay que leerlo a mano:"
    printf '%s\n' "$SOLAPADO" | head -4 | sed 's/^/      /'
    FALLAS=$(( FALLAS + 1 ))
    ;;
esac

# ══ CHEQUEO 3 — el portero-only sigue cerrado ════════════════════════

paso "CHEQUEO 3 de 4 — ¿'anon' puede leer turnos? (NO tiene que poder)"

ANON="$( "$PSQL" --quiet --tuples-only --no-align \
  --command 'set role anon; select count(*) from public.turnos' \
  --dbname "$PRUEBA_CONEXION" 2>&1 )"

case "$ANON" in
  *permission\ denied*|*42501*)
    echo "  ✓ Rechazado con permission denied — el GRANT no viajó de más"
    ;;
  0)
    echo "  ✓ Devuelve vacío — RLS sin policy. Cerrado, pero en silencio"
    ;;
  *)
    echo "  ✗ anon leyó algo: '$ANON'. Se restauró una base que SE VE BIEN Y ESTÁ ABIERTA."
    FALLAS=$(( FALLAS + 1 ))
    ;;
esac

# ══ CHEQUEO 4 — el único que prueba que la base SIRVE ════════════════

paso "CHEQUEO 4 de 4 — dar de alta un paciente con el correo en MAYÚSCULAS"

ALTA="$( "$PSQL" --quiet --tuples-only --no-align \
  --command "insert into public.pacientes ( nombre, apellido, email, telefono )
             values ( 'Prueba', 'Restauracion', 'PRUEBA.RESTAURACION@EXAMPLE.COM', '3425550005' )
             returning email" \
  --dbname "$PRUEBA_CONEXION" 2>&1 )"

case "$ALTA" in
  prueba.restauracion@example.com)
    echo "  ✓ Insertó Y bajó el correo a minúsculas"
    echo "    ⇒ los setval viajaron, el disparador existe y la función que llama también"
    ;;
  *duplicate\ key*|*23505*)
    echo "  ✗ Chocó contra una clave primaria existente: LOS SETVAL NO VIAJARON."
    echo "    La base cuenta mal y la primera alta real habría fallado."
    FALLAS=$(( FALLAS + 1 ))
    ;;
  PRUEBA.RESTAURACION@EXAMPLE.COM)
    echo "  ✗ Insertó pero NO bajó el correo: el disparador no viajó."
    FALLAS=$(( FALLAS + 1 ))
    ;;
  *)
    echo "  ✗ Falló: $( printf '%s' "$ALTA" | head -2 )"
    FALLAS=$(( FALLAS + 1 ))
    ;;
esac

# ══ VEREDICTO ════════════════════════════════════════════════════════

paso "VEREDICTO"

if [ "$FALLAS" -eq 0 ]
then
  echo "  ✅ LOS CUATRO CHEQUEOS EN VERDE."
  echo "     El respaldo restaura, la base rechaza solapados, 'anon' no lee"
  echo "     y acepta un alta nueva. Dejó de ser un archivo: es un respaldo."
else
  echo "  🔴 $FALLAS CHEQUEO(S) EN ROJO. El respaldo NO está probado."
  exit 1
fi

echo
echo "  Al terminar: borrá o pausá el proyecto de prueba."
echo
