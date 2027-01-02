#!/usr/bin/env python3
"""Sirve el sitio en localhost para probarlo con el login de Google puesto.

POR QUÉ NO ALCANZA `python3 -m http.server`, que es lo que usábamos:

    Google pide que, al probar con HTTP en localhost, la página mande el
    encabezado `Referrer-Policy: no-referrer-when-downgrade`. Sin él, el
    navegador no le cuenta a Google desde qué origen viene el pedido, y
    Google rechaza el login sin decir por qué. El servidor pelado de Python
    no manda ese encabezado y no tiene forma de configurarlo.

    Esto es lo mismo de siempre más UNA línea: el encabezado.

CÓMO SE USA, siempre desde la raíz del repo:

    python3 tools/servidor-de-pruebas.py

    Y después se abre http://localhost:8000/reservar

EL PUERTO ES EL 8000 Y NO SE CAMBIA A LA LIGERA: es el que está registrado en
la consola de Google como origen autorizado de JavaScript. Con otro número el
login rebota con `origin_mismatch`.
"""

import http.server
import os
import socketserver


PUERTO = 8000


class Servidor( http.server.SimpleHTTPRequestHandler ):
    """El servidor de archivos de siempre, con dos encabezados, una regla de
    direcciones y un portero para los archivos ocultos."""

    def send_head( self ):
        """Corta el pedido ANTES de abrir nada si apunta a un archivo oculto.

        🔴 POR QUÉ EXISTE, Y NO ES PROLIJIDAD: este servidor sirve la RAÍZ del
        repo, y ahí vive el `.env` con la llave maestra. Así quedó expuesta el
        31-dic-2026, y por eso la llave se rotó.

        🔑 EL CHEQUEO VA ACÁ Y NO EN OTRO LADO: `send_head` es el único punto
        por el que pasan GET y HEAD por igual. Puesto en uno solo de los dos,
        el otro queda abierto — y un HEAD alcanza para confirmar que el
        archivo existe.

        ⚠️ SE MIRA LA RUTA YA RESUELTA, no la de la URL: así un pedido escrito
        `/%2eenv` —que es `/.env` disfrazado— llega acá ya decodificado y no se
        escapa por la puerta de atrás.
        """
        ruta = self.translate_path( self.path )
        relativa = os.path.relpath( ruta, os.getcwd() )

        # 🔴 LA RAÍZ DEL SITIO SALE POR ARRIBA, Y ES EL ARREGLO DEL 2-ene-2027.
        #
        # `localhost:8000/` daba 404 SIEMPRE y había que escribir `/index` a
        # mano. La causa: para la raíz, `os.path.relpath` devuelve exactamente
        # `"."` —la carpeta servida comparada contra sí misma—, y un punto es
        # justo con lo que empieza un archivo oculto. El portero leía la
        # portada del sitio como si fuera el `.env`.
        #
        # ⚠️ POR QUÉ IMPORTA MÁS DE LO QUE PARECE: es lo que este mismo archivo
        # dice que no puede pasar —«un local que se comporta distinto no avisa
        # que miente»—. En producción la raíz abre la landing.
        #
        # 🔒 POR QUÉ SE ESCRIBIÓ ASÍ Y NO ADENTRO DEL `for`: la comparación es
        # contra la ruta ENTERA y contra un punto solo. No afloja el bucle ni
        # una coma, así que `..` sigue cayendo donde caía —no es igual a `.`, y
        # empieza con punto— y ningún archivo oculto gana un camino nuevo. Una
        # excepción adentro del `for` habría perdonado UNA PARTE cualquiera que
        # fuera un punto, que es otra cosa y más ancha.
        if relativa == '.':
            return super().send_head()

        partes = relativa.split( os.sep )

        for parte in partes:

            # El `..` de una ruta que se fue de la carpeta también empieza con
            # punto, así que este mismo `for` lo ataja de paso.
            if parte.startswith( '.' ):
                self.send_error( 404, 'No existe' )
                return None

        return super().send_head()

    def translate_path( self, path ):
        """Resuelve `/reservar` al archivo `reservar.html`, como el sitio.

        🔴 POR QUÉ EXISTE ESTO, Y NO ES UN CAPRICHO DEL LOCAL: Cloudflare
        publica las páginas SIN la extensión —`/mis-turnos.html` contesta un
        307 y redirige a `/mis-turnos`—, así que los enlaces del sitio ya no
        dicen `.html`. El servidor de Python sirve archivos tal cual: sin esta
        regla, los mismos enlaces que andan publicados darían 404 acá.

        ⚠️ EL PELIGRO QUE EVITA ES EL DE SIEMPRE: que lo que se prueba en la
        máquina no sea lo que se publica. Un local que se comporta distinto no
        avisa que miente — deja pasar lo roto y rompe lo sano.
        """
        ruta = super().translate_path( path )

        if not os.path.exists( ruta ) and os.path.exists( ruta + '.html' ):
            return ruta + '.html'

        return ruta

    def end_headers( self ):

        # ① EL QUE PIDE GOOGLE PARA EL LOGIN. El porqué, arriba del archivo.
        self.send_header(
            'Referrer-Policy',
            'no-referrer-when-downgrade'
        )

        # ② PROHIBIDO GUARDAR NADA EN EL CACHÉ — puesto el 30-sep-2026, después
        #    de perder un rato buscando un bug que no existía.
        #
        #    El servidor pelado manda `Last-Modified` y NINGUNA instrucción de
        #    caché. Ante esa falta el navegador NO pregunta: aplica su propia
        #    regla y se guarda el archivo un rato. Así, un `js/` recién escrito
        #    puede no llegar nunca a la pantalla, y lo que se prueba es la
        #    versión anterior.
        #
        #    🔴 ES EL PEOR MODO DE FALLA QUE HAY: no da error, no avisa, y todo
        #    lo que se mide queda mal medido. El síntoma es «lo arreglé y sigue
        #    igual», que manda a buscar el problema al único lado donde no está.
        #
        #    Las tres líneas son la instrucción completa: `no-store` para los
        #    navegadores de hoy, y las otras dos para los intermediarios viejos
        #    que sólo entienden HTTP/1.0.
        self.send_header( 'Cache-Control', 'no-store, no-cache, must-revalidate' )
        self.send_header( 'Pragma', 'no-cache' )
        self.send_header( 'Expires', '0' )

        super().end_headers()


def main():
    # `allow_reuse_address` evita el "Address already in use" de los 30
    # segundos siguientes a cortar el servidor: sin esto hay que esperar.
    socketserver.TCPServer.allow_reuse_address = True

    # 🔴 LA DIRECCIÓN ES `127.0.0.1` Y NO SE VUELVE A DEJAR VACÍA. Con `''` el
    # servidor escucha en TODA LA RED LOCAL, no en esta máquina: cualquiera
    # conectado al mismo wifi alcanza la carpeta que se está sirviendo, que es
    # la raíz del repo. Con `127.0.0.1` sólo contesta a esta máquina.
    #
    # ⚠️ EL COSTO, DICHO: así el sitio ya no se abre desde otro dispositivo de
    # la misma red, como un teléfono. Para eso está el ancho del navegador de
    # escritorio; si algún día hace falta el teléfono de verdad, se levanta a
    # mano y se saca el `.env` de la carpeta primero.
    with socketserver.TCPServer( ( '127.0.0.1', PUERTO ), Servidor ) as servidor:
        print( f'Sirviendo en http://localhost:{ PUERTO }/' )
        print( 'Para cortarlo: Control-C' )

        try:
            servidor.serve_forever()

        except KeyboardInterrupt:
            print( '\nCortado.' )


if __name__ == '__main__':
    main()
