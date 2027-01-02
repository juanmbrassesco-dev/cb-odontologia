#!/usr/bin/env bash
#
# LEVANTA EL BANCO DE PANTALLAS en el navegador.
#
# QUÉ HACE, en una línea: copia los archivos del sitio a una carpeta aparte, le
# mete a `panel.html` el `<script>` que falsea al portero, y sirve esa carpeta.
#
# 🔴 POR QUÉ UNA CARPETA APARTE Y NO LA RAÍZ DEL REPO: servir la raíz publica
# TODO lo que hay adentro, y adentro vive `.env` con la llave maestra. Ya pasó
# una vez (31-dic-2026). Acá se copia sólo lo que la pantalla necesita, así que
# no hay nada que proteger.
#
# 🔴 POR QUÉ NO SE VERSIONA LA CARPETA SERVIDA: sería una copia de `panel.html`
# que el día que alguien toque el original queda vieja sin avisar. Lo que se
# versiona es ESTE script, que la vuelve a armar del original en un segundo.
#
# ⚠️ ESCUCHA SÓLO EN `127.0.0.1`: la pantalla es para esta máquina, no para la
# red del lugar donde uno esté sentado.

set -euo pipefail

PUERTO="${1:-8787}"

RAIZ="$( cd "$( dirname "${BASH_SOURCE[0]}" )/.." && pwd )"

SERVIDA="$( mktemp -d )/banco"

mkdir -p "$SERVIDA/js" "$SERVIDA/css" "$SERVIDA/pruebas"

cp "$RAIZ/css/styles.css" "$RAIZ/css/tokens.css" "$SERVIDA/css/"

# El logo y la tipografía: sin esto la pantalla se ve con un ícono roto arriba y
# con otra letra, que es una pantalla distinta de la que se viene a mirar.
mkdir -p "$SERVIDA/brand"
cp -R "$RAIZ/brand/." "$SERVIDA/brand/"

cp "$RAIZ/js/auth.js" \
   "$RAIZ/js/terminos.js" \
   "$RAIZ/js/fechas.js" \
   "$RAIZ/js/telefono.js" \
   "$RAIZ/js/fecha-de-nacimiento.js" \
   "$RAIZ/js/pasos.js" \
   "$RAIZ/js/panel.js" \
   "$SERVIDA/js/"

cp "$RAIZ/pruebas/sin-portero.js" \
   "$RAIZ/pruebas/codigos-de-area.js" \
   "$RAIZ/pruebas/telefono-partido.js" \
   "$RAIZ/pruebas/banco-pantallas.html" \
   "$SERVIDA/pruebas/"

# LA ÚNICA MODIFICACIÓN al panel: los scripts del banco van DELANTE de
# `js/panel.js` —tienen que haber reemplazado a `fetch` antes de que el panel
# lo use— y el arranque, DETRÁS.
#
# ⚠️ CADA RENGLÓN QUE SE INSERTA VA EN SU PROPIA VARIABLE, y no hay ninguna
# variable con un salto de línea adentro: el `sed` de macOS no acepta un salto
# real dentro del texto de reemplazo y corta con «unescaped newline». El salto
# se pide con `\n` escrito, que es otra cosa.
DONDE='<script src="js/panel.js"></script>'

AREAS='<script src="pruebas/codigos-de-area.js"></script>'

PROPUESTA='<script src="pruebas/telefono-partido.js"></script>'

FALSEADOR='<script src="pruebas/sin-portero.js"></script>'

ARRANQUE='<script>arrancarElBanco();</script>'

NUEVOS="$AREAS\\n  $PROPUESTA\\n  $FALSEADOR\\n  $DONDE\\n  $ARRANQUE"

sed -e "s|$DONDE|$NUEVOS|" \
  "$RAIZ/panel.html" > "$SERVIDA/panel.html"

# El cinturón: si alguna vez esta carpeta llegara a tener un secreto, el
# servidor no se levanta. Cuesta un renglón y evita repetir el incidente.
if find "$SERVIDA" -name '.env*' -o -name '*.key' | grep -q .; then
  echo "PARÁ: hay un archivo de secretos en la carpeta a servir." >&2
  exit 1
fi

echo "Carpeta servida: $SERVIDA"
echo "Galería:         http://127.0.0.1:$PUERTO/pruebas/banco-pantallas.html"
echo "Para bajarlo:    Ctrl-C"

cd "$SERVIDA"

exec python3 -m http.server "$PUERTO" --bind 127.0.0.1
