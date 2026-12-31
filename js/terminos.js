// EL MURO DE CONSENTIMIENTO (consent gate) — la ventana del primer ingreso.
//
// QUÉ HACE ESTE ARCHIVO, en una línea: entre que alguien entra con Google y
// que el sitio le muestre algo, pregunta si ya aceptó el aviso de privacidad y
// —si no— no lo deja pasar hasta que lo acepte o lo rechace.
//
// LA FORMA LA DECIDIÓ JUAN, y es la de un contrato de adhesión de cualquier
// sitio: el texto completo a la vista, una casilla vacía, «Aceptar» apagado
// hasta tildarla, y «Rechazar» como única otra salida.
//
// 🔴 POR QUÉ EL TEXTO VIENE DE `/privacidad` Y NO ESTÁ ESCRITO ACÁ. Son dos
// destinos del MISMO texto: la página legal y esta ventana. Si estuviera
// escrito en los dos lados, el día que se corrija uno el otro queda viejo — y
// la constancia que guarda el portero diría que alguien aceptó un texto que no
// es el que leyó. Una sola fuente, y el chequeo
// `tools/verificar-version-de-terminos.py` la ata a la versión del servidor.
//
// 🔴 POR QUÉ NO ALCANZA CON ESTA VENTANA, dicho acá para que nadie la lea como
// la cerradura: un tilde en una pantalla no frena a nadie que le hable al
// portero con su token. La validación del lado del cliente no es un control
// (client-side validation is not a control). La cerradura está en
// `POST /reservar`, que contesta 403 sin constancia. Esta ventana hace que ese
// 403 no le pase nunca a una persona de verdad.
//
// ⚠️ Y LO QUE ESTE ARCHIVO NO DECIDE: qué pantalla se dibuja después. Eso lo
// sabe cada página, igual que con `auth.js`. Acá sólo se contesta «pasó» o «no
// pasó».


// De acá salen las dos respuestas. `SUPABASE_URL` y `SUPABASE_CLAVE_PUBLICA`
// las declara `js/auth.js`, que se carga antes.
const DIRECCION_YA_ACEPTE = SUPABASE_URL + '/functions/v1/ya-acepte';

const DIRECCION_ACEPTAR = SUPABASE_URL + '/functions/v1/aceptar-terminos';

// La página que tiene el texto. Va sin extensión, como el resto de los enlaces
// del sitio.
const DIRECCION_DEL_AVISO = '/privacidad';

// 🔑 DÓNDE SE ANOTA QUE ALGUIEN RECHAZÓ, Y POR QUÉ HACE FALTA ANOTARLO.
// Rechazar cierra la sesión, y cerrar la sesión RECARGA la página (ver
// `salirDeLaSesion` en `auth.js`). Después de esa recarga el sitio vuelve a
// mostrar «Entrá con Google» y, sin esta marca, no habría ni una palabra que
// explique qué pasó: se leería como que el sitio se rompió.
//
// Va en `sessionStorage` porque sobrevive a la recarga y muere con la pestaña,
// que es exactamente lo que dura el motivo de mostrar el mensaje.
const MARCA_DE_RECHAZO = 'cb.rechazo';


// Las partes de la ventana. Se buscan una sola vez.
const cartelDeTerminos = document.querySelector( '#cartel-terminos' );


/**
 * Le pregunta al portero si esta cuenta ya aceptó la versión vigente.
 *
 * Devuelve `true`, `false`, o `null` si el pedido falló.
 *
 * 🔴 EL `null` NO SE PUEDE COLAPSAR EN `false`, y es el cuidado que importa de
 * esta función: un error de red contestado como «no aceptó» le abriría la
 * ventana a alguien que YA ACEPTÓ. Pedirle dos veces lo mismo a un paciente es
 * el modo de falla que no se detecta, porque nada se rompe.
 */
async function preguntarSiYaAcepto() {

  let respuesta;

  try {
    respuesta = await fetch(
      DIRECCION_YA_ACEPTE,
      {
        headers: {
          'apikey': SUPABASE_CLAVE_PUBLICA,
          'Authorization': 'Bearer ' + tokenDeLaSesion()
        }
      }
    );
  } catch ( falla ) {
    console.error( 'No se pudo preguntar por el consentimiento:', falla );
    return null;
  }

  if ( !respuesta.ok ) {
    console.error( 'La pregunta por el consentimiento falló. Estado:', respuesta.status );
    return null;
  }

  const contesto = await respuesta.json();

  return contesto.aceptado === true;
}


/**
 * Trae el texto legal de `/privacidad` y lo devuelve listo para insertar.
 *
 * Devuelve el nodo del artículo, o `null` si no se pudo traer.
 *
 * 🔒 POR QUÉ `DOMParser` Y NO `innerHTML`. Son dos cosas distintas: `innerHTML`
 * EJECUTA lo que le pegues —un `<script>`, un `onload=`—; `DOMParser` arma un
 * documento aparte que no corre nada. Acá el texto es nuestro y es estático, así
 * que el riesgo real es cero; se hace igual porque la regla del proyecto es que
 * el HTML que viene de afuera del archivo nunca se pega como HTML. Una regla
 * que se saltea «cuando no hace falta» deja de ser una regla.
 *
 * `importNode` es lo que trae el nodo del documento de `DOMParser` a ÉSTE.
 * Sin él, un nodo de otro documento no se puede insertar.
 */
async function traerElTextoLegal() {

  let respuesta;

  try {
    respuesta = await fetch( DIRECCION_DEL_AVISO );
  } catch ( falla ) {
    console.error( 'No se pudo traer el aviso de privacidad:', falla );
    return null;
  }

  if ( !respuesta.ok ) {
    console.error( 'El aviso de privacidad no se pudo leer. Estado:', respuesta.status );
    return null;
  }

  const comoTexto = await respuesta.text();

  const documentoAparte = new DOMParser().parseFromString( comoTexto, 'text/html' );

  const articulo = documentoAparte.querySelector( '#texto-legal' );

  // ⚠️ Si alguien le cambió el `id` al artículo, acá no hay texto que mostrar.
  // `tools/verificar-version-de-terminos.py` también lo caza antes de publicar.
  if ( articulo === null ) {
    console.error( 'El aviso no tiene su #texto-legal.' );
    return null;
  }

  return document.importNode( articulo, true );
}


/**
 * Deja la constancia en el portero. Devuelve `true` si quedó asentada.
 *
 * ⚠️ NO MANDA CUERPO, y es a propósito: el correo sale del token y la versión
 * del texto la pone el servidor. Si la versión viajara desde acá, un cliente
 * podría dejar asentado que aceptó un texto que nunca vio — y esa fila es
 * justamente la que después se muestra como prueba.
 */
async function asentarLaAceptacion() {

  let respuesta;

  try {
    respuesta = await fetch(
      DIRECCION_ACEPTAR,
      {
        method: 'POST',
        headers: {
          'apikey': SUPABASE_CLAVE_PUBLICA,
          'Authorization': 'Bearer ' + tokenDeLaSesion()
        }
      }
    );
  } catch ( falla ) {
    console.error( 'No se pudo asentar la aceptación:', falla );
    return false;
  }

  if ( !respuesta.ok ) {
    console.error( 'La aceptación no quedó asentada. Estado:', respuesta.status );
    return false;
  }

  return true;
}


// 🔴 LOS OYENTES DE LA VENTANA SE ENGANCHAN UNA SOLA VEZ, ACÁ, Y NO CADA VEZ
// QUE SE ABRE. Es un arreglo del 31-12-2026, encontrado probando la pieza en el
// navegador: la primera versión los enganchaba adentro de la función que abre,
// y el muro SE PUEDE ABRIR DOS VECES en la misma página —`js/confirmar.js` lo
// reabre cuando `POST /reservar` contesta 403—. Con los oyentes adentro, la
// segunda apertura dejaba DOS oyentes en «Aceptar» y un solo toque mandaba dos
// pedidos al portero.
//
// 🔑 Y ÉSTA ES LA PIEZA QUE LO HACE POSIBLE: la función que termina el `await`
// de quien abrió la ventana se guarda acá, y los oyentes de abajo la llaman. Es
// el puente entre dos formas de esperar — un `<dialog>` avisa llamando
// funciones, y quien lo abrió espera con `await`.
let terminarLaEspera = null;


if ( cartelDeTerminos !== null ) {

  const tilde = cartelDeTerminos.querySelector( '#terminos-tilde' );
  const aceptar = cartelDeTerminos.querySelector( '#terminos-aceptar' );
  const rechazar = cartelDeTerminos.querySelector( '#terminos-rechazar' );
  const aviso = cartelDeTerminos.querySelector( '#terminos-aviso' );

  // 🔴 EL BOTÓN NACE APAGADO Y LO ENCIENDE EL TILDE. La casilla vacía por
  // defecto es la decisión de Juan y además es lo que la ley pide: una casilla
  // premarcada no es consentimiento, porque nadie hizo nada.
  tilde.addEventListener( 'change', () => {
    aceptar.disabled = !tilde.checked;
  } );

  aceptar.addEventListener( 'click', async () => {

    // Mientras viaja el pedido, el botón se apaga: dos toques seguidos
    // mandarían dos veces. El portero los aguanta —aceptar dos veces es
    // aceptar— pero el que mira la pantalla no tiene por qué saberlo.
    aceptar.disabled = true;
    aviso.hidden = true;

    const quedoAsentado = await asentarLaAceptacion();

    // 🔴 SI NO SE PUDO ASENTAR, LA VENTANA NO SE CIERRA. Cerrarla dejaría a
    // alguien adentro creyendo que aceptó, sin constancia en la base — y el
    // próximo pedido al portero le daría un 403 que no se explica solo.
    if ( !quedoAsentado ) {
      aviso.hidden = false;
      aviso.textContent =
        'No pudimos registrar tu aceptación. Probá de nuevo, o escribinos por WhatsApp.';
      aceptar.disabled = false;
      return;
    }

    cartelDeTerminos.close();

    terminarLaEspera( 'ok' );
  } );

  rechazar.addEventListener( 'click', () => {
    cartelDeTerminos.close();
    terminarLaEspera( 'rechazó' );
  } );

  // 🔴 ESTA VENTANA NO SE CIERRA CON ESCAPE, al revés que el cartel de cancelar
  // un turno. No es una inconsistencia: cerrarla sin contestar dejaría a alguien
  // ADENTRO del sistema, con sesión abierta y sin consentimiento, que es
  // exactamente el estado que el muro existe para impedir. Las dos únicas
  // salidas son los dos botones.
  //
  // `cancel` es el evento que el navegador dispara con Escape; cortarlo con
  // `preventDefault` es lo que la documentación indica para un diálogo que no se
  // puede descartar.
  cartelDeTerminos.addEventListener( 'cancel', ( evento ) => {
    evento.preventDefault();
  } );

  // ⚠️ Y TAMPOCO SE CIERRA TOCANDO EL FONDO, y la ausencia es la decisión: el
  // cartel de cancelar SÍ tiene ese enganche, y acá no se copia. No hace falta
  // escribir nada para lograrlo —un `<dialog>` no se cierra solo por el fondo—,
  // pero sí hace falta decirlo, o la próxima lectura va a pensar que se olvidó.
}


/**
 * Abre la ventana y espera a que la persona conteste.
 *
 * Devuelve `'ok'` si aceptó y quedó asentado, o `'rechazó'`.
 *
 * ⚠️ LA VENTANA SE REABRE SIEMPRE EN BLANCO: el tilde vuelve a cero y el botón
 * a apagado. Si no se repusieran, una segunda apertura heredaría el tilde
 * marcado de la primera — y un tilde que la persona no tocó en ESTA vuelta no
 * es consentimiento.
 */
function esperarLaRespuesta() {

  const tilde = cartelDeTerminos.querySelector( '#terminos-tilde' );

  tilde.checked = false;
  cartelDeTerminos.querySelector( '#terminos-aceptar' ).disabled = true;
  cartelDeTerminos.querySelector( '#terminos-aviso' ).hidden = true;

  return new Promise( ( resolver ) => {

    terminarLaEspera = resolver;

    cartelDeTerminos.showModal();
  } );
}


/**
 * EL MURO. Lo llaman las tres páginas, en sus dos puntos de entrada.
 *
 * Devuelve:
 *   · `'ok'`      — ya había aceptado, o acaba de aceptar. Se sigue.
 *   · `'rechazó'` — contestó que no. ESTA FUNCIÓN YA CERRÓ LA SESIÓN: quien
 *                   llama no tiene que hacer nada más que no seguir.
 *   · `'falló'`   — no se pudo saber. Quien llama muestra su propio aviso.
 */
async function pasarElMuro() {

  const yaAcepto = await preguntarSiYaAcepto();

  if ( yaAcepto === null ) {
    return 'falló';
  }

  if ( yaAcepto ) {
    return 'ok';
  }

  const texto = await traerElTextoLegal();

  // 🔴 SI EL TEXTO NO LLEGA, EL MURO FALLA CERRADO. No se abre una ventana
  // vacía ni se deja pasar «porque el texto no cargó»: sin el aviso a la vista
  // no hay consentimiento válido —el art. 985 del Código Civil dice que lo que
  // reenvía a un texto que no se facilita se tiene por no convenido—, así que
  // dejar pasar sería guardar una aceptación que no vale.
  if ( texto === null ) {
    return 'falló';
  }

  cartelDeTerminos.querySelector( '#terminos-texto' ).replaceChildren( texto );

  const contesto = await esperarLaRespuesta();

  if ( contesto === 'rechazó' ) {

    // La marca se deja ANTES de salir, porque salir recarga la página y lo que
    // viene después de `salirDeLaSesion()` no llega a correr.
    try {
      sessionStorage.setItem( MARCA_DE_RECHAZO, '1' );
    } catch ( falla ) {
      // Sin la marca el mensaje no sale, pero la sesión se cierra igual. Lo que
      // no se puede perder es lo segundo.
    }

    salirDeLaSesion();

    return 'rechazó';
  }

  return 'ok';
}


/**
 * Si la persona viene de rechazar, deja el aviso a la vista y borra la marca.
 *
 * La llaman las páginas al arrancar, antes que nada. Es lo que convierte una
 * pantalla de login que aparece sola en una respuesta a algo que la persona
 * hizo.
 */
function avisarSiRechazo( donde ) {

  let marcada = null;

  try {
    marcada = sessionStorage.getItem( MARCA_DE_RECHAZO );
  } catch ( falla ) {
    return;
  }

  if ( marcada === null ) {
    return;
  }

  try {
    sessionStorage.removeItem( MARCA_DE_RECHAZO );
  } catch ( falla ) {
    // Si no se puede borrar, el aviso vuelve a salir. Molesta; no rompe.
  }

  if ( donde === null ) {
    return;
  }

  donde.hidden = false;
  donde.textContent =
    'Para reservar por la web hay que aceptar el aviso de privacidad. '
    + 'Si preferís que no, pedí tu turno por WhatsApp al 342 629-3920 y te lo damos nosotros.';
}


/**
 * ¿Este pedido murió por falta de consentimiento?
 *
 * La usa `js/confirmar.js` sobre el 403 de `POST /reservar`: ese caso no se
 * muestra como error, se contesta REABRIENDO la ventana. Al que acaba de
 * perder el turno que estaba sacando no le sirve un cartel rojo.
 */
function faltanLosTerminos( estado, cuerpo ) {
  return estado === 403 && cuerpo.error === 'Faltan los términos';
}
