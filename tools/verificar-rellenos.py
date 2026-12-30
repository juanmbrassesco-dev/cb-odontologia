#!/usr/bin/env python3
"""Revisa que no quede texto de relleno en lo que se publica.

POR QUÉ EXISTE. Durante el rediseño de la landing (fase ⑬) hay secciones que
se maquetan ANTES de tener su contenido real: los horarios, los datos que
tiene que confirmar Cecilia, los pasos de la primera consulta. Juan decidió el
29-dic-2026 llenarlas con texto de relleno para poder ver la forma, y dejar
anotado al lado qué dato va en cada hueco.

🔴 EL PROBLEMA QUE ESTE ARCHIVO EVITA, y no es estético: un «lorem ipsum» en
un sitio de salud es texto sin sentido donde el paciente espera un horario o
una credencial. El modo en que eso llega a producción es siempre el mismo —
nadie se acuerda—, y un comentario adentro del HTML sólo lo ve quien abre ESE
archivo. El día de publicar nadie los abre todos.

Es el mismo razonamiento por el que existe verificar-enlaces.py: una falla que
no grita necesita alguien que la busque.

CÓMO SE MARCA UN HUECO, y son DOS marcas que van juntas:

    <!-- FALTA: los horarios reales por día — lo contesta Cecilia -->
    <p class="falta-dato">Lorem ipsum dolor sit amet…</p>

  · El COMENTARIO dice qué dato va y quién lo contesta. Es para la persona.
  · La CLASE marca el texto de relleno. Es para este chequeo, y además permite
    pintarlo distinto mientras se trabaja.

QUÉ REVISA:

  1. Que ninguna página publicada tenga un `falta-dato`. Si hay uno, falla.
  2. Que cada `falta-dato` tenga su comentario `FALTA:` cerca. Un relleno SIN
     anotar es peor que uno anotado: nadie sabe qué iba ahí.
  3. Que no haya quedado un «lorem ipsum» suelto sin ninguna de las dos marcas.

CÓMO SE USA, desde la raíz del repo:

    python3 tools/verificar-rellenos.py              # sobre el repo
    python3 tools/verificar-rellenos.py dist         # sobre lo que se publica

🔴 SE CORRE SOBRE `dist/`, NO SOBRE EL REPO, antes de publicar. El chequeo de
enlaces dio verde durante meses por correr sobre el repo mientras lo publicado
estaba roto: el mismo error no se repite acá.

Sale con código 1 si queda algún relleno, para que pueda colgarse de un hook o
de la acción que publica.
"""

from pathlib import Path
import re
import sys


# La raíz es el repo, o la carpeta que se le pase. Misma regla que
# verificar-enlaces.py, y por el mismo motivo.
RAIZ = Path( sys.argv[ 1 ] ).resolve() if len( sys.argv ) > 1 \
    else Path( __file__ ).resolve().parent.parent

# Las páginas que se publican. Los tableros, las pruebas y `revisiones/`
# quedan afuera a propósito: son andamiaje y ahí el relleno es legítimo.
PAGINAS = [
    "index.html",
    "reservar.html",
    "mis-turnos.html",
    "panel.html",
]

# El comentario que anota el hueco.
COMENTARIO = re.compile( r"<!--\s*FALTA:\s*(.+?)\s*-->", re.S )

# La clase que marca el texto de relleno.
CLASE = re.compile( r'class\s*=\s*"[^"]*\bfalta-dato\b[^"]*"' )

# Un comentario HTML entero. Sirve para TAPARLOS al buscar la clase: ver el
# porqué largo abajo, en `revisar_la_pagina`.
SOLO_COMENTARIO = re.compile( r"<!--.*?-->", re.S )

# El relleno clásico, por si alguien lo pega sin poner ninguna marca.
LOREM = re.compile( r"lorem\s+ipsum", re.I )

# A cuántas líneas de distancia se acepta que esté el comentario de su relleno.
# Tres: el comentario va justo arriba, y a veces hay una línea en blanco.
#
# 🔴 UN COMENTARIO ANOTA UN SOLO RELLENO, y por eso al usarlo se CONSUME
# (`.pop`). Escrito así porque la primera versión fallaba exactamente acá: dos
# rellenos seguidos, con UN comentario arriba del primero, daban los dos por
# anotados — el segundo heredaba la anotación del primero y el chequeo decía
# que estaba todo declarado. Se cazó probando el rojo en vez de confiar en el
# verde.
CERCA = 3


def numero_de_linea( texto, posicion ):
    """En qué línea cae una posición del archivo."""

    return texto.count( "\n", 0, posicion ) + 1


def revisar_la_pagina( pagina ):
    """Devuelve la lista de problemas de una página."""

    ruta = RAIZ / pagina

    if not ruta.exists():
        return [ f"la página no existe en { RAIZ }" ]

    texto = ruta.read_text( encoding = "utf-8" )
    problemas = []

    # Dónde quedó anotado cada hueco.
    lineas_anotadas = {}

    for encontrado in COMENTARIO.finditer( texto ):

        linea = numero_de_linea( texto, encontrado.start() )
        lineas_anotadas[ linea ] = encontrado.group( 1 )

    # 1 y 2. Cada relleno marcado con la clase.
    # 🔴 LA CLASE SE BUSCA SOBRE EL MARKUP, NO SOBRE LOS COMENTARIOS —
    # 30-12-2026. Se cazó al estrenar el verificador sobre la página
    # nueva: su comentario de cabecera EXPLICA el mecanismo y escribe
    # `class="falta-dato"` como ejemplo, y el chequeo lo contó como un
    # relleno sin anotar. Un falso positivo en un chequeo que corta el
    # build es peor que no tenerlo: enseña a ignorarlo.
    #
    # ⚠️ Los comentarios NO se pueden borrar antes de todo el análisis:
    # las anotaciones `FALTA:` viven justamente ahí, y se leen arriba
    # contra el texto completo para que los números de línea sean los
    # del archivo de verdad. Por eso se tapan acá y sólo acá, dejando
    # un relleno del mismo largo para no correr ni una línea.
    sin_comentarios = SOLO_COMENTARIO.sub(
        lambda m: re.sub( r"[^\n]", " ", m.group( 0 ) ),
        texto
    )

    for encontrado in CLASE.finditer( sin_comentarios ):

        linea = numero_de_linea( texto, encontrado.start() )

        anotacion = None

        for candidata in range( linea - CERCA, linea + 1 ):

            if candidata in lineas_anotadas:
                anotacion = lineas_anotadas.pop( candidata )
                break

        if anotacion:
            problemas.append( f"línea { linea }: FALTA { anotacion }" )
        else:
            problemas.append(
                f"línea { linea }: relleno SIN ANOTAR — "
                f"nadie sabe qué dato va acá"
            )

    # 3. Relleno suelto, sin ninguna de las dos marcas.
    for encontrado in LOREM.finditer( texto ):

        linea = numero_de_linea( texto, encontrado.start() )

        ya_contado = any(
            f"línea { linea }:" in problema
            for problema in problemas
        )

        if not ya_contado:
            problemas.append(
                f"línea { linea }: «lorem ipsum» suelto, sin marca ni anotación"
            )

    return problemas


def main():

    print( f"Revisando rellenos en: { RAIZ }\n" )

    hubo_rellenos = False

    for pagina in PAGINAS:

        problemas = revisar_la_pagina( pagina )

        if problemas:
            hubo_rellenos = True
            print( f"✗ { pagina } — { len( problemas ) } hueco(s):" )
            for problema in problemas:
                print( f"    { problema }" )
            print()
        else:
            print( f"✓ { pagina }" )

    if hubo_rellenos:
        print(
            "\n🔴 Queda contenido de relleno. NO se publica así: "
            "cada hueco de arriba espera un dato real."
        )
        sys.exit( 1 )

    print( "\n✅ Sin rellenos. Lo que se publica es contenido real." )


if __name__ == "__main__":
    main()
