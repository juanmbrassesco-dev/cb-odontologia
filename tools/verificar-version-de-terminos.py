#!/usr/bin/env python3
"""
¿La versión que el portero asienta coincide con el texto que la gente lee?

QUÉ PROBLEMA RESUELVE, y es el único motivo por el que este archivo existe.
La regla del muro de consentimiento es mecánica: si el aviso de privacidad
cambia, todos vuelven a pasar por la ventana. Quien la hace cumplir es
`VERSION_DE_LOS_TERMINOS`, una constante de
`supabase/functions/_shared/consentimiento.ts` — el portero pregunta «¿aceptó
ESTA versión?», no «¿aceptó alguna vez?».

🔴 PERO ESA CONSTANTE SE SUBE A MANO, Y LO QUE SE HACE A MANO SE OLVIDA. Y el
olvido no se parece a un error: el sitio anda, nadie ve nada roto, y lo único
que pasa es que el texto cambió y nadie volvió a aceptarlo — que es exactamente
el caso que la regla vino a cubrir. Un mecanismo cuya falla es invisible no es
un mecanismo.

Este chequeo lo hace visible: recalcula el hash del texto publicado y lo
compara contra la constante. Si no coinciden, imprime la línea lista para
pegar y sale con 1.

🔑 QUÉ SE HASHEA, QUE ES LA DECISIÓN DE VERDAD DEL ARCHIVO. No el HTML crudo:
se le quitan los comentarios y se le colapsan los espacios. Si se hasheara tal
cual, **reacomodar una sangría dispararía una re-aceptación masiva** — a todos
los pacientes les volvería a salir la ventana porque alguien alineó un
`<strong>`. El hash tiene que seguir al TEXTO, no al formato.

⚠️ Un cambio de etiqueta SÍ cuenta como cambio (pasar un `<strong>` a `<em>`,
tocar un `href`). Es conservador a propósito: ante la duda, que pida de más y
no de menos. Pedir de más molesta; pedir de menos deja un consentimiento sin
respaldo.

Se corre solo:

    python3 tools/verificar-version-de-terminos.py [RAÍZ]

y lo corre también `tools/armar-publicacion.sh`, así que una versión
desactualizada CORTA el build en vez de avisar después.
"""

import hashlib
import re
import sys
from pathlib import Path


RAIZ = Path( sys.argv[ 1 ] ).resolve() if len( sys.argv ) > 1 \
    else Path( __file__ ).resolve().parent.parent

PAGINA = "privacidad.html"

CONSTANTE = "supabase/functions/_shared/consentimiento.ts"

# El bloque que es la fuente de verdad del texto legal. El `id` lo usan este
# chequeo y `js/terminos.js`: si alguien lo cambia, los dos se enteran acá.
# ⚠️ ACEPTA EL `id` EN CUALQUIER POSICIÓN, y no es prolijidad: la primera
# versión exigía `<article id="texto-legal">` exacto y se rompió el mismo día,
# al agregarle una clase al artículo — `<article class="…" id="…">` dejó de
# coincidir y el chequeo gritó «no tiene su artículo» cuando sí lo tenía. Falló
# CERRADO, que es la dirección correcta, pero por el motivo equivocado: un
# chequeo que miente sobre la causa manda a buscar el problema a otro lado.
ARTICULO = re.compile(
    r'<article\b[^>]*\bid\s*=\s*"texto-legal"[^>]*>(.*?)</article>',
    re.S
)

# La línea de la constante. Se captura la versión entera para poder mostrarla.
VERSION_ESCRITA = re.compile(
    r"export const VERSION_DE_LOS_TERMINOS\s*=\s*'([^']+)'"
)

# Un comentario HTML entero. Se quitan ANTES de hashear: un comentario es una
# nota para quien programa, no texto que nadie acepta.
COMENTARIO = re.compile( r"<!--.*?-->", re.S )

# 🔴 EL RELLENO SIN COMPLETAR, Y POR QUÉ SE MIRA DESDE ACÁ. En la rama del
# rediseño esto lo caza `tools/verificar-rellenos.py`, que no existe en esta
# rama — es una herramienta de aquel frente. Sin este chequeo, el aviso se
# publicaría con «pendiente» donde va la fecha y nada lo frenaría.
#
# ⚠️ No reemplaza a aquel verificador ni pretende hacerlo: mira UNA página, la
# del aviso, que es la única que este archivo tiene a cargo.
RELLENO = re.compile( r'class\s*=\s*"[^"]*\bfalta-dato\b[^"]*"' )

# Cuántos caracteres del hash entran en la versión. Ocho alcanzan: la chance de
# que dos textos distintos caigan en el mismo prefijo es de uno en cuatro mil
# millones, y esto no defiende contra nadie que busque una colisión a propósito
# — defiende contra un olvido.
LARGO_DEL_HASH = 8


def numero_de_linea( texto, posicion ):
    """En qué línea cae una posición del archivo."""

    return texto.count( "\n", 0, posicion ) + 1


def texto_normalizado( html ):
    """El texto legal, sin comentarios y con los espacios colapsados.

    🔴 LOS TRES PASOS SON LA DECISIÓN, Y EL TERCERO SE AGREGÓ PORQUE LA PRUEBA
    DE REFUTACIÓN TUMBÓ LA PRIMERA VERSIÓN (31-dic-2026). Con sólo los dos
    primeros, partir `<h2>Título</h2>` en tres renglones sangrados daba
    `<h2> Título </h2>`: espacios distintos adentro de las etiquetas, hash
    distinto, y **el chequeo pedía una re-aceptación masiva por un reformateo**.
    Se cazó porque la prueba se escribió para REFUTAR —«¿qué resultado tumbaría
    esto?»— y no para confirmar.

    El tercero deja los espacios pegados a `<` y a `>` fuera del hash, que es
    justo donde vive la sangría.

    ⚠️ LO QUE ESTO CUESTA, para que nadie lo descubra después: `a <b>c</b>` y
    `a<b>c</b>` pasan a tener el mismo hash, aunque renderizados digan «a c» y
    «ac». Es una colisión posible y se acepta: este chequeo no defiende contra
    nadie que busque una colisión a propósito, defiende contra un olvido.
    """

    sin_comentarios = COMENTARIO.sub( " ", html )

    colapsado = re.sub( r"\s+", " ", sin_comentarios )

    sin_sangria = re.sub( r"\s*<", "<", colapsado )
    sin_sangria = re.sub( r">\s*", ">", sin_sangria )

    return sin_sangria.strip()


def main():

    print( f"Verificando la versión de los términos en: { RAIZ }\n" )

    pagina = RAIZ / PAGINA
    constante = RAIZ / CONSTANTE

    # ⚠️ LA AUSENCIA DE UN ARCHIVO ES UN FALLO, no un «no hay nada que
    # verificar». Si el chequeo se salteara solo cuando no encuentra la página,
    # bastaría con renombrarla para que dejara de mirar.
    if not pagina.exists():
        print( f"🔴 No existe { PAGINA } en { RAIZ }" )
        sys.exit( 1 )

    # El `dist/` de la publicación no lleva las Edge Functions, así que la
    # constante no está ahí. Se busca contra el repo, que es donde vive.
    if not constante.exists():
        constante = Path( __file__ ).resolve().parent.parent / CONSTANTE

    if not constante.exists():
        print( f"🔴 No se encontró { CONSTANTE }" )
        sys.exit( 1 )

    html = pagina.read_text( encoding = "utf-8" )

    adentro = ARTICULO.search( html )

    if not adentro:
        print(
            f"🔴 { PAGINA } no tiene su <article id=\"texto-legal\">.\n"
            "    Sin ese bloque la ventana del primer ingreso se queda sin\n"
            "    texto y nadie puede aceptar: el muro falla CERRADO."
        )
        sys.exit( 1 )

    # 🔴 VA ANTES DE COMPARAR HASHES, y el orden importa: con un relleno adentro,
    # el hash sería el de un texto que todavía no está terminado. Versionar eso
    # dejaría asentado que alguien aceptó un aviso con la palabra «pendiente»
    # donde va la fecha.
    relleno = RELLENO.search( adentro.group( 1 ) )

    if relleno:
        print(
            "🔴 EL AVISO TIENE UN HUECO SIN COMPLETAR.\n\n"
            f"    línea { numero_de_linea( html, adentro.start() + relleno.start() ) }"
            " de " + PAGINA + " lleva un `falta-dato`.\n\n"
            "    No se publica así: lo que falta es la fecha, y la define Juan\n"
            "    con Cecilia. Construir y probar no la necesitan; publicar sí."
        )
        sys.exit( 1 )

    hash_real = hashlib.sha256(
        texto_normalizado( adentro.group( 1 ) ).encode( "utf-8" )
    ).hexdigest()[ : LARGO_DEL_HASH ]

    escrita = VERSION_ESCRITA.search(
        constante.read_text( encoding = "utf-8" )
    )

    if not escrita:
        print( f"🔴 No se encontró VERSION_DE_LOS_TERMINOS en { CONSTANTE }" )
        sys.exit( 1 )

    version = escrita.group( 1 )

    # La versión es `AAAA-MM-DD-hhhhhhhh`: la fecha es para que una fila de la
    # tabla se pueda leer, el hash es para que se pueda verificar.
    hash_escrito = version.rsplit( "-", 1 )[ -1 ]

    if hash_escrito == hash_real:
        print( f"✅ Al día: { version }" )
        print( "   El texto publicado es el mismo que el portero asienta." )
        return

    fecha = version.rsplit( "-", 1 )[ 0 ]

    print( "🔴 EL TEXTO CAMBIÓ Y LA VERSIÓN NO.\n" )
    print( f"    versión escrita : { version }" )
    print( f"    hash del texto  : { hash_real }\n" )
    print(
        "    Mientras no coincidan, quien ya aceptó NO va a volver a pasar por\n"
        "    la ventana: va a quedar consentido un texto que ya no es el que\n"
        "    se publica.\n"
    )
    print( f"    Poné la fecha de HOY y este hash en { CONSTANTE }:\n" )
    print( f"        export const VERSION_DE_LOS_TERMINOS = '{ fecha }-{ hash_real }'\n" )
    print(
        "    ⚠️ Y acordate de qué dispara eso, que es el punto: la próxima vez\n"
        "    que cada persona entre, le va a salir la ventana como si fuera la\n"
        "    primera. Es lo correcto cuando el texto cambió de verdad. Si sólo\n"
        "    moviste una sangría, este chequeo no debería haber saltado —\n"
        "    revisá qué más tocaste."
    )

    sys.exit( 1 )


if __name__ == "__main__":
    main()
