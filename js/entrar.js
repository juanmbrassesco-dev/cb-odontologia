// La pantalla «entrar» — el pegamento entre `auth.js` y este HTML.
//
// `auth.js` sabe hablar con Google y con Supabase, y NO sabe qué pantalla lo
// llamó. Este archivo es el que sabe: le dice dónde dibujar el botón y qué
// hacer cuando el paciente entró.


const contenedorDelBoton = document.querySelector( '#boton-google' );
const aviso = document.querySelector( '#aviso-entrar' );


/** Escribe un aviso debajo del botón. Es lo único que esta pantalla dibuja. */
function avisar( texto ) {
  aviso.hidden = false;
  aviso.textContent = texto;
}


/** Lo que pasa cuando hay sesión: se arma la ② y se muestra. */
async function seguirConLaReserva() {

  if ( prepararLaPantallaDeQuien( await pedirLosPacientes() ) === 'falló' ) {
    avisar( 'Entraste, pero no pudimos leer tus datos. Probá de nuevo, o escribinos por WhatsApp.' );
    return;
  }

  reemplazarPor( '#paso-quien' );
}


/**
 * EL MURO DE CONSENTIMIENTO (consent gate) VA ENTRE EL LOGIN Y LA RESERVA —
 * forma decidida por Juan el 31-12-2026.
 *
 * 🔴 ESTA FUNCIÓN EXISTE PARA QUE EL MURO ESTÉ EN LOS DOS CAMINOS. A esta
 * pantalla se llega de dos maneras —tocando el botón de Google, o entrando con
 * una sesión que ya estaba viva en la pestaña— y las dos terminan en la
 * reserva. Enganchar el muro en uno solo lo dejaría abierto por el otro: quien
 * entró en «mis turnos» y después vino acá pasaría sin que nadie le pregunte
 * nada.
 */
async function pasarElMuroYSeguir() {

  const contesto = await pasarElMuro();

  // Rechazó. `pasarElMuro( … )` ya cerró la sesión y la página se está
  // recargando: no hay nada que dibujar, y el mensaje que lo explica sale
  // después de la recarga.
  if ( contesto === 'rechazó' ) {
    return;
  }

  // 🔴 NO SE DEJA PASAR CUANDO FALLA. Sin saber si aceptó, seguir sería dejar
  // armar un turno que el portero va a rechazar con un 403 — recién al final,
  // después de que la persona haya elegido paciente, tratamiento, día y hora.
  if ( contesto === 'falló' ) {
    avisar(
      'No pudimos cargar el aviso de privacidad. Probá de nuevo, o escribinos por WhatsApp.'
    );
    return;
  }

  seguirConLaReserva();
}


// SI VIENE DE HABER RECHAZADO, el aviso explica por qué está viendo otra vez la
// pantalla de entrar. Va antes que todo lo demás: es la respuesta a lo que la
// persona tiene delante en este mismo momento.
avisarSiRechazo( aviso );


// 🔴 SI YA ENTRÓ, NO SE LE PIDE ENTRAR DE NUEVO. La sesión sobrevive al salto
// entre las dos páginas del sitio, así que el que vuelve acá desde «mis
// turnos» —o el que recarga— se saltea esta pantalla.
if ( haySesion() ) {
  pasarElMuroYSeguir();
}


prepararElBoton( {

  contenedor: contenedorDelBoton,

  // ENTRÓ. De acá en adelante la pantalla de entrar ya no sirve para nada:
  // lo que sigue es preguntar para quién es el turno.
  //
  // ⚠️ ACÁ NO SE PREGUNTA «¿qué querés hacer?», y es una decisión que se tomó y
  // se dio vuelta el mismo día: esta página es SÓLO para reservar. **La puerta
  // a «mis turnos» vive en el encabezado del sitio, antes de entrar**, porque
  // obligar a identificarse para recién ahí ofrecer la opción es al revés de
  // como lo busca una persona. *Lo levantó Juan el 1-oct-2026.*
  alEntrar: pasarElMuroYSeguir,

  alFallar: () => {
    avisar( 'No pudimos entrar. Probá de nuevo, o escribinos por WhatsApp.' );
  }

} );
