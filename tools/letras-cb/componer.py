"""Las tres piezas, con la letra emparejada (+170 / −170) y el centrado óptico puesto."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import piezas as P
from fontTools.pens.boundsPen import BoundsPen

# el desvío óptico medido: el promedio entre centro de caja y centro de tinta
DX_SUBMARCA = 0.00   # decisión de Juan: la caja, cerrada
DY_SUBMARCA = 0.28


def alto_de(f, letra, alto_may):
    gs = f.getGlyphSet()
    bp = BoundsPen(gs)
    gs[f.getBestCmap()[ord(letra)]].draw(bp)
    return (bp.bounds[3] - bp.bounds[1]) / f["head"].unitsPerEm * (alto_may / P.REF)


def submarca(color="#E4D6BC", fondo="#33322F", alto_may=18.65):
    """El CB dentro del disco. Las dos iniciales salen en UN SOLO camino y sin
    `transform`: así la herramienta que arma la versión blanca las puede calar."""
    alto_B = alto_de(P.FB, "B", alto_may)
    yb = 48 + alto_B / 2 - DY_SUBMARCA

    # primera pasada: para saber cuánto hay que correr el par
    _, ic, rc = P.texto(P.FC, "C", alto_may, 0, yb, P.REF)
    _, ib, rb = P.texto(P.FB, "B", alto_may, rc + alto_may * 0.1229, yb, P.REF)
    corr = 48 - (ic + (rb - ic) / 2) - DX_SUBMARCA

    # segunda pasada: ya con el corrimiento adentro de las coordenadas
    dc, ic, rc = P.texto(P.FC, "C", alto_may, corr, yb, P.REF)
    db, _, _ = P.texto(P.FB, "B", alto_may, rc + alto_may * 0.1229, yb, P.REF)

    return (f'<svg viewBox="0 0 96 96" xmlns="http://www.w3.org/2000/svg" role="img" '
            f'aria-label="CB"><circle cx="48" cy="48" r="48" fill="{fondo}"/>'
            f'<path d="{dc} {db}" fill="{color}"/></svg>')



# ──────────────────────────────────────────────────────────────────────────
# EL ÍCONO — nivel 4 del sistema, y NO es la submarca achicada.
#
# 🔴 POR QUÉ EXISTE, que es lo que no estaba escrito en ningún lado.
#
# Las cuatro piezas de CB —wordmark, apilado, emblema, submarca— están
# construidas con TRAZO FINO. Medido en píxeles cuando el dibujo se sirve a
# 16, que es como lo pinta el navegador en la pestaña:
#
#     aro dorado    0,17 px        barra dorada   0,15 px
#     media luna    0,06 px        letras C y B   se empastan
#
# Un trazo por debajo de 1 px no se dibuja: se reparte en grises. **Ninguna
# de las cuatro sobrevive**, y por eso no había recorte, agrandado ni
# engrosado que lo salvara: el problema no era el archivo, era que el sistema
# entero está hecho de filetes.
#
# La práctica llama a esto `responsive logo system` (sistema de logo
# responsivo): una escalera de niveles donde el más chico NO es el logo
# achicado, sino una pieza diseñada aparte. Sus cuatro reglas son quitar los
# `hairlines` (filetes), abrir los `counters` (contraformas), simplificar las
# curvas y **preferir masa antes que contorno**. La última es la que se aplica
# acá.
#
# QUÉ SE CONSERVA, para que siga siendo CB y no un dibujo cualquiera:
#   · las dos puntas y el ángulo de apertura de la media luna del emblema
#     —su flecha mide 0,819 de la semicuerda, y acá vale lo mismo—;
#   · que las puntas SE AFINEN SOLAS, con el mismo truco que el logo ya usa:
#     dos arcos con las mismas puntas y distinta hondura, donde la diferencia
#     entre los dos ES el grosor y en las puntas vale cero;
#   · el dorado del emblema.
#
# LO ÚNICO QUE CAMBIA ES CUÁNTO. El grosor pasa de 0,69 a 10 unidades, que a
# 16 px son 1,67 — por encima del píxel, que es el umbral que decide.
#
# ⚠️ ESTO ROMPE A PROPÓSITO el «no le agregues contornos» del manual, y está
# previsto: el favicon es, según la práctica, el lugar donde una marca de
# línea fina rompe su propia regla de línea fina. Si no se rompe ahí, no se
# ve nada.

PROPORCION_DE_LA_LUNA = 17.14 / 20.93   # flecha ÷ semicuerda, medida en el emblema


def radio_de( semicuerda, flecha ):
    """El radio del arco que baja esa flecha por debajo de su cuerda."""
    return ( semicuerda * semicuerda + flecha * flecha ) / ( 2 * flecha )


def icono( color = "#B08D57", fondo = "#FAF7F2", semicuerda = 36.0, grosor = 10.0 ):
    """El arco, con masa, centrado en un disco que llena el cuadrado.

    El lienzo es de 96 como el de la submarca, así que los dos números se
    comparan directo: 10 de grosor acá contra 0,69 de la luna del emblema.
    """
    flecha = semicuerda * PROPORCION_DE_LA_LUNA

    r_exterior = radio_de( semicuerda, flecha )
    r_interior = radio_de( semicuerda, flecha - grosor )

    # La forma se centra en vertical: ocupa `flecha` de alto y el lienzo 96.
    y        = 48 - flecha / 2
    x_puntas = ( 48 - semicuerda, 48 + semicuerda )

    camino = (
        "M {:.2f} {:.2f} "
        "A {:.2f} {:.2f} 0 0 0 {:.2f} {:.2f} "
        "A {:.2f} {:.2f} 0 0 1 {:.2f} {:.2f} Z"
    ).format(
        x_puntas[ 0 ], y,
        r_exterior, r_exterior, x_puntas[ 1 ], y,
        r_interior, r_interior, x_puntas[ 0 ], y,
    )

    return (
        '<svg viewBox="0 0 96 96" xmlns="http://www.w3.org/2000/svg" role="img" '
        'aria-label="CB Odontología y Estética">'
        '<circle cx="48" cy="48" r="48" fill="{}"/>'
        '<path d="{}" fill="{}"/>'
        '</svg>'
    ).format( fondo, camino, color )


if __name__ == "__main__":
    AQUI = os.path.dirname(os.path.abspath(__file__))
    SALIDA = f"{AQUI}/salida"
    os.makedirs(SALIDA, exist_ok=True)

    # Las tres piezas, en color. Las versiones blancas NO salen de acá:
    # las arma `tools/print-pack/version_blanca.py`, que además cala la submarca.
    wordmark, ancho = P.wordmark()

    open(f"{SALIDA}/cb-wordmark.svg", "w").write(wordmark)
    open(f"{SALIDA}/cb-emblema.svg", "w").write(P.emblema())
    open(f"{SALIDA}/cb-submarca.svg", "w").write(submarca())
    open(f"{SALIDA}/cb-icono.svg", "w").write(icono())

    print(f"cuatro piezas escritas en salida/ · el wordmark mide {ancho:.1f} de ancho")
