// INSTRUMENTO — las NUEVE variantes de correo, escritas a un archivo para poder
// mirarlas sin reservar un turno.
//
// PARA QUÉ EXISTE. Un correo no se juzga leyendo el código que lo arma: se
// juzga mirándolo. Y hasta hoy la única forma de ver uno era reservar un turno
// de verdad, lo que tiene dos costos: cada corrida de `probar-reservar.sh` deja
// dos o tres filas de prueba en la base real, y para comparar las variantes
// habría que provocar cada situación una por una.
//
// 🔑 IMPORTA `armarMensajes( … )` DE `avisos.ts` Y NO REARMA NADA. Es la regla
// que este proyecto ya pagó cuatro veces —el falso portero de la prueba del
// panel, el medidor de alineación, los dos tableros—: un instrumento que
// reimplementa lo que mide, MIENTE. Lo que se ve acá es exactamente lo que sale.
//
// QUÉ ESCRIBE, los dos en `pruebas/`:
//
//   correos.txt   Los doce textos, con su asunto y su destinatario adelante.
//                 Es el lado de arriba del `diff` que prueba que un refactor no
//                 cambió ni una frase.
//   correos.html  El índice: los doce correos, cada uno dentro de un marco de
//                 600 px, que es el ancho con el que se maqueta un correo.
//   correos/*.html  Cada correo SOLO, en su propio archivo, tal cual sale.
//
// 🔴 POR QUÉ CADA UNO EN SU ARCHIVO Y METIDO EN UN `<iframe>`, y no pegados
// adentro de una página: un correo es un documento ENTERO —trae su `<html>`, su
// `<head>` y su `<body>`—, y pegar diez documentos dentro de otro deja que los
// estilos del de afuera se mezclen con los de adentro. **El visor dejaría de
// mostrar lo que se manda**, que es la única cosa que tiene que hacer. Un
// `<iframe>` lo aísla igual que lo aísla un cliente de correo.
// 🔑 Y de paso queda lo que hace falta para juzgar una forma: **cada correo
// solo, en un archivo que se abre a tamaño real.**
//
// CÓMO SE CORRE, parado en la raíz del repo:
//
//   deno run --allow-env --allow-write tools/armar-prueba-correos.ts
//
// ⚠ EL ENTORNO SE FABRICA ACÁ ADENTRO, con valores de mentira. No lee el `.env`
// a propósito: este archivo se versiona y no tiene por qué saber ni la
// dirección real de Cecilia ni la de nadie.

import {
  armarAvisoDeAlta,
  armarAvisoDeCorreccion,
  armarMensajes,
  type DatosDelAltaDePaciente,
  type DatosDelAviso,
  type DatosDeLaCorreccion,
  type Mensaje,
  type MotivoDelAviso,
} from '../supabase/functions/_shared/avisos.ts'


// ── El entorno de mentira ────────────────────────────────────────────────────
//
// Son los mismos cuatro datos que `avisos.ts` busca en el entorno. Si alguno
// faltara, el correo saldría igual pero sin ese renglón, que es justamente la
// trampa que el archivo tiene documentada: lo que no está cargado no se nota
// hasta que alguien lee un correo.
//
// 🔴 `CORREO_DE_PRUEBA` NO SE SETEA, Y ES A PROPÓSITO. Con ese secreto puesto,
// `armarMensajes` reescribe los tres destinatarios a una sola casilla; acá
// queremos ver a quién va cada uno de verdad.

const ENTORNO_DE_MENTIRA: Record< string, string > = {
  'CORREO_REMITENTE': 'CB Odontología y Estética <turnos@avisos.ejemplo.com.ar>',
  'CORREO_DEL_CONSULTORIO': 'contacto@ejemplo.com.ar',
  'URL_MIS_TURNOS': 'https://ejemplo.com.ar/mis-turnos',
  'WHATSAPP_DEL_CONSULTORIO': '+54 342 000-0000',
}

for ( const [ nombre, valor ] of Object.entries( ENTORNO_DE_MENTIRA ) ) {
  Deno.env.set( nombre, valor )
}


// ── El turno de mentira ──────────────────────────────────────────────────────
//
// Los datos elegidos NO son neutros, y cada uno hace aparecer un renglón que
// con datos tibios no se vería:
//
//   motivoConsulta distinto de tratamiento  → el renglón «Vino por»
//   obraSocial con una condición en el nombre → el renglón «Cobertura», que es
//                                               el caso que el código usa para
//                                               explicar por qué no viaja al
//                                               paciente
//   tieneObservaciones en true              → el aviso de que hay observación
//
// ⚠ El correo del consultorio queda IGUAL al del profesional, como en
// producción hoy: así `armarMensajes` deduplica y salen DOS mensajes, no tres.
// El tercero diría exactamente lo mismo con otro destinatario.

const TURNO: DatosDelAviso = {
  turnoId: 428,
  inicio: '2026-11-23T12:00:00+00:00',
  duracionMin: 60,
  tratamiento: 'Limpieza',
  motivoConsulta: 'Ortodoncia',
  obraSocial: 'IAPOS EMBARAZADAS',
  canal: 'web',
  pacienteNombre: 'Rafaela',
  pacienteApellido: 'Giménez',
  pacienteCorreo: 'rafaela@ejemplo.com',
  // Inventado, y con el 555 que es la convención de número ficticio. Va con
  // diez dígitos y sin separadores porque así lo deja `telefonoNormalizado`,
  // que es lo que la base guarda: el visor tiene que mostrar el ancho REAL del
  // renglón, no uno maquillado.
  pacienteTelefono: '3425550123',
  profesionalNombre: 'Cecilia',
  profesionalApellido: 'Brassesco',
  profesionalCorreo: 'contacto@ejemplo.com.ar',
  tieneObservaciones: true,
}


// ── La ficha de mentira, para el aviso del alta ──────────────────────────────
//
// 🔑 VA APARTE DE LOS CINCO ESCENARIOS Y NO ADENTRO, a propósito: este aviso no
// habla de un turno, así que no tiene `motivo` ni hora ni profesional. Meterlo
// en la lista obligaría a que `Escenario` admitiera dos formas distintas, y la
// que no corresponde quedaría vacía en cada fila. Es el mismo argumento por el
// que en `avisos.ts` tiene su propio armador.
//
// El correo lleva una errata A PROPÓSITO —`gmial`— porque eso es exactamente lo
// que este aviso existe para que Cecilia vea.
//
// 🔴 EL TELÉFONO VA SIN GUIONES, Y ES LO QUE DIFERENCIABA AL VISOR DEL SISTEMA
// (medido el 1-ene-2027 comparando los dos correos en la misma casilla): el
// endpoint pasa lo tipeado por `telefonoNormalizado( … )` ANTES de guardarlo,
// así que al aviso le llega `3425550123` y no `342-5550123`. Con los guiones
// acá, el visor mostraba un renglón que el sistema no manda nunca — y un
// instrumento que no refleja lo que sale es exactamente lo que el encabezado de
// este archivo dice que no puede pasar.
const FICHA_NUEVA: DatosDelAltaDePaciente = {
  nombre: 'Marta',
  apellido: 'Quiroga',
  correo: 'marta.quiroga@gmial.com',
  telefono: '3425550123',
}


// ── La corrección de mentira, para el aviso de `corregir-paciente` ───────────
//
// 🔑 ES LA CONTINUACIÓN DE LA FICHA DE ARRIBA, a propósito: arregla justamente
// la errata que el aviso del alta existe para que Cecilia vea (`gmial` →
// `gmail`). Así los dos correos, leídos uno atrás del otro en la casilla,
// cuentan la historia completa que el sistema tiene que poder contar.
//
// 🔴 Y MUESTRA LA REGLA DE PRIVACIDAD DEL AVISO, que es lo que hay que poder
// juzgar mirándolo: el DNI figura como CAMBIADO pero su valor NO viaja. Si
// algún día alguien afloja esa regla, este renglón del visor lo delata.
const CORRECCION: DatosDeLaCorreccion = {
  nombre: 'Marta',
  apellido: 'Quiroga',
  cambios: [
    {
      etiqueta: 'Correo',
      valor: 'marta.quiroga@gmail.com',
    },
    {
      etiqueta: 'Teléfono',
      valor: '3425559988',
    },
    {
      etiqueta: 'DNI',
      valor: 'se corrigió',
    },
  ],
  porQuien: 'Cecilia Brassesco',
}


// ── Los cinco escenarios ─────────────────────────────────────────────────────
//
// Cinco y no diez porque cada uno devuelve DOS mensajes —el del paciente y el
// operativo—, y las diez variantes de contenido salen de estas cinco
// situaciones. La única repetida es el correo del paciente de los dos primeros:
// a él no le cambia nada que el turno lo haya cargado Cecilia a mano.
//
// ⚠ LOS DOS AVISOS DE FICHA NO ESTÁN ACÁ y por eso los correos son DOCE, no
// diez: viven aparte, en `FICHA_NUEVA` y en `CORRECCION`, porque ninguno de los
// dos habla de un turno.
//
// 🔑 `inicioAvisado` ES EL DATO QUE DECIDE QUÉ CLASE DE AVISO ES, y por eso los
// escenarios se distinguen por él y no por un campo nuevo:
//
//   vacío                      → nunca se le avisó        → «quedó agendado»
//   distinto de `inicio`       → se le avisó otra hora     → «cambió el horario»
//   igual a `inicio`           → se le avisó esta hora, y
//                                algo cambió igual         → «hubo un cambio»

type Escenario = {
  nombre: string
  porQue: string
  datos: DatosDelAviso
  motivo: MotivoDelAviso
}

const ESCENARIOS: Escenario[] = [
  {
    nombre: 'A · Turno nuevo, reservado por la web',
    porQue: 'El caso más común: una paciente saca un turno sola.',
    datos: TURNO,
    motivo: 'reserva',
  },
  {
    nombre: 'B · Turno nuevo, cargado a mano en el panel',
    porQue: 'Cambia SÓLO el aviso operativo: el titular no puede decir «por la web».',
    datos: {
      ...TURNO,
      canal: 'manual',
    },
    motivo: 'reserva',
  },
  {
    nombre: 'C · Le movieron la hora',
    porQue: 'El correo tiene que dejar claro que REEMPLAZA al anterior, o la paciente cree que tiene dos turnos.',
    datos: {
      ...TURNO,
      inicioAvisado: '2026-11-23T10:30:00+00:00',
    },
    motivo: 'reserva',
  },
  {
    nombre: 'D · Le cambiaron otro dato',
    porQue: 'La hora avisada es la misma y algo cambió igual. No sabemos QUÉ, así que no se nombra.',
    datos: {
      ...TURNO,
      inicioAvisado: '2026-11-23T12:00:00+00:00',
    },
    motivo: 'reserva',
  },
  {
    nombre: 'E · Cancelado',
    porQue: 'Ni el motivo de consulta ni la cobertura viajan: lo que importa es el hueco que se libera.',
    datos: {
      ...TURNO,
      motivoConsulta: null,
      obraSocial: null,
      canal: null,
      inicioAvisado: '2026-11-23T12:00:00+00:00',
    },
    motivo: 'cancelacion',
  },
]


// ── La URL del logo, de la nube a la carpeta ─────────────────────────────────
//
// En un correo la imagen va por URL absoluta: no hay otra opción, porque el
// que lo abre no tiene nuestros archivos. Pero para ITERAR la forma, esperar un
// `git push` y unos minutos de Cloudflare por cada cambio no se sostiene, así
// que acá esa dirección se cambia por la ruta a la copia del repo.
//
// ⚠ Las dos tienen que seguir empalmando a mano: el día que cambie la de
// `avisos.ts`, esta constante se cambia con ella. No hay nada que avise.

const LOGO_EN_LA_NUBE = 'https://cbodontologiayestetica.com.ar/brand/logo/png/'
// ⚠ DOS niveles, no uno: los correos viven en `pruebas/correos/`, así que para
// llegar a `brand/` hay que subir dos veces. Con uno solo la imagen no carga y
// el correo se ve con el ícono de imagen rota — que es, de paso, exactamente lo
// que ve quien tiene las imágenes bloqueadas.
const LOGO_EN_EL_REPO = '../../brand/logo/png/'


// ── Armar los textos ─────────────────────────────────────────────────────────

function comoTexto(): string {

  const partes: string[] = [
    'LOS DOCE CORREOS, EN TEXTO',
    'Generado por tools/armar-prueba-correos.ts — no se edita a mano.',
    '',
  ]

  for ( const escenario of ESCENARIOS ) {

    const mensajes = armarMensajes( escenario.datos, escenario.motivo )

    partes.push(
      '',
      '═══════════════════════════════════════════════════════════════',
      escenario.nombre,
      `(${ escenario.porQue })`,
      '═══════════════════════════════════════════════════════════════',
    )

    for ( const mensaje of mensajes ) {
      partes.push(
        '',
        '───────────────────────────────────────────────────────────────',
        `Para:    ${ mensaje.to.join( ', ' ) }`,
        `Asunto:  ${ mensaje.subject }`,
        '───────────────────────────────────────────────────────────────',
        mensaje.text,
      )
    }
  }

  // El aviso del alta, que cierra la lista. Sale del MISMO armador que usa el
  // endpoint, igual que los diez de arriba: un instrumento que reimplementa lo
  // que mide, miente.
  partes.push(
    '',
    '═══════════════════════════════════════════════════════════════',
    'F. FICHA NUEVA — el alta de un paciente cargada desde el panel',
    '(no habla de ningún turno: es la relectura de lo que se tipeó)',
    '═══════════════════════════════════════════════════════════════',
  )

  for ( const mensaje of armarAvisoDeAlta( FICHA_NUEVA ) ) {
    partes.push(
      '',
      '───────────────────────────────────────────────────────────────',
      `Para:    ${ mensaje.to.join( ', ' ) }`,
      `Asunto:  ${ mensaje.subject }`,
      '───────────────────────────────────────────────────────────────',
      mensaje.text,
    )
  }

  // El aviso de la corrección, que es el que cierra la lista desde el
  // 2-ene-2027. Mismo criterio que el del alta: sale del armador de verdad.
  partes.push(
    '',
    '═══════════════════════════════════════════════════════════════',
    'G. FICHA CORREGIDA — alguien del plantel arregló un dato',
    '(es el RASTRO: qué campos cambiaron y quién los cambió)',
    '═══════════════════════════════════════════════════════════════',
  )

  for ( const mensaje of armarAvisoDeCorreccion( CORRECCION ) ) {
    partes.push(
      '',
      '───────────────────────────────────────────────────────────────',
      `Para:    ${ mensaje.to.join( ', ' ) }`,
      `Asunto:  ${ mensaje.subject }`,
      '───────────────────────────────────────────────────────────────',
      mensaje.text,
    )
  }

  partes.push( '' )

  return partes.join( '\n' )
}


// ── Armar la página para mirarlos ────────────────────────────────────────────
//
// Cada correo va dentro de un marco de 600 px, que es el ancho del cuerpo de un
// correo: mirarlo al ancho de la pantalla no dice nada de cómo se va a ver.
//
// ⚠ MIENTRAS NO HAYA HTML, cada correo se muestra en texto preformateado. No es
// un adorno: así este archivo sirve desde hoy, y el día que la plantilla exista
// se ve la de verdad sin tocar el instrumento.
//
// 🔴 Y ESTA PÁGINA NO ES GMAIL. Sirve para iterar la forma, NUNCA para aprobarla:
// Gmail recorta estilos, bloquea imágenes y da vuelta colores, y nada de eso se
// ve acá. La aprobación es con el correo recibido en el teléfono.

function escaparHtml( texto: string ): string {

  return texto
    .replaceAll( '&', '&amp;' )
    .replaceAll( '<', '&lt;' )
    .replaceAll( '>', '&gt;' )
}


// El estilo del VISOR, que no es el del correo: éste sólo pinta el marco de
// alrededor. Va en un texto de varias líneas —las comillas inclinadas— en vez de
// un renglón por propiedad, para que se lea como el CSS que es.
//
// El ancho de 600 px es el único número que importa acá: es el ancho del cuerpo
// de un correo, y mirar uno al ancho de la pantalla no dice nada de cómo se ve.
const ESTILO_DEL_VISOR = `  <style>
    body {
      margin: 0;
      padding: 32px 16px;
      background: #E8E6E1;
      font: 14px/1.5 system-ui, sans-serif;
      color: #33322F;
    }

    h1,
    h2,
    .porque,
    .aviso,
    .sobre {
      max-width: 600px;
      margin-left: auto;
      margin-right: auto;
    }

    h1 {
      font-size: 20px;
    }

    h2 {
      font-size: 16px;
      margin-top: 40px;
      margin-bottom: 4px;
    }

    .aviso {
      margin-bottom: 24px;
      padding: 12px 16px;
      background: #FFF;
      border-left: 4px solid #B08D57;
    }

    .porque {
      margin-bottom: 12px;
      color: #5A5853;
    }

    .sobre {
      margin-bottom: 32px;
    }

    .cabecera {
      padding: 8px 12px;
      background: #33322F;
      color: #FAF7F2;
      font-size: 12px;
    }

    .cabecera span {
      display: inline-block;
      width: 52px;
      color: #B08D57;
    }

    /* El iframe NO se ajusta solo al contenido: sin JavaScript no hay forma, y
       un correo real tampoco se ve de una sola mirada. Alto generoso y scroll
       propio. */
    .marco {
      display: block;
      width: 100%;
      height: 820px;
      background: #FFF;
      border: 0;
    }

    .solo {
      margin: 6px 0 0;
      font-size: 12px;
      text-align: right;
    }

    .solo a {
      color: #896D41;
    }

    pre {
      margin: 0;
      padding: 20px;
      white-space: pre-wrap;
      font: 13px/1.6 ui-monospace, monospace;
    }
  </style>`


// El nombre de archivo de un correo: `A-1-paciente.html`. Lleva la letra del
// escenario adelante para que el orden alfabético sea el orden de la lista.
function nombreDelArchivo( escenario: Escenario, numero: number, destino: string ): string {

  const letra = escenario.nombre.slice( 0, 1 )
  const quien = destino.includes( 'rafaela' ) ? 'paciente' : 'operativo'

  return `${ letra }-${ numero }-${ quien }.html`
}


// UN CORREO, ESCRITO A SU ARCHIVO Y ENVUELTO EN SU SOBRE.
//
// 🔑 SE EXTRAJO EL 1-ene-2027 porque el aviso del alta necesitaba exactamente
// esto y copiarlo habría dejado dos lugares donde arreglar el visor. No es una
// mejora de estilo: la versión copiada es la que se olvida de actualizar.
async function escribirYEnvolver( mensaje: Mensaje, archivo: string ): Promise< string[] > {

  // Mientras no haya HTML, el archivo lleva el texto preformateado. Así el
  // visor sirve desde el primer día y no hay dos caminos que mantener.
  const documento = mensaje.html
    ? mensaje.html.replaceAll( LOGO_EN_LA_NUBE, LOGO_EN_EL_REPO )
    : `<!doctype html>
<html lang="es">
<head><meta charset="utf-8"><title>Sin diseño todavía</title></head>
<body style="margin:0;background:#FFF">
<pre style="margin:0;padding:20px;white-space:pre-wrap;font:13px/1.6 ui-monospace,monospace">${ escaparHtml( mensaje.text ) }</pre>
</body>
</html>`

  await Deno.writeTextFile( `pruebas/correos/${ archivo }`, documento )

  return [
    '<div class="sobre">',
    '  <div class="cabecera">',
    `    <span>Para</span> ${ escaparHtml( mensaje.to.join( ', ' ) ) }<br>`,
    `    <span>Asunto</span> ${ escaparHtml( mensaje.subject ) }`,
    '  </div>',
    `  <iframe class="marco" src="correos/${ archivo }" title="${ escaparHtml( mensaje.subject ) }"></iframe>`,
    `  <p class="solo"><a href="correos/${ archivo }">abrir este correo solo →</a></p>`,
    '</div>',
  ]
}


async function comoPagina(): Promise< string > {

  await Deno.mkdir( 'pruebas/correos', { recursive: true } )

  const bloques: string[] = []

  for ( const escenario of ESCENARIOS ) {

    const mensajes = armarMensajes( escenario.datos, escenario.motivo )

    bloques.push(
      `<h2>${ escaparHtml( escenario.nombre ) }</h2>`,
      `<p class="porque">${ escaparHtml( escenario.porQue ) }</p>`,
    )

    let numero = 0

    for ( const mensaje of mensajes ) {

      numero = numero + 1

      const archivo = nombreDelArchivo( escenario, numero, mensaje.to[ 0 ] )

      bloques.push( ...await escribirYEnvolver( mensaje, archivo ) )
    }
  }

  // El aviso del alta, que no sale de ningún escenario. Su nombre de archivo se
  // escribe acá y no en `nombreDelArchivo( … )`: esa función deduce la letra del
  // nombre del escenario y acá no hay escenario del que deducirla.
  for ( const mensaje of armarAvisoDeAlta( FICHA_NUEVA ) ) {

    bloques.push(
      '<h2>F. Ficha nueva</h2>',
      '<p class="porque">el alta de un paciente cargada desde el panel — no habla de ningún turno</p>',
    )

    bloques.push( ...await escribirYEnvolver( mensaje, 'F-1-operativo.html' ) )
  }

  for ( const mensaje of armarAvisoDeCorreccion( CORRECCION ) ) {

    bloques.push(
      '<h2>G. Ficha corregida</h2>',
      '<p class="porque">el rastro de que alguien del plantel tocó una ficha que ya existía — el valor del DNI NO viaja, sólo la noticia de que cambió</p>',
    )

    bloques.push( ...await escribirYEnvolver( mensaje, 'G-1-operativo.html' ) )
  }

  return [
    '<!doctype html>',
    '<html lang="es">',
    '<head>',
    '  <meta charset="utf-8">',
    '  <title>Los doce correos — CB Odontología</title>',
    ESTILO_DEL_VISOR,
    '</head>',
    '<body>',
    '  <h1>Los doce correos</h1>',
    '  <div class="aviso">',
    '    <strong>Esto no es Gmail.</strong> Sirve para iterar la forma, nunca para',
    '    aprobarla: Gmail recorta estilos, bloquea las imágenes y da vuelta los',
    '    colores. La aprobación es con el correo recibido en el teléfono.',
    '  </div>',
    ...bloques,
    '</body>',
    '</html>',
    '',
  ].join( '\n' )
}

// ── MODO MANDAR — los doce, a una casilla real ───────────────────────────────
//
// PARA QUÉ EXISTE. El visor de arriba lo dice con todas las letras: no es
// Gmail. No recorta estilos, no bloquea imágenes y no da vuelta los colores.
// La forma de un correo se APRUEBA con el correo recibido, y hasta hoy la única
// manera de recibir uno era reservar un turno de verdad.
//
// 🔑 LO MANDA EL MISMO ARCHIVO QUE LO ARMA, Y NO ES COMODIDAD. Un instrumento
// que manda algo distinto de lo que muestra hace aprobar una forma que no es la
// que sale. Acá los diez del turno salen de `armarMensajes( … )` y el del alta
// de `armarAvisoDeAlta( … )`, igual que en
// producción, y de la respuesta sólo se mira si el proveedor los aceptó.
//
// 🔴 QUÉ CAMBIA RESPECTO DEL MODO NORMAL, y es TODO lo que cambia:
//
//   CORREO_REMITENTE   pasa a ser el REAL. No es un lujo: el proveedor sólo
//                      entrega desde un dominio verificado, así que con el de
//                      mentira el pedido entero rebota.
//   URL_MIS_TURNOS     pasa a ser el REAL, porque A DÓNDE APUNTA EL BOTÓN es
//                      una de las cosas que se van a mirar en Gmail.
//   CORREO_DE_PRUEBA   SE SETEA — al revés que en el modo normal, que lo deja
//                      vacío a propósito. Con él puesto, `armarMensajes`
//                      redirige los doce a una sola casilla: es el mismo
//                      mecanismo que hoy desvía los avisos en producción, y
//                      por eso no hay que escribir ni una línea para lograrlo.
//
// ⚠ LOS DOS VALORES REALES ESTÁN ESCRITOS ACÁ Y NO SON UN SECRETO FILTRADO: el
// remitente va en cada correo que recibe una paciente y la URL es una página
// del sitio. Lo que NO se escribe nunca es la casilla que recibe —una dirección
// de una persona—, y por eso sale del entorno.
//
// ⚠ Y NO escribe los archivos del visor. Con los destinatarios redirigidos a
// una sola casilla, `nombreDelArchivo( … )` ya no puede distinguir el correo
// del paciente del operativo y los nombraría mal. Un modo manda, el otro
// muestra.
//
// CÓMO SE CORRE, parado en la raíz del repo:
//
//   set -a && source .env && set +a
//   deno run --allow-env --allow-net tools/armar-prueba-correos.ts --mandar

const ENTORNO_PARA_MANDAR: Record< string, string > = {
  'CORREO_REMITENTE': 'CB Odontología y Estética <turnos@avisos.cbodontologiayestetica.com.ar>',
  'URL_MIS_TURNOS': 'https://cbodontologiayestetica.com.ar/mis-turnos',
  'CORREO_DEL_CONSULTORIO': 'contacto@cbodontologiayestetica.com.ar',
  'WHATSAPP_DEL_CONSULTORIO': '+54 9 342 629-3920',
}

const RESEND_LOTE = 'https://api.resend.com/emails/batch'


async function mandarLosNueve(): Promise< void > {

  const clave = Deno.env.get( 'RESEND_API_KEY' )
  const casilla = Deno.env.get( 'CORREO_DE_PRUEBA' )

  if ( clave === undefined ) {
    console.error( '🔴 Falta RESEND_API_KEY en el entorno.' )
    console.error( '   Corré primero:  set -a && source .env && set +a' )
    Deno.exit( 1 )
  }

  if ( casilla === undefined ) {
    console.error( '🔴 Falta CORREO_DE_PRUEBA en el entorno — es la casilla que va a recibir los doce.' )
    console.error( '   Corré primero:  set -a && source .env && set +a' )
    Deno.exit( 1 )
  }

  // El entorno de verdad se instala ENCIMA del de mentira, y tiene que pasar
  // antes de llamar a `armarMensajes( … )`: ahí adentro se leen los tres.
  for ( const [ nombre, valor ] of Object.entries( ENTORNO_PARA_MANDAR ) ) {
    Deno.env.set( nombre, valor )
  }

  Deno.env.set( 'CORREO_DE_PRUEBA', casilla )

  // 🔴 EL CORREO DEL PROFESIONAL TAMBIÉN PASA A SER EL REAL, y no es una cosa
  // de destinatarios: `avisos.ts` manda la copia al consultorio SÓLO si difiere
  // del correo del profesional. Hoy en producción los dos son el mismo valor,
  // así que sale UN aviso operativo y no dos. Con el de mentira acá, la prueba
  // mandaría QUINCE mensajes donde el sistema manda diez.

  const lote = []

  for ( const escenario of ESCENARIOS ) {

    const datos = {
      ...escenario.datos,
      profesionalCorreo: ENTORNO_PARA_MANDAR[ 'CORREO_DEL_CONSULTORIO' ],
    }

    for ( const mensaje of armarMensajes( datos, escenario.motivo ) ) {
      lote.push( mensaje )
    }
  }

  // El aviso del alta también se manda: si no, el único correo que no se
  // probaría en la casilla real sería justamente el nuevo.
  for ( const mensaje of armarAvisoDeAlta( FICHA_NUEVA ) ) {
    lote.push( mensaje )
  }

  // Y el de la corrección, por el mismo motivo: el correo nuevo es justo el que
  // no se puede dejar sin probar en una casilla real.
  for ( const mensaje of armarAvisoDeCorreccion( CORRECCION ) ) {
    lote.push( mensaje )
  }

  console.log( `Mandando ${ lote.length } correos a la casilla de prueba…` )
  console.log( '' )

  const respuesta = await fetch(
    RESEND_LOTE,
    {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${ clave }`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify( lote ),
    },
  )

  const cuerpo = await respuesta.text()

  if ( respuesta.ok === false ) {
    console.error( `🔴 El proveedor rechazó el lote — HTTP ${ respuesta.status }` )
    console.error( cuerpo )
    Deno.exit( 1 )
  }

  console.log( `✓ HTTP ${ respuesta.status } — el proveedor aceptó el lote` )
  console.log( '' )
  console.log( 'QUÉ MIRAR EN GMAIL, y en este orden:' )
  console.log( '  1. En la lista, SIN abrir: el remitente y el asunto.' )
  console.log( '  2. Abierto en el teléfono: que el logo cargue y que nada se salga de ancho.' )
  console.log( '  3. Con las imágenes BLOQUEADAS: que el banner se siga entendiendo.' )
  console.log( '  4. En modo oscuro: que no quede texto oscuro sobre fondo oscuro.' )
  console.log( '  5. El botón «ver mis turnos»: a dónde apunta de verdad.' )
  console.log( '' )
  console.log( '⚠ Gmail AGRUPA por asunto: tres asuntos se repiten entre los doce,' )
  console.log( '  así que algunos van a entrar dentro de una conversación ya abierta.' )
}


// ── Qué hace cuando se lo corre ──────────────────────────────────────────────
//
// Dos modos, y el flag los separa. El de mandar NO escribe los archivos del
// visor, por el motivo que está escrito arriba.

const HAY_QUE_MANDAR = Deno.args.includes( '--mandar' )

if ( HAY_QUE_MANDAR ) {

  await mandarLosNueve()

}
else {

  await Deno.writeTextFile( 'pruebas/correos.txt', comoTexto() )
  await Deno.writeTextFile( 'pruebas/correos.html', await comoPagina() )

  console.log( '✓ pruebas/correos.txt' )
  console.log( '✓ pruebas/correos.html' )
  console.log( '✓ pruebas/correos/ — un archivo por correo' )
  console.log( '' )
  console.log( `  ${ ESCENARIOS.length } escenarios · abrilos con:` )
  console.log( '    code pruebas/correos.txt' )
  console.log( '    open pruebas/correos.html' )
  console.log( '' )
  console.log( '  Para MANDARLOS a una casilla real:' )
  console.log( '    set -a && source .env && set +a' )
  console.log( '    deno run --allow-env --allow-net tools/armar-prueba-correos.ts --mandar' )
}
