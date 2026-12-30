#!/bin/bash
#
# ARMA `dist/`: lo único que se publica del repo.
#
# POR QUÉ EXISTE. Cloudflare Pages publica la carpeta que uno le diga, y si se
# le dice la raíz publica el repo ENTERO: los 22 tableros de marca con sus
# notas internas, las páginas de prueba, los scripts, las migraciones. Nada de
# eso tiene secretos —el repo es público— pero **es andamiaje, y el andamiaje
# no va a la vidriera**: en el dominio del consultorio, una página que dice
# «Prueba · la pantalla ⑤» no se lee como herramienta, se lee como descuido.
#
# 🔑 Y HAY UN MOTIVO MÁS DURO QUE LA PROLIJIDAD: lo que se publica queda
# INDEXABLE. Sacar después una dirección que Google ya listó es más caro que no
# publicarla nunca.
#
# QUÉ SE PUBLICA, y la lista es explícita a propósito: lo que no esté acá NO
# llega al sitio. Es al revés de ignorar cosas una por una, donde el archivo
# nuevo se publica solo y nadie se entera.
#
#   · las CUATRO páginas        · css/ y js/
#   · el sitemap
#   · las fotos y los logos que el HTML usa
#   · las DOS TIPOGRAFÍAS y la lámina de íconos, que NO las nombra el HTML
#     sino el CSS
#
# 🔴 Y ESOS TRES ÚLTIMOS FALTABAN —1-oct-2026, los encontró Juan mirando el
# sitio publicado: «faltan íconos de las tarjetas de tratamientos»—. El sitio
# estuvo publicado un rato CON LAS TIPOGRAFÍAS CAÍDAS: Marcellus y Jost daban
# 404 y el navegador las reemplazaba por Georgia y Helvetica, que es
# exactamente el modo de falla que no grita. **Un archivo que sólo nombra el
# CSS no aparece en el HTML, así que ninguna lista escrita a ojo lo incluye.**
# Por eso el verificador de enlaces ahora también mira los `url( … )` del CSS.
#
# ⚠️ `brand/fotos/PROCEDENCIA.md` NO se copia aunque el HTML lo nombre en un
# comentario: es la ficha de dónde salió cada foto de banco, y es documentación
# del repo, no del sitio.
#
# CÓMO SE USA: lo corre Cloudflare en cada `git push` —es el «build command»—,
# y también se puede correr a mano para mirar qué quedaría:
#
#     bash tools/armar-publicacion.sh && ls -R dist

set -euo pipefail

cd "$( dirname "$0" )/.."

rm -rf dist
mkdir -p dist/css dist/js dist/brand/fotos dist/brand/logo/curvas dist/brand/logo/png dist/brand/fonts

cp index.html reservar.html mis-turnos.html panel.html dist/

# EL SITEMAP va en la RAÍZ del sitio: un sitemap sólo puede listar
# direcciones que cuelguen de su propia carpeta, así que uno guardado en
# `/algo/sitemap.xml` no podría hablar de `/`.
cp sitemap.xml dist/

# EL ARCHIVO DE VERIFICACIÓN DE GOOGLE SEARCH CONSOLE.
#
# QUÉ ES: una página de una sola línea que Google pide para creer que el
# sitio es nuestro. El NOMBRE del archivo es la prueba —lo genera Google al
# crear la propiedad— así que no se renombra ni se guarda adentro de una
# carpeta: Google lo busca en la RAÍZ del sitio, en esa dirección exacta.
#
# 29-dic-2026. La propiedad vive en la cuenta de Google de Cecilia.
#
# 🔴 NO SE BORRA NUNCA, aunque la verificación ya haya salido bien: Google
# lo vuelve a pedir cada tanto y, si no está, la propiedad se cae sola. **No
# falla con error: el tablero simplemente deja de tener datos.**
cp google90109c0ecc345dbb.html dist/

cp css/tokens.css css/styles.css dist/css/
cp js/*.js dist/js/

# 🔴 ACÁ DECÍA `hero-ejemplo.jpg` Y `entrar-ejemplo.jpg` —28-dic-2026—. Las
# fotos propias de Cecilia entraron al repo y el HTML pasó a pedirlas, pero
# ESTA LÍNEA quedó nombrando a las de banco: el sitio se publicó pidiendo
# `hero.jpg` y sirviendo un 404. **Tres huecos blancos donde van las fotos,
# sin un solo error en ningún log.** Es el mismo modo de falla que las
# tipografías caídas del 1-oct: una lista escrita a mano no se entera de que
# el HTML cambió de archivo.
cp brand/fotos/hero.jpg brand/fotos/nosotros.jpg dist/brand/fotos/
cp brand/fotos/entrar.jpg brand/fotos/entrar-ancha.jpg dist/brand/fotos/
cp brand/fotos/og-compartir.jpg dist/brand/fotos/
# 🔴 Y VOLVIÓ A PASAR EL 29-dic-2026, con `fachada.jpg`: entró al repo, el HTML
# la pidió, y esta lista no se enteró. Es la TERCERA vez que el mismo modo de
# falla muerde —las tipografías el 1-oct, las tres fotos el 28-dic, ésta—.
# Lo cazó `verificar-enlaces.py` corriendo sobre `dist/`, que es justo para lo
# que se enganchó al build. Si el chequeo no estuviera, la foto se publicaba
# en 404 y nadie se enteraba.
cp brand/fotos/fachada.jpg dist/brand/fotos/
cp brand/fotos/iconos-del-brief.png dist/brand/fotos/
cp brand/fonts/*.ttf dist/brand/fonts/

# EL QR DE WHATSAPP DE LA SECCIÓN CONTACTO. Va nombrado a mano como todo lo
# demás de este script: si falta la línea, el sitio pide un archivo que no
# existe y queda un hueco sin un solo error en ningún log — que es exactamente
# lo que pasó con las tres fotos el 28-dic-2026.
mkdir -p dist/brand/qr
cp brand/qr/whatsapp.svg dist/brand/qr/
cp brand/logo/curvas/cb-apilado-curvas.svg brand/logo/curvas/cb-wordmark-curvas.svg dist/brand/logo/curvas/

# 🔴 ESTE PNG NO LO USA EL SITIO: LO USAN LOS CORREOS, y por eso se publica acá.
# Un correo no puede traer la imagen adentro —Gmail bloquea las `data:` URI— ni
# puede pedirla en SVG, que no renderiza: necesita un PNG en una dirección
# pública, y conviene que sea la del MISMO dominio que firma el correo, porque
# una imagen traída de otra parte es una señal más para los filtros de spam.
# La versión blanca es la que va sobre el banner oscuro (`_shared/avisos.ts`).
cp brand/logo/png/cb-apilado-1200-blanco.png dist/brand/logo/png/

# EL ÍCONO DE LA PESTAÑA, en las tres formas que declara el `head`: el SVG
# para el navegador que lo entienda, y los dos PNG —32 para la pestaña, 180
# para el atajo de iOS— para el que no.
#
# ⚠️ NO es `cb-submarca`, que fue el favicon hasta el 28-dic-2026 y no se leía
# a 16 px. El porqué, en `tools/letras-cb/componer.py`, función `icono()`.
cp brand/logo/png/cb-icono-32.png brand/logo/png/cb-icono-180.png dist/brand/logo/png/
cp brand/logo/curvas/cb-icono.svg dist/brand/logo/curvas/

echo "✓ dist/ armado"
du -sh dist

# 🔴 EL CHEQUEO CORRE SOBRE `dist/`, NO SOBRE EL REPO — y ése era el agujero.
#
# El verificador siempre aceptó una raíz por argumento, pensada justo para
# esto, y nadie se la pasaba: corría sobre el repo, donde los archivos SÍ
# están. Por eso dio verde mientras el sitio publicado servía tres 404.
#
# **Un chequeo que no mira lo que de verdad se publica no verifica nada.**
#
# Corre acá adentro, así que el `set -e` de arriba corta el build de Cloudflare
# si falta un archivo: el sitio roto no llega a publicarse. Es la diferencia
# entre un chequeo que avisa y uno que frena.
echo
echo "— verificando lo que se va a publicar —"
python3 tools/verificar-enlaces.py dist/

# Y el mismo criterio para el CONTENIDO: durante la fase ⑬ hay secciones que se
# maquetan antes de tener su dato real, llenas con texto de relleno y anotadas
# al lado. Esto corta el build si alguna llegó hasta acá.
#
# Un «lorem ipsum» en un sitio de salud no es un error de estilo: es texto sin
# sentido donde el paciente espera un horario o una credencial. El porqué
# completo está en el encabezado del verificador.
python3 tools/verificar-rellenos.py dist/
