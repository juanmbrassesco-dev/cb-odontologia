// PROPUESTA A MIRAR, NO CÓDIGO DEL SITIO: el teléfono en dos cajas.
//
// 🔴 ESTO NO SE DESPLIEGA Y NO LO CARGA NINGUNA PANTALLA DE VERDAD. Vive sólo
// adentro del banco (`pruebas/banco-pantallas.html`) para poder mirar la forma
// al ancho real antes de decidir si se construye. El día que se decida que sí,
// el campo se escribe en `panel.html` y en `reservar.html` como corresponde, y
// este archivo se borra.
//
// QUÉ SE VIENE A DECIDIR MIRÁNDOLO: si partir el teléfono en «código de área»
// y «número» aclara o estorba a 390 px, que es el ancho donde se usa.


// Las dos formas que se comparan, porque el rótulo es justamente lo que cambia
// de tamaño y lo que puede no entrar.
const FORMAS = {

  // ② Cada caja con su propio rótulo. Dice qué va en cada una sin que haya que
  // deducirlo, y gasta dos renglones de rótulo en una pantalla angosta.
  'dos-rotulos': {
    arriba: null,
    rotuloArea: 'Código de área',
    rotuloNumero: 'Número'
  },

  // ③ Un rótulo solo y el ejemplo adentro de cada caja. Ocupa menos, y apoya
  // todo el peso en el texto de ejemplo, que desaparece al escribir la primera
  // cifra.
  'un-rotulo': {
    arriba: 'Teléfono',
    rotuloArea: null,
    rotuloNumero: null
  }
};


/**
 * Cambia el campo de teléfono del alta por la forma que se le pida.
 *
 * Trabaja sobre el `div.campo` que ya existe en `panel.html`: se le vacía el
 * contenido y se le cuelga el nuevo. Así el bloque queda exactamente donde
 * estaba, con el mismo aire arriba y abajo que sus vecinos — que es parte de
 * lo que se viene a mirar.
 */
function partirElTelefono( forma ) {

  const COMO = FORMAS[ forma ];

  const bloque = document.querySelector( '#alta-telefono' ).closest( '.campo' );

  bloque.innerHTML = '';

  if ( COMO.arriba ) {

    const rotulo = document.createElement( 'label' );

    rotulo.className = 'etiqueta';
    rotulo.setAttribute( 'for', 'tel-area' );
    rotulo.textContent = COMO.arriba;

    bloque.appendChild( rotulo );
  }

  const fila = document.createElement( 'div' );

  // ⚠️ `1fr 2fr` Y NO UN ANCHO FIJO: el código de área va de dos a cuatro
  // cifras, así que una caja calculada para «342» queda corta para «3482» y
  // sobrada para «11». Con proporciones las dos crecen con la pantalla.
  fila.style.display = 'grid';
  fila.style.gridTemplateColumns = '1fr 2fr';
  fila.style.gap = '10px';
  fila.style.alignItems = 'end';

  fila.appendChild(
    unaCaja( 'tel-area', COMO.rotuloArea, '342', 4 )
  );

  fila.appendChild(
    unaCaja( 'tel-numero', COMO.rotuloNumero, '472 0321', 8 )
  );

  bloque.appendChild( fila );

  const ayuda = document.createElement( 'p' );

  ayuda.className = 'ayuda-campo';
  ayuda.id = 'tel-ayuda';
  ayuda.textContent = AYUDA_DEL_TELEFONO;

  bloque.appendChild( ayuda );

  for ( const id of [ '#tel-area', '#tel-numero' ] ) {

    document.querySelector( id ).addEventListener(
      'input',
      mirarElTelefono
    );
  }
}


const AYUDA_DEL_TELEFONO =
  'Sin el 0 adelante y sin el 15. Para Santa Fe: 342 · 472 0321.';


function unaCaja( id, rotulo, ejemplo, cuantas ) {

  const envoltorio = document.createElement( 'div' );

  if ( rotulo ) {

    const etiqueta = document.createElement( 'label' );

    etiqueta.className = 'etiqueta';
    etiqueta.setAttribute( 'for', id );
    etiqueta.textContent = rotulo;

    envoltorio.appendChild( etiqueta );
  }

  const caja = document.createElement( 'input' );

  caja.className = 'caja';
  caja.id = id;
  caja.type = 'tel';
  caja.inputMode = 'numeric';
  caja.autocomplete = 'off';
  caja.placeholder = ejemplo;
  caja.maxLength = cuantas;

  envoltorio.appendChild( caja );

  return envoltorio;
}


/**
 * Pinta el rechazo mientras se escribe, con el mismo mecanismo que la fecha.
 *
 * 🔑 LO QUE SE VALIDA ES LA SUMA, NO CADA CAJA: el código de área mide dos,
 * tres o cuatro cifras según la ciudad, así que no hay un largo correcto para
 * la caja de la izquierda. Lo que siempre da diez es el total — y por eso el
 * 15, que agrega dos, se sigue cazando igual que con una sola caja.
 */
function mirarElTelefono() {

  const area = document.querySelector( '#tel-area' );

  const numero = document.querySelector( '#tel-numero' );

  const ayuda = document.querySelector( '#tel-ayuda' );

  const junto = area.value.trim() + numero.value.trim();

  if ( junto === '' ) {
    decirDelTelefono( AYUDA_DEL_TELEFONO, false );
    return;
  }

  // `telefonoNormalizado` vive en `js/telefono.js`, el archivo REAL. La
  // maqueta cambia la forma del campo y no toca la regla: si la regla cambiara
  // acá, lo que se estaría mirando sería otra cosa.
  const limpio = telefonoNormalizado( junto );

  if ( limpio === null ) {
    decirDelTelefono( 'Entre las dos casillas tienen que ir 10 cifras.', true );
    return;
  }

  decirDelTelefono( 'Queda ' + limpio, false );
}


function decirDelTelefono( texto, esRechazo ) {

  const ayuda = document.querySelector( '#tel-ayuda' );

  ayuda.textContent = texto;

  ayuda.classList.toggle( 'ayuda-campo--rechazo', esRechazo );

  for ( const id of [ '#tel-area', '#tel-numero' ] ) {

    const caja = document.querySelector( id );

    caja.classList.toggle( 'caja-error', esRechazo );

    if ( esRechazo ) {
      caja.setAttribute( 'aria-invalid', 'true' );
    } else {
      caja.removeAttribute( 'aria-invalid' );
    }
  }
}
