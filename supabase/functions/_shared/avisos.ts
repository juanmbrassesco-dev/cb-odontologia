// Portero de CB Odontología — los avisos por correo de un turno
//
// DOS MOTIVOS, EL MISMO CAMINO: se reservó un turno, o se canceló. Cambian los
// textos y el asunto; NO cambia nada más — el remitente, la lectura del
// entorno, el formato de la fecha, la deduplicación consultorio/profesional y
// la redirección a la casilla de prueba son los mismos para los dos.
//
// 🔴 POR QUÉ UN SOLO ARCHIVO CON UN `motivo` Y NO DOS ARCHIVOS CALCADOS: es el
// mismo motivo por el que la consulta de la pareja se mudó a `parejas.ts` el
// 25-ago-2026. Todo lo de arriba tiene que valer para los dos avisos o no vale
// para ninguno; con dos copias, el día que se borre `CORREO_DE_PRUEBA` habría
// que acordarse de tocar las dos, y olvidarse de una NO FALLA CON ERROR: manda
// correos de verdad a pacientes de verdad desde el archivo que quedó viejo.
//
// UN SOLO DISPARO, TRES DESTINATARIOS: el paciente (confirmación), el
// consultorio y el profesional (aviso operativo). Van en un ÚNICO pedido al
// proveedor —un "lote"— y aun así cada uno recibe su propio texto: el paciente
// lee "tu turno quedó reservado", los otros dos leen "entró un turno".
//
// 🔴 ESTE MÓDULO NO PUEDE HACER FALLAR NI UNA RESERVA NI UNA CANCELACIÓN. Si el
// proveedor está caído, si la clave venció o si falta un dato, devuelve `false`
// y se acabó. El turno ya está anotado —o ya está apagado— y un correo caído no
// lo puede deshacer. Por eso NINGUNA función de acá lanza un error: todas
// devuelven algo.
//
// ⚠ LAS OBSERVACIONES DEL PACIENTE NO VIAJAN EN NINGÚN CORREO, y no es un
// olvido. Pueden traer datos de salud, y un correo se copia solo: queda en el
// servidor del proveedor, en el de Gmail, en tres casillas y en los teléfonos
// de esas tres personas. El aviso dice QUE HAY una observación; el texto se lee
// donde vive, que es la base. El término es MINIMIZACIÓN DE DATOS (data
// minimization): no mover un dato sensible más lejos de lo que el trabajo pide.
//
// ⚠ Y EL TELÉFONO DEL PACIENTE TAMPOCO VIAJA, por la misma razón y por una más.
// La misma: un correo se copia solo, y un número de teléfono repartido en seis
// casillas es un dato de contacto suelto que nadie puede recoger después. La
// otra, que es la que lo decidió: el teléfono existe para que Cecilia pueda
// LLAMAR y reacomodar un turno, y para eso lo lee en el panel, que es donde
// vive. Un aviso no necesita el número para avisar.
//
// 🔑 HOY ESTO ES CIERTO Y NO HAY NADA QUE LO SOSTENGA: ninguna línea de este
// archivo nombra `telefono`, y es a propósito. Si alguna vez parece que un
// aviso «quedaría más completo» con el número adentro, la respuesta ya está
// tomada —Juan, 31-dic-2026, al hacerlo obligatorio— y está escrita también en
// el comentario de la columna, en la base.

import { ZONA } from './disponibilidad.ts'

// La dirección del proveedor para mandar VARIOS mensajes en un solo pedido.
// Existe también `/emails` para uno solo; se usa la de lote porque el § 6 del
// documento pide un disparo, no tres.
const RESEND_LOTE = 'https://api.resend.com/emails/batch'

// Mientras el dominio no esté verificado, el proveedor sólo deja mandar DESDE
// esta dirección suya. El nombre de adelante sí es libre, y es lo único que ve
// el que recibe.
const REMITENTE_DE_PRUEBA = 'CB Odontología y Estética <onboarding@resend.dev>'

const FIRMA = 'CB Odontología y Estética — Santa Fe'

// Dónde queda el consultorio. Va clavada y no en el entorno a propósito: es el
// mismo dato que el sitio publica en su sección de contacto, no una
// configuración — y un secreto que falta hace desaparecer el renglón sin fallar
// con error, que es la trampa que este archivo ya tiene documentada dos veces.
// ⚠ SIN LA CIUDAD: la firma, que va justo arriba en el mismo pie, ya dice
// «— Santa Fe». Repetirla deja dos renglones seguidos terminando igual.
const DIRECCION = '25 de Mayo 3725'


// El pie del correo del PACIENTE: dónde queda el consultorio.
//
// 🔴 ACÁ VIVEN TODOS LOS DATOS DE CONTACTO, y es la mitad de una decisión: la
// otra mitad es que el cuerpo dejó de enumerarlos (ver `cierreDelCorreo`).
// Mientras estuvieron en los dos lados, el correo daba el mismo número dos
// veces en la misma pantalla.
//
// 🔴 NO VA EN EL AVISO OPERATIVO, por el mismo motivo por el que ahí tampoco va
// el cierre: ese correo lo recibe quien trabaja acá. Decirle a Cecilia dónde
// queda su consultorio es ruido.
function pieDeContactoDelPaciente(): string[] {

  const renglones = [ DIRECCION ]

  const correo = delEntorno( 'CORREO_DEL_CONSULTORIO' )

  if ( correo ) {
    renglones.push( correo )
  }

  const whatsapp = delEntorno( 'WHATSAPP_DEL_CONSULTORIO' )

  if ( whatsapp ) {
    renglones.push( `WhatsApp ${ whatsapp }` )
  }

  return renglones
}

// Por qué salió este correo. Es un texto de dos valores y no un `true`/`false`
// a propósito: `enviarAvisos( datos, true )` no se entiende sin ir a leer la
// función, y `enviarAvisos( datos, 'cancelacion' )` se entiende solo. Misma
// forma que `EstadoDeLaPareja` en `parejas.ts`.
export type MotivoDelAviso =
  | 'reserva'
  | 'cancelacion'

// Un dato del entorno, o `null` si no está cargado.
//
// Es el mismo `textoLimpio` de `reservar`, pero sobre el entorno en vez de
// sobre el cuerpo de un pedido: un secreto cargado con un espacio en blanco
// adentro existe para `Deno.env.get` y no sirve para nada.
function delEntorno( nombre: string ): string | null {

  const valor = Deno.env.get( nombre )

  if ( !valor ) {
    return null
  }

  const limpio = valor.trim()

  if ( limpio.length === 0 ) {
    return null
  }

  return limpio
}

// El instante del turno, escrito como lo lee una persona:
// 'martes, 1 de septiembre de 2026, 09:00'.
//
// La zona sale de `disponibilidad.ts` y no se vuelve a escribir acá: el turno
// se guarda con desfase, pero el que lo lee está en Santa Fe y espera la hora
// de Santa Fe.
function cuandoEnPalabras( inicio: string ): string {

  return new Intl.DateTimeFormat(
    'es-AR',
    {
      timeZone: ZONA,
      dateStyle: 'full',
      timeStyle: 'short',
    },
  ).format( new Date( inicio ) )
}

// Lo mismo, corto, para que entre en el asunto: '1/9, 09:00'.
function cuandoCompacto( inicio: string ): string {

  return new Intl.DateTimeFormat(
    'es-AR',
    {
      timeZone: ZONA,
      day: 'numeric',
      month: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    },
  ).format( new Date( inicio ) )
}

// Sólo el día, sin la hora: '1/9'. Va únicamente en el asunto del aviso
// operativo, como referencia mínima para que Cecilia ubique el correo en la
// bandeja sin abrirlo.
//
// 🔴 POR QUÉ EL DÍA Y NADA MÁS. Hasta el 29-ago-2026 ese asunto decía
// '3/9, 09:00 a. m. — Pérez': fecha, hora y apellido del paciente juntos, en el
// lugar más expuesto del mensaje. Que la casilla sea del consultorio no cambia
// dónde se muestra ni por dónde viaja. Se sacó el apellido y la hora, y quedó
// el día, que es lo mínimo para ordenar la bandeja. (Decisión de Juan: el
// número de turno tampoco, aunque no identifique a nadie.)
function cuandoElDia( inicio: string ): string {

  return new Intl.DateTimeFormat(
    'es-AR',
    {
      timeZone: ZONA,
      day: 'numeric',
      month: 'numeric',
    },
  ).format( new Date( inicio ) )
}

// ── CÓMO SE DESCRIBE UN CORREO, UNA SOLA VEZ ────────────────────────────────
//
// 🔴 POR QUÉ UNA ESTRUCTURA Y NO TEXTO ARMADO. Hasta el 16-oct-2026 cada correo
// se armaba como una lista de renglones que terminaba en `.join( '\n' )`: el
// contenido y su FORMA salían pegados, así que el día que hubo que mandar los
// mismos avisos con diseño no había dónde entrar. Las dos salidas obvias eran
// malas: adivinar la estructura leyendo el texto —clasificar por la forma, o sea
// adivinar con cara de saber— o escribir una segunda versión en paralelo, que
// duplica el contenido y **olvidarse de tocar una de las dos NO FALLA CON
// ERROR**, que es el modo de falla contra el que está escrito este archivo.
//
// Así que cada correo se describe UNA vez y dos funciones lo convierten:
// `aTexto( … )` y `aHtml( … )`. Mismo criterio con el que la grilla de horarios
// se mudó a `_shared/grilla.ts`: el cálculo se comparte, la presentación no.
//
// UN BLOQUE ES UN PEDAZO DEL CORREO QUE SABE QUÉ CLASE DE PEDAZO ES. Eso es lo
// que permite que el que dibuja no tenga que deducirlo: una ficha se dibuja como
// tabla, un párrafo como párrafo, y una acción como botón.

export type RenglonDeFicha = {
  etiqueta: string
  valor: string
}

type Bloque =
  | {
      tipo: 'parrafo'
      // Puede traer saltos de línea adentro: el texto plano los respeta y el
      // HTML los cambia por un espacio, porque ahí envuelve el que lee.
      texto: string
    }
  | {
      tipo: 'ficha'
      renglones: RenglonDeFicha[]
    }
  | {
      tipo: 'accion'
      // Lo que se dice antes de la dirección, la dirección, y lo que se aclara
      // después. En texto van en tres renglones; en HTML, el del medio es un
      // botón.
      antes: string
      url: string
      despues: string
      // Lo que dice el botón. El texto plano NO lo usa —ahí la dirección se lee
      // entera— así que es el único campo de esta estructura que existe para una
      // sola de las dos salidas.
      rotulo: string
    }

type CuerpoDelCorreo = {
  // El operativo no saluda a nadie: lo recibe quien trabaja acá.
  saludo?: string
  titular: string
  bloques: Bloque[]
  pie: string
  // Dónde queda el consultorio, y va SÓLO en el correo del paciente: el correo
  // operativo lo lee quien trabaja ahí.
  //
  // 🔑 POR QUÉ SE AGREGÓ (16-oct-2026, decisión de Juan): el correo del turno es
  // lo que la paciente abre el día que viene, y hasta hoy no decía adónde ir —
  // había que buscarlo en el sitio.
  pieDeContacto?: string[]
}


// El correo escrito como texto plano.
//
// 🔴 ESTA FUNCIÓN TIENE UN CONTRATO MEDIBLE: produce EXACTAMENTE lo que producía
// el armado viejo, carácter por carácter. Así se verificó el refactor del
// 16-oct-2026 —`tools/armar-prueba-correos.ts` escribió los nueve textos antes,
// y después el `diff` tenía que venir vacío— y así se verifica cualquier cambio
// de acá en adelante.
//
// 🔑 LA REGLA QUE SOSTIENE TODO EL FORMATO ES UNA SOLA: entre dos bloques va una
// línea vacía. No hay casos especiales, y por eso los nueve correos salen
// iguales a los de antes sin que ninguno traiga su propia excepción.
function aTexto( cuerpo: CuerpoDelCorreo ): string {

  const renglones: string[] = []

  if ( cuerpo.saludo ) {
    renglones.push( cuerpo.saludo, '' )
  }

  renglones.push( cuerpo.titular )

  for ( const bloque of cuerpo.bloques ) {

    renglones.push( '' )

    if ( bloque.tipo === 'parrafo' ) {
      renglones.push( bloque.texto )
    }

    if ( bloque.tipo === 'ficha' ) {
      for ( const renglon of bloque.renglones ) {
        renglones.push( `  ${ renglon.etiqueta }: ${ renglon.valor }` )
      }
    }

    if ( bloque.tipo === 'accion' ) {
      renglones.push(
        bloque.antes,
        `  ${ bloque.url }`,
        bloque.despues,
      )
    }
  }

  renglones.push( '', cuerpo.pie )

  if ( cuerpo.pieDeContacto ) {
    renglones.push( '', ...cuerpo.pieDeContacto )
  }

  return renglones.join( '\n' )
}


// ── EL MISMO CORREO, CON LA MARCA PUESTA ────────────────────────────────────
//
// 🔴 UN CORREO NO ES UNA PÁGINA, y por eso casi nada del CSS del sitio sirve
// acá. Las tres reglas que lo gobiernan, y ninguna es opinión:
//
//   · El maquetado va con TABLAS y los estilos ADENTRO de cada etiqueta. No hay
//     hoja de estilos aparte ni `flex` ni `grid`: Outlook dibuja los correos con
//     el motor de Word, que no entiende nada de eso.
//   · LAS IMÁGENES VIENEN BLOQUEADAS por defecto en Gmail, así que el banner
//     tiene que leerse con el logo apagado. El color lo pinta la CELDA, nunca la
//     imagen, y el `alt` dice el nombre completo.
//     🔴 Y EL `alt` LLEVA SUS PROPIOS ESTILOS EN LA `<img>`, que es lo que casi
//     nadie hace: el texto alternativo HEREDA el color de la imagen, no el de la
//     celda, así que sin esto salía en el gris de la página sobre el banner
//     oscuro y no se leía. *Se vio en la primera captura, 16-oct-2026.*
//   · El fondo del banner es OSCURO a propósito. El modo oscuro de Gmail da
//     vuelta los fondos claros, y un banner blanco con el logo en grafito puede
//     terminar oscuro sobre oscuro; un fondo que ya es oscuro no se invierte.
//
// 🔴 LOS 52 px DE AIRE DEL BANNER SON EL ESPACIO DE RESERVA DEL LOGO, que
// `brand/COMO-USAR-EL-LOGO.md` declara regla que no se negocia: alrededor tiene
// que quedar libre **por lo menos la altura de la letra C**. Medido el
// 16-oct-2026 sobre el propio archivo —las iniciales ocupan 259 de sus 633 px de
// alto— y a los 240 px a los que se muestra, eso da 51,8. La primera versión
// tenía 30.
// ⚠ Y SE MIDE PORQUE EL ARCHIVO NO TRAE AIRE PROPIO: su tinta llega a los cuatro
// bordes del lienzo, así que todo el aire lo tiene que poner la celda. Los
// `-avatar` del pack sí lo traen adentro; éste no.
//
// ⚠ LAS TIPOGRAFÍAS DE LA MARCA NO VIAJAN. Un correo no puede cargar una fuente
// propia con ninguna garantía, así que acá va una pila del sistema. Es la única
// parte de la identidad que se resigna, y se resigna porque la alternativa
// —imágenes con el texto adentro— no se puede leer ni buscar ni agrandar.

const LOGO_DEL_CORREO =
  'https://cbodontologiayestetica.com.ar/brand/logo/png/cb-apilado-1200-blanco.png'

// Los colores salen de `css/tokens.css` y se repiten acá porque un correo no
// puede leer ese archivo. Si allá cambian, acá se cambian a mano: no hay nada
// que avise.
const MARFIL = '#FAF7F2'
const BLANCO = '#FFFFFF'
const GRAFITO = '#33322F'
const DORADO = '#B08D57'
const DORADO_TEXTO = '#896D41'

// 🔴 EL GRIS DEL TEXTO SECUNDARIO SALE DE LA PALETA Y NO SE ELIGE A OJO. La
// primera versión de este archivo usaba un `#5A5853` inventado: medía 7,11 sobre
// blanco, o sea que PASABA el piso de 4,5 — y aun así estaba mal, porque el
// proyecto ya había rechazado un gris de 6,97 por costar de leer, con una
// persona leyéndolo y no un medidor. El de la paleta mide 9,6.
const TEXTO_SEGUNDO = '#464541'

// Las DOS pilas de la marca, copiadas de `css/styles.css` tal cual.
//
// ⚠ NINGUNA DE LAS DOS FUENTES PROPIAS VA A LLEGAR: un correo no puede cargar
// tipografías con ninguna garantía. Lo que llega es el RESPALDO —Georgia y
// Helvetica—, y por eso se copian las pilas enteras en vez de inventar una: los
// respaldos ya los eligió la marca. El titular cae en una serif y el texto en
// una de palo seco, que es la misma pareja que tiene el sitio.
const LETRA_TITULO = 'Marcellus, Georgia, serif'
// 🔴 LAS COMILLAS DE ADENTRO SON SIMPLES, Y NO ES COSMÉTICA. Esta pila se
// interpola dentro de un atributo `style="…"`, así que una comilla DOBLE en
// `"Helvetica Neue"` cierra el atributo ahí mismo: el resto del estilo se
// descarta y el elemento pierde color, peso y todo lo demás. Se vio en la
// captura del 16-oct-2026 —el botón salió azul y subrayado, o sea sin ningún
// estilo— y es el mismo agujero que `escaparHtml` tapa para los datos del
// paciente, metido a mano desde una constante nuestra.
const LETRA = "Jost, 'Helvetica Neue', Arial, sans-serif"

// El radio de los bordes, `--radio` en `css/tokens.css`.
const RADIO = '3px'


// 🔒 ESCAPAR NO ES PROLIJIDAD: ES LA DEFENSA, y el correo de texto no la
// necesitaba.
//
// Hay datos acá que los escribe el PACIENTE —su nombre y el motivo de consulta—
// y terminan dentro del correo que lee Cecilia. En texto plano un `<` es un `<`;
// adentro de HTML abre una etiqueta. Sin esta función, alguien que se anote como
// `<b>` deforma el correo, y con un poco más de trabajo puede meter un enlace
// que no pusimos nosotros en un mensaje que SÍ viene de nuestro dominio.
//
// El nombre del agujero es INYECCIÓN DE HTML (HTML injection); cuando lo que se
// cuela llega a ejecutarse, se llama CROSS-SITE SCRIPTING (XSS). Un cliente de
// correo no corre JavaScript, así que acá el riesgo es el del medio: contenido
// puesto por un tercero que se lee como nuestro.
//
// 🔑 SE ESCAPA AL DIBUJAR, NO AL GUARDAR. El dato se guarda como lo escribió la
// persona y cada salida lo prepara para SU destino: el texto plano no toca nada,
// el HTML escapa cinco caracteres. Al revés —guardar ya escapado— el nombre
// queda con `&amp;` para siempre, también en la pantalla y en la base.
function escaparHtml( texto: string ): string {

  return texto
    .replaceAll( '&', '&amp;' )
    .replaceAll( '<', '&lt;' )
    .replaceAll( '>', '&gt;' )
    .replaceAll( '"', '&quot;' )
    .replaceAll( "'", '&#39;' )
}


// Un párrafo del correo. El salto de línea que el texto plano respeta se cambia
// por un espacio: acá el que envuelve es el que lee.
function parrafoHtml( texto: string ): string {

  const limpio = escaparHtml( texto ).replaceAll( '\n', ' ' )

  return `<p style="margin:0 0 16px;font:16px/1.6 ${ LETRA };color:${ GRAFITO }">${ limpio }</p>`
}


// La ficha, como tabla de dos columnas: la etiqueta chica y en dorado, el valor
// grande y en grafito. En texto plano esto son renglones indentados con dos
// espacios, y ésa es toda la diferencia.
function fichaHtml( renglones: RenglonDeFicha[] ): string {

  // 🔴 LAS DOS CELDAS COMPARTEN LA MISMA CAJA DE RENGLÓN —24 px— Y SE ALINEAN
  // POR LÍNEA DE BASE. Hacen falta las dos cosas, y lo destapó Juan en dos
  // pasadas mirando la pantalla:
  //
  //   · Alineadas por el BORDE DE ARRIBA, la etiqueta de 13 y el valor de 16
  //     apoyaban sus letras en dos ejes distintos: «Tratamiento» quedaba más
  //     alto que «Limpieza».
  //   · Sólo con `baseline` las bases coincidían, pero las CAJAS seguían
  //     midiendo distinto —19,5 contra 24— así que el renglón se leía desparejo,
  //     con el valor colgando por debajo de su etiqueta.
  //
  // Con la misma caja para las dos, el renglón es uno solo y el texto chico
  // queda centrado dentro de él en vez de empujado contra un borde.
  // ⚠ Y cuando el valor ocupa dos renglones —pasa con la fecha en un teléfono—
  // la etiqueta se apoya en el PRIMERO, que es el que le corresponde.
  const filas = renglones.map(
    ( renglon ) => `
      <tr>
        <td style="padding:5px 14px 5px 0;vertical-align:baseline;white-space:nowrap;font:13px/24px ${ LETRA };color:${ DORADO_TEXTO }">${ escaparHtml( renglon.etiqueta ) }</td>
        <td style="padding:5px 0;vertical-align:baseline;font:16px/24px ${ LETRA };color:${ GRAFITO }">${ escaparHtml( renglon.valor ) }</td>
      </tr>`,
  )

  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:collapse;margin:0 0 20px">
    <tbody>${ filas.join( '' ) }
    </tbody>
  </table>`
}


// La acción, como botón de verdad.
//
// ⚠ ES UN `<a>` CON FONDO, NO UN `<button>`: un botón de formulario no hace nada
// en un correo. Y el fondo se pinta DOS veces —en el atributo `bgcolor` de la
// celda y en su `style`— porque los clientes viejos leen uno y los nuevos el
// otro.
//
// 🔴 EL ROTULO MIDE 19 px Y ÉSE ES UN PISO QUE NO BAJA, por el mismo motivo que
// en el sitio: blanco sobre el dorado de la marca mide 3,09, que SÓLO alcanza
// para texto grande. La primera versión de este correo lo puso en 16 —medido el
// 16-oct-2026— y ahí ese par deja de pasar: no es un botón más chico, es un
// botón que no se lee. El resto del formato también sale de la pieza `.btn`:
// Jost 600, `letter-spacing` de 0.01em y el alto táctil de 44 px.
//
// 🔑 VA CENTRADO, y lo pidió Juan el 16-oct-2026 mirando la primera versión:
// pegado a la izquierda se leía como parte del párrafo que lo precede, cuando es
// la única cosa del correo que hay que TOCAR.
// ⚠ El centrado se pide DOS veces por lo mismo que el fondo: `align="center"`
// para los clientes que no entienden `margin:auto`, y `margin:0 auto 16px` para
// los que sí.
function accionHtml( antes: string, url: string, despues: string, rotulo: string ): string {

  return `${ parrafoHtml( antes ) }
  <table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto 16px">
    <tbody>
      <tr>
        <td bgcolor="${ DORADO }" style="background:${ DORADO };border-radius:${ RADIO }">
          <a href="${ escaparHtml( url ) }" style="display:inline-block;padding:14px 28px;font:600 19px/1.2 ${ LETRA };letter-spacing:0.01em;color:${ BLANCO };text-decoration:none">${ escaparHtml( rotulo ) }</a>
        </td>
      </tr>
    </tbody>
  </table>
  <p style="margin:0 0 16px;font:14px/1.6 ${ LETRA };color:${ TEXTO_SEGUNDO }">${ escaparHtml( despues ) }</p>`
}


function aHtml( cuerpo: CuerpoDelCorreo ): string {

  const partes: string[] = []

  if ( cuerpo.saludo ) {
    partes.push( parrafoHtml( cuerpo.saludo ) )
  }

  // 🔴 EL TITULAR NO VA EN NEGRITA, Y NO ES UNA PREFERENCIA: la tipografía de
  // los títulos de la marca —Marcellus— TIENE UN SOLO PESO, así que la jerarquía
  // de esta marca se hace por TAMAÑO y por familia, nunca por peso
  // (`css/tokens.css`). La primera versión de este correo lo ponía en 600.
  partes.push(
    `<p style="margin:0 0 20px;font:24px/1.3 ${ LETRA_TITULO };color:${ GRAFITO }">${ escaparHtml( cuerpo.titular ) }</p>`,
  )

  for ( const bloque of cuerpo.bloques ) {

    if ( bloque.tipo === 'parrafo' ) {
      partes.push( parrafoHtml( bloque.texto ) )
    }

    if ( bloque.tipo === 'ficha' ) {
      partes.push( fichaHtml( bloque.renglones ) )
    }

    if ( bloque.tipo === 'accion' ) {
      partes.push(
        accionHtml( bloque.antes, bloque.url, bloque.despues, bloque.rotulo ),
      )
    }
  }

  // 🔑 LA FIRMA Y EL PIE NO VAN EN EL CUERPO: van en una FRANJA propia abajo de
  // todo, igual que el banner de arriba. Lo pidió Juan el 16-oct-2026 mirando la
  // primera versión —*«el footer tendría que ser banner también, capaz con menos
  // jerarquía que el de arriba pero banner al fin»*— y cierra el sobre en vez de
  // dejar los datos flotando sobre el blanco.
  //
  // ⚠ LA MENOR JERARQUÍA LA DAN EL ALTO Y LA LETRA, NO EL COLOR, y el motivo es
  // medible: el fondo de la página ya es marfil, así que una franja marfil no se
  // leería como franja — se confundiría con lo que la rodea. Mismo grafito,
  // mitad de alto y letra de 13.
  //
  // El renglón del medio puede no estar: el correo operativo lleva la firma y
  // nada más, porque decirle a Cecilia dónde queda su consultorio es ruido.
  const renglonesDelPie = [ escaparHtml( cuerpo.pie ) ]

  if ( cuerpo.pieDeContacto ) {
    renglonesDelPie.push( ...cuerpo.pieDeContacto.map( escaparHtml ) )
  }

  const pieDelSobre = `
            <tr>
              <td align="center" bgcolor="${ GRAFITO }" style="background:${ GRAFITO };padding:18px 24px;font:13px/1.8 ${ LETRA };color:${ MARFIL }">${ renglonesDelPie.join( '<br>' ) }</td>
            </tr>`

  // El sobre: una tabla que pinta el fondo de la pantalla y, adentro, la tarjeta
  // de 600 px, que es el ancho con el que se maqueta un correo desde siempre.
  //
  // 🔴 LOS 600 SON UN TECHO, NO UN ANCHO, y la diferencia se vio midiendo: con
  // `width="600"` el correo NO se achica en un teléfono y se sale de la pantalla
  // —medido a 390 px el 16-oct-2026, con el banner cortado del lado derecho—.
  // Va `width:100%` con `max-width:600px`: ocupa lo que haya y nunca pasa de 600.
  //
  // ⚠ COSTO ACEPTADO: el Outlook de escritorio ignora `max-width`, así que ahí
  // el correo se estira a lo ancho de la ventana. Se arregla con un bloque
  // condicional sólo para él; no se puso porque acá nadie lo usa. *Disparador
  // para agregarlo: que aparezca una paciente leyendo con Outlook y moleste.*
  // 🔴 `color-scheme: light only` PIDE QUE GMAIL NO INVIERTA — Y EN LA PRUEBA
  // DEL 19-oct-2026 NO ALCANZÓ. Se deja puesta igual, y el porqué está abajo.
  //
  // Qué pasaba sin esto, visto en un teléfono real el 19-oct-2026: la app de
  // Gmail en modo oscuro no oscurece, INVIERTE POR LUMINANCIA — lo claro se
  // vuelve oscuro Y LO OSCURO SE VUELVE CLARO. El banner de grafito salía gris
  // claro y el logo, que es blanco, quedaba casi ilegible encima.
  //
  // 🔑 Y ESO DERRIBA LA PREMISA CON LA QUE SE ELIGIÓ EL BANNER OSCURO el
  // 16-oct —«un fondo que ya es oscuro no se invierte»—, que resultó falsa.
  // El banner sigue siendo oscuro por las otras razones escritas arriba; lo
  // que cambió es que ya no se defiende solo.
  //
  // 🔴 LO QUE SE MIDIÓ, Y ES LO QUE HAY QUE SABER ANTES DE TOCAR ESTO: la
  // documentación dice que la app de Gmail respeta esta declaración desde el
  // 31-ago-2026 para cuentas de Google. Se probó con una cuenta de Google, en
  // un teléfono real, y la inversión siguió pasando igual. *La hipótesis sin
  // confirmar es que esa app todavía no tenía la actualización.*
  //
  // ✅ POR QUÉ SE DEJA PUESTA IGUAL: no cuesta nada, no rompe nada, y el día
  // que esa actualización llegue al teléfono de una paciente, el correo ya la
  // tiene. Sacarla sería pagar el mismo problema dos veces.
  //
  // ⬜ QUÉ QUEDA ABIERTO, con su costo, para no re-pensarlo: meter el fondo
  // oscuro ADENTRO del PNG del logo —Gmail no invierte el contenido de las
  // imágenes—. Son ~40 min, EMPEORA el caso de imágenes bloqueadas, que hoy
  // está resuelto, y se apoya en una premisa que todavía NO se midió.
  // Decisión de Juan el 19-oct-2026: se deja como está.

  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<meta name="color-scheme" content="light only">
<title>${ escaparHtml( cuerpo.titular ) }</title>
</head>
<body style="margin:0;padding:0;background:${ MARFIL }">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${ MARFIL }">
  <tbody>
    <tr>
      <td align="center" style="padding:24px 12px">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:${ BLANCO }">
          <tbody>
            <tr>
              <td align="center" bgcolor="${ GRAFITO }" style="background:${ GRAFITO };padding:52px 24px">
                <img src="${ LOGO_DEL_CORREO }" width="240" alt="CB Odontología y Estética" style="display:block;width:240px;max-width:100%;height:auto;border:0;font:600 18px/1.4 ${ LETRA };color:${ MARFIL }">
              </td>
            </tr>
            <tr>
              <td style="padding:32px 24px">
${ partes.join( '\n' ) }
              </td>
            </tr>${ pieDelSobre }
          </tbody>
        </table>
      </td>
    </tr>
  </tbody>
</table>
</body>
</html>`
}


// EL CIERRE DEL CORREO DEL PACIENTE — cómo cancela y por dónde nos ubica, en
// un solo lugar.
//
// 🔴 POR QUÉ ES UNA FUNCIÓN Y NO DOS. Eran dos —una para cancelar, otra para el
// contacto— y las dos terminaban diciéndole lo mismo con verbos distintos:
// «escribinos», «avisanos», «dejanos un mensaje». Cuatro renglones seguidos
// pidiendo la misma acción con cuatro palabras. Juntas en una función, la
// repetición no se puede colar: el texto se arma de una sola pasada.
// (Lo levantó Juan el 29-ago-2026 leyendo el correo, no el código.)
//
// 🔴 LA DIRECCIÓN DE LA PANTALLA NO ESTÁ CLAVADA Y NO LLEVA NINGÚN TOKEN.
//
//   - No está clavada porque la pantalla todavía no existe: el día que el sitio
//     se publique se carga `URL_MIS_TURNOS` como secreto y este correo la
//     nombra, sin volver a desplegar la función. Anotado en § 14 con disparador.
//   - No lleva token porque un correo se reenvía. Un link con token adentro es
//     una CREDENCIAL AL PORTADOR (bearer credential): el que lo tiene, entra.
//     Ésta es pelada: del otro lado hay que iniciar sesión igual, así que si se
//     filtra no sirve para nada. (Decisión del 25-ago-2026, § 6.)
//
// 🔴 NO VA EN EL AVISO OPERATIVO, y no es un olvido: ese correo lo recibe
// Cecilia. Decirle «contactate con nosotros» es mandarla a escribirse a sí
// misma.
//
// ⚠ LOS TRES DATOS SALEN DEL ENTORNO Y NINGUNO FALLA CON ERROR SI FALTA. Sin
// pantalla, el correo cae en la frase que pide avisar; sin correo y sin
// WhatsApp, el cierre DESAPARECE ENTERO. Es la trampa de siempre: lo que no
// está cargado no se nota hasta que alguien lee un correo.
function cierreDelCorreo( motivo: MotivoDelAviso ): Bloque[] {

  const pantalla = delEntorno( 'URL_MIS_TURNOS' )

  const bloques: Bloque[] = []

  // Cómo cancelar solo. Sólo si el turno sigue vivo —a un turno cancelado no se
  // lo cancela de nuevo— y sólo si la pantalla existe.
  if ( motivo === 'reserva' && pantalla ) {
    bloques.push( {
      tipo: 'accion',
      antes: 'Si no vas a poder venir, podés cancelarlo vos desde:',
      url: pantalla,
      despues: 'Entrá con el mismo correo con el que reservaste.',
      rotulo: 'Ver mis turnos',
    } )
  }

  // 🔴 ACÁ NO SE ENUMERAN LOS CANALES, Y HASTA EL 16-oct-2026 SÍ. Este párrafo
  // decía «contactate con nosotros por correo a … o por WhatsApp al …» y el pie
  // del correo volvía a darlos unos renglones más abajo: **los mismos datos dos
  // veces en la misma pantalla.** Lo levantó Juan, dos veces, y la primera
  // reparación fue mala —sacó el WhatsApp del pie y dejó la repetición igual,
  // sólo que partida—.
  //
  // 🔑 LO QUE LA RESUELVE ES DECIDIR UN SOLO LUGAR, y el lugar es el PIE: es la
  // convención de cualquier correo y es donde el que busca un dato va a
  // mirarlo. El cuerpo pide que te contacten; el pie dice cómo.
  //
  // Si no hay ningún canal cargado, este párrafo igual sirve: pedir que te
  // escriban no depende de que el dato esté.
  //
  // 🔑 LA APERTURA CAMBIA SEGÚN LO QUE YA SE DIJO ARRIBA. Si el turno está vivo
  // y NO hay pantalla, éste es el único renglón que le dice cómo cancelar, así
  // que lo nombra. En los otros dos casos —ya se explicó arriba, o el turno está
  // cancelado— nombrarlo sería repetir o hablar de un turno que ya no existe.
  let apertura = 'Para cualquier consulta, contactate con nosotros.'

  if ( motivo === 'reserva' && !pantalla ) {
    apertura = 'Si no vas a poder venir o necesitás consultarnos algo, contactate con nosotros.'
  }

  bloques.push( {
    tipo: 'parrafo',
    texto: apertura,
  } )

  return bloques
}

// Todo lo que hace falta para escribir los tres correos. Lo arma el endpoint,
// que es el único que tuvo todos estos datos a mano.
export type DatosDelAviso = {
  turnoId: number
  inicio: string
  duracionMin: number
  tratamiento: string
  // A qué vino el paciente, que NO siempre es lo que se agenda: el que pide
  // ortodoncia se lleva una consulta de 30 (`_shared/arranque.ts`). Opcional
  // porque la cancelación no lo manda: ahí lo que importa es el hueco que se
  // libera, y un dato de salud que no hace falta no viaja.
  motivoConsulta?: string | null
  // Qué hora se le comunicó al paciente la última vez POR ESTE TURNO. Vacía si
  // nunca se le avisó nada, que es el caso de toda reserva nueva. Sólo la
  // repesca la manda: es la única que avisa de turnos que ya existían.
  //
  // ⚠ EL TIPO GENERADO DEL RPC LA DA COMO `string` Y MIENTE. El generador no
  // sabe qué columnas de una función pueden venir vacías, así que TypeScript no
  // va a exigir el chequeo por su cuenta: lo hace `queEsEsteAviso` a mano. Le
  // pasa lo mismo a `tratamiento_nombre`, y por eso la repesca ya lo chequeaba.
  inicioAvisado?: string | null
  // Cómo entró el turno al sistema: 'web' o 'manual', los dos únicos valores
  // que la base acepta desde la migración 20260828135023. Es la columna
  // `turnos.canal`, y sirve para una sola cosa acá: que el aviso operativo no
  // diga «entró por la web» de un turno que Cecilia cargó a mano.
  //
  // Opcional porque quien no lo sepa no tiene que inventarlo: sin este dato el
  // aviso usa un texto neutro, que es cierto en los dos casos.
  canal?: string | null
  // Bajo qué cobertura se sacó el turno. Es el dato que el consultorio necesita
  // ANTES de atender, y por eso viaja en el correo y no sólo en la base: si
  // Cecilia tuviera que ir a buscarlo a una pantalla, el campo no estaría
  // cumpliendo para lo que se creó.
  //
  // Opcional porque la CANCELACIÓN no lo manda: ahí lo que importa es el hueco
  // que se libera, no bajo qué cobertura estaba tomado.
  //
  // ⚠ Y NO es opcional porque el dato pueda faltar en la base: `obra_social_id`
  // es `not null` desde la migración 20260918163840. Lo opcional es que quien
  // arma el aviso lo mande, no que exista.
  obraSocial?: string | null
  pacienteNombre: string
  pacienteApellido: string
  pacienteCorreo: string
  // Cómo se lo llama. Va SÓLO al aviso operativo, nunca al correo del paciente
  // —que ya sabe su propio teléfono—, así que vive en la ficha del operativo y
  // no en `fichaDelTurno( … )`, que las dos comparten.
  //
  // 🔴 POR QUÉ ES OBLIGATORIO Y NO OPCIONAL COMO `motivoConsulta`, `canal` y
  // `obraSocial`. Esos tres son opcionales porque el dato PUEDE NO
  // CORRESPONDER: la cancelación no manda cobertura a propósito. El teléfono
  // corresponde siempre — `pacientes.telefono` es `not null` desde la migración
  // 20261231220728, y el consultorio lo necesita en los seis avisos.
  //
  // 🔑 Y el beneficio es el modo de falla. Opcional, un endpoint que se olvide
  // de mandarlo no falla: `avisos.ts` pregunta con un `if`, no lo recibe y arma
  // el correo sin el renglón. Eso es exactamente el bug que describe
  // `20261009114610_agregar_cobertura_al_reclamo` —«caro de ver», «modo de
  // falla SILENCIOSO»—. Obligatorio, el que se olvide NO COMPILA.
  pacienteTelefono: string
  profesionalNombre: string
  profesionalApellido: string
  profesionalCorreo: string
  tieneObservaciones: boolean
}

// Un mensaje ya listo para el proveedor.
//
// ⚠ EL TEXTO NO ES OPCIONAL Y EL HTML SÍ, y el orden de los dos campos no es
// casualidad. Un correo se manda con las DOS versiones adentro (se llama
// MULTIPART) y el que lo recibe elige: el texto es el respaldo de todo lo que no
// pueda con el diseño, y un correo que viaja sin él puntúa peor en los filtros
// de spam. Así que el HTML se SUMA al texto, nunca lo reemplaza.
// 🔧 EXPORTADO PARA EL INSTRUMENTO (1-ene-2027), por el mismo motivo que
// `armarMensajes`: `tools/armar-prueba-correos.ts` escribe cada mensaje a un
// archivo y necesita nombrar lo que recibe. Ningún endpoint lo importa.
export type Mensaje = {
  from: string
  to: string[]
  subject: string
  text: string
  html?: string
  bcc?: string[]
}

// QUÉ ES ESTE AVISO PARA EL PACIENTE, deducido de un solo dato.
//
// El mismo turno puede mandar el correo de «reserva» más de una vez: cuando
// nace, y cada vez que Cecilia le cambia algo desde el Table Editor —el trigger
// de la migración 20260828204527 borra la marca y la repesca lo levanta—. Los
// tres casos piden textos distintos, y ninguno necesita un estado nuevo:
//
//   `inicio_avisado` VACÍA          → nunca se le avisó nada       → 'primero'
//   LLENA y distinta de `inicio`    → se le avisó otra hora        → 'hora-nueva'
//   LLENA e igual a `inicio`        → se le avisó esta misma hora,
//                                     y algo cambió igual          → 'datos-nuevos'
//
// El tercero existe porque el trigger borra la marca ante CINCO datos, no sólo
// la hora: si le cambian el profesional y la hora queda igual, el correo viejo
// pasa a mentir lo mismo. Lo levantó Juan el 29-ago-2026, y de paso mostró que
// no hacía falta guardar nada más: el profesional actual ya viaja en la ficha,
// que se arma leyendo la tabla. Una cosa es INFORMAR un dato —gratis, está en
// la base— y otra DETECTAR que cambió, que es lo único que pide memoria.
//
// ⚠ SE COMPARAN INSTANTES, NO TEXTOS. La misma hora puede volver de la base
// escrita de dos formas —'...+00:00' y '...Z'—, y comparadas como texto darían
// distintas. `getTime()` las lleva a un número, que es el mismo para las dos.
function queEsEsteAviso(
  datos: DatosDelAviso,
): 'primero' | 'hora-nueva' | 'datos-nuevos' {

  if ( !datos.inicioAvisado ) {
    return 'primero'
  }

  const avisada = new Date( datos.inicioAvisado ).getTime()
  const real    = new Date( datos.inicio ).getTime()

  if ( avisada !== real ) {
    return 'hora-nueva'
  }

  return 'datos-nuevos'
}

// La ficha del turno: los TRES renglones que van igual en todos los correos. Lo
// único que cambia es el tiempo del verbo — 'Cuándo' mientras el turno va a
// pasar, 'Cuándo era' cuando ya no va a pasar.
//
// 🔴 LA DURACIÓN NO ESTÁ ACÁ Y NO SE VUELVE A SUMAR. Era un cuarto renglón de
// esta ficha, así que viajaba también al correo del paciente — y la duración es
// dato de la agenda del consultorio, no algo que el paciente necesite para
// venir. El correo del paciente lleva lo mínimo para presentarse; el operativo
// se la agrega por su cuenta, que es donde sí hace falta.
//
// Lo levantó Juan el 28-ago-2026 leyendo un correo de prueba. Es divulgación de
// información (information disclosure) de baja gravedad, y la regla que la
// corrige es la misma que ordena los permisos: cada destinatario recibe lo que
// necesita y nada más.
function fichaDelTurno( datos: DatosDelAviso, motivo: MotivoDelAviso ): RenglonDeFicha[] {

  let cuando = 'Cuándo'

  if ( motivo === 'cancelacion' ) {
    cuando = 'Cuándo era'
  }

  const renglones: RenglonDeFicha[] = [
    {
      etiqueta: 'Tratamiento',
      valor: datos.tratamiento,
    },
    {
      etiqueta: 'Profesional',
      valor: `${ datos.profesionalNombre } ${ datos.profesionalApellido }`,
    },
    {
      etiqueta: cuando,
      valor: cuandoEnPalabras( datos.inicio ),
    },
  ]

  // El cuarto renglón aparece SÓLO cuando el turno se movió de hora, y va en
  // los TRES correos —decisión de Juan, 29-ago-2026: «que vaya a todos para que
  // no haya confusiones»—. El paciente necesita saber cuál turno reemplaza;
  // Cecilia y el profesional, qué hueco quedó libre.
  //
  // En la cancelación no va: ahí no hay nada que reemplace a nada.
  //
  // `horaAvisada` se saca a una variable en vez de usarse directo porque el
  // `if` que la chequea es también el que le prueba a TypeScript que no está
  // vacía. Sobre el campo del objeto esa prueba no se sostiene sola.
  const horaAvisada = datos.inicioAvisado

  if (
    motivo === 'reserva'
    && horaAvisada
    && queEsEsteAviso( datos ) === 'hora-nueva'
  ) {
    renglones.push( {
      etiqueta: 'Antes era',
      valor: cuandoEnPalabras( horaAvisada ),
    } )
  }

  return renglones
}

function correoParaElPaciente(
  datos: DatosDelAviso,
  remitente: string,
  motivo: MotivoDelAviso,
): Mensaje {

  const ficha = fichaDelTurno( datos, motivo )

  if ( motivo === 'cancelacion' ) {

    const cuerpo: CuerpoDelCorreo = {
      saludo: `Hola ${ datos.pacienteNombre },`,
      titular: 'Tu turno quedó cancelado.',
      bloques: [
        {
          tipo: 'ficha',
          renglones: ficha,
        },
        {
          tipo: 'parrafo',
          texto: 'El horario vuelve a estar disponible para quien lo necesite. Si querés\nsacar otro turno, entrá al sitio cuando quieras.',
        },
        ...cierreDelCorreo( motivo ),
      ],
      pie: FIRMA,
      pieDeContacto: pieDeContactoDelPaciente(),
    }

    return {
      from: remitente,
      to: [ datos.pacienteCorreo ],
      subject: 'Tu turno quedó cancelado — CB Odontología y Estética',
      text: aTexto( cuerpo ),
      html: aHtml( cuerpo ),
    }
  }

  // 🔴 ESTE CORREO SALE VARIAS VECES POR EL MISMO TURNO, Y NO PUEDEN SER TODOS
  // IGUALES.
  //
  // Sale cuando el turno nace, cuando le mueven la hora y cuando le cambian
  // cualquier otro dato. Decía «quedó reservado» las tres veces, y así la
  // paciente leía altas nuevas en vez de cambios — creía tener dos turnos y se
  // presentaba al viejo. Lo levantó Juan el 28-ago-2026 leyendo los correos en
  // fila: en la tabla hay UNA fila y todo parece bien.
  //
  // 🔑 LOS TRES ASUNTOS SON DISTINTOS ENTRE SÍ, y eso no es estética: con el
  // asunto repetido, varios gestores de correo los agrupan en una sola
  // conversación y la paciente ni ve que llegó otro mensaje.
  //
  // 🔴 Y NINGUNO LLEVA LA FECHA, aunque hasta el 29-ago-2026 la llevaban.
  //
  // La fecha de un turno médico es DATO DE SALUD, y el asunto es el peor lugar
  // donde ponerlo: se muestra en la pantalla bloqueada del teléfono —lo lee
  // cualquiera que pase al lado— y queda escrito en los registros de servidores
  // de correo que no controlamos. La regla se llama MINIMIZACIÓN DE DATOS: no
  // viaja lo que no hace falta que viaje, y acá no hace falta porque el cuerpo
  // ya lo dice. Lo levantó Juan.
  //
  // La fecha estaba puesta para que los correos no se agruparan, y ese motivo
  // era flojo: el agrupado depende del gestor de correo, y lo que de verdad
  // distingue un aviso de otro es EL TEXTO diciendo que es un cambio. Los
  // cuatro asuntos difieren entre sí sin nombrar ninguna fecha.
  //
  // ⚠ Se probó también un renglón que decía «si tenías otro horario anotado,
  // éste lo reemplaza», y se sacó por CONDICIONAL: le pedía a la paciente
  // resolver un «si» que ella no podía chequear. Lo de acá abajo no pregunta,
  // afirma — la base sabe cuál era la hora anterior.
  // 🔴 EL NOMBRE VA COMPLETO Y VA AL FINAL, y las dos mitades tienen motivo.
  //
  // COMPLETO porque «CB Odontología» a secas es el nombre de OTRO consultorio
  // —el de la Dra. Constanza Brión, en Buenos Aires, funcionando desde 2024—
  // y el sufijo «y Estética» es lo único que nos distingue de él. Hasta el
  // 1-sep-2026 los cuatro asuntos y el remitente lo decían cortado.
  //
  // AL FINAL porque en el teléfono el asunto se corta cerca de los 35
  // caracteres, y lo primero que tiene que leerse es QUÉ PASÓ. Con el nombre
  // adelante, «Tu turno en CB Odontología y Esté…» pierde justo la palabra que
  // distingue un aviso de otro, que es lo que el bloque de arriba explica que
  // no se puede perder. Quién manda el correo ya lo dice el remitente.
  let titular = 'Tu turno quedó agendado.'
  let asunto = 'Tu turno quedó agendado — CB Odontología y Estética'

  // Lo que se agrega debajo de la ficha, o nada. Empieza vacío porque el correo
  // de un turno nuevo no aclara nada: no hay nada anterior.
  const aclaracion: Bloque[] = []

  if ( queEsEsteAviso( datos ) === 'hora-nueva' ) {

    titular = 'El horario de tu turno cambió.'
    asunto = 'Cambió el horario de tu turno — CB Odontología y Estética'

    aclaracion.push( {
      tipo: 'parrafo',
      texto: 'El horario anterior ya no está reservado.',
    } )
  }

  // 🔴 NO SABEMOS QUÉ CAMBIÓ, así que no se nombra: el trigger borra la marca
  // ante cinco datos y no deja dicho cuál fue. Decir «cambió el profesional»
  // cuando lo que cambió fue el tratamiento sería mentir con cara de precisión.
  //
  // Lo que sí se puede hacer, y alcanza: dejar clarísimo que la ficha de abajo
  // es LO NUEVO. Se dice en el mismo titular, no en un renglón aparte.
  //
  // ⚠ Acá hubo un renglón que decía «si querés ver qué cambió, comparalos con
  // el correo anterior», y lo sacó Juan el 29-ago-2026 con dos motivos: no hace
  // falta aclararlo —quien tenga la duda va a buscar el correo viejo igual— y
  // no queda profesional. **Un correo no le da tareas al paciente.**
  if ( queEsEsteAviso( datos ) === 'datos-nuevos' ) {

    titular = 'Hubo un cambio en tu turno. Estos son los datos nuevos:'
    asunto = 'Cambió tu turno — CB Odontología y Estética'
  }

  const cuerpo: CuerpoDelCorreo = {
    saludo: `Hola ${ datos.pacienteNombre },`,
    titular: titular,
    bloques: [
      {
        tipo: 'ficha',
        renglones: ficha,
      },
      ...aclaracion,
      ...cierreDelCorreo( motivo ),
    ],
    pie: FIRMA,
    pieDeContacto: pieDeContactoDelPaciente(),
  }

  return {
    from: remitente,
    to: [ datos.pacienteCorreo ],
    subject: asunto,
    text: aTexto( cuerpo ),
    html: aHtml( cuerpo ),
  }
}

// El aviso operativo. Es el mismo texto para el consultorio y para el
// profesional: los dos necesitan saber lo mismo.
function avisoOperativo(
  datos: DatosDelAviso,
  remitente: string,
  destino: string,
  motivo: MotivoDelAviso,
): Mensaje {

  // 🔴 EL TITULAR NO PUEDE AFIRMAR EL ORIGEN SI NO LO SABE.
  //
  // Decía siempre «entró un turno nuevo por la web», también cuando el turno lo
  // había cargado Cecilia a mano y el aviso salía por la repesca. Lo levantó
  // Juan el 29-ago-2026, y tenía razón dos veces: el correo mentía, y mi
  // respuesta —«no puedo distinguir el origen»— era falsa. `turnos.canal` lo
  // dice desde el 28-ago; lo que faltaba era traerlo hasta acá.
  //
  // El texto neutro es el que se usa cuando el dato no viaja. No es un caso
  // teórico: `cancelar` no lo manda, porque para una cancelación el origen del
  // turno no le dice nada a nadie.
  let titular = 'Entró un turno nuevo.'
  let encabezadoDelAsunto = 'Nuevo turno'

  if ( datos.canal === 'web' ) {
    titular = 'Entró un turno nuevo por la web.'
  }

  if ( datos.canal === 'manual' ) {
    titular = 'Se le avisó al paciente de un turno cargado a mano.'
  }

  // Los tres avisos de un turno vivo se distinguen igual que los del paciente y
  // por el mismo motivo: con el asunto repetido, la casilla del consultorio los
  // agrupa en una conversación y el segundo pasa desapercibido.
  //
  // El `motivo === 'reserva'` de las dos condiciones no sobra: `queEsEsteAviso`
  // contesta lo mismo para un turno cancelado —también tiene hora avisada— y
  // sin ese chequeo una cancelación saldría titulada «se movió un turno».
  if ( motivo === 'reserva' && queEsEsteAviso( datos ) === 'hora-nueva' ) {
    titular = 'Se movió un turno de horario.'
    encabezadoDelAsunto = 'Turno movido'
  }

  if ( motivo === 'reserva' && queEsEsteAviso( datos ) === 'datos-nuevos' ) {
    titular = 'Cambió un dato de un turno.'
    encabezadoDelAsunto = 'Turno modificado'
  }

  if ( motivo === 'cancelacion' ) {
    titular = 'Se canceló un turno desde la web.'
    encabezadoDelAsunto = 'Turno cancelado'
  }

  // 🔴 EL MOTIVO VA ACÁ Y SÓLO ACÁ — en el aviso operativo, nunca en el correo
  // del paciente. "Vengo por ortodoncia" es un DATO DE SALUD: el paciente ya
  // sabe a qué viene, y cada correo que se lo repite lo saca del sistema hacia
  // un buzón que no controlamos. El término es INFORMATION DISCLOSURE
  // (divulgación de información). Cecilia y el profesional sí lo necesitan:
  // les dice, antes de que la persona entre, si en esa consulta pueden
  // ofrecerle ese tratamiento sin que resulte invasivo.
  //
  // Y sólo cuando DIFIERE de lo que se agenda: al que pidió una limpieza y se
  // agendó una limpieza, repetírselo es ruido.
  const motivoAnotado: RenglonDeFicha[] = []

  if ( datos.motivoConsulta && datos.motivoConsulta !== datos.tratamiento ) {
    motivoAnotado.push( {
      etiqueta: 'Vino por',
      valor: datos.motivoConsulta,
    } )
  }

  // 🔴 LA COBERTURA VA ACÁ POR EL MISMO MOTIVO QUE EL RENGLÓN DE ARRIBA, y hay
  // un argumento propio que lo hace todavía más claro: en la lista del
  // consultorio hay filas como `IAPOS CAPACIDADES DIFERENTES` e `IAPOS
  // EMBARAZADAS`. El nombre de la cobertura puede DECIR UNA CONDICIÓN DE SALUD,
  // así que es INFORMATION DISCLOSURE (divulgación de información) mandarlo a
  // un buzón que se reenvía, incluso al del propio paciente — que además ya
  // sabe con qué reservó.
  //
  // Cecilia y el profesional sí lo necesitan, y antes del turno: es el dato con
  // el que saben bajo qué concepto viene la persona. El paciente lo ve en su
  // pantalla, con la sesión iniciada, que es otro canal.
  //
  // El `if` no es cosmético, y lo que lo justifica cambió: la cobertura es
  // obligatoria en la base desde el 18-sep-2026, así que ningún turno la tiene
  // vacía. Lo que sí falta es el dato en la MANO de quien arma el aviso — la
  // cancelación no lo manda a propósito—, y un renglón que dijera
  // «Cobertura: null» sería peor que no estar.
  const coberturaAnotada: RenglonDeFicha[] = []

  if ( datos.obraSocial ) {
    coberturaAnotada.push( {
      etiqueta: 'Cobertura',
      valor: datos.obraSocial,
    } )
  }

  // La ficha del operativo es UNA sola lista con la del paciente en el medio:
  // el paciente y su contacto van arriba, y lo que sólo le sirve al consultorio
  // —duración, motivo, cobertura y número— abajo.
  const ficha: RenglonDeFicha[] = [
    {
      etiqueta: 'Paciente',
      valor: `${ datos.pacienteNombre } ${ datos.pacienteApellido }`,
    },
    {
      etiqueta: 'Contacto',
      valor: datos.pacienteCorreo,
    },
    // 🔴 ESTE RENGLÓN VIVE ACÁ Y NO ADENTRO DE `fichaDelTurno( … )`, Y ES TODA
    // LA DECISIÓN. Esa función la comparten los DOS correos —el del paciente y
    // éste—, así que un renglón puesto ahí adentro se va a los dos. El paciente
    // ya sabe su propio teléfono, y el suyo es el correo que más viaja: va a una
    // casilla ajena, fuera del sistema.
    //
    // Es la misma regla que ordena los permisos de este archivo: cada
    // destinatario recibe lo que necesita y nada más.
    {
      etiqueta: 'Teléfono',
      valor: datos.pacienteTelefono,
    },
    ...fichaDelTurno( datos, motivo ),
    // La duración va SOLO acá: es lo que el consultorio necesita para armar la
    // agenda, y no viaja al correo del paciente.
    {
      etiqueta: 'Duración',
      valor: `${ datos.duracionMin } minutos`,
    },
    ...motivoAnotado,
    ...coberturaAnotada,
    {
      etiqueta: 'Turno número',
      valor: String( datos.turnoId ),
    },
  ]

  const bloques: Bloque[] = [
    {
      tipo: 'ficha',
      renglones: ficha,
    },
  ]

  if ( motivo === 'cancelacion' ) {
    bloques.push( {
      tipo: 'parrafo',
      texto: 'El horario vuelve a estar disponible en la grilla.',
    } )
  }

  // Se avisa QUE HAY una observación y no CUÁL es. El motivo está arriba de
  // todo, en el encabezado del archivo.
  //
  // Va sólo en la reserva: una vez cancelado el turno, recordar que había una
  // observación no le sirve a nadie para nada.
  if ( motivo === 'reserva' && datos.tieneObservaciones ) {
    bloques.push( {
      tipo: 'parrafo',
      texto: 'El paciente dejó una observación. Se lee en la ficha del turno.',
    } )
  }

  const cuerpo: CuerpoDelCorreo = {
    titular: titular,
    bloques: bloques,
    pie: FIRMA,
  }

  return {
    from: remitente,
    to: [ destino ],
    subject: `${ encabezadoDelAsunto } — ${ cuandoElDia( datos.inicio ) }`,
    text: aTexto( cuerpo ),
    html: aHtml( cuerpo ),
  }
}

// Los tres mensajes, ya con los destinatarios definitivos.
//
// Acá pasan las dos cosas que decidimos el 24-ago-2026, y las dos valen para
// los DOS motivos, que es justamente por qué esta función no se duplicó:
//
//   1. SI ESTÁ CARGADO `CORREO_DE_PRUEBA`, TODO VA A ESA CASILLA. Es la única
//      forma de probar tres destinatarios mientras el proveedor sólo entregue a
//      la casilla dueña de la cuenta. Se llama REDIRECCIÓN DE DESTINATARIOS
//      (recipient override) y el destinatario real queda escrito adelante del
//      asunto, para poder distinguir los tres.
//      🔴 SE BORRA EL DÍA QUE EL DOMINIO QUEDE VERIFICADO. Si queda puesto en
//      producción, nadie recibe nada y NO FALLA CON ERROR.
//
//   2. SI EL PROFESIONAL Y EL CONSULTORIO COMPARTEN CASILLA —hoy es el caso,
//      Cecilia es los dos— se manda UNO SOLO. Dos correos idénticos a la misma
//      persona no informan el doble.
// 🔧 ESTÁ EXPORTADA PARA EL INSTRUMENTO, no porque algún endpoint la use.
// `tools/armar-prueba-correos.ts` arma las nueve variantes de correo y las
// escribe a un archivo para poder mirarlas sin reservar un turno. Importa ESTA
// función en vez de rearmar los mensajes por su cuenta: un instrumento que
// reimplementa lo que mide, miente.
export function armarMensajes( datos: DatosDelAviso, motivo: MotivoDelAviso ): Mensaje[] {

  const remitente = delEntorno( 'CORREO_REMITENTE' ) ?? REMITENTE_DE_PRUEBA
  const consultorio = delEntorno( 'CORREO_DEL_CONSULTORIO' )

  const mensajes: Mensaje[] = [
    correoParaElPaciente( datos, remitente, motivo ),
    avisoOperativo( datos, remitente, datos.profesionalCorreo, motivo ),
  ]

  // El consultorio puede no estar cargado todavía: es un aviso menos, no un
  // motivo para no mandar los otros dos.
  if ( !consultorio ) {
    console.error( 'avisos: falta CORREO_DEL_CONSULTORIO, va sin ese aviso' )
  }
  else if ( consultorio.toLowerCase() !== datos.profesionalCorreo.toLowerCase() ) {
    mensajes.push( avisoOperativo( datos, remitente, consultorio, motivo ) )
  }

  return conLosAndamiosPuestos( mensajes )
}


// EL VALOR RESERVADO QUE APAGA LOS AVISOS DEL TODO.
//
// 🔴 QUÉ PROBLEMA RESUELVE, y no es el mismo que el desvío. El desvío protege
// la BANDEJA de Cecilia: los avisos salen igual, sólo cambian de destinatario.
// Lo que no protege es el CUPO — y el plan gratuito de Resend son 100 correos
// por día calendario UTC, contando los recibidos, y contando CADA destinatario
// de copia oculta como uno aparte. Una batería que corre veinte veces mientras
// se construye una pantalla se come el cupo del día, y el día que se acaba un
// aviso de un turno REAL recibe un 429 y Resend NO lo encola ni lo reintenta:
// se pierde.
//
// 🔑 POR QUÉ ES UN VALOR DEL MISMO SECRETO Y NO UN SECRETO NUEVO: porque el
// `trap` que lo pone, lo verifica y lo saca YA ESTÁ ESCRITO en
// `pruebas/desviar-los-avisos.sh`, y ya se rompió una vez y se arregló (2-ene,
// el desvío quedó puesto en producción). Un secreto nuevo es un segundo
// mecanismo que hay que volver a aprender a no olvidarse. Los dos modos son
// excluyentes por naturaleza: el secreto tiene un solo valor.
//
// 🔴 EL COSTO, ESCRITO ACÁ PORQUE NO SE PUEDE DESCUBRIR LEYENDO EL CÓDIGO DE
// UNA BATERÍA: con este modo puesto, `avisoSalio` DEVUELVE `true` SIN QUE SALGA
// NINGÚN CORREO. O sea que es MENTIRA. Una batería que afirme sobre ese campo
// da verde sin haber medido nada, que es justo el falso verde que la fila 7 de
// la § 14 existe para cerrar.
//
// ⚠ POR ESO LA ELECCIÓN ES EXPLÍCITA Y VIVE EN LA BATERÍA, no acá: cada una
// llama a `desviar_los_avisos` o a `apagar_los_avisos`, nunca a las dos, y la
// segunda avisa a gritos en su salida que `avisoSalio` no significa nada
// durante esa corrida. Las que miden el correo usan la primera; las que miden
// permisos, formas de pedido, códigos de estado o escrituras en la base —que
// son casi todas— usan la segunda y hoy lo pagan sin necesidad.
//
// 🔴 Y EL RIESGO QUE QUEDA ES PEOR QUE EL DEL DESVÍO, dicho antes de que pase:
// si esto queda puesto en producción, NADIE RECIBE NADA Y NO FALLA CON ERROR.
// El desvío al menos entrega en algún lado. Por eso `reponer_los_avisos` lo
// verifica contra la lista de secretos y grita si no se fue.
export const AVISOS_SIN_SALIR = 'NINGUNO'


function avisosApagados(): boolean {

  return delEntorno( 'CORREO_DE_PRUEBA' ) === AVISOS_SIN_SALIR
}


// LOS DOS ANDAMIOS, EN UN SOLO LUGAR — el desvío a la casilla de prueba y la
// copia oculta.
//
// 🔴 POR QUÉ SE SACÓ DE `armarMensajes` (1-ene-2027): porque dejó de haber UN
// solo armador. El aviso de alta de un paciente arma sus mensajes por otro
// camino, y si el desvío viviera adentro de `armarMensajes`, ese aviso nuevo
// IGNORARÍA `CORREO_DE_PRUEBA` y le escribiría a Cecilia de verdad mientras se
// lo está probando. No fallaría con error: mandaría el correo.
//
// 🔑 Es el mismo argumento por el que este archivo no se partió en dos al
// principio —está escrito arriba de todo—: lo que tiene que valer para TODOS
// los avisos vive en un solo lugar, o el día que se agregue uno se olvida.
function conLosAndamiosPuestos( mensajes: Mensaje[] ): Mensaje[] {

  // 🔑 CON LOS AVISOS APAGADOS NO SE LES TOCA NADA, y es a propósito: vestir
  // mensajes que no se van a mandar es trabajo que nadie va a ver, y dejarlos
  // crudos hace que el renglón del registro cuente los avisos REALES que habrían
  // salido —sin el desvío encima ni la copia oculta sumada—. El número del
  // registro es, entonces, el cupo que esa corrida se habría gastado.
  if ( avisosApagados() ) {
    return mensajes
  }

  const casillaDePrueba = delEntorno( 'CORREO_DE_PRUEBA' )

  if ( !casillaDePrueba ) {
    return conCopiaOculta( mensajes )
  }

  return mensajes.map(
    ( mensaje ) => ( {
      ...mensaje,
      to: [ casillaDePrueba ],
      subject: `[para: ${ mensaje.to[ 0 ] }] ${ mensaje.subject }`,
    } ),
  )
}


// La COPIA OCULTA (bcc), que es un andamio con fecha de vencimiento.
//
// PARA QUÉ EXISTE. El día que se borra `CORREO_DE_PRUEBA` los avisos empiezan a
// ir a sus destinatarios reales, y el que administra el sistema deja de ver si
// salieron. Esto le manda una copia muda de cada uno, durante las primeras
// semanas de uso real, para poder arreglar lo que falle.
//
// 🔴 SE APAGA BORRANDO EL SECRETO `CORREO_EN_COPIA`, igual que el desvío. Es el
// mismo mecanismo a propósito: si el secreto no está, no hay copia y no hay
// nada que recordar apagar en el código. ⚠ Y como el desvío, NO FALLA CON
// ERROR si queda puesto — el que lo prende se anota la fecha de apagarlo.
//
// 🔑 POR QUÉ CUELGA DEL `if` Y NO SE APLICA SIEMPRE: con el desvío puesto los
// tres avisos ya caen en una sola casilla, así que una copia de cada uno a esa
// misma casilla sería el mismo correo dos veces. Los dos andamios resuelven lo
// mismo en momentos distintos y nunca corren juntos.
function conCopiaOculta( mensajes: Mensaje[] ): Mensaje[] {

  const copia = delEntorno( 'CORREO_EN_COPIA' )

  if ( !copia ) {
    return mensajes
  }

  return mensajes.map(
    ( mensaje ) => ( {
      ...mensaje,
      bcc: [ copia ],
    } ),
  )
}

// Manda los avisos. Devuelve si salieron o no, y NUNCA lanza.
//
// Lo que se escribe en el registro cuando falla es el motivo y nada más: ni el
// cuerpo de los mensajes, ni la clave, ni los correos de nadie. Un registro lo
// lee cualquiera que tenga acceso al panel.
export async function enviarAvisos(
  datos: DatosDelAviso,
  motivo: MotivoDelAviso,
): Promise< boolean > {

  return await mandarElLote( armarMensajes( datos, motivo ) )
}


// EL ÚNICO LUGAR QUE LE HABLA AL PROVEEDOR.
//
// 🔴 POR QUÉ SE SEPARÓ DE `enviarAvisos` (1-ene-2027), y es el mismo motivo que
// los andamios: el aviso de alta de un paciente también tiene que salir, y un
// segundo `fetch` al proveedor sería un segundo lugar donde arreglar el día que
// cambie la clave, la URL o el manejo del fallo. Lo que se repite no es el
// texto: es la decisión de NO LANZAR NUNCA, que es lo que protege a la reserva.
async function mandarElLote( mensajes: Mensaje[] ): Promise< boolean > {

  // 🔴 LA PUERTA DEL MODO `NINGUNO`, Y VA ARRIBA DE TODO A PROPÓSITO: en este
  // archivo hay UN SOLO `fetch` contra Resend —el de más abajo—, así que este
  // `return` es la única manera de no llegar a él. Puesta más abajo, cualquier
  // camino nuevo que alguien agregue la saltearía sin enterarse.
  //
  // ⚠ DEVUELVE `true`, Y ES MENTIRA A PROPÓSITO: el endpoint tiene que
  // comportarse igual que en producción, porque lo que la batería está midiendo
  // es el endpoint, no el correo. El costo está escrito entero arriba, donde
  // vive `AVISOS_SIN_SALIR`.
  if ( avisosApagados() ) {

    console.log(
      `avisos: MODO ${ AVISOS_SIN_SALIR } — ${ mensajes.length } aviso(s) NO se`
      + ' mandaron, y el cupo de Resend no se tocó',
    )

    return true
  }

  const clave = delEntorno( 'RESEND_API_KEY' )

  if ( !clave ) {
    console.error( 'avisos: no hay RESEND_API_KEY cargada' )
    return false
  }

  try {

    const respuesta = await fetch(
      RESEND_LOTE,
      {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${ clave }`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify( mensajes ),
      },
    )

    if ( !respuesta.ok ) {

      // El MOTIVO lo escribe el proveedor y viene en su respuesta. Sin él, un
      // fallo dice "no salió" y no dice por qué, que es la mitad inútil de un
      // registro.
      //
      // ⚠ Lo que se registra es la respuesta DE ELLOS, nunca los mensajes
      // nuestros: ahí no hay datos de ningún paciente, hay un texto de error.
      const motivoDelFallo = await respuesta.text()

      console.error(
        `avisos: el proveedor contestó ${ respuesta.status } — ${ motivoDelFallo }`,
      )

      return false
    }

    return true
  }
  catch {
    // Acá se cae la red, no el proveedor: el pedido nunca llegó a destino.
    console.error( 'avisos: no se pudo hablar con el proveedor' )
    return false
  }
}


// ── EL AVISO DE QUE SE CARGÓ UNA FICHA DE PACIENTE ──────────────────────────
//
// 🔴 POR QUÉ ESTE AVISO NO ES «UN MOTIVO MÁS» DE `armarMensajes`. `MotivoDelAviso`
// tiene dos valores y los dos hablan de un TURNO: `DatosDelAviso` exige hora,
// duración, tratamiento y profesional. Una ficha de paciente no tiene nada de
// eso. Meterlo como tercer motivo obligaría a inventar una hora y un
// tratamiento que no existen, y este proyecto ya paga caro los tipos que
// mienten sobre lo que contienen. Por eso tiene su propio tipo y su propio
// armador, y comparte lo que SÍ es común: los bloques, el escapado, la
// plantilla, los dos andamios y el envío.
//
// PARA QUÉ EXISTE, y es un control de un error que no falla con error: Cecilia
// carga la ficha escuchando los datos por teléfono. Una letra de más en el
// correo da una dirección QUE EXISTE, no rebota y pasa cualquier validación de
// formato —el encabezado de `paciente-del-panel` lo describe—, y a partir de
// ahí los avisos de esa persona le llegan a un desconocido. Este correo es la
// RELECTURA de lo que se tipeó.
//
// 🔴 Y ERA LA ÚNICA VENTANA QUE HABÍA: el sistema no sabía editar la ficha de
// un paciente —no existía ningún `update` sobre `pacientes`—, así que el
// momento del alta era el único en que el error es barato, porque la ficha
// todavía no tiene turnos colgando.
//
// 🏁 DESDE EL 2-ene-2027 YA NO ES LA ÚNICA: existe `POST /corregir-paciente`.
// Pero el motivo de arriba NO caducó, y por eso se conserva entero — sigue
// siendo la ventana BARATA. Corregir después obliga a buscar la ficha, y si
// entretanto el correo mal tipeado recibió un aviso, ese correo ya salió y no
// vuelve.
export type DatosDelAltaDePaciente = {
  nombre: string
  apellido: string
  // Puede no haber: `paciente-del-panel` acepta una ficha sin correo a
  // propósito, porque Cecilia carga gente que sólo dejó un teléfono.
  correo: string | null
  telefono: string
}


// 🔴 NO VIAJAN NI EL DNI NI LA FECHA DE NACIMIENTO, aunque el alta los acepte.
// Para lo que este correo tiene que lograr —releer el contacto que se tipeó—
// no hacen falta, y cada dato personal de más es un dato que sale del sistema
// hacia un buzón que no controlamos. Es la misma regla que ya decidió qué NO va
// en el correo del paciente.
function avisoDeAltaDePaciente( datos: DatosDelAltaDePaciente, remitente: string, destino: string ): Mensaje {

  const quien = `${ datos.nombre } ${ datos.apellido }`

  const renglones: RenglonDeFicha[] = [
    {
      etiqueta: 'Paciente',
      valor: quien,
    },
    {
      etiqueta: 'Teléfono',
      valor: datos.telefono,
    },
  ]

  // El renglón se escribe SIEMPRE, también cuando no hay correo, y dice que no
  // hay. Omitirlo dejaría las dos situaciones con la misma forma: la ficha sin
  // correo y la ficha cuyo correo se perdió por el camino.
  renglones.push( {
    etiqueta: 'Correo',
    valor: datos.correo ?? 'no dejó',
  } )

  const cuerpo: CuerpoDelCorreo = {
    titular: 'Se cargó una ficha de paciente nueva.',
    bloques: [
      {
        tipo: 'ficha',
        renglones: renglones,
      },
      {
        tipo: 'parrafo',
        texto: 'Es una relectura de lo que se tipeó: si el teléfono o el correo quedaron mal, conviene verlo ahora, antes de que la ficha tenga turnos.',
      },
    ],
    pie: FIRMA,
  }

  return {
    from: remitente,
    to: [ destino ],
    subject: `Ficha nueva — ${ quien }`,
    text: aTexto( cuerpo ),
    html: aHtml( cuerpo ),
  }
}


// 🔧 EXPORTADA PARA EL INSTRUMENTO, igual que `armarMensajes`:
// `tools/armar-prueba-correos.ts` la usa para mostrar el correo sin mandarlo.
export function armarAvisoDeAlta( datos: DatosDelAltaDePaciente ): Mensaje[] {

  const remitente = delEntorno( 'CORREO_REMITENTE' ) ?? REMITENTE_DE_PRUEBA
  const consultorio = delEntorno( 'CORREO_DEL_CONSULTORIO' )

  // 🔴 VA SÓLO AL CONSULTORIO, Y NO ES UN RECORTE: un alta no pertenece a
  // ningún profesional —no hay turno, así que no hay a quién— y el paciente no
  // tiene por qué enterarse de que lo anotaron en una agenda. Mandárselo a la
  // dirección recién tipeada tampoco probaría que existe: el caso que preocupa
  // es una dirección mal tipeada QUE EXISTE, y ésa no rebota.
  if ( !consultorio ) {
    console.error( 'avisos: falta CORREO_DEL_CONSULTORIO, el alta no se avisa' )
    return []
  }

  return conLosAndamiosPuestos( [
    avisoDeAltaDePaciente( datos, remitente, consultorio ),
  ] )
}


// Manda el aviso del alta. Como todo lo de este archivo, NUNCA lanza: una ficha
// ya cargada no se puede deshacer porque el correo no salga.
export async function enviarAvisoDeAlta(
  datos: DatosDelAltaDePaciente,
): Promise< boolean > {

  const mensajes = armarAvisoDeAlta( datos )

  if ( mensajes.length === 0 ) {
    return false
  }

  return await mandarElLote( mensajes )
}


// ─── EL AVISO DE QUE SE CORRIGIÓ UNA FICHA ───────────────────────────────────
//
// 🔴 PARA QUÉ EXISTE, y no es el mismo motivo que el del alta. El del alta es
// una RELECTURA: le muestra a Cecilia lo que acaba de tipear para que cace el
// dedo mientras la ficha todavía no tiene turnos. Éste es un RASTRO: dice que
// alguien tocó una ficha que ya existía, qué campos y quién. Las dos columnas
// `actualizado_en` y `actualizado_por` guardan lo mismo adentro de la base,
// pero nadie las mira — para verlas hay que entrar al Table Editor, que es el
// rodeo que el panel vino a eliminar.
//
// 🔴 VA SÓLO AL CONSULTORIO, igual que el alta y por el mismo motivo: el
// paciente no pidió el cambio —lo pidió por teléfono o en persona, y ya sabe
// que lo pidió— y mandárselo a la dirección recién corregida no probaría nada.
// El caso que preocupa sigue siendo una dirección mal tipeada QUE EXISTE.
export type DatosDeLaCorreccion = {
  nombre: string
  apellido: string
  // Los campos que CAMBIARON, con el valor NUEVO. Si viene vacío, no hay aviso
  // que mandar: lo decide el endpoint antes de llamar acá.
  cambios: RenglonDeFicha[]
  // Quién la corrigió, con nombre y apellido. Sale de `quienPide`, o sea del
  // token firmado, nunca del cuerpo del pedido.
  porQuien: string
}


// 🔴 EL VALOR VIEJO NO VIAJA, Y ES UNA DECISIÓN. Un aviso que dijera «el
// teléfono pasó de X a Y» duplicaría el dato personal en un buzón de Gmail que
// no controlamos: quedarían los dos números donde antes quedaba uno. Para lo
// que este correo tiene que lograr —avisar que la ficha cambió y contra qué
// quedó— el valor nuevo alcanza. El viejo, si alguna vez hace falta, está en
// el respaldo de esa noche.
function avisoDeCorreccion(
  datos: DatosDeLaCorreccion,
  remitente: string,
  destino: string,
): Mensaje {

  const quien = `${ datos.nombre } ${ datos.apellido }`

  const cuerpo: CuerpoDelCorreo = {
    titular: 'Se corrigió una ficha de paciente.',
    bloques: [
      {
        tipo: 'ficha',
        renglones: [
          {
            etiqueta: 'Paciente',
            valor: quien,
          },
          ...datos.cambios,
        ],
      },
      {
        tipo: 'parrafo',
        texto: `La corrigió ${ datos.porQuien }. Los valores de arriba son los`
          + ' que quedaron guardados; los campos que no figuran no se tocaron.',
      },
    ],
    pie: FIRMA,
  }

  return {
    from: remitente,
    to: [ destino ],
    subject: `Ficha corregida — ${ quien }`,
    text: aTexto( cuerpo ),
    html: aHtml( cuerpo ),
  }
}


// 🔧 EXPORTADA PARA EL INSTRUMENTO, igual que `armarMensajes` y
// `armarAvisoDeAlta`: `tools/armar-prueba-correos.ts` la usa para mostrar el
// correo sin mandarlo.
export function armarAvisoDeCorreccion(
  datos: DatosDeLaCorreccion,
): Mensaje[] {

  const remitente = delEntorno( 'CORREO_REMITENTE' ) ?? REMITENTE_DE_PRUEBA
  const consultorio = delEntorno( 'CORREO_DEL_CONSULTORIO' )

  if ( !consultorio ) {
    console.error(
      'avisos: falta CORREO_DEL_CONSULTORIO, la corrección no se avisa',
    )
    return []
  }

  return conLosAndamiosPuestos( [
    avisoDeCorreccion( datos, remitente, consultorio ),
  ] )
}


// Manda el aviso de la corrección. Como todo lo de este archivo, NUNCA lanza:
// una ficha ya corregida no se vuelve atrás porque el correo no salga.
export async function enviarAvisoDeCorreccion(
  datos: DatosDeLaCorreccion,
): Promise< boolean > {

  const mensajes = armarAvisoDeCorreccion( datos )

  if ( mensajes.length === 0 ) {
    return false
  }

  return await mandarElLote( mensajes )
}
