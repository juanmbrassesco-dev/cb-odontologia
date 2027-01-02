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
 * Qué está mal en cada casilla, una lista con un renglón por problema.
 *
 * 🔴 SE DEVUELVE UNA LISTA Y NO UN MENSAJE porque los dos errores pueden estar
 * juntos: `0342` con `154720321` tiene el 0 de más a la izquierda y el 15 de
 * más a la derecha. Con un solo renglón, quien escribe arregla uno, vuelve a
 * tocar «guardar» y se encuentra con el otro — dos viajes para un problema que
 * ya estaba entero a la vista.
 *
 * Cada reparo sabe DE QUÉ CASILLA es, así que el rojo se pinta donde está el
 * problema y no en las dos.
 */
function reparosDelTelefono( area, numero ) {

  const reparos = [];

  if ( /\D/.test( area ) || /\D/.test( numero ) ) {
    reparos.push( {
      donde: /\D/.test( area ) ? 'area' : 'numero',
      texto: 'El teléfono va sólo con números.'
    } );
  }

  // El 0 SÓLO se reclama en la casilla del área: es el 0 de larga distancia,
  // que vive ahí y en ningún otro lado.
  if ( area.startsWith( '0' ) ) {
    reparos.push( {
      donde: 'area',
      texto: 'El código de área va sin el 0 adelante.'
    } );
  }

  // Y el 15 sólo en la del número, por el mismo motivo: es el prefijo del
  // celular y va pegado al abonado, nunca al área.
  //
  // 🔑 ACÁ SE GANA LO ÚNICO QUE PARTIR EL CAMPO AGREGA DE VERDAD. Con una sola
  // casilla el 15 se caza por el conteo —diez pasan a doce— pero no se puede
  // decir QUÉ sobra, porque no se sabe dónde termina el área. Partido, el 15
  // queda al principio de su propia casilla y se puede nombrar.
  if ( numero.startsWith( '15' ) ) {
    reparos.push( {
      donde: 'numero',
      texto: 'El número va sin el 15 de prefijo.'
    } );
  }

  if ( reparos.length > 0 ) {
    return reparos;
  }

  // ─── LO QUE APORTA LA LISTA DE ENACOM ──────────────────────────────────────
  //
  // 🔴 AVISA, NO RECHAZA — el porqué está arriba de `pruebas/codigos-de-area.js`
  // y es el mismo criterio que con las fechas: rebotar algo que existe es peor
  // que dejar pasar algo raro. Un código que no está en la lista puede ser uno
  // nuevo que ENACOM habilitó después de marzo de 2024.
  const ciudad = ciudadDelCodigoDeArea( area );

  if ( area !== '' && ciudad === null ) {
    reparos.push( {
      donde: 'area',
      aviso: true,
      texto: 'No reconocemos ese código de área. Revisalo.'
    } );
  }

  // Con el área conocida, el aviso del largo deja de ser «faltan cifras» y
  // pasa a decir CUÁNTAS y PARA DÓNDE.
  if ( ciudad !== null && numero.length !== cifrasDelNumero( area ) ) {

    reparos.push( {
      donde: 'numero',
      texto: 'A ' + ciudad + ' le van ' + cifrasDelNumero( area )
        + ' cifras después del ' + area + '. Hay ' + numero.length + '.'
    } );

    return reparos;
  }

  if ( reparos.length > 0 ) {
    return reparos;
  }

  // El conteo va ÚLTIMO y sólo si no hubo nada más, porque con el 0 o el 15
  // adentro las cifras nunca van a dar diez y decirlo sería culpar al largo de
  // un problema que es de otra cosa.
  const cuantas = area.length + numero.length;

  if ( cuantas !== LARGO_ENTRE_LAS_DOS ) {

    // ⚠️ ESTE VA EN LAS DOS CASILLAS, y es el único que lo hace: cuando lo que
    // falla es el total, no se puede saber cuál de las dos tiene de menos.
    // Pintar una sola sería señalar a la casilla equivocada la mitad de las
    // veces, que es peor que no señalar ninguna.
    reparos.push( {
      donde: 'ambas',
      texto: 'Entre las dos casillas van 10 cifras. Ahora hay ' + cuantas + '.'
    } );
  }

  return reparos;
}


const LARGO_ENTRE_LAS_DOS = 10;


/**
 * Pinta los reparos mientras se escribe, con el mismo mecanismo que la fecha.
 *
 * 🔑 LO QUE DECIDE SI EL TELÉFONO SIRVE SIGUE SIENDO `telefonoNormalizado`,
 * el archivo real. Los reparos de arriba explican QUÉ está mal; no son una
 * segunda regla que pueda contradecir a la primera.
 */
function mirarElTelefono() {

  const area = document.querySelector( '#tel-area' ).value.trim();

  const numero = document.querySelector( '#tel-numero' ).value.trim();

  if ( area === '' && numero === '' ) {
    decirDelTelefono( [], AYUDA_DEL_TELEFONO );
    return;
  }

  const reparos = reparosDelTelefono( area, numero );

  if ( reparos.length > 0 ) {
    decirDelTelefono( reparos, null );
    return;
  }

  const ciudad = ciudadDelCodigoDeArea( area );

  // 🔑 LA CIUDAD ES EL CONTROL DE TIPEO, igual que la edad al lado de la fecha:
  // «342» y «3422» se parecen escritos y no se parecen cuando al lado dice
  // SANTA FE contra SAN JUSTO.
  decirDelTelefono(
    [],
    ciudad === null
      ? 'Queda ' + telefonoNormalizado( area + numero )
      : ciudad + ' · ' + telefonoNormalizado( area + numero )
  );
}


/**
 * Escribe debajo de las casillas: o la ayuda, o un renglón por reparo.
 */
function decirDelTelefono( reparos, ayuda ) {

  const lugar = document.querySelector( '#tel-ayuda' );

  lugar.innerHTML = '';

  if ( reparos.length === 0 ) {

    lugar.textContent = ayuda;

    lugar.classList.remove( 'ayuda-campo--rechazo' );

  } else {

    lugar.classList.add( 'ayuda-campo--rechazo' );

    for ( const reparo of reparos ) {

      const renglon = document.createElement( 'span' );

      // Cada reparo en su propio renglón, y no separados por comas: son dos
      // cosas distintas que arreglar, no una enumeración.
      renglon.style.display = 'block';
      renglon.textContent = reparo.texto;

      lugar.appendChild( renglon );
    }
  }

  // El rojo va SÓLO en la casilla que tiene el problema.
  for ( const cual of [ 'area', 'numero' ] ) {

    const caja = document.querySelector( '#tel-' + cual );

    // ⚠️ UN AVISO NO PINTA EL CAMPO. El rojo dice «esto no va a entrar», y un
    // código que no reconocemos puede entrar perfectamente: sólo no lo
    // tenemos en la copia de la lista.
    const suyo = reparos.some(
      ( r ) => !r.aviso && ( r.donde === cual || r.donde === 'ambas' )
    );

    caja.classList.toggle( 'caja-error', suyo );

    if ( suyo ) {
      caja.setAttribute( 'aria-invalid', 'true' );
    } else {
      caja.removeAttribute( 'aria-invalid' );
    }
  }
}
