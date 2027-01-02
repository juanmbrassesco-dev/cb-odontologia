// EL BANCO: el panel REAL, sin portero y sin Google.
//
// QUÉ HACE, en una línea: deja ver las pantallas del panel en el navegador sin
// tener que entrar con una cuenta de profesional ni tocar la base de verdad.
//
// 🔴 NO COPIA UNA SOLA LÍNEA DE MARKUP, y eso es lo que lo hace servir: la
// página es `panel.html` tal cual, con este archivo metido delante de
// `js/panel.js`. Lo único falso es `fetch`. Un banco que copiara los campos
// mostraría una pantalla que se parece a la real y que puede estar mintiendo:
// el día que alguien toque `panel.html` y no toque la copia, el banco sigue en
// verde sobre una pantalla que ya no existe.
//
// ⚠️ CÓMO SE LEVANTA: `pruebas/armar-banco.sh`. No se abre a mano — la
// inyección del `<script>` la hace ese script, y sin ella esta página es el
// panel de verdad pidiendo una sesión de Google.


// La fecha de hoy, para que la agenda abra en algún día y no en `undefined`.
const HOY = new Date().toISOString().slice( 0, 10 );


// LA SESIÓN. `js/auth.js` sí se carga —define `SUPABASE_URL` y compañía, que
// `js/panel.js` usa apenas arranca—, pero nadie entró con Google. Se le
// contesta que sí para que la pantalla no se quede esperando un token.
window.tokenDeLaSesion = () => 'token-de-mentira';

window.haySesion = () => true;


// ─── LOS TRES PACIENTES DE EJEMPLO ───────────────────────────────────────────
//
// No son tres al azar: son los TRES CASOS que la fecha de nacimiento tiene que
// mostrar distinto. Una adulta, un menor, y una ficha sin fecha.
const PACIENTES = [
  {
    id: 101,
    nombre: 'Marta',
    apellido: 'Brassesco',
    email: 'marta@ejemplo.test',
    telefono: '3425550101'
  },
  {
    id: 102,
    nombre: 'Rodrigo',
    apellido: 'Brassesco',
    email: null,
    telefono: '3425550102'
  },
  {
    id: 103,
    nombre: 'Valentina',
    apellido: 'Bravo',
    email: 'vale@ejemplo.test',
    telefono: '3425550103'
  }
];


// Las fichas COMPLETAS, con las diez columnas más la edad, que es lo que
// `ficha-del-paciente` devuelve de verdad.
const FICHAS = {

  101: {
    id: 101,
    nombre: 'Marta',
    apellido: 'Brassesco',
    email: 'marta@ejemplo.test',
    telefono: '3425550101',
    dni: '20111222',
    fecha_nacimiento: '1958-07-14',
    activo: true,
    actualizado_en: null,
    actualizado_por: null,
    edad: 68
  },

  102: {
    id: 102,
    nombre: 'Rodrigo',
    apellido: 'Brassesco',
    email: null,
    telefono: '3425550102',
    dni: null,
    fecha_nacimiento: '2019-03-04',
    activo: true,
    actualizado_en: null,
    actualizado_por: null,
    edad: 7
  },

  103: {
    id: 103,
    nombre: 'Valentina',
    apellido: 'Bravo',
    email: 'vale@ejemplo.test',
    telefono: '3425550103',
    dni: null,
    fecha_nacimiento: null,
    activo: true,
    actualizado_en: null,
    actualizado_por: null,
    edad: null
  }
};


// LOS TURNOS DEL DÍA — el banco los necesita desde el tramo D (2-ene-2027).
//
// ⚠️ ANTES ESTE ENDPOINT CONTESTABA `turnos: []` y la agenda se veía vacía: la
// pantalla que estaba en el banco era el ESTADO VACÍO, no la agenda. Sin estas
// cuatro filas no hay forma de mirar la edad al lado del nombre.
//
// 🔑 LOS CUATRO CASOS SON LOS QUE SE LEEN DISTINTO, no cuatro turnos
// cualesquiera: la edad que FALTA (no se dibuja nada), la de «1 año» (el único
// singular), la de un chico —que es el motivo por el que este campo existe— y
// la de alguien grande. El apellido largo está a propósito: a 390 px hay que
// poder ver si el renglón se parte.
const TURNOS_DEL_DIA = [
  {
    id: 9001,
    inicio: HOY + 'T11:00:00-03:00',
    duracion_min: 30,
    canal: 'panel',
    paciente: {
      id: 101,
      nombre: 'Marta',
      apellido: 'Gutiérrez',
      edad: null
    },
    profesional: { id: 1, nombre: 'Cecilia', apellido: 'Brassesco' },
    tratamiento: { nombre: 'Consulta' },
    motivo: null,
    obra_social: null
  },
  {
    id: 9002,
    inicio: HOY + 'T11:30:00-03:00',
    duracion_min: 30,
    canal: 'web',
    paciente: {
      id: 102,
      nombre: 'Bautista',
      apellido: 'Pérez',
      edad: 1
    },
    profesional: { id: 1, nombre: 'Cecilia', apellido: 'Brassesco' },
    tratamiento: { nombre: 'Consulta' },
    motivo: { nombre: 'Control' },
    obra_social: null
  },
  {
    id: 9003,
    inicio: HOY + 'T12:00:00-03:00',
    duracion_min: 60,
    canal: 'web',
    paciente: {
      id: 103,
      nombre: 'Valentina',
      apellido: 'Sánchez Ibarrola',
      edad: 7
    },
    profesional: { id: 1, nombre: 'Cecilia', apellido: 'Brassesco' },
    tratamiento: { nombre: 'Ortodoncia' },
    motivo: null,
    obra_social: { nombre: 'IAPOS' }
  },
  {
    id: 9004,
    inicio: HOY + 'T13:00:00-03:00',
    duracion_min: 30,
    canal: 'panel',
    paciente: {
      id: 104,
      nombre: 'Héctor',
      apellido: 'Romero',
      edad: 78
    },
    profesional: { id: 1, nombre: 'Cecilia', apellido: 'Brassesco' },
    tratamiento: { nombre: 'Prótesis' },
    motivo: null,
    obra_social: { nombre: 'PAMI' }
  }
];


const respuesta = ( cuerpo, estado = 200 ) => new Response(
  JSON.stringify( cuerpo ),
  {
    status: estado,
    headers: { 'Content-Type': 'application/json' }
  }
);


window.fetch = async function ( direccion, opciones ) {

  // Por nombre EXACTO, no con `includes`: `tratamientos-del-profesional`
  // contiene `tratamientos`. Es la trampa que este proyecto ya pagó una vez.
  const QUE = String( direccion )
    .split( '?' )[ 0 ]
    .split( '/' )
    .pop();

  if ( QUE === 'agenda-del-dia' ) {
    return respuesta( {
      fecha: HOY,
      esAdmin: true,
      yo: 1,
      turnos: TURNOS_DEL_DIA
    } );
  }

  if ( QUE === 'buscar-pacientes' || QUE === 'buscar-pacientes-para-turno' ) {
    return respuesta( { pacientes: PACIENTES } );
  }

  if ( QUE === 'ficha-del-paciente' ) {

    const id = new URL( direccion, location.origin )
      .searchParams
      .get( 'id' );

    return respuesta( { paciente: FICHAS[ id ] } );
  }

  if ( QUE === 'corregir-paciente' ) {

    const cuerpo = JSON.parse( opciones.body );

    const ficha = {
      ...FICHAS[ cuerpo.paciente_id ],
      ...cuerpo,
      id: cuerpo.paciente_id
    };

    return respuesta( {
      corregido: ficha,
      sinCambios: false,
      avisoSalio: true
    } );
  }

  if ( QUE === 'paciente-del-panel' ) {
    return respuesta(
      {
        paciente: {
          id: 999,
          nombre: 'Nueva',
          apellido: 'Ficha',
          edad: 34
        }
      },
      201
    );
  }

  // Todo lo demás: listas vacías, que es lo que esta pantalla no viene a medir.
  return respuesta( {
    tratamientos: [],
    obras_sociales: [],
    profesionales: [],
    horarios: [],
    turnos: []
  } );
};


// ─── LAS ESCENAS ─────────────────────────────────────────────────────────────
//
// Cada escena es UN estado congelado de la pantalla, y se pide por la URL:
// `panel.html?escena=ficha-menor`. Así `pruebas/banco-pantallas.html` puede
// poner varias una al lado de la otra sin duplicar nada.
//
// ⚠️ LO QUE SE ESCRIBE ACÁ NO ES LA PANTALLA: es el CAMINO hasta ella. Una
// escena llama a las mismas funciones que llamaría un clic. Si alguna deja de
// existir, la escena se rompe ruidosamente, que es justo lo que se quiere.
const ESCENAS = {

  'buscador': async function () {

    mostrarPantalla( '#paso-pacientes' );

    const caja = document.querySelector( '#pacientes-buscar' );

    caja.value = 'bras';

    // El buscador escucha `input` y espera un momento antes de preguntar, para
    // no mandar una consulta por tecla. Por eso la escena avisa igual que una
    // tecla y después espera: llamarlo a mano saltearía justo esa espera.
    caja.dispatchEvent( new Event( 'input', { bubbles: true } ) );

    await new Promise( ( seguir ) => setTimeout( seguir, 700 ) );
  },

  'ficha-adulta': async function () {

    mostrarPantalla( '#paso-pacientes' );

    await abrirLaFichaPorId( { id: 101 } );
  },

  'ficha-menor': async function () {

    mostrarPantalla( '#paso-pacientes' );

    await abrirLaFichaPorId( { id: 102 } );
  },

  'ficha-sin-fecha': async function () {

    mostrarPantalla( '#paso-pacientes' );

    await abrirLaFichaPorId( { id: 103 } );
  },

  'alta-vacia': function () {
    prepararElAlta( '' );
  },

  'alta-futura': function () {
    prepararElAlta( '04/03/2030' );
  },

  'alta-vieja': function () {
    prepararElAlta( '04/03/1870' );
  },

  'alta-imposible': function () {
    prepararElAlta( '31/02/1992' );
  },

  // ─── LA PROPUESTA DEL TELÉFONO ─────────────────────────────────────────────
  //
  // Tres recuadros que se miran juntos: cómo está hoy, y las dos formas de
  // partirlo. Comparar de a dos pantallas separadas es justo lo que no deja
  // ver cuál de las tres se lee mejor.

  'telefono-hoy': function () {

    prepararElAlta( '04/03/1992' );

    document.querySelector( '#alta-telefono' ).value = '';
  },

  'telefono-dos-rotulos': function () {

    prepararElAlta( '04/03/1992' );

    partirElTelefono( 'dos-rotulos' );
  },

  'telefono-un-rotulo': function () {

    prepararElAlta( '04/03/1992' );

    partirElTelefono( 'un-rotulo' );
  }
};


/**
 * Deja a la vista el formulario de ficha nueva, con la fecha que se le pase ya
 * tipeada.
 *
 * El alta vive DENTRO de la pantalla de cargar un turno, así que no alcanza con
 * mostrar esa pantalla: hay que esconder lo demás que trae, o el formulario
 * aparece al final de un turno a medio armar.
 */
function prepararElAlta( fechaTipeada ) {

  mostrarPantalla( '#paso-cargar' );

  const pantalla = document.querySelector( '#paso-cargar' );

  for ( const pieza of pantalla.children ) {

    if ( pieza.id !== 'alta-paciente' ) {
      pieza.hidden = true;
    }
  }

  document.querySelector( '#alta-paciente' ).hidden = false;

  document.querySelector( '#alta-nombre' ).value = 'Rodrigo';

  document.querySelector( '#alta-apellido' ).value = 'Brassesco';

  document.querySelector( '#alta-telefono' ).value = '3425550102';

  const campo = document.querySelector( '#alta-nacimiento' );

  campo.value = fechaTipeada;

  // El renglón de la edad se dibuja escuchando `input`, así que se avisa igual
  // que lo haría una tecla. Llamar a `dibujarLaEdad` directo andaría, y no se
  // hace a propósito: el camino que prueba el banco tiene que ser el mismo que
  // recorre una persona.
  campo.dispatchEvent( new Event( 'input', { bubbles: true } ) );
}


/**
 * Deja el campo de la fecha en el medio de la pantalla.
 *
 * Sin esto cada recuadro de la galería abre arriba de todo y hay que scrollear
 * ocho veces para ver lo único que la galería viene a mostrar.
 */
function mostrarElCampoDeLaFecha() {

  const EN_LA_FICHA = '#ficha-abierta:not([hidden]) #ficha-nacimiento';

  const EN_EL_ALTA = '#alta-paciente:not([hidden]) #alta-nacimiento';

  const campo = document.querySelector( EN_LA_FICHA )
    || document.querySelector( EN_EL_ALTA );

  if ( !campo ) {
    return;
  }

  // ⚠️ NO SE USA `scrollIntoView`: adentro de un `<iframe>` ese método arrastra
  // también a la página de afuera, y la galería se va sola hasta el medio
  // dejando los rótulos fuera de la vista. Mover la ventana de adentro a mano
  // no sale de adentro.
  const centro = campo.getBoundingClientRect().top
    + window.scrollY
    - ( window.innerHeight / 2 );

  window.scrollTo( 0, Math.max( 0, centro ) );
}


async function arrancarElBanco() {

  // `js/pasos.js` guarda la pantalla a la vista, y en la página real ésa es la
  // de entrar. Acá no hay login, así que se la corrige antes de mover nada.
  pantallaALaVista = document.querySelector( '#paso-entrar' );

  const pedida = new URL( location.href )
    .searchParams
    .get( 'escena' );

  if ( ESCENAS[ pedida ] ) {

    await ESCENAS[ pedida ]();

    mostrarElCampoDeLaFecha();

    return;
  }

  // 🔴 LA PANTALLA SE MUESTRA A MANO, y sin esta línea el banco abría en la de
  // ENTRAR: `irAlDia` LLENA la agenda pero no la destapa —en el panel de
  // verdad quien la destapa es el login de Google, que acá no existe—. Hasta
  // el tramo D no se notó porque ninguna escena miraba la agenda.
  mostrarPantalla( '#paso-agenda' );

  await irAlDia( HOY );
}
