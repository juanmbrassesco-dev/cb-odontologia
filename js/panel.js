// EL PANEL — etapa ⑤.1, la agenda del día.
//
// QUÉ HACE ESTE ARCHIVO, en una línea: muestra los turnos de un día y deja
// moverse de día en día.
//
// 🔑 LO QUE SE MUESTRA NO LO DECIDE ESTA PANTALLA: el portero devuelve todos
// los profesionales si el que entró es admin, y sólo los suyos si no lo es.
// Acá no se filtra nada, así que no hay forma de que la pantalla muestre de
// más — y tampoco de que un botón escondido tape un permiso que falta.
//
// 🔴 Y POR ESO ESTA PÁGINA NO PREGUNTA SI ALGUIEN ES ADMIN PARA DECIDIR QUÉ
// PEDIR. Pide la agenda y dibuja lo que vuelve. Si la cerradura se rompiera
// mañana, lo que falla es el portero, no esta pantalla: una sola cosa que
// arreglar y un solo lugar donde mirar.


const DIRECCION_DE_LA_AGENDA = SUPABASE_URL + '/functions/v1/agenda-del-dia';

const DIRECCION_DE_CANCELAR = SUPABASE_URL + '/functions/v1/cancelar-del-panel';


const titulo = document.querySelector( '#agenda-titulo' );

const campoFecha = document.querySelector( '#agenda-fecha' );

const lista = document.querySelector( '#agenda-lista' );

const vacia = document.querySelector( '#agenda-vacia' );

const aviso = document.querySelector( '#agenda-aviso' );


// ══════════════════════════════════════════════════════════════════════
// QUÉ DÍA ES HOY
// ══════════════════════════════════════════════════════════════════════

/**
 * El día de hoy EN SANTA FE, como 'AAAA-MM-DD'.
 *
 * 🔴 No se usa `new Date().toISOString().slice( 0, 10 )`, que es la forma
 * corta y está mal acá: eso da el día en UTC, y a las 21:30 de un jueves de
 * Santa Fe en UTC ya es viernes. El panel abriría en la agenda de mañana
 * justo en el horario en que alguien lo estaría mirando para cerrar el día.
 *
 * Es la misma distinción que `fechas.js` resuelve para los turnos: el día del
 * consultorio no es el día del servidor ni el del navegador.
 */
function hoyEnSantaFe() {

  const pedazos = new Intl.DateTimeFormat( 'en-CA', {
    timeZone: ZONA_DEL_CONSULTORIO,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  } ).format( new Date() );

  // 'en-CA' devuelve justamente 'AAAA-MM-DD', que es la forma que pide el
  // portero y la que entiende un `input type="date"`.
  return pedazos;
}


/** El día de al lado: `cuantos` puede ser -1 o 1. */
function diaCorrido( fecha, cuantos ) {

  // La cuenta va en UTC a propósito y es correcta porque acá no hay horas: un
  // 9 de octubre es el 9 de octubre en cualquier huso. Es el mismo criterio
  // que usa `listarDias` en el portero.
  const instante = new Date( fecha + 'T00:00:00Z' );

  instante.setUTCDate( instante.getUTCDate() + cuantos );

  return instante.toISOString().slice( 0, 10 );
}


// ══════════════════════════════════════════════════════════════════════
// PEDIR Y DIBUJAR
// ══════════════════════════════════════════════════════════════════════

/**
 * Le pide al portero la agenda de un día.
 *
 * Devuelve el paquete, o el texto 'sin-acceso' si el portero contestó 403, o
 * `null` si falló por otra cosa.
 *
 * 🔑 EL 403 SE SEPARA DE LOS DEMÁS ERRORES porque significan cosas distintas
 * para el que mira: uno es «esta página no es para vos» y el otro es «probá de
 * nuevo». Juntarlos le haría reintentar a quien nunca va a entrar.
 */
async function pedirLaAgenda( fecha ) {

  const respuesta = await fetch(
    DIRECCION_DE_LA_AGENDA + '?fecha=' + fecha,
    {
      headers: {
        'apikey': SUPABASE_CLAVE_PUBLICA,
        'Authorization': 'Bearer ' + tokenDeLaSesion()
      }
    }
  );

  if ( respuesta.status === 403 ) {
    return 'sin-acceso';
  }

  if ( !respuesta.ok ) {
    console.error( 'No se pudo leer la agenda. Estado:', respuesta.status );
    return null;
  }

  return await respuesta.json();
}


/**
 * Qué dice la segunda línea de la tarjeta: «consulta · Cecilia Brassesco».
 *
 * 🔑 EL MOTIVO MANDA SOBRE EL TRATAMIENTO CUANDO SON DISTINTOS, igual que en
 * la pantalla del paciente: el turno se agenda como `consulta` y a qué vino
 * queda en `motivo_consulta_id`. Mostrar «consulta» a secas le esconde a quien
 * atiende el dato que necesita para prepararse.
 *
 * ⚠️ Y EL PROFESIONAL VA SIEMPRE, también cuando hay uno solo. El día que
 * entre el segundo, la agenda del admin mezcla a los dos y la tarjeta tiene
 * que decir de quién es el turno sin que haya que cambiar nada acá.
 */
function queDiceElTurno( turno ) {

  const nombre = turno.motivo ? turno.motivo.nombre : turno.tratamiento.nombre;

  const partes = [
    nombre,
    turno.profesional.nombre + ' ' + turno.profesional.apellido,
  ];

  // LA COBERTURA SÓLO SI VINO. Es el dato que la § 14 pedía explícito —«el
  // panel nace con la columna puesta»— y va al final del renglón callado: hace
  // falta tenerla a mano, no es lo primero que se busca.
  if ( turno.obra_social ) {
    partes.push( turno.obra_social.nombre );
  }

  return partes.join( ' · ' );
}


/**
 * Arma UN renglón de la agenda.
 *
 * 🔴 TODO LO QUE VIENE DE LA BASE SE ESCRIBE CON `textContent` y nunca pegando
 * HTML: son nombres que escribió una persona, y pegados como HTML un nombre
 * con `<script>` adentro se ejecutaría. Es la defensa contra XSS
 * (Cross-Site Scripting), la misma de las otras pantallas.
 *
 * 🔴 NO USA LA PIEZA `.turno` DEL PACIENTE, y el porqué está escrito al lado de
 * `.turno-agenda` en el CSS: las dos muestran un turno, pero una se mira de a
 * una y la otra se barre de a diez. El error del 8-oct-2026 fue suponer que
 * eran la misma pieza porque llevan el mismo dato.
 */
function renglonDeTurno( turno ) {

  const renglon = document.createElement( 'div' );
  renglon.className = 'turno-agenda';

  const hora = document.createElement( 'div' );
  hora.className = 'agenda-hora';

  const numero = document.createElement( 'span' );
  numero.className = 'agenda-numero';
  numero.textContent = horaDelTurno( turno.inicio );

  const dura = document.createElement( 'span' );
  dura.className = 'agenda-dura';
  dura.textContent = turno.duracion_min + ' min';

  hora.append( numero, dura );

  const datos = document.createElement( 'div' );
  datos.className = 'agenda-datos';

  const paciente = document.createElement( 'p' );
  paciente.className = 'agenda-paciente';
  paciente.textContent = turno.paciente.nombre + ' ' + turno.paciente.apellido;

  const detalle = document.createElement( 'p' );
  detalle.className = 'agenda-detalle';
  detalle.textContent = queDiceElTurno( turno );

  datos.append( paciente, detalle );

  renglon.append( hora, datos, accionesDelTurno( turno ) );

  return renglon;
}


/**
 * Los dos botones de un renglón.
 *
 * 🔴 NINGUNO HACE NADA SOLO: los dos abren el cartel que pregunta. Cancelar no
 * se deshace —libera el horario, que alguien puede tomar en el minuto
 * siguiente, y dispara los tres correos—, así que la pregunta no es una
 * formalidad. Es la misma decisión que ya tomó la pantalla del paciente el
 * 2-oct-2026, y por el mismo motivo: si el mismo píxel cambia de significado,
 * dos toques rápidos cancelan sin que nadie lea nada.
 */
function accionesDelTurno( turno ) {

  const caja = document.createElement( 'div' );
  caja.className = 'agenda-acciones';

  const modificar = document.createElement( 'button' );
  modificar.type = 'button';
  modificar.className = 'btn btn-2';
  modificar.textContent = 'Modificar';

  // 🔑 ESTE BOTÓN NO PREGUNTA NADA Y EL DE AL LADO SÍ, y la diferencia es de
  // fondo: mover lleva a una pantalla donde se elige el horario nuevo y recién
  // ahí se confirma —el paso de la grilla ES la pregunta—, mientras cancelar
  // pasa de un toque a un turno liberado y tres correos. Un cartel acá sería
  // preguntar «¿seguro?» antes de mostrar lo que se va a decidir.
  modificar.addEventListener( 'click', () => {
    irAMover( turno );
  } );

  const cancelar = document.createElement( 'button' );
  cancelar.type = 'button';
  cancelar.className = 'btn btn-2';
  cancelar.textContent = 'Cancelar';

  cancelar.addEventListener( 'click', () => {
    abrirElCartel( turno );
  } );

  caja.append( modificar, cancelar );

  return caja;
}


/**
 * Pide un día y lo dibuja.
 *
 * Devuelve 'ok', 'sin-acceso' o 'falló'.
 */
async function mostrarElDia( fecha ) {

  aviso.hidden = true;

  const datos = await pedirLaAgenda( fecha );

  if ( datos === 'sin-acceso' ) {
    return 'sin-acceso';
  }

  if ( !datos ) {
    return 'falló';
  }

  titulo.textContent = diaEnPalabras( datos.fecha );

  campoFecha.value = datos.fecha;

  // 🔒 EL BOTÓN DE «ALTAS Y BAJAS» SE DESTAPA ACÁ y no en una función propia,
  // porque este es el único lugar donde el front ya sabe si quien entró es
  // admin: el dato viene en la respuesta de la agenda, que es el primer pedido
  // que hace la pantalla. No hay una segunda consulta para preguntarlo.
  //
  // ⚠ Y ESCONDERLO NO ES LA CERRADURA: los dos endpoints de esa solapa
  // contestan 403 a un no-admin. Esto sólo evita ofrecer una puerta cerrada.
  document.querySelector( '#ir-al-plantel' ).hidden = !datos.esAdmin;

  // 🔒 Y LA SOLAPA «PACIENTES», POR EL MISMO MOTIVO Y EN LA MISMA LÍNEA DE
  // TIEMPO *(2-ene-2027)*: sus TRES endpoints —buscar, alta y corrección— se
  // cerraron a admin. Va acá al lado y no en otra función a propósito: las dos
  // solapas de admin se destapan juntas, así que el día que haya una tercera
  // hay UN solo lugar donde buscar.
  document.querySelector( '#ir-a-pacientes' ).hidden = !datos.esAdmin;

  // 🔑 ACÁ SE SABE QUIÉN ES, Y ES EL PRIMER MOMENTO EN QUE SE PUEDE SABER.
  // Hasta el 15-oct-2026 `yoSoy` sólo se llenaba al abrir el plantel, que es
  // sólo de admin: un profesional común nunca tenía su propio id en el front.
  // «Mis próximos turnos» lo necesita, y lo necesita sin ser admin.
  yoSoy = datos.yo;

  // 🔒 Y SI ES ADMIN, POR EL MISMO MOTIVO Y EN EL MISMO MOMENTO: desde el
  // 2-ene-2027 hay DOS buscadores de pacientes y el rol elige cuál. Se guarda
  // acá y no se vuelve a preguntar, igual que `yoSoy`: la respuesta de la
  // agenda es el primer —y único— pedido que lo trae.
  //
  // ⚠️ ESTO NO ES LA CERRADURA, como siempre en esta pantalla: los endpoints
  // contestan 403 por su cuenta. Sirve para no pedir lo que va a rebotar y para
  // no dibujar un renglón que no tiene dato.
  soyAdmin = datos.esAdmin === true;

  // Se vacía antes de colgar: sin esto, cambiar de día APILA los turnos del
  // día nuevo debajo de los del anterior. No falla con error — muestra el
  // doble.
  lista.replaceChildren();

  const hayTurnos = datos.turnos.length > 0;

  for ( const turno of datos.turnos ) {
    lista.appendChild( renglonDeTurno( turno ) );
  }

  lista.hidden = !hayTurnos;
  vacia.hidden = hayTurnos;

  return 'ok';
}


/** Cambia de día y avisa si algo salió mal. */
async function irAlDia( fecha ) {

  const resultado = await mostrarElDia( fecha );

  if ( resultado === 'sin-acceso' ) {
    reemplazarPor( '#paso-sin-acceso' );
    return;
  }

  if ( resultado === 'falló' ) {
    aviso.hidden = false;
    aviso.textContent = 'No pudimos leer la agenda de ese día. Probá de nuevo.';
  }
}


// ══════════════════════════════════════════════════════════════════════
// EL CARTEL QUE PREGUNTA ANTES DE CANCELAR
// ══════════════════════════════════════════════════════════════════════

// EL TURNO QUE EL CARTEL ESTÁ PREGUNTANDO SI SE CANCELA, o `null` si está
// cerrado. Se guarda el turno ENTERO y no sólo su `id` porque el cartel tiene
// que DECIR CUÁL: flota encima de la lista y tapa el renglón que se acaba de
// tocar.
let turnoDelCartel = null;


const cartel = document.querySelector( '#cartel-cancelar' );


/** Abre el cartel preguntando por un turno. */
function abrirElCartel( turno ) {

  turnoDelCartel = turno;

  document.querySelector( '#cartel-cuando' ).textContent =
    horaDelTurno( turno.inicio ) + ' · ' + turno.duracion_min + ' min';

  // 🔴 EL NOMBRE DE LA PACIENTE VA EN EL CARTEL, y en el panel no es lo mismo
  // que en la pantalla del paciente: allá todos los turnos son de quien mira.
  // Acá la lista puede tener diez de diez personas distintas, y este renglón
  // es lo único que separa cancelar el turno correcto de cancelarle a otra.
  document.querySelector( '#cartel-que' ).textContent =
    turno.paciente.nombre + ' ' + turno.paciente.apellido + ' — ' + queDiceElTurno( turno );

  cartel.showModal();
}


function cerrarElCartel() {

  turnoDelCartel = null;

  cartel.close();
}


document.querySelector( '#cartel-no' ).addEventListener( 'click', cerrarElCartel );


document.querySelector( '#cartel-si' ).addEventListener( 'click', async () => {

  // Se guarda antes de cerrar: cerrar vacía `turnoDelCartel`.
  const turno = turnoDelCartel;

  const boton = document.querySelector( '#cartel-si' );

  // 🔴 EL BOTÓN SE APAGA MIENTRAS VIAJA EL PEDIDO. Sin esto, dos toques mandan
  // dos cancelaciones del mismo turno: la segunda rebota con 403 —el portero
  // la frena— pero quien mira ve un error donde no hubo ninguno.
  boton.disabled = true;

  let respuesta;

  try {
    respuesta = await fetch(
      DIRECCION_DE_CANCELAR,
      {
        method: 'POST',
        headers: {
          'apikey': SUPABASE_CLAVE_PUBLICA,
          'Authorization': 'Bearer ' + tokenDeLaSesion(),
          'Content-Type': 'application/json'
        },
        body: JSON.stringify( { turno_id: turno.id } )
      }
    );
  }
  catch {
    respuesta = null;
  }

  boton.disabled = false;

  cerrarElCartel();

  if ( !respuesta || !respuesta.ok ) {
    aviso.hidden = false;
    aviso.textContent = 'No pudimos cancelar ese turno. Probá de nuevo.';
    return;
  }

  const datos = await respuesta.json();

  // 🔴 SE RECARGA EL DÍA EN VEZ DE SACAR EL RENGLÓN A MANO. Sacarlo sería más
  // rápido y mentiría en un caso real: entre que se abrió la agenda y se tocó
  // cancelar, otra persona pudo reservar ese hueco. Lo que se vuelve a dibujar
  // es lo que la base dice ahora.
  await irAlDia( campoFecha.value );

  // ⚠️ EL AVISO SÓLO CUANDO NO SE LE PUDO ESCRIBIR A LA PACIENTE. El portero
  // cancela igual —el horario tiene que quedar libre— pero si no tenía correo
  // cargado, nadie le avisó: alguien tiene que llamarla.
  if ( datos.avisadoAlPaciente === false ) {
    aviso.hidden = false;
    aviso.textContent =
      'Turno cancelado. ⚠️ Esta paciente no tiene correo cargado, así que NO se le avisó: hay que llamarla.';
  }
} );


// ══════════════════════════════════════════════════════════════════════
// LA NAVEGACIÓN DE DÍAS
// ══════════════════════════════════════════════════════════════════════

document.querySelector( '#dia-anterior' ).addEventListener( 'click', () => {
  irAlDia( diaCorrido( campoFecha.value, -1 ) );
} );


document.querySelector( '#dia-siguiente' ).addEventListener( 'click', () => {
  irAlDia( diaCorrido( campoFecha.value, 1 ) );
} );


// `change` y no `input`: el almanaque del teléfono dispara `input` mientras la
// persona gira las ruedas, y eso pediría la agenda de cada día que pasa por
// delante.
campoFecha.addEventListener( 'change', () => {

  // El campo puede quedar vacío si se borra a mano, y un pedido sin fecha da
  // 400. Se vuelve a hoy, que es la respuesta útil.
  irAlDia( campoFecha.value || hoyEnSantaFe() );
} );


// ══════════════════════════════════════════════════════════════════════
// CARGAR UN TURNO A MANO — etapa ⑤.3
// ══════════════════════════════════════════════════════════════════════
//
// 🔑 LA PANTALLA NO DEFIENDE NADA, igual que la agenda. Esconde el desplegable
// de profesional cuando quien entró no es admin, pero eso es para no ofrecer
// lo que después va a rebotar — la defensa está en el portero, que ignora ese
// campo si quien pide no es admin. Si mañana alguien edita el HTML desde su
// navegador, no consigue nada.

const DIRECCION_DE_BUSCAR = SUPABASE_URL + '/functions/v1/buscar-pacientes';

// 🔒 LA SEGUNDA PUERTA DE BÚSQUEDA, y existe por un permiso, no por una
// pantalla *(2-ene-2027)*. `buscar-pacientes` se cerró a admin porque devuelve
// el correo y el teléfono de cualquier paciente; ésta devuelve nombre, apellido
// e id, y la puede llamar todo el plantel. La carga de un turno usa UNA o la
// OTRA según quién entró — ver `direccionDeBusqueda()`.
const DIRECCION_DE_BUSCAR_PARA_TURNO =
  SUPABASE_URL + '/functions/v1/buscar-pacientes-para-turno';

const DIRECCION_DE_FICHA = SUPABASE_URL + '/functions/v1/paciente-del-panel';

const DIRECCION_DEL_TURNO = SUPABASE_URL + '/functions/v1/turno-del-panel';

const DIRECCION_DEL_STAFF = SUPABASE_URL + '/functions/v1/profesionales-del-panel';

const DIRECCION_DE_LAS_HORAS = SUPABASE_URL + '/functions/v1/horarios-del-panel';

const DIRECCION_DE_TRATAMIENTOS = SUPABASE_URL + '/functions/v1/tratamientos';

const DIRECCION_DE_COBERTURAS = SUPABASE_URL + '/functions/v1/obras-sociales';


// A quién se le está cargando el turno. Vacío mientras no se haya elegido, y
// es lo que decide si el bloque de abajo se ve o no.
let pacienteElegido = null;

// LA GRILLA DE ESTA PANTALLA, descrita en un objeto.
//
// 🔑 HAY DOS PANTALLAS QUE ELIGEN HORA —cargar un turno y moverlo— Y LA GRILLA
// ES UNA SOLA PIEZA, dibujada por una sola función. Lo que cambia de una a la
// otra es DATO, no lógica: en qué ids dibuja, de qué profesional es, qué turno
// no cuenta como ocupado, y qué hora está elegida. Por eso viaja en un objeto
// en vez de duplicar las tres funciones. *(Es el mismo criterio con el que la
// ⑤.3 extrajo el cálculo a `_shared/grilla.ts`: el cálculo se comparte.)*
//
// 🔑 LA HORA ELEGIDA SE GUARDA COMO EL TEXTO QUE MANDÓ EL PORTERO, NO COMO UNA
// FECHA ('2026-10-15T09:00:00-03:00'). El dato ya viene con el desfase de acá
// puesto; pasarlo por `new Date()` para volver a escribirlo es abrir la puerta
// a que se corra una hora sin que nadie lo note. Es la misma decisión que tomó
// la grilla del paciente.
const grillaDeCarga = {

  caja: '#turno-horas',
  ayuda: '#horas-ayuda',
  fecha: '#turno-fecha',
  duracion: '#turno-duracion',

  // Lo pone quien pide el dibujado y no se lee adentro de la función: en esta
  // pantalla sale del desplegable, y en la de mover sale del turno.
  profesionalId: null,

  // El turno que no cuenta como ocupado. Acá no hay ninguno: en esta pantalla
  // el turno todavía no existe.
  excepto: null,

  elegida: null
};

// Los desplegables se llenan UNA sola vez por visita a la pantalla. Sin esta
// marca, entrar y salir dos veces duplicaría las opciones.
let desplegablesListos = false;


function cabecerasConSesion() {

  return {
    'apikey': SUPABASE_CLAVE_PUBLICA,
    'Authorization': 'Bearer ' + tokenDeLaSesion()
  };
}


/**
 * Abre o cierra el alta de ficha.
 *
 * 🔑 Y DE PASO ESCONDE «Volver a la agenda», que es el motivo por el que esto
 * es una función y no un `hidden` suelto en tres lugares. Con el alta abierta
 * quedaban DOS botones «Volver» uno debajo del otro, iguales de forma y de
 * color: la pantalla ofrecía dos salidas sin decir a dónde va cada una.
 * Mientras se está en el medio de algo, la única salida visible es la de ese
 * algo.
 */
function mostrarElAlta( abierta ) {

  document.querySelector( '#alta-paciente' ).hidden = !abierta;

  document.querySelector( '#volver-a-agenda' ).hidden = abierta;
}


function avisarEnLaCarga( texto ) {

  const cartel = document.querySelector( '#cargar-aviso' );

  cartel.hidden = !texto;
  cartel.textContent = texto || '';
}


// ── EL BUSCADOR ───────────────────────────────────────────────────────

/**
 * Le pide al portero los pacientes que coinciden con lo tipeado.
 *
 * Devuelve la lista, o `null` si el pedido falló. Una lista vacía NO es un
 * fallo: es la respuesta que abre el alta de ficha.
 *
 * 🔑 LA DIRECCIÓN ENTRA POR PARÁMETRO desde el 2-ene-2027, y es el mismo
 * criterio con el que `dibujarResultados` se escribió una sola vez para dos
 * pantallas: lo que cambia de una a la otra es DATO. Acá el dato es A QUÉ
 * PUERTA se le pregunta, que depende del permiso de quien entró.
 */
async function buscarPacientes( termino, direccion ) {

  const respuesta = await fetch(
    direccion + '?q=' + encodeURIComponent( termino ),
    { headers: cabecerasConSesion() }
  );

  if ( !respuesta.ok ) {
    console.error( 'No se pudo buscar. Estado:', respuesta.status );
    return null;
  }

  const datos = await respuesta.json();

  return datos.pacientes;
}


/**
 * Dibuja los resultados como botones: se elige tocando, nunca tipeando.
 *
 * 🔑 NO SABE EN QUÉ PANTALLA ESTÁ, y por eso la usan las DOS que buscan
 * pacientes —cargar un turno y corregir una ficha—. Lo que cambia de una a la
 * otra es en qué caja dibuja y qué pasa al tocar un renglón: eso es DATO, y
 * entra por parámetro. Es el mismo criterio con el que la grilla de horas se
 * escribió una sola vez para dos pantallas.
 *
 * 🔴 `conContacto` SE SUMÓ EL 2-ene-2027 Y NO ES UNA PREFERENCIA DE DISEÑO: el
 * buscador mínimo no devuelve correo ni teléfono, así que sin este parámetro el
 * renglón de abajo diría «Sin correo ni teléfono» para TODOS los pacientes. No
 * daría error: diría una mentira, que es el modo de falla que este panel ya
 * decidió no aceptar. «No vino el dato» y «no tiene el dato» se parecen en la
 * pantalla y no se parecen en nada.
 */
function dibujarResultados( pacientes, idDeLaCaja, alElegir, conContacto ) {

  const caja = document.querySelector( idDeLaCaja );

  caja.textContent = '';

  pacientes.forEach( ( paciente ) => {

    const fila = document.createElement( 'button' );

    fila.type = 'button';
    fila.className = 'resultado-paciente';

    const quien = document.createElement( 'span' );

    quien.className = 'resultado-quien';
    quien.textContent = paciente.apellido + ', ' + paciente.nombre;

    fila.append( quien );

    // ⚠️ «Sin correo» se DICE, no se deja en blanco. Es el dato que decide si
    // esa persona se va a enterar de su turno, y un renglón vacío se lee como
    // «no lo cargamos todavía» en vez de como «no tiene». Por eso mismo, cuando
    // el dato NO VINO el renglón no se dibuja: decir «no tiene» sin haberlo
    // mirado es peor que no decir nada.
    if ( conContacto ) {

      const contacto = document.createElement( 'span' );

      contacto.className = 'resultado-contacto';

      contacto.textContent = paciente.email
        || paciente.telefono
        || 'Sin correo ni teléfono';

      fila.append( contacto );
    }

    fila.addEventListener( 'click', () => {
      alElegir( paciente );
    } );

    caja.appendChild( fila );
  } );

  caja.hidden = pacientes.length === 0;
}


function elegirPaciente( paciente ) {

  pacienteElegido = paciente;

  document.querySelector( '#buscar-resultados' ).hidden = true;
  document.querySelector( '#buscar-ayuda' ).hidden = true;
  document.querySelector( '#buscar-paciente' ).hidden = true;

  mostrarElAlta( false );

  document.querySelector( '#elegido-quien' ).textContent =
    paciente.apellido + ', ' + paciente.nombre;

  // 🔴 MISMO MOTIVO QUE EN LOS RESULTADOS: sin el dato a la vista, este cartel
  // afirmaría «este turno no le avisa a nadie» sobre un turno que SÍ avisa. Se
  // esconde en vez de mentir.
  const contacto = document.querySelector( '#elegido-contacto' );

  contacto.hidden = !soyAdmin;

  if ( soyAdmin ) {
    contacto.textContent =
      paciente.email || 'Sin correo: este turno no le avisa a nadie';
  }

  document.querySelector( '#paciente-elegido' ).hidden = false;
  document.querySelector( '#datos-del-turno' ).hidden = false;

  avisarEnLaCarga( '' );

  // El bloque del turno recién aparece acá, así que éste es el primer momento
  // en que la grilla tiene sentido.
  refrescarLaCarga();
}


function volverAlBuscador() {

  pacienteElegido = null;
  grillaDeCarga.elegida = null;

  document.querySelector( '#paciente-elegido' ).hidden = true;
  document.querySelector( '#datos-del-turno' ).hidden = true;

  mostrarElAlta( false );

  const campo = document.querySelector( '#buscar-paciente' );

  campo.hidden = false;
  campo.value = '';
  campo.focus();

  document.querySelector( '#buscar-ayuda' ).hidden = false;
  document.querySelector( '#buscar-resultados' ).hidden = true;

  avisarEnLaCarga( '' );
}


// ── LOS DESPLEGABLES ──────────────────────────────────────────────────

function opcionesDe( select, filas, comoSeLee ) {

  select.textContent = '';

  filas.forEach( ( fila ) => {

    const opcion = document.createElement( 'option' );

    opcion.value = fila.id;
    opcion.textContent = comoSeLee( fila );

    select.appendChild( opcion );
  } );
}


/**
 * Llena los tres desplegables que vienen de la base.
 *
 * 🔑 EL DE PROFESIONAL SÓLO SE MUESTRA A UN ADMIN. Quien no lo sea carga
 * turnos para sí mismo, y el portero fuerza eso aunque la pantalla mandara
 * otra cosa.
 */
async function llenarLosDesplegables() {

  if ( desplegablesListos ) {
    return;
  }

  // Los dos públicos no mandan sesión: el catálogo de tratamientos y la lista
  // de coberturas los lee también el paciente desde el sitio.
  const sinSesion = { headers: { 'apikey': SUPABASE_CLAVE_PUBLICA } };

  const [ staff, tratamientos, coberturas ] = await Promise.all( [
    fetch( DIRECCION_DEL_STAFF, { headers: cabecerasConSesion() } ),
    fetch( DIRECCION_DE_TRATAMIENTOS, sinSesion ),
    fetch( DIRECCION_DE_COBERTURAS, sinSesion )
  ] );

  if ( !staff.ok || !tratamientos.ok || !coberturas.ok ) {
    avisarEnLaCarga( 'No pudimos cargar las listas. Probá de nuevo.' );
    return;
  }

  const datosStaff = await staff.json();

  if ( datosStaff.esAdmin ) {

    opcionesDe(
      document.querySelector( '#turno-profesional' ),
      datosStaff.profesionales,
      ( fila ) => fila.nombre + ' ' + fila.apellido
    );

    document.querySelector( '#campo-profesional' ).hidden = false;
  }

  opcionesDe(
    document.querySelector( '#turno-tratamiento' ),
    await tratamientos.json(),
    ( fila ) => fila.nombre
  );

  opcionesDe(
    document.querySelector( '#turno-cobertura' ),
    await coberturas.json(),
    ( fila ) => fila.nombre
  );

  desplegablesListos = true;
}


// ── LA FECHA DE NACIMIENTO EN PANTALLA ────────────────────────────────
//
// 🔑 LAS DOS PANTALLAS QUE LA PIDEN —el alta y la ficha— HACEN EXACTAMENTE LO
// MISMO CON ELLA, así que estas funciones reciben el PREFIJO del formulario
// (`alta` o `ficha`) en vez de existir dos veces. Es el mismo criterio con el
// que `dibujarResultados` se escribió una sola vez para dos buscadores.
//
// ⚠️ LA CONVERSIÓN Y EL TOPE NO VIVEN ACÁ: viven en `js/fecha-de-nacimiento.js`,
// que también va a cargar el formulario del sitio. Acá está sólo lo que toca la
// PANTALLA del panel.

const AYUDA_DE_LA_FECHA =
  'Día, mes y año con cuatro cifras. Por ejemplo: 04/03/1992.';


/**
 * Escribe debajo del campo la edad, el motivo del rechazo, o la ayuda.
 *
 * 🔑 EL MISMO RENGLÓN HACE LOS TRES TRABAJOS A PROPÓSITO, y no es ahorro de
 * lugar: los tres contestan la misma pregunta —«¿lo que acabo de tipear dice lo
 * que yo quise decir?»—. Tres renglones distintos obligarían a mirar en tres
 * lados para la misma duda, y en un teléfono ni siquiera entran juntos.
 */
function dibujarLaEdad( prefijo ) {

  const renglon = document.querySelector( '#' + prefijo + '-nacimiento-edad' );

  const crudo = document.querySelector( '#' + prefijo + '-nacimiento' )
    .value
    .trim();

  if ( crudo === '' ) {
    renglon.textContent = AYUDA_DE_LA_FECHA;
    return;
  }

  const iso = fechaDeNacimientoNormalizada( crudo );

  // Mientras la fecha está A MEDIO ESCRIBIR no se grita nada: `04/03/19` no es
  // un error de quien tipea, es una fecha sin terminar. El rebote con el aviso
  // llega al guardar, que es cuando la persona dijo «ya está».
  if ( iso === null ) {
    renglon.textContent = AYUDA_DE_LA_FECHA;
    return;
  }

  const motivo = motivoDeFechaDeNacimientoInvalida( iso );

  // Una fecha COMPLETA y fuera de rango sí se canta en el momento: acá ya no
  // hay nada que esperar a que termine de escribir.
  if ( motivo ) {
    renglon.textContent = motivo;
    return;
  }

  const anios = edadDeLaFecha( iso );

  // «1 año», no «1 años». Es un detalle de una sola línea y es el único caso
  // que se lee mal — y justo en los pacientes chiquitos, que son el motivo por
  // el que este campo existe.
  renglon.textContent = anios === 1
    ? '1 año'
    : anios + ' años';
}


/**
 * La fecha del formulario lista para viajar, o `false` si hay que frenar.
 *
 * 🔴 DEVUELVE DOS CLASES DE «NO HAY FECHA» Y NO UNA, que es la distinción donde
 * este proyecto ya se tropezó varias veces:
 *   · `''`    → el campo está vacío, y eso es VÁLIDO. Los dos endpoints leen el
 *               texto vacío como «no hay fecha», y en la corrección eso
 *               significa «borrá la que había» — que es el camino de vaciarla a
 *               propósito, y no se puede perder arreglando el de conservarla.
 *   · `false` → está mal escrita o fuera de rango. Acá adentro ya se avisó y se
 *               puso el foco; quien llama sólo tiene que cortar.
 */
function fechaDelFormulario( prefijo, avisar ) {

  const campo = document.querySelector( '#' + prefijo + '-nacimiento' );

  const crudo = campo.value.trim();

  if ( crudo === '' ) {
    return '';
  }

  const iso = fechaDeNacimientoNormalizada( crudo );

  if ( iso === null ) {
    avisar( 'Revisá la fecha de nacimiento: va como DD/MM/AAAA.' );
    campo.focus();
    return false;
  }

  const motivo = motivoDeFechaDeNacimientoInvalida( iso );

  if ( motivo ) {
    avisar( motivo );
    campo.focus();
    return false;
  }

  return iso;
}


// ── EL ALTA DE FICHA ──────────────────────────────────────────────────

async function crearLaFicha() {

  const correo = document.querySelector( '#alta-correo' ).value.trim();

  const repetido = document.querySelector( '#alta-correo-2' ).value.trim();

  // 🔒 La comparación se hace TAMBIÉN acá, aunque el portero la repita. No es
  // defensa duplicada: es que rebotar en el navegador le avisa a quien escribe
  // en el acto, mientras todavía tiene el teléfono en la mano.
  if ( correo && correo.toLowerCase() !== repetido.toLowerCase() ) {
    avisarEnLaCarga( 'Los dos correos no coinciden.' );
    return;
  }

  // 🔴 EL TELÉFONO ES OBLIGATORIO, y acá se rebota por el mismo motivo que los
  // correos de arriba: quien atiende todavía tiene a la persona en la línea y
  // puede preguntarle el número. Rebotar recién en el portero la obligaría a
  // volver a llamar.
  //
  // `telefonoNormalizado` vive en `js/telefono.js`, que esta página carga.
  const telefono = telefonoNormalizado(
    document.querySelector( '#alta-telefono' ).value
  );

  if ( telefono === null ) {
    avisarEnLaCarga(
      'Falta el teléfono: código de área sin el 0 y número sin el 15.'
    );
    document.querySelector( '#alta-telefono' ).focus();
    return;
  }

  // La fecha es OPCIONAL en el panel —quien carga puede no saberla— pero si
  // está escrita tiene que ser una fecha posible. En el formulario del sitio va
  // a ser obligatoria, y ésa es la diferencia entre las dos puertas.
  const nacimiento = fechaDelFormulario( 'alta', avisarEnLaCarga );

  if ( nacimiento === false ) {
    return;
  }

  const respuesta = await fetch(
    DIRECCION_DE_FICHA,
    {
      method: 'POST',
      headers: {
        ...cabecerasConSesion(),
        'Content-Type': 'application/json'
      },
      body: JSON.stringify( {
        nombre: document.querySelector( '#alta-nombre' ).value,
        apellido: document.querySelector( '#alta-apellido' ).value,
        telefono: telefono,
        email: correo,
        email_repetido: repetido,
        fecha_nacimiento: nacimiento
      } )
    }
  );

  const datos = await respuesta.json();

  if ( !respuesta.ok ) {
    avisarEnLaCarga( datos.error || 'No pudimos crear la ficha.' );
    return;
  }

  elegirPaciente( datos.paciente );

  // 🔴 EL AVISO DE QUE EL AVISO NO SALIÓ (decisión de Juan, 2-ene-2027).
  //
  // El portero manda un correo al consultorio releyendo lo que se tipeó, y ése
  // es el único control contra una dirección mal escrita QUE EXISTE —`juan@`
  // donde iba `juana@`—, porque una así no rebota nunca. Hasta hoy, si ese
  // correo no salía, el fallo quedaba sólo en el registro del panel de
  // Supabase, que no mira nadie: la ficha se guardaba con un correo malo y el
  // sistema se quedaba callado.
  //
  // 🔑 POR QUÉ ESTE CARTEL CUMPLE LA MISMA FUNCIÓN QUE EL CORREO: lo que el
  // correo venía a lograr es que alguien RELEA la dirección mientras la ficha
  // todavía no tiene turnos colgando. Eso se puede hacer acá mismo, porque
  // `elegirPaciente( … )` acaba de escribir el correo guardado en
  // `#elegido-contacto`. No hace falta el correo para releer el correo.
  //
  // ⚠ VA DESPUÉS de `elegirPaciente( … )` y no antes: esa función termina con
  // `avisarEnLaCarga( '' )`, así que un cartel puesto antes lo borraría ella.
  //
  // ⚠ Y USA EL CARTEL QUE YA EXISTE, el de los errores de esta pantalla. No es
  // exactamente un error —la ficha SÍ se guardó— y por eso el texto arranca
  // diciendo eso; lo que no se hace es inventar un estilo nuevo para un caso
  // que casi nunca va a aparecer.
  if ( datos.avisoSalio === false ) {

    avisarEnLaCarga(
      'La ficha quedó guardada, pero el aviso al consultorio no salió.'
      + ' Revisá ahora el correo que figura acá arriba: es el que se guardó.'
    );
  }
}


// ── LA GRILLA DE HORAS ────────────────────────────────────────────────

/**
 * Le pide al portero los bloques de ese día, con ESA duración.
 *
 * Devuelve la lista de bloques, o `null` si el pedido falló.
 */
async function pedirLasHoras( fecha, duracion, profesionalId, excepto ) {

  let direccion = DIRECCION_DE_LAS_HORAS
    + '?fecha=' + fecha
    + '&duracion=' + duracion;

  // Sólo viaja si hay desplegable de profesional, o sea si quien entró es
  // admin. El portero lo ignora igual cuando no corresponde.
  if ( profesionalId ) {
    direccion = direccion + '&profesional=' + profesionalId;
  }

  // 🔑 SÓLO LO MANDA LA PANTALLA DE MOVER: dice qué turno NO cuenta como
  // ocupado. Sin esto el turno que se está moviendo se tapa a sí mismo y no se
  // lo puede dejar a la misma hora con otra duración.
  if ( excepto ) {
    direccion = direccion + '&excepto=' + excepto;
  }

  const respuesta = await fetch( direccion, { headers: cabecerasConSesion() } );

  if ( !respuesta.ok ) {
    console.error( 'No se pudieron leer las horas. Estado:', respuesta.status );
    return null;
  }

  const datos = await respuesta.json();

  // 🔑 SE DEVUELVE EL DÍA ENTERO Y NO SÓLO LOS BLOQUES, desde el 14-oct-2026:
  // un día cerrado por una ausencia viene con cero bloques Y con el motivo, y
  // el motivo es justo lo que no se puede deducir de una lista vacía.
  return {
    bloques: datos.bloques,
    tapadoPor: datos.tapado_por
  };
}


/**
 * Una casilla de la grilla.
 *
 * 🔑 LOS BLOQUES QUE NO SE PUEDEN ELEGIR SE DIBUJAN IGUAL, APAGADOS. Es la
 * decisión del 6-ago: un día con todo tomado tiene que verse distinto de un
 * día en que no se atiende, y escondiendo lo que no sirve los dos quedan
 * iguales. Acá además importa más que en la web — lo que quien atiende
 * necesita ver es DÓNDE se pisa, no sólo dónde entra.
 */
function casillaDeLaHora( bloque, grilla ) {

  const hora = document.createElement( 'button' );

  hora.type = 'button';
  hora.className = 'hora';

  // La hora se lee del texto que mandó el portero y NO se convierte a fecha:
  // el dato ya viene con el desfase de acá puesto.
  hora.textContent = bloque.inicio.slice( 11, 16 );

  if ( bloque.estado !== 'libre' ) {

    hora.className = 'hora hora-apagada';
    hora.disabled = true;

    // ⚠️ EL MOTIVO VA EN EL `title` Y NO A LA VISTA. En la grilla del paciente
    // los tres motivos se pintan con el mismo gris a propósito; acá quien
    // atiende sí necesita distinguirlos —«ocupado» se destraba cancelando, «no
    // entra» no—, pero ponerlo en cada casilla llenaría la grilla de texto.
    hora.title = bloque.estado === 'ocupado'
      ? 'Ya hay un turno en ese horario'
      : 'No entra un turno de esa duración';

    return hora;
  }

  if ( bloque.inicio === grilla.elegida ) {
    hora.classList.add( 'hora-elegida' );
  }

  hora.addEventListener( 'click', () => {
    grilla.elegida = bloque.inicio;
    dibujarLasHoras( grilla );
  } );

  return hora;
}


/**
 * Por qué no hay horarios ese día, en una frase.
 *
 * 🔴 ES LA PIEZA QUE PIDIÓ JUAN EL 14-oct-2026, y el motivo es concreto: ver
 * «ese día no se atiende» no distingue el domingo de las vacaciones de la
 * profesional, y lo que hay que hacer es distinto. Con la ausencia a la vista,
 * quien atiende el teléfono puede explicarle a la paciente por qué y ofrecerle
 * otra cosa.
 *
 * 🔑 Y LA DIFERENCIA ENTRE LAS DOS CLASES DE AUSENCIA NO ES UN ADORNO: si es de
 * toda la clínica, cambiar de profesional no sirve de nada; si es de una
 * persona, OTRA puede atender ese día. La frase lo dice para que no haya que
 * razonarlo con la paciente esperando.
 *
 * 🔒 El motivo sólo llega por el endpoint del panel. El del paciente no lo pide
 * y ni se calcula: «Vacaciones de verano» es información interna.
 */
function porQueNoSeAtiende( tapadoPor ) {

  // Sin ausencia que lo tape, el día simplemente no tiene agenda: es el
  // domingo, o un día de la semana en el que esa persona no atiende.
  if ( !tapadoPor ) {
    return 'Ese día no se atiende.';
  }

  if ( tapadoPor.esDeLaClinica ) {
    return 'El consultorio está cerrado ese día: ' + tapadoPor.descripcion
      + ' Tapa a todo el plantel, así que elegir otro profesional no cambia'
      + ' nada.';
  }

  return 'Ese profesional no atiende ese día: ' + tapadoPor.descripcion
    + ' Si hay alguien más en el plantel, puede tomarlo otro.';
}


/**
 * Vuelve a pedir y a dibujar UNA grilla — la de cargar o la de mover.
 *
 * `grilla` es uno de los dos objetos descriptores (`grillaDeCarga`,
 * `grillaDeMover`): de ahí salen los ids donde dibujar, de qué profesional es
 * y qué turno no cuenta como ocupado.
 *
 * 🔴 SE LLAMA CADA VEZ QUE CAMBIA EL DÍA, LA DURACIÓN O EL PROFESIONAL, y los
 * tres importan: la grilla contesta «qué entra», y esa respuesta cambia con
 * los tres. Volver a pedirla sólo al cambiar el día dejaría los bloques
 * dibujados para una duración que ya no es la elegida — y se vería bien.
 *
 * 🔑 NO LEE NINGÚN ID A MANO, y es lo que la deja servir a las dos pantallas.
 * Hasta el 13-oct-2026 nombraba adentro los cinco ids de la pantalla de cargar
 * un turno; la alternativa era copiarla con otros cinco, y entonces el día que
 * se arregle un modo de falla de la grilla habría que acordarse de arreglarlo
 * dos veces.
 */
async function dibujarLasHoras( grilla ) {

  const caja = document.querySelector( grilla.caja );

  const ayuda = document.querySelector( grilla.ayuda );

  const fecha = document.querySelector( grilla.fecha ).value;

  const duracion = document.querySelector( grilla.duracion ).value;

  if ( !fecha ) {

    caja.hidden = true;
    ayuda.hidden = false;
    ayuda.textContent = 'Elegí día y duración para ver los horarios.';

    return;
  }

  const dia = await pedirLasHoras(
    fecha,
    duracion,
    grilla.profesionalId,
    grilla.excepto
  );

  if ( dia === null ) {

    caja.hidden = true;
    ayuda.hidden = false;
    ayuda.textContent = 'No pudimos leer los horarios. Probá de nuevo.';

    return;
  }

  const bloques = dia.bloques;

  // Un día sin bloques puede ser el domingo —que no tiene agenda— o una
  // ausencia cargada. Con cero bloques los dos se ven IGUAL, y lo que hay que
  // hacer con el pedido es distinto, así que el motivo se dice cuando existe.
  if ( bloques.length === 0 ) {

    caja.hidden = true;
    ayuda.hidden = false;
    ayuda.textContent = porQueNoSeAtiende( dia.tapadoPor );

    return;
  }

  caja.textContent = '';

  bloques.forEach( ( bloque ) => {
    caja.appendChild( casillaDeLaHora( bloque, grilla ) );
  } );

  caja.hidden = false;

  // ⚠️ SI TODO ESTÁ APAGADO SE DICE, aunque la grilla se vea. Una pantalla
  // llena de casillas grises sin una línea que lo explique se lee como un
  // error de carga.
  const hayAlguno = bloques.some( ( bloque ) => bloque.estado === 'libre' );

  ayuda.hidden = hayAlguno;

  if ( !hayAlguno ) {
    ayuda.textContent = 'Con esa duración no entra ningún turno ese día.';
  }
}


/**
 * Pone al día de quién es la grilla de CARGA y la vuelve a dibujar.
 *
 * 🔑 EL PROFESIONAL SE LEE ACÁ Y NO ADENTRO DE `dibujarLasHoras`, porque de
 * dónde sale es justamente lo que distingue a las dos pantallas: en ésta sale
 * del desplegable —y sólo hay desplegable si quien entró es admin—, y en la de
 * mover sale del turno que se está moviendo.
 */
function refrescarLaCarga() {

  const campoProfesional = document.querySelector( '#campo-profesional' );

  grillaDeCarga.profesionalId = campoProfesional.hidden
    ? null
    : document.querySelector( '#turno-profesional' ).value;

  dibujarLasHoras( grillaDeCarga );
}


// ── AGENDAR ───────────────────────────────────────────────────────────

async function agendarElTurno() {

  const dia = document.querySelector( '#turno-fecha' ).value;

  if ( !grillaDeCarga.elegida ) {
    avisarEnLaCarga( 'Elegí un horario de la grilla.' );
    return;
  }

  // 🔑 EL INSTANTE ES EL QUE MANDÓ EL PORTERO, tal cual, con su desfase ya
  // puesto. No se arma pegando el día y la hora: ese camino —el del campo de
  // hora que esta pantalla tenía antes— obliga a calcular la zona horaria acá,
  // y cualquier error ahí corre el turno sin que nada falle.
  const inicio = grillaDeCarga.elegida;

  const cuerpo = {
    paciente_id: pacienteElegido.id,
    tratamiento_id: Number( document.querySelector( '#turno-tratamiento' ).value ),
    obra_social_id: Number( document.querySelector( '#turno-cobertura' ).value ),
    duracion_min: Number( document.querySelector( '#turno-duracion' ).value ),
    inicio: inicio,
    observaciones_paciente: document.querySelector( '#turno-nota' ).value
  };

  // Sólo viaja si el campo está a la vista, o sea si quien entró es admin. El
  // portero lo ignora igual cuando no corresponde: esto es para no mandar un
  // dato que no significa nada.
  const campoProfesional = document.querySelector( '#campo-profesional' );

  if ( !campoProfesional.hidden ) {
    cuerpo.profesional_id =
      Number( document.querySelector( '#turno-profesional' ).value );
  }

  const respuesta = await fetch(
    DIRECCION_DEL_TURNO,
    {
      method: 'POST',
      headers: {
        ...cabecerasConSesion(),
        'Content-Type': 'application/json'
      },
      body: JSON.stringify( cuerpo )
    }
  );

  const datos = await respuesta.json();

  // 🔑 EL 409 SE DICE CON SUS PALABRAS, no como un error del sistema: significa
  // que ese horario ya está ocupado, que es información útil y no una falla.
  if ( respuesta.status === 409 ) {
    avisarEnLaCarga( 'Ese horario se pisa con otro turno. Probá otra hora.' );
    return;
  }

  if ( !respuesta.ok ) {
    avisarEnLaCarga( datos.error || 'No pudimos agendar el turno.' );
    return;
  }

  // ⚠️ LO QUE SE DICE AL VOLVER CAMBIA SEGÚN SI EL AVISO SALIÓ. Un turno
  // agendado del que el paciente no se enteró necesita que alguien lo llame, y
  // esa diferencia no puede quedar sólo en la respuesta del portero.
  volverAlBuscador();

  irAlDia( dia );

  reemplazarPor( '#paso-agenda' );

  const cartel = document.querySelector( '#agenda-aviso' );

  cartel.hidden = false;

  cartel.textContent = datos.avisadoAlPaciente
    ? 'Turno agendado y avisado por correo.'
    : 'Turno agendado. El paciente NO tiene correo: hay que avisarle por teléfono.';
}


// ── LOS OYENTES ───────────────────────────────────────────────────────

document.querySelector( '#ir-a-cargar' ).addEventListener( 'click', async () => {

  reemplazarPor( '#paso-cargar' );

  volverAlBuscador();

  // 🔴 EL DÍA SE PONE ANTES DEL `await`, y el orden importa. La grilla de
  // horas se dibuja al elegir el paciente, y si para entonces este campo
  // todavía estuviera vacío, saldría el texto «elegí día y duración» con el
  // día ya puesto en pantalla. Nada falla: la grilla simplemente no aparece.
  //
  // El día arranca en el que se está mirando: lo más probable es que el turno
  // sea para ese día, que es el que Cecilia tiene delante.
  document.querySelector( '#turno-fecha' ).value =
    campoFecha.value || hoyEnSantaFe();

  await llenarLosDesplegables();
} );


document.querySelector( '#volver-a-agenda' ).addEventListener( 'click', () => {
  reemplazarPor( '#paso-agenda' );
} );


document.querySelector( '#cambiar-paciente' ).addEventListener(
  'click',
  volverAlBuscador
);


document.querySelector( '#alta-cancelar' ).addEventListener(
  'click',
  volverAlBuscador
);


document.querySelector( '#alta-guardar' ).addEventListener(
  'click',
  crearLaFicha
);


// 🔑 LA EDAD SE DIBUJA EN CADA TECLA, y ése es todo el punto del control: un
// número que aparece MIENTRAS se tipea se lee cuando el error todavía es
// barato. Un aviso por correo, que se lee después, es peor instrumento — por
// eso el correo del alta NO suma la fecha (decisión del 2-ene-2027).
document.querySelector( '#alta-nacimiento' ).addEventListener(
  'input',
  () => dibujarLaEdad( 'alta' )
);


document.querySelector( '#turno-guardar' ).addEventListener(
  'click',
  agendarElTurno
);


// 🔴 LOS TRES CAMPOS QUE CAMBIAN LA RESPUESTA DE LA GRILLA, y los tres tienen
// que volver a pedirla. Es el punto de toda esta pantalla: con qué duración se
// mira cambia qué entra, y un hueco de media hora no sirve para una ortodoncia
// de 90.
//
// ⚠️ LA HORA ELEGIDA SE BORRA al cambiar cualquiera de los tres. Dejarla
// puesta es el modo de falla silencioso de esta pieza: se elige un bloque con
// 30 minutos, se cambia la duración a 90, y el bloque sigue marcado aunque ya
// no entre. El turno se mandaría contra un horario que la grilla nueva no
// ofrece — y la base lo rebotaría con un 409 que parece un bug.
[ '#turno-fecha', '#turno-duracion', '#turno-profesional' ].forEach( ( cual ) => {

  document.querySelector( cual ).addEventListener( 'change', () => {
    grillaDeCarga.elegida = null;
    refrescarLaCarga();
  } );
} );


// 🔑 EL BUSCADOR ESPERA A QUE LA PERSONA DEJE DE TIPEAR, y sin esto cada tecla
// sería un pedido: escribir «Brassesco» son diez. El reloj se reinicia en cada
// tecla y recién dispara cuando pasaron 300 ms sin ninguna.
// 🔴 EL NÚMERO DE PEDIDO — y esto NO es precaución teórica, es el segundo bug
// que apareció el 9-oct-2026 pegado al primero.
//
// `clearTimeout` cancela el pedido que todavía NO SALIÓ; al que ya está en
// vuelo no lo alcanza. Así que si se escribe una letra más mientras la
// respuesta viene en camino, hay DOS pedidos vivos y **vuelven en el orden que
// quieran** — el de la red, no el del teclado. Si el viejo llega último, pisa
// los resultados buenos con los suyos.
//
// Y pisarlos no es sólo mostrar de más: si el viejo trae CERO, la pantalla
// esconde la lista y abre el alta de ficha. Desde afuera se ve como lo
// describió Juan: «aparece un momento, desaparece, no te deja clickearlo».
//
// Cada búsqueda se lleva un número. Al volver, la que no sea la última se
// DESCARTA sin tocar nada.
let ultimaBusqueda = 0;

/**
 * ENGANCHA UN BUSCADOR DE PACIENTES A UN CAMPO DE TEXTO.
 *
 * 🔑 POR QUÉ ES UNA SOLA FUNCIÓN PARA LAS DOS PANTALLAS QUE BUSCAN PACIENTES
 * —cargar un turno y corregir una ficha—: adentro vive el arreglo de los dos
 * bugs del 9-oct-2026, que está descrito abajo. Copiado en cada pantalla, ese
 * arreglo no se rompe de golpe: se desincroniza. Alguien toca los 300 ms de un
 * lado, o el número de pedido del otro, y queda UNA pantalla con la condición
 * de carrera adentro, contestando mal sin dar ningún error.
 *
 * Lo que cambia de una pantalla a la otra es DATO y entra en el descriptor:
 * en qué campo escucha, y qué hacer con lo que vuelve. Es el mismo criterio con
 * el que la grilla de horas se escribió una sola vez para dos pantallas.
 *
 * El descriptor lleva:
 *   · `campo`          — el id del `<input>` que se escucha;
 *   · `alEscribirPoco` — menos de dos letras: no se molesta al portero;
 *   · `alFallar`       — el pedido no llegó;
 *   · `alResponder`    — la lista que volvió, que puede venir vacía.
 */
/**
 * 🔑 `buscador.direccion` ES UNA FUNCIÓN, no un texto, y la diferencia importa:
 * se evalúa EN CADA BÚSQUEDA. Guardada como valor, se leería al cargar el
 * archivo — antes de que la agenda conteste quién entró— y la carga de un turno
 * le preguntaría siempre a la puerta de admin.
 */
function engancharElBuscador( buscador ) {

  // 🔑 EL RELOJ ES DE CADA BUSCADOR, no uno solo compartido: son dos campos
  // distintos y cada uno espera a que SU tecleo se frene.
  let reloj = null;

  document.querySelector( buscador.campo ).addEventListener( 'input', ( evento ) => {

    clearTimeout( reloj );

    const termino = evento.target.value.trim();

    if ( termino.length < 2 ) {
      buscador.alEscribirPoco();
      return;
    }

    reloj = setTimeout( async () => {

      ultimaBusqueda = ultimaBusqueda + 1;

      const mia = ultimaBusqueda;

      const pacientes = await buscarPacientes( termino, buscador.direccion() );

      // Llegó tarde: mientras venía, se escribió otra letra y salió otro
      // pedido. Lo que esta respuesta dice ya no es lo que hay en el campo.
      if ( mia !== ultimaBusqueda ) {
        return;
      }

      if ( pacientes === null ) {
        buscador.alFallar();
        return;
      }

      buscador.alResponder( pacientes );

    }, 300 );
  } );
}


// ── EL BUSCADOR DE LA CARGA DE UN TURNO ───────────────────────────────

/**
 * A qué puerta le pregunta la carga de un turno.
 *
 * 🔒 Cecilia sigue usando la COMPLETA, y no es un privilegio decorativo: el
 * renglón de contacto le dice si ese turno le va a avisar al paciente o no, que
 * es información real en el momento de cargarlo. El resto del plantel usa la
 * MÍNIMA, que trae nombre, apellido e id.
 */
function direccionDeBusqueda() {

  if ( soyAdmin ) {
    return DIRECCION_DE_BUSCAR;
  }

  return DIRECCION_DE_BUSCAR_PARA_TURNO;
}


engancharElBuscador( {

  campo: '#buscar-paciente',

  direccion: direccionDeBusqueda,

  alEscribirPoco: () => {

    document.querySelector( '#buscar-resultados' ).hidden = true;

    mostrarElAlta( false );

    const ayuda = document.querySelector( '#buscar-ayuda' );

    ayuda.hidden = false;
    ayuda.textContent = 'Escribí al menos dos letras.';
  },

  alFallar: () => {
    avisarEnLaCarga( 'No pudimos buscar. Probá de nuevo.' );
  },

  alResponder: ( pacientes ) => {

    dibujarResultados(
      pacientes,
      '#buscar-resultados',
      elegirPaciente,
      soyAdmin,
    );

    // Ninguna coincidencia es el caso que abre el alta: es la única puerta
    // para crear una ficha, y se llega a ella DESPUÉS de haber buscado.
    const nadie = pacientes.length === 0;

    // 🔒 PERO EL ALTA ES DE ADMIN desde el 2-ene-2027, así que al resto del
    // plantel no se le ofrece: abrir un formulario que va a rebotar con un 403
    // es ofrecer una puerta cerrada. Lo que SÍ se le dice es qué hacer.
    mostrarElAlta( nadie && soyAdmin );

    const ayuda = document.querySelector( '#buscar-ayuda' );

    ayuda.hidden = !nadie;

    if ( nadie && soyAdmin ) {
      ayuda.textContent = 'No aparece nadie con ese dato. Podés crear la ficha.';
    }

    if ( nadie && !soyAdmin ) {
      ayuda.textContent =
        'No aparece nadie con ese dato. La ficha la crea la administradora.';
    }
  }
} );


// ══════════════════════════════════════════════════════════════════════
// EL ARRANQUE
// ══════════════════════════════════════════════════════════════════════

// SI YA ENTRÓ EN ESTA PESTAÑA, LA AGENDA SALE DIRECTO — el mismo arreglo que
// `mis-turnos.js`: para quien usa el sitio no hay dos páginas, hay un lugar
// donde ya se identificó.
//
// 🔑 Se cambia de pantalla ANTES de que lleguen los datos, a propósito: si se
// esperara la respuesta, asomaría la pantalla de entrar y desaparecería. Lo
// que se ve mientras tanto es el título y nada más, que es la verdad.
/**
 * EL MURO DE CONSENTIMIENTO (consent gate) — forma decidida por Juan el
 * 31-12-2026, y acá cubre los dos caminos de entrada igual que en las otras dos
 * páginas.
 *
 * 🔑 LOS PROFESIONALES TAMBIÉN ACEPTAN, Y LO DECIDIÓ JUAN: un solo muro, mismo
 * criterio. Lo que aceptan es el tratamiento de SUS PROPIOS datos —su nombre,
 * su correo de acceso, su agenda—, que también salen del país.
 *
 * ⚠️ Y LO QUE EL MURO NO CUBRE, que es el otro lado de la misma decisión: el
 * turno que Cecilia carga a mano va con el consentimiento ORAL del paciente, en
 * el consultorio. Es otra situación y no pasa por acá.
 *
 * ⚠️ AL QUE NO TIENE ACCESO AL PANEL TAMBIÉN LE SALE LA VENTANA, antes de que
 * se entere de que esta página no es para él. Se acepta a propósito: la regla
 * queda una sola —el muro primero, siempre— y lo que acepta es el mismo aviso
 * que le van a pedir al reservar. La alternativa era preguntar antes quién es,
 * que es pedir datos para decidir si pedir permiso.
 */
async function pasarElMuroDelPanel() {

  const contesto = await pasarElMuro();

  // Rechazó: la sesión ya se cerró y la página se está recargando.
  if ( contesto === 'rechazó' ) {
    return 'cortado';
  }

  if ( contesto === 'falló' ) {
    const avisoEntrar = document.querySelector( '#aviso-entrar' );
    avisoEntrar.hidden = false;
    avisoEntrar.textContent =
      'No pudimos cargar el aviso de privacidad. Probá de nuevo.';
    return 'cortado';
  }

  return 'ok';
}


// Si viene de haber rechazado, el aviso explica por qué volvió a la pantalla de
// entrar.
avisarSiRechazo( document.querySelector( '#aviso-entrar' ) );


if ( haySesion() ) {

  // ⚠️ EL SALTO A LA AGENDA YA NO PUEDE IR PRIMERO. Antes se cambiaba de
  // pantalla sin esperar los datos, a propósito, para que no asomara la
  // pantalla de entrar; con el muro en el medio eso dejaría la agenda vacía
  // detrás de la ventana, y al rechazar se vería un instante de agenda antes de
  // la recarga.
  pasarElMuroDelPanel().then( ( paso ) => {

    if ( paso !== 'ok' ) {
      return;
    }

    reemplazarPor( '#paso-agenda' );

    irAlDia( hoyEnSantaFe() );
  } );
}



// EL BOTÓN DE SALIR DE LA BARRA. Una línea y nada más: `auth.js` decide
// cuándo se ve, porque es el que sabe si hay sesión.
prepararElSalir( document.querySelector( '#salir' ) );

prepararElBoton( {

  contenedor: document.querySelector( '#boton-google' ),

  alEntrar: async () => {

    // El muro primero: sin constancia no se mira ninguna agenda.
    if ( await pasarElMuroDelPanel() !== 'ok' ) {
      return;
    }

    const resultado = await mostrarElDia( hoyEnSantaFe() );

    // 🔴 EL 403 SE ATIENDE ACÁ Y NO DESPUÉS DE MOSTRAR LA AGENDA: un paciente
    // que entre a esta dirección con su cuenta tiene que ver «esta página no
    // es para pacientes», no una agenda vacía que lo deje creyendo que el
    // sistema se rompió.
    if ( resultado === 'sin-acceso' ) {
      reemplazarPor( '#paso-sin-acceso' );
      return;
    }

    if ( resultado === 'falló' ) {
      const avisoEntrar = document.querySelector( '#aviso-entrar' );
      avisoEntrar.hidden = false;
      avisoEntrar.textContent = 'Entraste, pero no pudimos leer la agenda. Probá de nuevo.';
      return;
    }

    reemplazarPor( '#paso-agenda' );
  },

  alFallar: () => {
    const avisoEntrar = document.querySelector( '#aviso-entrar' );
    avisoEntrar.hidden = false;
    avisoEntrar.textContent = 'No pudimos entrar. Probá de nuevo.';
  }
} );


// ── LA SOLAPA DEL PLANTEL Y LA LUPA — etapa ⑤.6, rebanada A ───────────────

const DIRECCION_DEL_PLANTEL = SUPABASE_URL + '/functions/v1/plantel-del-panel';

const DIRECCION_DE_LA_LUPA =
  SUPABASE_URL + '/functions/v1/turnos-del-profesional'

const DIRECCION_DEL_ALTA = SUPABASE_URL + '/functions/v1/alta-de-profesional'

const DIRECCION_DE_LA_BAJA = SUPABASE_URL + '/functions/v1/baja-de-profesional'


// Quién está mirando. Lo contesta el portero junto con el plantel, y se guarda
// para una sola cosa: no dibujarle el botón de darse de baja a sí mismo.
let yoSoy = null;

// Arranca en `false` a propósito y no en `null`: si algo fallara antes de que
// llegue la agenda, lo que corresponde es el permiso MENOR, no el mayor.
let soyAdmin = false;


/**
 * Qué dice el renglón callado de una fila del plantel.
 *
 * 🔑 EL ESTADO Y EL CONTEO VAN EN LA MISMA FRASE, no en dos columnas: «de baja
 * el martes 12 de agosto de 2026 · 6 turnos sin atender» se lee de un tirón, y
 * es exactamente la combinación que decide si hay que hacer algo. Partidos en
 * dos columnas obligan a cruzar la vista para armar el sentido.
 */
function queDiceLaFila( fila ) {

  const partes = [];

  if ( fila.activo ) {
    partes.push( 'en actividad' );
  }
  else if ( fila.fechaBaja ) {
    partes.push( 'de baja el ' + diaDeUnInstante( fila.fechaBaja ) );
  }
  else {
    // Apagado sin fecha: pasa con las filas que se apagaron antes de que
    // existiera esta pantalla, o a mano desde el Table Editor. No se inventa
    // una fecha.
    partes.push( 'de baja' );
  }

  if ( fila.esAdmin ) {
    partes.push( 'administra' );
  }

  if ( fila.turnosPendientes === 0 ) {
    partes.push( 'sin turnos pendientes' );
  }
  else if ( fila.turnosPendientes === 1 ) {
    partes.push( '1 turno sin atender' );
  }
  else {
    partes.push( fila.turnosPendientes + ' turnos sin atender' );
  }

  return partes.join( ' · ' );
}


/**
 * Arma UN renglón del plantel.
 *
 * 🔴 TODO LO QUE VIENE DE LA BASE VA CON `textContent`, nunca pegando HTML:
 * son nombres que escribió una persona. Misma defensa contra XSS
 * (Cross-Site Scripting) que el resto de las pantallas.
 *
 * 🔑 EL BOTÓN DE LOS TURNOS SÓLO APARECE SI HAY TURNOS. Un botón que abre una
 * lista vacía no informa: hace que alguien toque, espere y no encuentre nada.
 * Que esté o no esté ES el dato.
 */
function renglonDelPlantel( fila ) {

  const renglon = document.createElement( 'div' );
  renglon.className = 'fila-plantel';

  const datos = document.createElement( 'div' );
  datos.className = 'plantel-datos';

  const quien = document.createElement( 'p' );
  quien.className = 'plantel-quien';
  quien.textContent = fila.nombre + ' ' + fila.apellido;

  const estado = document.createElement( 'p' );
  estado.className = 'plantel-estado';
  estado.textContent = queDiceLaFila( fila );

  // Las filas sobre las que no hay nada que hacer se dicen más apagadas. No es
  // decoración: en una lista de diez, lo que se busca son las que piden algo.
  if ( fila.activo && fila.turnosPendientes === 0 ) {
    estado.classList.add( 'plantel-sin-nada' );
  }

  datos.append( quien, estado );

  renglon.appendChild( datos );

  const acciones = document.createElement( 'div' );
  acciones.className = 'plantel-acciones';

  if ( fila.turnosPendientes > 0 ) {

    const ver = document.createElement( 'button' );
    ver.type = 'button';
    ver.className = 'btn btn-2';
    ver.textContent = 'Ver turnos';

    // El nombre entero va en la etiqueta accesible: «Ver turnos» repetido ocho
    // veces no le dice a un lector de pantalla de quién es cada uno.
    ver.setAttribute(
      'aria-label',
      'Ver los turnos sin atender de ' + fila.nombre + ' ' + fila.apellido
    );

    ver.addEventListener( 'click', () => {
      irALaLupa( fila );
    } );

    acciones.appendChild( ver );
  }

  // 🔴 LA PROPIA FILA NO LLEVA BOTÓN DE BAJA, y el `yo` que lo decide sale del
  // portero, no de nada que el navegador sepa por su cuenta. Apagarse a sí
  // mismo hace perder el acceso al panel en el pedido siguiente, y si era el
  // único admin ya no queda nadie que pueda devolverlo desde acá.
  //
  // ⚠ Esconder el botón NO es la cerradura: `baja-de-profesional` contesta 409
  // a ese pedido aunque llegue. Esto sólo evita ofrecer una puerta que no abre.
  if ( fila.id !== yoSoy ) {

    const estado = document.createElement( 'button' );
    estado.type = 'button';
    estado.className = 'btn btn-2';

    const quien = fila.nombre + ' ' + fila.apellido;

    if ( fila.activo ) {

      estado.textContent = 'Dar de baja';
      estado.setAttribute( 'aria-label', 'Dar de baja a ' + quien );

      // 🔴 EL BOTÓN NO APAGA NADA SOLO: abre el cartel que pregunta. Dar de
      // baja deja gente esperando un turno con alguien que ya no está, así que
      // la pregunta no es una formalidad.
      estado.addEventListener( 'click', () => {
        abrirElCartelDeBaja( fila );
      } );
    }
    else {

      estado.textContent = 'Volver a activar';
      estado.setAttribute( 'aria-label', 'Volver a activar a ' + quien );

      // 🔑 ÉSTE SÍ VA DIRECTO, Y NO ES UNA INCONSISTENCIA: prender a alguien no
      // le saca nada a nadie y se deshace con el botón de al lado. Preguntar
      // en los dos lados enseñaría a contestar que sí sin leer, que es lo que
      // hace inútil la pregunta del lado que importa.
      estado.addEventListener( 'click', () => {
        cambiarElEstado( fila, true );
      } );
    }

    acciones.appendChild( estado );
  }

  // 🔑 EL BOTÓN DE TRATAMIENTOS SÓLO PARA QUIEN ESTÁ EN ACTIVIDAD, y no es una
  // regla del portero: a alguien que no atiende, qué tratamientos tenía
  // prendidos no le cambia nada a nadie. Ofrecerlo sumaría un tercer botón en
  // la fila donde menos sirve.
  //
  // ⚠ Esta fila SÍ lo lleva cuando es la propia: el interruptor es de Cecilia
  // sobre el suyo Y sobre el de todos.
  if ( fila.activo ) {

    const cuales = document.createElement( 'button' );
    cuales.type = 'button';
    cuales.className = 'btn btn-2';
    cuales.textContent = 'Tratamientos';

    cuales.setAttribute(
      'aria-label',
      'Qué tratamientos hace ' + fila.nombre + ' ' + fila.apellido
    );

    cuales.addEventListener( 'click', () => {
      irALosTratamientos( fila );
    } );

    acciones.appendChild( cuales );
  }

  if ( acciones.childElementCount > 0 ) {
    renglon.appendChild( acciones );
  }

  return renglon;
}


/** Pide el plantel. Devuelve los datos, 'sin-acceso' o null. */
async function pedirElPlantel() {

  const respuesta = await fetch(
    DIRECCION_DEL_PLANTEL,
    { headers: cabecerasConSesion() }
  );

  if ( respuesta.status === 403 ) {
    return 'sin-acceso';
  }

  if ( !respuesta.ok ) {
    console.error( 'No se pudo leer el plantel. Estado:', respuesta.status );
    return null;
  }

  return await respuesta.json();
}


async function mostrarElPlantel() {

  const ayuda = document.querySelector( '#plantel-ayuda' );
  const lista = document.querySelector( '#plantel-lista' );
  const aviso = document.querySelector( '#plantel-aviso' );

  aviso.hidden = true;
  lista.hidden = true;
  ayuda.hidden = false;
  ayuda.textContent = 'Cargando el plantel…';

  const datos = await pedirElPlantel();

  if ( datos === 'sin-acceso' ) {
    ayuda.hidden = true;
    aviso.hidden = false;
    aviso.textContent = 'Esta solapa es sólo para quien administra.';
    return;
  }

  if ( !datos ) {
    ayuda.hidden = true;
    aviso.hidden = false;
    aviso.textContent = 'No pudimos cargar el plantel. Probá de nuevo.';
    return;
  }

  yoSoy = datos.yo;

  // Se vacía antes de colgar: sin esto, entrar dos veces a la solapa APILA el
  // plantel debajo del anterior. No falla con error — muestra el doble.
  lista.replaceChildren();

  for ( const fila of datos.plantel ) {
    lista.appendChild( renglonDelPlantel( fila ) );
  }

  ayuda.hidden = true;
  lista.hidden = false;
}


/**
 * Arma UN renglón de una lista de turnos futuros.
 *
 * 🔑 LO USAN DOS PANTALLAS y por eso dejó de llamarse `renglonDeLaLupa`: la
 * LUPA de «Altas y bajas» —Cecilia mirando a cualquiera— y «MIS PRÓXIMOS
 * TURNOS» de «Mi agenda» —cada uno mirándose a sí mismo—. Es la misma lista
 * de los mismos datos; lo que cambia es quién tiene derecho a pedirla, y eso
 * se decide en el portero, no acá. *(Mismo criterio que `dibujarLasHoras`, que
 * dejó de nombrar adentro los ids de una sola pantalla.)*
 *
 * 🔒 ES EL ÚNICO LUGAR DEL FRONT QUE MUESTRA `observaciones_paciente`, que
 * puede traer datos de salud. Va separado por una línea y al final del
 * renglón: no se mezcla con el tratamiento, y quien llama lo lee último,
 * cuando ya sabe a quién está llamando.
 *
 * 🔑 EL CONTACTO VA EN EL COLOR DE LECTURA Y NO EN EL CALLADO, al revés que en
 * la agenda: acá el teléfono no es un detalle de la ficha, es LA ACCIÓN de
 * esta pantalla.
 */
function renglonDeTurnoFuturo( turno ) {

  const renglon = document.createElement( 'div' );
  renglon.className = 'fila-lupa';

  const cuando = document.createElement( 'p' );
  cuando.className = 'lupa-cuando';
  // CON AÑO, al revés que la agenda: esta lista cruza años —hay turnos de
  // noviembre y de marzo juntos— y sin el año no se sabe si uno falta un mes
  // o trece. Es el dato que decide a quién se llama primero.
  cuando.textContent = turnoEnPalabras( turno.inicio, true );

  const quien = document.createElement( 'p' );
  quien.className = 'lupa-quien';
  quien.textContent = turno.paciente.nombre + ' ' + turno.paciente.apellido;

  renglon.append( cuando, quien );

  // 🔴 LOS DOS DATOS DE CONTACTO PUEDEN SER NULOS, y no es un caso raro: en
  // `pacientes` las dos columnas son opcionales a propósito, porque Cecilia
  // carga a mano gente que sólo dejó un teléfono. Si no hay ninguno, la
  // pantalla LO DICE en vez de mostrar un renglón vacío: quien llama tiene que
  // saber que a esa persona no la va a poder llamar.
  const contacto = document.createElement( 'p' );
  contacto.className = 'lupa-contacto';

  const comoSeLoLlama = [];

  if ( turno.paciente.telefono ) {
    comoSeLoLlama.push( turno.paciente.telefono );
  }

  if ( turno.paciente.email ) {
    comoSeLoLlama.push( turno.paciente.email );
  }

  if ( comoSeLoLlama.length > 0 ) {
    contacto.textContent = comoSeLoLlama.join( ' · ' );
  }
  else {
    contacto.textContent = 'Sin teléfono ni correo en la ficha';
  }

  renglon.appendChild( contacto );

  const detalle = document.createElement( 'p' );
  detalle.className = 'lupa-detalle';

  const tratamiento = turno.tratamiento
    ? turno.tratamiento.nombre
    : 'Tratamiento sin cargar';

  detalle.textContent = tratamiento + ' · ' + turno.duracion_min + ' min';

  renglon.appendChild( detalle );

  if ( turno.observaciones_paciente ) {

    const motivo = document.createElement( 'p' );
    motivo.className = 'lupa-motivo';
    motivo.textContent = turno.observaciones_paciente;

    renglon.appendChild( motivo );
  }

  return renglon;
}


/** Pide los turnos de uno. Devuelve los datos, 'sin-acceso' o null. */
async function pedirLosTurnosDe( profesionalId ) {

  const respuesta = await fetch(
    DIRECCION_DE_LA_LUPA + '?profesional=' + profesionalId,
    { headers: cabecerasConSesion() }
  );

  if ( respuesta.status === 403 ) {
    return 'sin-acceso';
  }

  if ( !respuesta.ok ) {
    console.error( 'No se pudo leer los turnos. Estado:', respuesta.status );
    return null;
  }

  return await respuesta.json();
}


/**
 * Abre la lupa de un profesional.
 *
 * Recibe la FILA entera y no sólo el id, porque el título de la pantalla lleva
 * el nombre: pedirlo de nuevo al portero sería un viaje para un dato que el
 * renglón que se acaba de tocar ya tenía.
 */
async function irALaLupa( fila ) {

  const titulo = document.querySelector( '#lupa-titulo' );
  const ayuda = document.querySelector( '#lupa-ayuda' );
  const paraQue = document.querySelector( '#lupa-para-que' );
  const lista = document.querySelector( '#lupa-lista' );
  const aviso = document.querySelector( '#lupa-aviso' );

  titulo.textContent = 'Turnos de ' + fila.nombre + ' ' + fila.apellido;

  aviso.hidden = true;
  lista.hidden = true;
  paraQue.hidden = true;
  ayuda.hidden = false;
  ayuda.textContent = 'Cargando los turnos…';

  avanzarA( '#paso-lupa' );

  const datos = await pedirLosTurnosDe( fila.id );

  if ( datos === 'sin-acceso' ) {
    ayuda.hidden = true;
    aviso.hidden = false;
    aviso.textContent = 'Esta solapa es sólo para quien administra.';
    return;
  }

  if ( !datos ) {
    ayuda.hidden = true;
    aviso.hidden = false;
    aviso.textContent = 'No pudimos cargar los turnos. Probá de nuevo.';
    return;
  }

  lista.replaceChildren();

  for ( const turno of datos.turnos ) {
    lista.appendChild( renglonDeTurnoFuturo( turno ) );
  }

  ayuda.hidden = true;
  lista.hidden = false;

  // La advertencia aparece SÓLO con turnos en la lista: sin ninguno no hay a
  // quién llamar, y un aviso sobre una lista vacía es ruido.
  paraQue.hidden = datos.turnos.length === 0;

  if ( datos.turnos.length === 0 ) {
    ayuda.hidden = false;
    ayuda.textContent = 'Este profesional no tiene turnos sin atender.';
  }
}


// ── LOS OYENTES DE LA SOLAPA ──────────────────────────────────────────────

document.querySelector( '#ir-al-plantel' ).addEventListener( 'click', () => {

  // 🔑 `avanzarA` Y NO `reemplazarPor`, al revés que el paso de cargar: la
  // solapa es un DESVÍO de la agenda y el «atrás» del navegador tiene que
  // traer de vuelta a la agenda. En la carga de un turno el «atrás» no tenía
  // sentido porque la pantalla tiene su propio botón de salida.
  avanzarA( '#paso-plantel' );

  mostrarElPlantel();
} );


document.querySelector( '#volver-de-plantel' ).addEventListener(
  'click',
  () => {
    reemplazarPor( '#paso-agenda' );
  }
);


document.querySelector( '#volver-de-lupa' ).addEventListener( 'click', () => {
  reemplazarPor( '#paso-plantel' );
} );


// ── DAR DE BAJA Y VOLVER A ACTIVAR ────────────────────────────────────────

// A quién apunta el cartel abierto. Se guarda acá y no en el botón porque el
// que confirma es un botón FIJO del cartel, no el de la fila: cuando se toca
// «Sí», la fila ya no está en ninguna parte de la pantalla.
let elDeLaBaja = null


function abrirElCartelDeBaja( fila ) {

  elDeLaBaja = fila

  const quien = fila.nombre + ' ' + fila.apellido

  document.querySelector( '#baja-quien' ).textContent = quien

  // 🔴 EL CARTEL DICE CUÁNTA GENTE QUEDA COLGADA, y ése es el dato que hace
  // contestable la pregunta. Apagar a alguien NO cancela sus turnos ni le
  // avisa a ningún paciente: un cartel que sólo dijera «¿seguro?» escondería
  // justo la consecuencia.
  const cuantos = fila.turnosPendientes

  let que = 'No tiene turnos sin atender.'

  if ( cuantos === 1 ) {
    que = 'Tiene 1 turno sin atender. Darlo de baja no lo cancela ni le avisa'
      + ' a esa persona: hay que llamarla.'
  }

  if ( cuantos > 1 ) {
    que = 'Tiene ' + cuantos + ' turnos sin atender. Darlo de baja no los'
      + ' cancela ni le avisa a nadie: hay que llamar a cada paciente.'
  }

  document.querySelector( '#baja-que' ).textContent = que

  document.querySelector( '#cartel-baja' ).showModal()
}


function cerrarElCartelDeBaja() {

  document.querySelector( '#cartel-baja' ).close()

  elDeLaBaja = null
}


/**
 * Apaga o prende a alguien y vuelve a dibujar el plantel.
 *
 * 🔑 SE REDIBUJA ENTERO EN VEZ DE TOCAR EL RENGLÓN: la fila cambia de estado,
 * de texto, de botón y de orden en la lista. Parchear cuatro cosas a mano es
 * donde se cuela el renglón que quedó diciendo lo viejo, y la lista son siete
 * filas — volver a pedirla cuesta un viaje y no deja nada desincronizado.
 */
async function cambiarElEstado( fila, prender ) {

  const aviso = document.querySelector( '#plantel-aviso' )

  aviso.hidden = true

  let respuesta

  try {

    respuesta = await fetch( DIRECCION_DE_LA_BAJA, {
      method: 'POST',
      headers: {
        ...cabecerasConSesion(),
        'Content-Type': 'application/json'
      },
      body: JSON.stringify( {
        profesional_id: fila.id,
        activo: prender
      } )
    } )
  }
  catch {

    aviso.hidden = false
    aviso.textContent = 'No pudimos conectarnos. Probá de nuevo.'
    return
  }

  if ( !respuesta.ok ) {

    // El 409 trae un texto escrito para que lo lea una persona —«no podés
    // darte de baja a vos mismo»— y por eso se muestra tal cual en vez de
    // taparlo con un mensaje genérico. Los demás códigos sí van con uno
    // propio: el detalle de un 500 no le sirve a nadie de este lado.
    let texto = 'No pudimos cambiar el estado. Probá de nuevo.'

    if ( respuesta.status === 409 ) {

      const cuerpo = await respuesta.json()

      texto = cuerpo.error
    }

    aviso.hidden = false
    aviso.textContent = texto
    return
  }

  await mostrarElPlantel()

  // 🔑 DESPUÉS DE LA BAJA SE ABRE LA LUPA SOLA, y es la mitad que resuelve el
  // problema: la lista de a quién llamar aparece sin que nadie tenga que
  // acordarse de buscarla. Es la solución de Juan del 6-ago-2026 —«que se
  // resuelva en pantalla y no por correo»— y sin esto el cartel avisa de seis
  // personas colgadas y después las esconde.
  if ( !prender && fila.turnosPendientes > 0 ) {
    irALaLupa( fila )
  }
}


// ── EL ALTA DE UN PROFESIONAL ─────────────────────────────────────────────

/** Abre o cierra el alta, y esconde las salidas de la pantalla mientras está abierta. */
function mostrarElAltaDeProfesional( abierta ) {

  document.querySelector( '#alta-profesional' ).hidden = !abierta

  // Mismo criterio que la ficha nueva de un paciente: con el alta abierta, la
  // única salida visible es la del alta. Dos botones de salir uno debajo del
  // otro no dicen a dónde va cada uno.
  document.querySelector( '#abrir-alta-profesional' ).hidden = abierta
  document.querySelector( '#volver-de-plantel' ).hidden = abierta

  if ( abierta ) {
    document.querySelector( '#nuevo-nombre' ).focus()
  }
}


function vaciarElAlta() {

  for ( const id of [ 'nuevo-nombre', 'nuevo-apellido', 'nuevo-email',
                      'nuevo-acceso' ] ) {

    document.querySelector( '#' + id ).value = ''
  }

  document.querySelector( '#nuevo-admin' ).checked = false
}


async function darDeAlta() {

  const aviso = document.querySelector( '#plantel-aviso' )

  aviso.hidden = true

  const nombre = document.querySelector( '#nuevo-nombre' ).value.trim()
  const apellido = document.querySelector( '#nuevo-apellido' ).value.trim()
  const email = document.querySelector( '#nuevo-email' ).value.trim()
  const acceso = document.querySelector( '#nuevo-acceso' ).value.trim()

  // 🔑 LOS TRES OBLIGATORIOS SE CHEQUEAN ACÁ Y TAMBIÉN EN EL PORTERO, y no es
  // una duplicación por desconfianza: acá es para no hacer viajar un pedido
  // que ya se sabe incompleto, allá es la validación DE VERDAD. La de este
  // lado se saltea escribiendo el pedido a mano; la del portero no.
  if ( !nombre || !apellido || !email ) {

    aviso.hidden = false
    aviso.textContent = 'Faltan el nombre, el apellido o el correo.'
    return
  }

  let respuesta

  try {

    respuesta = await fetch( DIRECCION_DEL_ALTA, {
      method: 'POST',
      headers: {
        ...cabecerasConSesion(),
        'Content-Type': 'application/json'
      },
      body: JSON.stringify( {
        nombre: nombre,
        apellido: apellido,
        email: email,
        email_de_acceso: acceso,
        es_admin: document.querySelector( '#nuevo-admin' ).checked
      } )
    } )
  }
  catch {

    aviso.hidden = false
    aviso.textContent = 'No pudimos conectarnos. Probá de nuevo.'
    return
  }

  if ( !respuesta.ok ) {

    // El 409 es «ya hay alguien con ese correo», que no es un error del
    // sistema sino una persona que ya está cargada. Se muestra su texto.
    let texto = 'No pudimos dar de alta. Probá de nuevo.'

    if ( respuesta.status === 409 || respuesta.status === 400 ) {

      const cuerpo = await respuesta.json()

      texto = cuerpo.error
    }

    aviso.hidden = false
    aviso.textContent = texto
    return
  }

  vaciarElAlta()

  mostrarElAltaDeProfesional( false )

  await mostrarElPlantel()
}


// ── LOS OYENTES DEL ALTA Y LA BAJA ────────────────────────────────────────

document.querySelector( '#abrir-alta-profesional' ).addEventListener(
  'click',
  () => {
    mostrarElAltaDeProfesional( true )
  }
)


document.querySelector( '#alta-profesional-cancelar' ).addEventListener(
  'click',
  () => {
    vaciarElAlta()
    mostrarElAltaDeProfesional( false )
  }
)


document.querySelector( '#alta-profesional-guardar' ).addEventListener(
  'click',
  darDeAlta
)


document.querySelector( '#baja-no' ).addEventListener(
  'click',
  cerrarElCartelDeBaja
)


document.querySelector( '#baja-si' ).addEventListener( 'click', () => {

  const fila = elDeLaBaja

  cerrarElCartelDeBaja()

  if ( fila ) {
    cambiarElEstado( fila, false )
  }
} )


// ── QUÉ HACE CADA PROFESIONAL — etapa ⑤.6, rebanada C ─────────────────────

const DIRECCION_DE_SUS_TRATAMIENTOS =
  SUPABASE_URL + '/functions/v1/tratamientos-del-profesional'

const DIRECCION_DE_LA_PAREJA = SUPABASE_URL + '/functions/v1/pareja-del-panel'


/**
 * Arma UN renglón con su tilde.
 *
 * 🔑 EL `<label>` ENVUELVE TODO y por eso la fila entera prende el tilde. Con
 * once renglones seguidos, apuntarle a un cuadrado de 20 px con el pulgar es
 * donde se prende el tratamiento equivocado.
 *
 * 🔴 NO HAY BOTÓN DE GUARDAR, y es una decisión: cada tilde manda su propio
 * pedido. Un «guardar» al final obligaría a juntar once cambios y a decidir
 * qué pasa si uno falla y los otros no. Así, lo que falla es uno solo y la
 * fila vuelve a donde estaba.
 */
function renglonDeTratamiento( fila, profesionalId ) {

  const renglon = document.createElement( 'label' )
  renglon.className = 'fila-tratamiento'

  const tilde = document.createElement( 'input' )
  tilde.type = 'checkbox'
  tilde.checked = fila.loHace

  const nombre = document.createElement( 'span' )
  nombre.className = 'tratamiento-nombre'
  nombre.textContent = fila.nombre

  tilde.addEventListener( 'change', () => {
    cambiarLaPareja( renglon, tilde, profesionalId, fila.id )
  } )

  renglon.append( tilde, nombre )

  return renglon
}


/**
 * Prende o apaga un tratamiento.
 *
 * 🔴 SI EL PEDIDO FALLA, EL TILDE VUELVE SOLO. Sin esto, la pantalla queda
 * mostrando prendido algo que la base tiene apagado, y es el peor resultado
 * posible: nadie vuelve a mirar una pantalla que ya dice lo que quería ver.
 */
async function cambiarLaPareja( renglon, tilde, profesionalId, tratamientoId ) {

  const aviso = document.querySelector( '#tratamientos-aviso' )
  const comoEstaba = !tilde.checked

  aviso.hidden = true

  // Mientras el pedido viaja, la fila no acepta otro clic: dos toques rápidos
  // mandarían dos pedidos cruzados sobre la misma pareja.
  renglon.classList.add( 'tratamiento-esperando' )

  let respuesta

  try {

    respuesta = await fetch( DIRECCION_DE_LA_PAREJA, {
      method: 'POST',
      headers: {
        ...cabecerasConSesion(),
        'Content-Type': 'application/json'
      },
      body: JSON.stringify( {
        profesional_id: profesionalId,
        tratamiento_id: tratamientoId,
        activo: tilde.checked
      } )
    } )
  }
  catch {

    tilde.checked = comoEstaba
    renglon.classList.remove( 'tratamiento-esperando' )
    aviso.hidden = false
    aviso.textContent = 'No pudimos conectarnos. Probá de nuevo.'
    return
  }

  renglon.classList.remove( 'tratamiento-esperando' )

  if ( !respuesta.ok ) {

    tilde.checked = comoEstaba
    aviso.hidden = false
    aviso.textContent = 'No pudimos cambiar ese tratamiento. Probá de nuevo.'
  }
}


/** Pide qué hace un profesional. Devuelve los datos, 'sin-acceso' o null. */
async function pedirSusTratamientos( profesionalId ) {

  const respuesta = await fetch(
    DIRECCION_DE_SUS_TRATAMIENTOS + '?profesional=' + profesionalId,
    { headers: cabecerasConSesion() }
  )

  if ( respuesta.status === 403 ) {
    return 'sin-acceso'
  }

  if ( !respuesta.ok ) {
    console.error( 'No se pudo leer los tratamientos:', respuesta.status )
    return null
  }

  return await respuesta.json()
}


async function irALosTratamientos( fila ) {

  const titulo = document.querySelector( '#tratamientos-titulo' )
  const ayuda = document.querySelector( '#tratamientos-ayuda' )
  const paraQue = document.querySelector( '#tratamientos-para-que' )
  const lista = document.querySelector( '#tratamientos-lista' )
  const aviso = document.querySelector( '#tratamientos-aviso' )

  titulo.textContent = 'Qué hace ' + fila.nombre + ' ' + fila.apellido

  aviso.hidden = true
  lista.hidden = true
  paraQue.hidden = true
  ayuda.hidden = false
  ayuda.textContent = 'Cargando…'

  avanzarA( '#paso-tratamientos' )

  const datos = await pedirSusTratamientos( fila.id )

  if ( datos === 'sin-acceso' ) {
    ayuda.hidden = true
    aviso.hidden = false
    aviso.textContent = 'Esta solapa es sólo para quien administra.'
    return
  }

  if ( !datos ) {
    ayuda.hidden = true
    aviso.hidden = false
    aviso.textContent = 'No pudimos cargar los tratamientos. Probá de nuevo.'
    return
  }

  lista.replaceChildren()

  for ( const tratamiento of datos.tratamientos ) {
    lista.appendChild( renglonDeTratamiento( tratamiento, fila.id ) )
  }

  ayuda.hidden = true
  lista.hidden = false
  paraQue.hidden = false
}


document.querySelector( '#volver-de-tratamientos' ).addEventListener(
  'click',
  () => {
    // Se vuelve al plantel REDIBUJÁNDOLO: apagar todos los tratamientos de
    // alguien no cambia su fila, pero volver con la lista vieja puesta es como
    // se cuela un renglón que quedó diciendo lo de antes.
    reemplazarPor( '#paso-plantel' )
    mostrarElPlantel()
  }
)


// ══════════════════════════════════════════════════════════════════════
// LAS DURACIONES — UNA sola lista para las dos pantallas que la eligen
// ══════════════════════════════════════════════════════════════════════
//
// 🔑 ESTABAN ESCRITAS A MANO EN EL HTML y se mudaron acá el 13-oct-2026, al
// sumar la pantalla de MOVER: con dos listas escritas a mano, agregar una
// duración en una y no en la otra no falla con error — deja dos pantallas del
// mismo panel ofreciendo cosas distintas, y eso se descubre usándolas.
//
// ⚠️ EL TECHO DE VERDAD NO ESTÁ ACÁ: lo pone `_shared/duracion.ts` en el
// portero (30 a 300, en bloques de 30). Esta lista ofrece hasta 3 horas porque
// es lo que el consultorio usa; si hiciera falta más, el portero ya lo acepta.
const DURACIONES_DEL_PANEL = [
  { minutos: 30, comoSeLee: '30 minutos' },
  { minutos: 60, comoSeLee: '1 hora' },
  { minutos: 90, comoSeLee: '1 hora y media' },
  { minutos: 120, comoSeLee: '2 horas' },
  { minutos: 150, comoSeLee: '2 horas y media' },
  { minutos: 180, comoSeLee: '3 horas' }
];


function llenarLasDuraciones( select ) {

  select.textContent = '';

  DURACIONES_DEL_PANEL.forEach( ( cuanto ) => {

    const opcion = document.createElement( 'option' );

    opcion.value = cuanto.minutos;
    opcion.textContent = cuanto.comoSeLee;

    select.appendChild( opcion );
  } );
}


// Los dos desplegables se llenan al cargar la página y no al entrar a cada
// pantalla: la lista no viene de la base, así que no hay nada que esperar ni
// nada que pueda fallar en el camino.
llenarLasDuraciones( document.querySelector( '#turno-duracion' ) );

llenarLasDuraciones( document.querySelector( '#mover-duracion' ) );


// ══════════════════════════════════════════════════════════════════════
// MOVER UN TURNO DE HORA — etapa ⑤.4
// ══════════════════════════════════════════════════════════════════════
//
// QUÉ HACE: cambia a qué hora es un turno y cuánto dura. Nada más — ni de
// paciente, ni de profesional, ni de tratamiento. Eso no es una decisión de
// esta pantalla: el portero tiene permiso de escritura sobre `inicio` y
// `duracion_min` Y NADA MÁS, así que ofrecer el resto sería prometer algo que
// la base rechaza.
//
// 🔴 LA PANTALLA NO DEFIENDE NADA, igual que las otras tres del panel. Quien
// mueve un turno que no es suyo recibe 403 del portero, y eso no depende de
// que este archivo esconda un botón.

const DIRECCION_DE_MOVER = SUPABASE_URL + '/functions/v1/mover-turno';


// El turno que se está moviendo, tal cual lo mandó la agenda. Vacío fuera de
// esta pantalla.
let turnoQueSeMueve = null;


// La grilla de ESTA pantalla. Es la misma pieza que la de cargar un turno —la
// dibuja `dibujarLasHoras`— y se diferencia en tres datos.
const grillaDeMover = {

  caja: '#mover-horas',
  ayuda: '#mover-horas-ayuda',
  fecha: '#mover-fecha',
  duracion: '#mover-duracion',

  // Los tres se ponen al abrir la pantalla, en `irAMover`.
  profesionalId: null,
  excepto: null,
  elegida: null
};


/**
 * Se asegura de que el desplegable de duración OFREZCA la del turno.
 *
 * 🔴 EL MODO DE FALLA QUE TAPA ES SILENCIOSO: el portero acepta hasta 300
 * minutos y esta lista ofrece hasta 180, así que un turno de 240 —cargado
 * antes, o desde el Table Editor— deja el desplegable sin ninguna opción
 * elegida. Y entonces `value` es el texto vacío, la grilla pide
 * `?duracion=` sin número, el portero contesta 400 y la pantalla se abre muda
 * sin decir por qué. Agregar la opción que falta cuesta cuatro líneas; ésta
 * cuesta un rato de buscar el bug en el lugar equivocado.
 *
 * Y de paso evita duplicarla: se pregunta por el `<option>`, no por la lista.
 */
function asegurarLaDuracion( minutos ) {

  const select = document.querySelector( '#mover-duracion' );

  if ( select.querySelector( 'option[value="' + minutos + '"]' ) ) {
    return;
  }

  const opcion = document.createElement( 'option' );

  opcion.value = minutos;
  opcion.textContent = minutos + ' minutos';

  select.appendChild( opcion );
}


function avisarEnMover( texto ) {

  const cartel = document.querySelector( '#mover-aviso' );

  cartel.hidden = !texto;
  cartel.textContent = texto || '';
}


/**
 * Abre la pantalla de mover con un turno puesto.
 *
 * 🔴 EL DÍA SE SACA CON `diaDeUnInstante` Y NO CORTANDO EL TEXTO. La base
 * devuelve el instante en UTC ('2026-10-15T12:00:00+00:00' son las 09:00 de
 * Santa Fe), así que `inicio.slice( 0, 10 )` da el día correcto casi siempre y
 * el equivocado para todo turno de las 21 en adelante. Es una fecha válida,
 * bien escrita, un día corrida.
 *
 * 🔑 LA GRILLA ARRANCA SIN NINGUNA HORA ELEGIDA, a propósito, aunque el turno
 * ya tenga una. Dejar marcado el bloque de ahora ahorraría un toque en el caso
 * de cambiar sólo la duración, y a cambio el botón «Guardar» quedaría activo
 * sin que nadie haya elegido nada: un toque de más en el lugar equivocado
 * mandaría un turno a la hora que ya tenía. La hora de hoy se LEE en la
 * tarjeta de arriba; la de la grilla se ELIGE.
 */
function irAMover( turno ) {

  turnoQueSeMueve = turno;

  document.querySelector( '#mover-quien' ).textContent =
    turno.paciente.nombre + ' ' + turno.paciente.apellido
    + ' — ' + queDiceElTurno( turno );

  document.querySelector( '#mover-ahora' ).textContent =
    'Ahora: ' + turnoEnPalabras( turno.inicio )
    + ' · ' + turno.duracion_min + ' min';

  document.querySelector( '#mover-fecha' ).value = diaDeUnInstante( turno.inicio );

  asegurarLaDuracion( turno.duracion_min );

  document.querySelector( '#mover-duracion' ).value = turno.duracion_min;

  // 🔑 DE QUIÉN ES LA AGENDA QUE SE MIRA SALE DEL TURNO, no de un desplegable:
  // un turno no se le puede pasar a otro profesional desde acá, así que la
  // grilla que importa es la de su dueño. Para un admin que mira el turno de
  // otra persona, esto es lo que hace que vea los huecos correctos.
  grillaDeMover.profesionalId = turno.profesional.id;

  // Y el turno no se cuenta a sí mismo como ocupado.
  grillaDeMover.excepto = turno.id;

  grillaDeMover.elegida = null;

  avisarEnMover( '' );

  avanzarA( '#paso-mover' );

  dibujarLasHoras( grillaDeMover );
}


/**
 * Manda el cambio.
 *
 * 🔑 LOS DOS CHEQUEOS DE ACÁ NO DEFIENDEN LA BASE —eso es del portero—, evitan
 * dos cosas que confunden: mandar sin haber elegido hora, y mandar un cambio
 * que no cambia nada. Lo segundo no es inofensivo: el portero movería el turno
 * a la hora que ya tenía y le escribiría a la paciente un correo diciéndole que
 * su turno cambió.
 */
async function guardarElCambio() {

  if ( !grillaDeMover.elegida ) {
    avisarEnMover( 'Elegí un horario nuevo de la grilla.' );
    return;
  }

  const duracion = Number( document.querySelector( '#mover-duracion' ).value );

  // 🔴 SE COMPARAN INSTANTES, NO TEXTOS. El portero manda la hora con el desfase
  // de Santa Fe puesto ('…T09:00:00-03:00') y la base guarda el mismo instante
  // en UTC ('…T12:00:00+00:00'): son dos escrituras distintas de la misma hora,
  // así que compararlas como texto diría «cambió» siempre.
  const mismaHora =
    Date.parse( grillaDeMover.elegida ) === Date.parse( turnoQueSeMueve.inicio );

  if ( mismaHora && duracion === turnoQueSeMueve.duracion_min ) {
    avisarEnMover( 'Ese es el horario que ya tiene. No hay nada que cambiar.' );
    return;
  }

  const boton = document.querySelector( '#mover-guardar' );

  // El botón se apaga mientras viaja el pedido, igual que en el cartel de
  // cancelar: dos toques mandan dos movimientos y dos correos.
  boton.disabled = true;

  let respuesta;

  try {
    respuesta = await fetch(
      DIRECCION_DE_MOVER,
      {
        method: 'POST',
        headers: {
          ...cabecerasConSesion(),
          'Content-Type': 'application/json'
        },
        body: JSON.stringify( {
          turno_id: turnoQueSeMueve.id,
          inicio: grillaDeMover.elegida,
          duracion_min: duracion
        } )
      }
    );
  }
  catch {
    respuesta = null;
  }

  boton.disabled = false;

  if ( !respuesta ) {
    avisarEnMover( 'No pudimos conectar. Probá de nuevo.' );
    return;
  }

  // 🔑 EL 409 SE DICE CON SUS PALABRAS Y NO COMO UN ERROR DEL SISTEMA: significa
  // que ese horario se pisa con otro turno, que es información útil. Nadie se
  // equivocó, y el que rebota es el constraint `turnos_sin_solapar` haciendo su
  // trabajo. La grilla se vuelve a dibujar porque el choque puede ser con un
  // turno que entró después de que esta pantalla pidió los horarios.
  if ( respuesta.status === 409 ) {

    avisarEnMover( 'Ese horario se pisa con otro turno. Elegí otro.' );

    grillaDeMover.elegida = null;

    dibujarLasHoras( grillaDeMover );

    return;
  }

  if ( !respuesta.ok ) {
    avisarEnMover( 'No pudimos mover el turno. Probá de nuevo.' );
    return;
  }

  const datos = await respuesta.json();

  // Se vuelve al día NUEVO del turno y no al que se estaba mirando: si el
  // turno se movió de día, la agenda del día viejo ya no lo tiene, y quien
  // acaba de moverlo se queda sin ver el resultado de lo que hizo.
  const diaNuevo = document.querySelector( '#mover-fecha' ).value;

  await irAlDia( diaNuevo );

  reemplazarPor( '#paso-agenda' );

  aviso.hidden = false;

  // ⚠️ LO QUE SE DICE CAMBIA SEGÚN SI EL AVISO SALIÓ, igual que al agendar. Un
  // turno movido del que la paciente no se enteró es peor que no haberlo
  // movido: va a venir a la hora vieja, y alguien tiene que llamarla.
  aviso.textContent = datos.avisadoAlPaciente
    ? 'Turno movido y avisado por correo.'
    : 'Turno movido. ⚠️ NO se le pudo avisar a la paciente: hay que llamarla.';
}


document.querySelector( '#mover-guardar' ).addEventListener(
  'click',
  guardarElCambio
);


document.querySelector( '#volver-de-mover' ).addEventListener( 'click', () => {
  reemplazarPor( '#paso-agenda' );
} );


// LOS DOS CAMPOS QUE CAMBIAN LA RESPUESTA DE LA GRILLA. El profesional no está
// en la lista porque acá no se puede cambiar: es el dueño del turno.
//
// ⚠️ LA HORA ELEGIDA SE BORRA al cambiar cualquiera de los dos, por el mismo
// modo de falla silencioso que en cargar un turno: se elige un bloque con 30
// minutos, se pasa la duración a 90, y el bloque sigue marcado aunque ya no
// entre.
[ '#mover-fecha', '#mover-duracion' ].forEach( ( cual ) => {

  document.querySelector( cual ).addEventListener( 'change', () => {

    grillaDeMover.elegida = null;

    dibujarLasHoras( grillaDeMover );
  } );
} );


// ── LA SOLAPA DE LAS AUSENCIAS — etapa ⑤.5, rebanada A ────────────────────────
//
// QUÉ HACE, en una línea: lista las ausencias de quien entró —más los cierres
// de clínica que lo afectan—, deja cargar una nueva y prenderlas o apagarlas.
//
// 🔑 LO QUE ESTA PANTALLA NO DECIDE, y es la mitad del diseño: el portero ya
// resolvió quién puede tocar qué, y la respuesta trae `puedoTocar` fila por
// fila. Acá eso sólo decide si se DIBUJA el interruptor. La cerradura vuelve a
// aplicarse en `estado-de-ausencia`, que no le cree nada a lo que salió de acá.

const DIRECCION_DE_LAS_AUSENCIAS =
  SUPABASE_URL + '/functions/v1/ausencias-del-panel';

const DIRECCION_DE_CARGAR_AUSENCIA =
  SUPABASE_URL + '/functions/v1/cargar-ausencia';

const DIRECCION_DEL_ESTADO_DE_AUSENCIA =
  SUPABASE_URL + '/functions/v1/estado-de-ausencia';


// Las fechas de cada semana del mes, tal como las devuelve el portero. Se
// guardan para una sola cosa: escribir la ayuda del selector sin volver a
// pedirlas en cada cambio del desplegable.
let semanasDelMes = [];


/**
 * Qué tapa una ausencia, en palabras.
 *
 * 🔴 ES LA PIEZA QUE HACE VERIFICABLE LA LISTA. La fila cruda dice
 * «recurrente · semana 3», que no se puede chequear contra el almanaque; acá
 * dice «la semana que contiene el día 15, todos los meses». Y para las de
 * fechas dice el rango escrito como se lee.
 */
function queTapaLaAusencia( fila ) {

  if ( fila.tipo === 'recurrente' ) {

    const dia = 7 * fila.semanaDelMes - 6;

    return 'todos los meses, la semana que contiene el día ' + dia;
  }

  // Sin fecha de fin tapa un solo día, que es como se carga un feriado.
  if ( !fila.fechaHasta || fila.fechaHasta === fila.fechaDesde ) {
    return diaEnPalabras( fila.fechaDesde );
  }

  return 'del ' + diaEnPalabras( fila.fechaDesde ) +
    ' al ' + diaEnPalabras( fila.fechaHasta );
}


/**
 * El renglón callado de una ausencia: qué tapa, de quién es y si está apagada.
 *
 * 🔑 LOS TRES DATOS VAN EN LA MISMA FRASE, igual que en el plantel: es la
 * combinación la que decide si hay algo que hacer con esa fila.
 */
function queDiceLaAusencia( fila ) {

  const partes = [ queTapaLaAusencia( fila ) ];

  if ( fila.esDeLaClinica ) {
    partes.push( 'toda la clínica' );
  }

  // 🔑 «Apagada» SE DICE, no se deja sólo al color: el gris distingue las filas
  // de un vistazo y no sirve para quien no ve bien los contrastes.
  if ( !fila.activa ) {
    partes.push( 'apagada' );
  }

  return partes.join( ' · ' );
}


/**
 * Arma UN renglón de la lista de ausencias.
 *
 * 🔴 TODO LO QUE VIENE DE LA BASE VA CON `textContent`, nunca pegando HTML: la
 * descripción la escribió una persona. Misma defensa contra XSS
 * (Cross-Site Scripting) que el resto de las pantallas.
 */
function renglonDeAusencia( fila ) {

  const renglon = document.createElement( 'div' );
  renglon.className = 'fila-ausencia';

  if ( !fila.activa ) {
    renglon.classList.add( 'ausencia-apagada' );
  }

  if ( fila.esDeLaClinica ) {
    renglon.classList.add( 'ausencia-de-la-clinica' );
  }

  const datos = document.createElement( 'div' );
  datos.className = 'ausencia-datos';

  const que = document.createElement( 'p' );
  que.className = 'ausencia-que';
  que.textContent = fila.descripcion;

  const tapa = document.createElement( 'p' );
  tapa.className = 'ausencia-tapa';
  tapa.textContent = queDiceLaAusencia( fila );

  datos.append( que, tapa );
  renglon.appendChild( datos );

  // 🔒 EL INTERRUPTOR SÓLO SI EL PORTERO DIJO QUE SE PUEDE. Para un no-admin,
  // los cierres de clínica vienen con `puedoTocar: false`: los ve —si no, su
  // agenda aparece cerrada sin explicación— y no los puede destapar.
  if ( fila.puedoTocar ) {

    const acciones = document.createElement( 'div' );
    acciones.className = 'ausencia-acciones';

    const boton = document.createElement( 'button' );
    boton.type = 'button';
    boton.className = 'btn btn-2';

    if ( fila.activa ) {
      boton.textContent = 'Apagar';
      boton.setAttribute( 'aria-label', 'Apagar: ' + fila.descripcion );
    }
    else {
      boton.textContent = 'Prender';
      boton.setAttribute( 'aria-label', 'Prender: ' + fila.descripcion );
    }

    // 🔑 LOS DOS VAN DIRECTO, SIN CARTEL QUE PREGUNTE, y es la diferencia con
    // dar de baja a un profesional: ninguna de las dos direcciones le saca un
    // turno a nadie —el sistema no cancela nada acá— y las dos se deshacen con
    // el mismo botón. Preguntar donde no hace falta enseña a contestar que sí
    // sin leer, que es lo que arruina la pregunta del lado que importa.
    boton.addEventListener( 'click', () => {
      cambiarElEstadoDeLaAusencia( fila, !fila.activa );
    } );

    acciones.appendChild( boton );
    renglon.appendChild( acciones );
  }

  return renglon;
}


/** Pide las ausencias. Devuelve los datos, 'sin-acceso' o null. */
async function pedirLasAusencias() {

  const respuesta = await fetch(
    DIRECCION_DE_LAS_AUSENCIAS,
    { headers: cabecerasConSesion() }
  );

  if ( respuesta.status === 403 ) {
    return 'sin-acceso';
  }

  if ( !respuesta.ok ) {
    console.error( 'No se pudieron leer las ausencias. Estado:', respuesta.status );
    return null;
  }

  return await respuesta.json();
}


/**
 * Llena el desplegable de semanas con sus fechas reales.
 *
 * 🔴 ES LA PIEZA QUE EVITA EL ERROR CARO DE ESTA PANTALLA. «La tercera semana»
 * es ambiguo en castellano, el proyecto eligió UNA lectura —la fila del
 * almanaque que contiene el día 7N − 6— y está escrita en una migración que
 * nadie va a abrir antes de cargar una ausencia. Las fechas las calcula el
 * portero y acá sólo se muestran.
 */
function llenarLasSemanas( semanas ) {

  const selector = document.querySelector( '#ausencia-semana' );

  selector.replaceChildren();

  for ( const semana of semanas ) {

    const opcion = document.createElement( 'option' );
    opcion.value = semana.semana;
    opcion.textContent = 'La que contiene el día ' + semana.diaAncla;

    selector.appendChild( opcion );
  }

  escribirLaAyudaDeLaSemana();
}


/** La ayuda del selector: las dos próximas fechas que tapa la semana elegida. */
function escribirLaAyudaDeLaSemana() {

  const ayuda = document.querySelector( '#ausencia-semana-ayuda' );

  const elegida = Number( document.querySelector( '#ausencia-semana' ).value );

  const semana = semanasDelMes.find( ( fila ) => fila.semana === elegida );

  if ( !semana || semana.proximos.length === 0 ) {
    ayuda.textContent = '';
    return;
  }

  const tramos = semana.proximos.map( ( tramo ) => {

    if ( tramo.desde === tramo.hasta ) {
      return diaEnPalabras( tramo.desde );
    }

    return 'del ' + diaEnPalabras( tramo.desde ) +
      ' al ' + diaEnPalabras( tramo.hasta );
  } );

  ayuda.textContent = 'Las próximas que tapa: ' + tramos.join( ' · ' ) + '.';
}


/** Abre o cierra el alta, y de paso esconde el botón de salir. */
function mostrarElAltaDeAusencia( abierta ) {

  document.querySelector( '#alta-ausencia' ).hidden = !abierta;

  // Mismo criterio que el alta de ficha y la de profesional: con el alta
  // abierta había DOS botones «Volver» uno debajo del otro, iguales de forma, y
  // ninguno decía a dónde iba.
  document.querySelector( '#volver-de-ausencias' ).hidden = abierta;
  document.querySelector( '#abrir-alta-ausencia' ).hidden = abierta;

  if ( !abierta ) {
    return;
  }

  // Se vacía al abrir, no al cerrar: así un error de carga deja los datos a la
  // vista para corregirlos en vez de hacer tipear todo de nuevo.
  document.querySelector( '#ausencia-descripcion' ).value = '';
  document.querySelector( '#ausencia-desde' ).value = '';
  document.querySelector( '#ausencia-hasta' ).value = '';
  document.querySelector( '#ausencia-forma' ).value = 'unica';

  cambiarLaFormaDeLaAusencia();

  document.querySelector( '#ausencia-descripcion' ).focus();
}


/** Qué campos se ven según la forma elegida. */
function cambiarLaFormaDeLaAusencia() {

  const forma = document.querySelector( '#ausencia-forma' ).value;

  document.querySelector( '#ausencia-campos-fechas' ).hidden =
    forma !== 'unica';

  document.querySelector( '#ausencia-campos-semana' ).hidden =
    forma !== 'recurrente';
}


// Los dos carteles de turnos que existen en el panel. Son la MISMA pieza —una
// lista de turnos con su teléfono y un botón que lleva al día— y lo único que
// cambia es qué le pasó a esos turnos, que es contenido y no forma.
//
// 🔑 ES EL MISMO RECURSO QUE `grillaDeCarga` / `grillaDeMover`: un descriptor
// por pantalla en vez de dos copias de la función. Copiada, el día que se
// arregle un modo de falla del cartel hay que acordarse de arreglarlo dos veces
// — y acá el modo de falla sería no mostrar a quién llamar.
const cartelDeAusencias = {
  caja: '#turnos-tapados',
  lista: '#tapados-lista',
  ayuda: '#tapados-ayuda',

  texto: function ( cuantos ) {

    if ( cuantos === 1 ) {
      return 'Hay 1 turno agendado en esos días. El sistema NO lo canceló: hay'
        + ' que llamar a la paciente.';
    }

    return 'Hay ' + cuantos + ' turnos agendados en esos días. El sistema NO'
      + ' los canceló: hay que llamar a cada paciente.';
  }
};


// ⚠ EL TEXTO DE ESTE ES DISTINTO PORQUE LO QUE PASA ES DISTINTO, y la
// diferencia no es de tono: apagar un tramo saca horarios de la OFERTA, no de
// la agenda. Los turnos que ya estaban agendados se atienden igual.
const cartelDeLaAgenda = {
  caja: '#turnos-del-tramo',
  lista: '#tramo-lista-turnos',
  ayuda: '#tramo-ayuda-turnos',

  texto: function ( cuantos ) {

    const cola = ' en esa franja. Siguen en pie y se atienden igual: lo que ya'
      + ' no se puede es reservar ahí. Si no vas a atenderlos, hay que llamar'
      + ' o moverlos.';

    if ( cuantos === 1 ) {
      return 'Hay 1 turno agendado' + cola;
    }

    return 'Hay ' + cuantos + ' turnos agendados' + cola;
  }
};


/**
 * Dibuja el cartel de los turnos que quedaron tapados.
 *
 * 🔴 EL BOTÓN DE CADA RENGLÓN LLEVA A LA AGENDA DE ESE DÍA, NO CANCELA ACÁ, y
 * es una desviación deliberada del plan —que decía «el botón de cancelar de
 * cada uno»—. Dos motivos, y el segundo es el que decide:
 *
 *   · La agenda del día YA tiene cancelar con su cartel que pregunta y su
 *     recarga probada. Un segundo camino de cancelación son dos lugares que
 *     hay que mantener sincronizados, y el día que se separen, el que quede
 *     viejo cancela sin avisar a la paciente.
 *   · Y sobre todo: en la agenda está TAMBIÉN el botón de MOVER. Antes de
 *     cancelarle el turno a alguien casi siempre conviene ofrecerle otro
 *     horario, y esta lista no puede hacerlo. Llevar al día deja las dos
 *     salidas a la vista en vez de empujar a la peor.
 */
function mostrarLosTapados( descriptor, turnos ) {

  const cartel = document.querySelector( descriptor.caja );
  const lista = document.querySelector( descriptor.lista );
  const ayuda = document.querySelector( descriptor.ayuda );

  if ( turnos.length === 0 ) {
    cartel.hidden = true;
    return;
  }

  ayuda.textContent = descriptor.texto( turnos.length );

  lista.replaceChildren();

  for ( const turno of turnos ) {

    const renglon = document.createElement( 'div' );
    renglon.className = 'fila-tapado';

    const datos = document.createElement( 'div' );
    datos.className = 'tapado-datos';

    const cuando = document.createElement( 'p' );
    cuando.className = 'tapado-cuando';
    cuando.textContent = turnoEnPalabras( turno.inicio );

    // 🔒 EL TELÉFONO ENTERO Y A LA VISTA: es el dato que se va a copiar para
    // llamar. Y si no hay teléfono cargado se dice, porque entonces no hay por
    // dónde avisarle y alguien tiene que buscar otra vía.
    const quien = document.createElement( 'p' );
    quien.className = 'tapado-quien';

    const partes = [ turno.paciente.nombre + ' ' + turno.paciente.apellido ];

    if ( turno.paciente.telefono ) {
      partes.push( turno.paciente.telefono );
    }
    else {
      partes.push( 'sin teléfono cargado' );
    }

    partes.push( turno.profesional.nombre + ' ' + turno.profesional.apellido );

    quien.textContent = partes.join( ' · ' );

    datos.append( cuando, quien );
    renglon.appendChild( datos );

    const acciones = document.createElement( 'div' );
    acciones.className = 'tapado-acciones';

    const ir = document.createElement( 'button' );
    ir.type = 'button';
    ir.className = 'btn btn-2';
    ir.textContent = 'Ver en la agenda';

    ir.setAttribute(
      'aria-label',
      'Ver en la agenda el turno de ' + turno.paciente.nombre + ' '
        + turno.paciente.apellido
    );

    ir.addEventListener( 'click', async () => {
      await irAlDia( diaDeUnInstante( turno.inicio ) );
      reemplazarPor( '#paso-agenda' );
    } );

    acciones.appendChild( ir );
    renglon.appendChild( acciones );

    lista.appendChild( renglon );
  }

  cartel.hidden = false;
}


async function mostrarLasAusencias() {

  const ayuda = document.querySelector( '#ausencias-ayuda' );
  const lista = document.querySelector( '#ausencias-lista' );
  const aviso = document.querySelector( '#ausencias-aviso' );

  aviso.hidden = true;
  lista.hidden = true;
  document.querySelector( cartelDeAusencias.caja ).hidden = true;
  ayuda.hidden = false;
  ayuda.textContent = 'Cargando las ausencias…';

  const datos = await pedirLasAusencias();

  if ( datos === 'sin-acceso' ) {
    ayuda.hidden = true;
    aviso.hidden = false;
    aviso.textContent = 'Esta solapa es sólo para el personal del consultorio.';
    return;
  }

  if ( !datos ) {
    ayuda.hidden = true;
    aviso.hidden = false;
    aviso.textContent = 'No pudimos cargar las ausencias. Probá de nuevo.';
    return;
  }

  semanasDelMes = datos.semanasDelMes;

  llenarLasSemanas( datos.semanasDelMes );

  // 🔒 EL SELECTOR DE ALCANCE SÓLO PARA QUIEN ADMINISTRA. Una ausencia sin
  // profesional tapa a TODO el plantel. Y esto no es la cerradura: el portero
  // contesta 403 a un no-admin que mande `alcance: 'clinica'`.
  document.querySelector( '#ausencia-campo-alcance' ).hidden = !datos.esAdmin;

  // Se vacía antes de colgar: sin esto, entrar dos veces a la solapa APILA la
  // lista debajo de la anterior. No falla con error — muestra el doble.
  lista.replaceChildren();

  if ( datos.ausencias.length === 0 ) {
    ayuda.hidden = false;
    ayuda.textContent =
      'No tenés ninguna ausencia cargada. Mientras no haya ninguna, el sitio '
      + 'ofrece turnos todos los días que tengas agenda.';
    return;
  }

  for ( const fila of datos.ausencias ) {
    lista.appendChild( renglonDeAusencia( fila ) );
  }

  ayuda.hidden = true;
  lista.hidden = false;
}


/** Prende o apaga una ausencia. */
async function cambiarElEstadoDeLaAusencia( fila, prender ) {

  const aviso = document.querySelector( '#ausencias-aviso' );

  aviso.hidden = true;

  let respuesta;

  try {
    respuesta = await fetch(
      DIRECCION_DEL_ESTADO_DE_AUSENCIA,
      {
        method: 'POST',
        headers: {
          'apikey': SUPABASE_CLAVE_PUBLICA,
          'Authorization': 'Bearer ' + tokenDeLaSesion(),
          'Content-Type': 'application/json'
        },
        body: JSON.stringify( { id: fila.id, activa: prender } )
      }
    );
  }
  catch {
    respuesta = null;
  }

  if ( !respuesta || !respuesta.ok ) {
    aviso.hidden = false;
    aviso.textContent = 'No pudimos cambiar esa ausencia. Probá de nuevo.';
    return;
  }

  const datos = await respuesta.json();

  // 🔴 SE RECARGA LA LISTA EN VEZ DE CAMBIAR EL RENGLÓN A MANO, por el mismo
  // motivo que la agenda al cancelar: lo que se vuelve a dibujar es lo que la
  // base dice AHORA, no lo que esta pantalla supone que quedó.
  await mostrarLasAusencias();

  // 🔑 PRENDER TAPA DÍAS IGUAL QUE CARGAR, así que vuelve el mismo aviso.
  // Apagar destapa: ahí no hay a quién llamar y la lista viene vacía.
  mostrarLosTapados( cartelDeAusencias, datos.turnosTapados );

  if ( datos.sePudoContar === false ) {
    aviso.hidden = false;
    aviso.textContent =
      'La ausencia quedó prendida, pero no pudimos revisar si tapa turnos ya '
      + 'agendados. Conviene mirar la agenda de esos días.';
  }
}


/** Carga la ausencia que está escrita en el alta. */
async function guardarLaAusencia() {

  const aviso = document.querySelector( '#ausencias-aviso' );
  const boton = document.querySelector( '#alta-ausencia-guardar' );

  aviso.hidden = true;

  const forma = document.querySelector( '#ausencia-forma' ).value;

  const cuerpo = {
    descripcion: document.querySelector( '#ausencia-descripcion' ).value,
    tipo: forma
  };

  // 🔒 EL ALCANCE VIAJA EXPLÍCITO, nunca por omisión de un campo. El portero
  // rechaza lo que no sea 'propio' o 'clinica', y el selector está escondido
  // para quien no administra, así que acá el default es el seguro.
  const alcance = document.querySelector( '#ausencia-alcance' );

  cuerpo.alcance = alcance.value;

  if ( document.querySelector( '#ausencia-campo-alcance' ).hidden ) {
    cuerpo.alcance = 'propio';
  }

  if ( forma === 'unica' ) {
    cuerpo.fecha_desde = document.querySelector( '#ausencia-desde' ).value;
    cuerpo.fecha_hasta = document.querySelector( '#ausencia-hasta' ).value;
  }
  else {
    cuerpo.semana_del_mes =
      Number( document.querySelector( '#ausencia-semana' ).value );
  }

  // 🔴 EL BOTÓN SE APAGA MIENTRAS VIAJA EL PEDIDO. Sin esto, dos toques cargan
  // la ausencia DOS VECES: la tabla no tiene unique y las dos filas entran,
  // tapando lo mismo y dejando la lista con un duplicado que hay que apagar de
  // a uno. Mismo recurso que el cartel de cancelar.
  boton.disabled = true;

  let respuesta;

  try {
    respuesta = await fetch(
      DIRECCION_DE_CARGAR_AUSENCIA,
      {
        method: 'POST',
        headers: {
          'apikey': SUPABASE_CLAVE_PUBLICA,
          'Authorization': 'Bearer ' + tokenDeLaSesion(),
          'Content-Type': 'application/json'
        },
        body: JSON.stringify( cuerpo )
      }
    );
  }
  catch {
    respuesta = null;
  }

  boton.disabled = false;

  if ( !respuesta ) {
    aviso.hidden = false;
    aviso.textContent = 'No pudimos cargar la ausencia. Probá de nuevo.';
    return;
  }

  // 🔑 EL 400 DEL PORTERO TRAE UN TEXTO QUE SE PUEDE MOSTRAR TAL CUAL —«falta
  // la descripción», «la fecha de fin es anterior a la de arranque»— y eso es
  // a propósito: son errores de carga, no de sistema, y quien los lee es quien
  // los puede corregir. El alta QUEDA ABIERTA con lo tipeado adentro.
  if ( respuesta.status === 400 ) {

    const datos = await respuesta.json();

    aviso.hidden = false;
    aviso.textContent = datos.error;
    return;
  }

  if ( respuesta.status === 403 ) {
    aviso.hidden = false;
    aviso.textContent = 'No tenés permiso para cargar esa ausencia.';
    return;
  }

  if ( !respuesta.ok ) {
    aviso.hidden = false;
    aviso.textContent = 'No pudimos cargar la ausencia. Probá de nuevo.';
    return;
  }

  const datos = await respuesta.json();

  mostrarElAltaDeAusencia( false );

  await mostrarLasAusencias();

  mostrarLosTapados( cartelDeAusencias, datos.turnosTapados );

  if ( datos.sePudoContar === false ) {
    aviso.hidden = false;
    aviso.textContent =
      'La ausencia quedó cargada, pero no pudimos revisar si tapa turnos ya '
      + 'agendados. Conviene mirar la agenda de esos días.';
  }
}


// ── LOS OYENTES DE LA SOLAPA DE AUSENCIAS ────────────────────────────────────

document.querySelector( '#ir-a-ausencias' ).addEventListener( 'click', async () => {
  mostrarElAltaDeAusencia( false );
  avanzarA( '#paso-ausencias' );
  await mostrarLasAusencias();
} );


document.querySelector( '#volver-de-ausencias' ).addEventListener( 'click', () => {
  reemplazarPor( '#paso-agenda' );
} );


document.querySelector( '#abrir-alta-ausencia' ).addEventListener( 'click', () => {
  mostrarElAltaDeAusencia( true );
} );


document.querySelector( '#alta-ausencia-cancelar' ).addEventListener( 'click', () => {
  mostrarElAltaDeAusencia( false );
} );


document.querySelector( '#alta-ausencia-guardar' ).addEventListener( 'click', () => {
  guardarLaAusencia();
} );


document.querySelector( '#ausencia-forma' ).addEventListener( 'change', () => {
  cambiarLaFormaDeLaAusencia();
} );


document.querySelector( '#ausencia-semana' ).addEventListener( 'change', () => {
  escribirLaAyudaDeLaSemana();
} );


// ── LA SOLAPA DE LA AGENDA SEMANAL — etapa ⑤.5, rebanada C ───────────────────
//
// QUÉ HACE: muestra los siete días con sus tramos de atención y deja agregar,
// apagar y volver a prender.
//
// ⚠ VOCABULARIO: acá se edita LA REGLA SEMANAL —una fila cubre todos los martes
// del año—. Lo que tapa fechas concretas son las ausencias, que son la solapa
// de al lado.

const DIRECCION_DE_MI_AGENDA =
  SUPABASE_URL + '/functions/v1/agenda-del-profesional';

const DIRECCION_DE_CARGAR_TRAMO =
  SUPABASE_URL + '/functions/v1/cargar-tramo';

const DIRECCION_DEL_ESTADO_DEL_TRAMO =
  SUPABASE_URL + '/functions/v1/estado-del-tramo';


// Los nombres de los días en el orden ISO que usa la tabla: la posición 0 es
// lunes, porque el portero manda del 1 al 7.
//
// 🔑 EL NÚMERO NO SE MUESTRA NUNCA. La base guarda 1..7 —el porqué está en la
// migración `numerar_dias_de_semana`— y la traducción a palabras vive en UN
// solo lugar, acá.
const NOMBRES_DE_LOS_DIAS = [
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
  'Domingo'
];


/**
 * Las horas de un tramo, escritas: «08:00 a 14:00 · se estira hasta 14:30».
 *
 * 🔑 LA HORA SE CORTA A 'HH:MM' porque Postgres devuelve `time` como
 * '08:00:00', y los segundos no dicen nada en una agenda de consultorio.
 *
 * ⚠ Y EL TECHO SE NOMBRA CON LO QUE HACE, no con el nombre de la columna: «se
 * estira hasta» explica el dato, «fin_maximo» lo repite. Es el campo que ya se
 * midió que confunde.
 */
function horasDelTramo( tramo ) {

  const partes = [
    tramo.inicio.slice( 0, 5 ) + ' a ' + tramo.fin.slice( 0, 5 )
  ];

  if ( tramo.finMaximo ) {
    partes.push( 'se estira hasta ' + tramo.finMaximo.slice( 0, 5 ) );
  }

  if ( !tramo.activo ) {
    partes.push( 'apagado' );
  }

  return partes.join( ' · ' );
}


/** Arma el renglón de UN tramo, con su interruptor. */
function renglonDelTramo( tramo ) {

  const renglon = document.createElement( 'div' );
  renglon.className = 'tramo';

  if ( !tramo.activo ) {
    renglon.classList.add( 'tramo-apagado' );
  }

  const horas = document.createElement( 'p' );
  horas.className = 'tramo-horas';
  horas.textContent = horasDelTramo( tramo );

  renglon.appendChild( horas );

  const acciones = document.createElement( 'div' );
  acciones.className = 'tramo-acciones';

  const boton = document.createElement( 'button' );
  boton.type = 'button';
  boton.className = 'btn btn-2';

  if ( tramo.activo ) {
    boton.textContent = 'Apagar';
    boton.setAttribute(
      'aria-label',
      'Apagar el tramo de ' + horasDelTramo( tramo )
    );
  }
  else {
    boton.textContent = 'Prender';
    boton.setAttribute(
      'aria-label',
      'Prender el tramo de ' + horasDelTramo( tramo )
    );
  }

  // 🔴 APAGAR VA DIRECTO Y NO ABRE UN CARTEL QUE PREGUNTE, al contrario de la
  // baja de un profesional, y el motivo es el mismo que en las ausencias: NO
  // CANCELA NADA. Los turnos que ya estaban agendados en esa franja siguen en
  // pie; lo que cambia es que ahí ya no se puede reservar. Y se deshace con el
  // botón de al lado.
  boton.addEventListener( 'click', () => {
    cambiarElEstadoDelTramo( tramo, !tramo.activo );
  } );

  acciones.appendChild( boton );
  renglon.appendChild( acciones );

  return renglon;
}


/** Arma el bloque de UN día, con sus tramos adentro. */
function renglonDelDia( dia ) {

  const renglon = document.createElement( 'div' );
  renglon.className = 'fila-dia';

  const nombre = document.createElement( 'p' );
  nombre.className = 'dia-nombre';
  nombre.textContent = NOMBRES_DE_LOS_DIAS[ dia.dia - 1 ];

  renglon.appendChild( nombre );

  // 🔑 EL DÍA SIN TRAMOS LO DICE, no se queda en blanco: un renglón vacío se
  // lee como un error de carga, y «no atiendo los viernes» es un dato que la
  // pantalla tiene que poder mostrar.
  if ( dia.tramos.length === 0 ) {

    const vacio = document.createElement( 'p' );
    vacio.className = 'dia-vacio';
    vacio.textContent = 'No atiende';

    renglon.appendChild( vacio );

    return renglon;
  }

  const tramos = document.createElement( 'div' );
  tramos.className = 'dia-tramos';

  for ( const tramo of dia.tramos ) {
    tramos.appendChild( renglonDelTramo( tramo ) );
  }

  renglon.appendChild( tramos );

  return renglon;
}


/** Pide la agenda semanal. Devuelve los datos, 'sin-acceso' o null. */
async function pedirMisHorarios() {

  const respuesta = await fetch(
    DIRECCION_DE_MI_AGENDA,
    { headers: cabecerasConSesion() }
  );

  if ( respuesta.status === 403 ) {
    return 'sin-acceso';
  }

  if ( !respuesta.ok ) {
    console.error( 'No se pudo leer la agenda. Estado:', respuesta.status );
    return null;
  }

  return await respuesta.json();
}


async function mostrarMisHorarios() {

  const ayuda = document.querySelector( '#mis-horarios-ayuda' );
  const lista = document.querySelector( '#mis-horarios-lista' );
  const aviso = document.querySelector( '#mis-horarios-aviso' );

  aviso.hidden = true;
  lista.hidden = true;
  document.querySelector( cartelDeLaAgenda.caja ).hidden = true;
  ayuda.hidden = false;
  ayuda.textContent = 'Cargando la agenda…';

  const datos = await pedirMisHorarios();

  if ( datos === 'sin-acceso' ) {
    ayuda.hidden = true;
    aviso.hidden = false;
    aviso.textContent = 'Esta solapa es sólo para el personal del consultorio.';
    return;
  }

  if ( !datos ) {
    ayuda.hidden = true;
    aviso.hidden = false;
    aviso.textContent = 'No pudimos cargar la agenda. Probá de nuevo.';
    return;
  }

  // Se vacía antes de colgar: sin esto, entrar dos veces APILA la semana debajo
  // de la anterior. No falla con error — muestra el doble.
  lista.replaceChildren();

  for ( const dia of datos.semana ) {
    lista.appendChild( renglonDelDia( dia ) );
  }

  // 🔑 SI NO HAY NI UN TRAMO EN TODA LA SEMANA SE DICE APARTE, porque los siete
  // «No atiende» en fila se leen como una pantalla rota y no como el estado de
  // alguien recién dado de alta. Es el caso del profesional nuevo.
  const algunTramo = datos.semana.some( ( dia ) => dia.tramos.length > 0 );

  if ( !algunTramo ) {
    ayuda.hidden = false;
    ayuda.textContent =
      'Todavía no hay ningún tramo cargado: mientras la agenda esté vacía, '
      + 'nadie puede reservar un turno.';
  }
  else {
    ayuda.hidden = true;
  }

  lista.hidden = false;
}


/** Abre o cierra el alta de un tramo. */
function mostrarElAltaDeTramo( abierta ) {

  document.querySelector( '#alta-tramo' ).hidden = !abierta;

  // Mismo criterio que las otras tres altas del panel: con el alta abierta
  // había dos botones «Volver» uno debajo del otro.
  document.querySelector( '#volver-de-mis-horarios' ).hidden = abierta;
  document.querySelector( '#abrir-alta-tramo' ).hidden = abierta;

  if ( !abierta ) {
    return;
  }

  document.querySelector( '#tramo-inicio' ).value = '';
  document.querySelector( '#tramo-fin' ).value = '';
  document.querySelector( '#tramo-techo' ).value = '';

  document.querySelector( '#tramo-dia' ).focus();
}


/** Prende o apaga un tramo. */
async function cambiarElEstadoDelTramo( tramo, prender ) {

  const aviso = document.querySelector( '#mis-horarios-aviso' );

  aviso.hidden = true;

  let respuesta;

  try {
    respuesta = await fetch(
      DIRECCION_DEL_ESTADO_DEL_TRAMO,
      {
        method: 'POST',
        headers: {
          'apikey': SUPABASE_CLAVE_PUBLICA,
          'Authorization': 'Bearer ' + tokenDeLaSesion(),
          'Content-Type': 'application/json'
        },
        body: JSON.stringify( { id: tramo.id, activo: prender } )
      }
    );
  }
  catch {
    respuesta = null;
  }

  if ( !respuesta || !respuesta.ok ) {
    aviso.hidden = false;
    aviso.textContent = 'No pudimos cambiar ese tramo. Probá de nuevo.';
    return;
  }

  const datos = await respuesta.json();

  // Se recarga en vez de cambiar el renglón a mano: lo que se vuelve a dibujar
  // es lo que la base dice ahora.
  await mostrarMisHorarios();

  mostrarLosTapados( cartelDeLaAgenda, datos.turnosAfectados );

  if ( datos.sePudoContar === false ) {
    aviso.hidden = false;
    aviso.textContent =
      'El tramo se apagó, pero no pudimos revisar si había turnos agendados en '
      + 'esa franja. Conviene mirar la agenda de esos días.';
  }
}


/** Carga el tramo que está escrito en el alta. */
async function guardarElTramo() {

  const aviso = document.querySelector( '#mis-horarios-aviso' );
  const boton = document.querySelector( '#alta-tramo-guardar' );

  aviso.hidden = true;

  const cuerpo = {
    dia_semana: Number( document.querySelector( '#tramo-dia' ).value ),
    inicio: document.querySelector( '#tramo-inicio' ).value,
    fin: document.querySelector( '#tramo-fin' ).value
  };

  // 🔑 EL TECHO VIAJA SÓLO SI SE ESCRIBIÓ. Vacío significa «este tramo no se
  // estira», no «se estira cero minutos», y el portero lo guarda en `null`.
  const techo = document.querySelector( '#tramo-techo' ).value;

  if ( techo ) {
    cuerpo.fin_maximo = techo;
  }

  // 🔴 EL BOTÓN SE APAGA MIENTRAS VIAJA EL PEDIDO: sin esto, dos toques cargan
  // el tramo dos veces. El segundo rebotaría con 400 por solaparse consigo
  // mismo, pero quien mira vería un error donde no hubo ninguno.
  boton.disabled = true;

  let respuesta;

  try {
    respuesta = await fetch(
      DIRECCION_DE_CARGAR_TRAMO,
      {
        method: 'POST',
        headers: {
          'apikey': SUPABASE_CLAVE_PUBLICA,
          'Authorization': 'Bearer ' + tokenDeLaSesion(),
          'Content-Type': 'application/json'
        },
        body: JSON.stringify( cuerpo )
      }
    );
  }
  catch {
    respuesta = null;
  }

  boton.disabled = false;

  if ( !respuesta ) {
    aviso.hidden = false;
    aviso.textContent = 'No pudimos cargar el tramo. Probá de nuevo.';
    return;
  }

  // 🔑 EL TEXTO DEL 400 SE MUESTRA TAL CUAL —«el cierre tiene que ser posterior
  // al inicio», «ese horario se pisa con el tramo de 08:00 a 14:00»— y el alta
  // queda ABIERTA con lo tipeado adentro: son errores de carga, y quien los lee
  // es quien los puede corregir.
  if ( respuesta.status === 400 ) {

    const datos = await respuesta.json();

    aviso.hidden = false;
    aviso.textContent = datos.error;
    return;
  }

  if ( respuesta.status === 403 ) {
    aviso.hidden = false;
    aviso.textContent = 'No tenés permiso para tocar esa agenda.';
    return;
  }

  if ( !respuesta.ok ) {
    aviso.hidden = false;
    aviso.textContent = 'No pudimos cargar el tramo. Probá de nuevo.';
    return;
  }

  mostrarElAltaDeTramo( false );

  await mostrarMisHorarios();
}


// ── LOS OYENTES DE LA AGENDA SEMANAL ─────────────────────────────────────────

/**
 * Cuelga «Mis turnos»: los que este profesional todavía no atendió, sin
 * importar la fecha. Es una pantalla propia desde el 15-oct-2026.
 *
 * 🔑 PARA QUÉ EXISTE, y no es una lista más: la agenda del día se mira POR
 * FECHA, así que un turno de la semana que viene no existe para el profesional
 * hasta que adivine el día. Ésta no tiene fecha.
 *
 * 🔒 PIDE SUS PROPIOS TURNOS Y NADA MÁS. Manda `yoSoy`, y si mandara otro id
 * el portero contesta 403 — el chequeo vive allá, no acá. Esconder o no
 * mandar no es la cerradura.
 */
async function mostrarMisTurnos() {

  const ayuda = document.querySelector( '#mis-turnos-ayuda' );
  const lista = document.querySelector( '#mis-turnos-lista' );

  lista.hidden = true;
  ayuda.hidden = false;
  ayuda.textContent = 'Cargando los turnos…';

  // Sin id no hay a quién pedirle. Pasa si la agenda del día falló antes.
  if ( yoSoy === null ) {
    ayuda.textContent = 'No pudimos cargar tus turnos. Probá de nuevo.';
    return;
  }

  const datos = await pedirLosTurnosDe( yoSoy );

  if ( datos === 'sin-acceso' || !datos ) {
    ayuda.textContent = 'No pudimos cargar tus turnos. Probá de nuevo.';
    return;
  }

  // Se vacía antes de colgar: sin esto, entrar dos veces APILA la lista
  // debajo de la anterior. No falla con error — muestra el doble.
  lista.replaceChildren();

  if ( datos.turnos.length === 0 ) {
    ayuda.textContent = 'No tenés turnos pendientes.';
    return;
  }

  for ( const turno of datos.turnos ) {
    lista.appendChild( renglonDeTurnoFuturo( turno ) );
  }

  ayuda.hidden = true;
  lista.hidden = false;
}


document.querySelector( '#ir-a-mis-turnos' ).addEventListener( 'click', async () => {
  avanzarA( '#paso-mis-turnos' );
  await mostrarMisTurnos();
} );


document.querySelector( '#volver-de-mis-turnos' ).addEventListener( 'click', () => {
  reemplazarPor( '#paso-agenda' );
} );


document.querySelector( '#ir-a-mis-horarios' ).addEventListener( 'click', async () => {
  mostrarElAltaDeTramo( false );
  avanzarA( '#paso-mis-horarios' );
  await mostrarMisHorarios();
} );


document.querySelector( '#volver-de-mis-horarios' ).addEventListener( 'click', () => {
  reemplazarPor( '#paso-agenda' );
} );


document.querySelector( '#abrir-alta-tramo' ).addEventListener( 'click', () => {
  mostrarElAltaDeTramo( true );
} );


document.querySelector( '#alta-tramo-cancelar' ).addEventListener( 'click', () => {
  mostrarElAltaDeTramo( false );
} );


document.querySelector( '#alta-tramo-guardar' ).addEventListener( 'click', () => {
  guardarElTramo();
} );


// ══════════════════════════════════════════════════════════════════════
// LOS PACIENTES — CORREGIR UNA FICHA. Tramo 1 de la fase de fichas.
// ══════════════════════════════════════════════════════════════════════
//
// 🔴 LA PANTALLA NO DEFIENDE NADA, igual que las otras dos solapas: el portero
// contesta 403 a quien no tenga acceso al panel, mire lo que mire este HTML.
//
// ⚠️ ACÁ SÓLO SE CORRIGE. Apagar la ficha y suprimirla son los tramos 2 y 3, y
// sus botones no existen todavía a propósito: el borrado es irreversible y va
// último y solo.

const DIRECCION_DE_CORREGIR = SUPABASE_URL + '/functions/v1/corregir-paciente';

// 🔴 NO ES `DIRECCION_DE_FICHA`, que es el ALTA (`paciente-del-panel`). Éste
// LEE una ficha por `id` y devuelve las diez columnas más la edad. Se llaman
// parecido porque las dos son «la ficha»; hacen cosas opuestas.
const DIRECCION_DE_LEER_FICHA =
  SUPABASE_URL + '/functions/v1/ficha-del-paciente';


// La ficha que está abierta, tal como la devolvió el portero. Sirve para dos
// cosas, y las dos importan: de acá sale el `paciente_id` que se manda, y
// contra esto se compara el correo para saber si hace falta repetirlo.
let fichaEnPantalla = null;


function avisarEnPacientes( texto ) {

  const cartel = document.querySelector( '#pacientes-aviso' );

  cartel.hidden = !texto;
  cartel.textContent = texto || '';
}


/**
 * Abre o cierra la ficha.
 *
 * 🔑 Y DE PASO ESCONDE «Volver a la agenda», por el mismo motivo que en la
 * carga de un turno: con la ficha abierta quedaban DOS botones «Volver» uno
 * debajo del otro, iguales de forma y de color, y la pantalla ofrecía dos
 * salidas sin decir a dónde va cada una. Mientras se está en el medio de algo,
 * la única salida visible es la de ese algo.
 */
function mostrarLaFicha( abierta ) {

  document.querySelector( '#ficha-abierta' ).hidden = !abierta;

  document.querySelector( '#acciones-de-pacientes' ).hidden = abierta;
}


/**
 * Carga el formulario con lo que la ficha dice hoy.
 *
 * 🏁 LA TRAMPA QUE ESTE ARCHIVO TENÍA ARMADA ESTÁ DESACTIVADA (tramo C,
 * 2-ene-2027), y el argumento viejo se deja escrito porque explica el mecanismo
 * y el mecanismo no cambió.
 *
 * Acá decía: «el DNI y la fecha de nacimiento no tienen campo, y es inofensivo
 * porque NADIE LOS ESCRIBE NUNCA — las dos columnas están en `null` para todas
 * las fichas». Era cierto y dejó de serlo el día que el alta empezó a pedir la
 * fecha. `corregir-paciente` recibe LA FICHA ENTERA y lee un campo ausente como
 * «borrá lo que había» —está así a propósito: es lo que permite vaciar un
 * correo—, así que el primer guardado de cualquier ficha habría borrado la
 * fecha en silencio, contestando 200.
 *
 * 🔑 QUÉ LO DESACTIVA, y son DOS cosas, no una:
 *   ① esta función ya no se llena con la fila del BUSCADOR —que trae cinco
 *      columnas— sino con `ficha-del-paciente`, que trae las diez. Eso lo hace
 *      `abrirLaFichaPorId`, acá abajo.
 *   ② la fecha tiene campo propio, así que viaja de vuelta.
 *
 * ⚠️ EL DNI SIGUE SIN CAMPO, y por eso `guardarLaFicha` LO REENVÍA TAL CUAL
 * desde la ficha que se leyó. Sin eso, corregir un teléfono borraría el DNI de
 * alguien que lo tuviera. Hoy ninguna ficha tiene DNI; la defensa existe para
 * que el día que alguna lo tenga no dependa de que alguien se acuerde.
 */
function abrirLaFicha( paciente ) {

  fichaEnPantalla = paciente;

  document.querySelector( '#pacientes-resultados' ).hidden = true;
  document.querySelector( '#pacientes-ayuda' ).hidden = true;

  // ⚠️ SE ESCONDE EL CAMPO ENTERO, NO EL `<input>` SOLO. Escondiendo el input
  // quedaba su `<label>` huérfano: la palabra «Paciente» flotando arriba de la
  // ficha, rotulando una caja que ya no está. Lo vi al mirar la pantalla a 390.
  document.querySelector( '#pacientes-campo-buscar' ).hidden = true;

  document.querySelector( '#ficha-quien' ).textContent =
    paciente.apellido + ', ' + paciente.nombre;

  document.querySelector( '#ficha-nombre' ).value = paciente.nombre || '';
  document.querySelector( '#ficha-apellido' ).value = paciente.apellido || '';
  document.querySelector( '#ficha-telefono' ).value = paciente.telefono || '';
  document.querySelector( '#ficha-correo' ).value = paciente.email || '';

  // Arranca vacío aunque el de arriba venga cargado: si se precargara con lo
  // mismo, los dos campos coincidirían solos y la defensa sería un adorno.
  document.querySelector( '#ficha-correo-2' ).value = '';

  // La fecha se escribe como se TIPEA —`04/03/1992`—, no como viaja. Quien
  // corrige una ficha lee el mismo formato que escribió al crearla.
  document.querySelector( '#ficha-nacimiento' ).value =
    fechaDeNacimientoTipeada( paciente.fecha_nacimiento );

  dibujarLaEdad( 'ficha' );

  mostrarLaFicha( true );

  avisarEnPacientes( '' );
}


/**
 * Abre la ficha de alguien que se eligió en el buscador, leyéndola ENTERA del
 * portero antes de dibujarla.
 *
 * 🔴 POR QUÉ NO ALCANZA CON LA FILA DEL BUSCADOR, que es lo que se hacía hasta
 * el tramo C: `buscar_pacientes` devuelve cinco columnas —id, nombre, apellido,
 * correo y teléfono— y la ficha tiene diez. Las que faltan no se dibujarían
 * vacías: viajarían de vuelta como vacías al guardar, y el portero lee un campo
 * ausente como «borrá lo que había».
 *
 * 🔒 Y POR QUÉ EL BUSCADOR NO SE EXTENDIÓ EN VEZ DE SUMAR ESTE PEDIDO, que era
 * la otra salida: sumarle el DNI y la fecha al buscador haría viajar datos
 * identificatorios de TODAS las coincidencias EN CADA TECLEO, aunque nadie abra
 * ninguna ficha. Acá el dato viaja una vez y sólo cuando alguien la abre. Es el
 * criterio que ya está escrito en el encabezado de `mis-pacientes`: «un dato que
 * no sale no se puede filtrar por accidente mañana».
 */
async function abrirLaFichaPorId( paciente ) {

  const respuesta = await fetch(
    DIRECCION_DE_LEER_FICHA + '?id=' + paciente.id,
    { headers: cabecerasConSesion() }
  );

  const datos = await respuesta.json();

  // 🔴 SI LA LECTURA FALLA, LA FICHA NO SE ABRE. Abrirla igual con la fila del
  // buscador sería volver al bug: un formulario a medio llenar que al guardar
  // borra lo que no pudo leer. Mejor una pantalla que no abre que una que
  // pierde datos en silencio.
  if ( !respuesta.ok ) {
    avisarEnPacientes( datos.error || 'No pudimos abrir la ficha.' );
    return;
  }

  abrirLaFicha( datos.paciente );
}


function volverAlBuscadorDeFichas() {

  fichaEnPantalla = null;

  mostrarLaFicha( false );

  document.querySelector( '#pacientes-campo-buscar' ).hidden = false;

  document.querySelector( '#pacientes-buscar' ).value = '';

  const ayuda = document.querySelector( '#pacientes-ayuda' );

  ayuda.hidden = false;
  ayuda.textContent = 'Escribí al menos dos letras.';

  // ⚠️ LA LISTA SE VACÍA, no sólo se esconde. Lo que tiene adentro es una foto
  // de antes de corregir: volver a mostrarla después de haber cambiado un
  // teléfono dejaría el número viejo en pantalla, sin que nada falle.
  const caja = document.querySelector( '#pacientes-resultados' );

  caja.textContent = '';
  caja.hidden = true;

  avisarEnPacientes( '' );
}


async function guardarLaFicha() {

  const correo = document.querySelector( '#ficha-correo' ).value.trim();

  const repetido = document.querySelector( '#ficha-correo-2' ).value.trim();

  // 🔒 SÓLO SE PIDE REPETIRLO SI EL CORREO CAMBIÓ, que es exactamente lo que
  // hace el portero. Pedirlo siempre obligaría a retipear una dirección que no
  // se tocó para corregir un apellido.
  //
  // La comparación va en minúsculas de los dos lados porque la base las baja
  // sola con un disparador: un correo que vuelve con otra capitalización NO es
  // un cambio.
  const correoViejo = ( fichaEnPantalla.email || '' ).toLowerCase();

  const correoCambio = correo.toLowerCase() !== correoViejo;

  if ( correoCambio && correo ) {

    if ( correo.toLowerCase() !== repetido.toLowerCase() ) {
      avisarEnPacientes( 'Cambiaste el correo: repetilo abajo para confirmar.' );
      document.querySelector( '#ficha-correo-2' ).focus();
      return;
    }
  }

  // 🔴 EL TELÉFONO SE PUEDE CORREGIR PERO NO VACIAR —es `not null` en la base
  // desde el 31-dic-2026—, y se rebota acá por el mismo motivo que en el alta:
  // quien atiende todavía tiene a la persona en la línea y puede preguntarle el
  // número.
  const telefono = telefonoNormalizado(
    document.querySelector( '#ficha-telefono' ).value
  );

  if ( telefono === null ) {
    avisarEnPacientes(
      'Falta el teléfono: código de área sin el 0 y número sin el 15.'
    );
    document.querySelector( '#ficha-telefono' ).focus();
    return;
  }

  const nacimiento = fechaDelFormulario( 'ficha', avisarEnPacientes );

  if ( nacimiento === false ) {
    return;
  }

  const respuesta = await fetch(
    DIRECCION_DE_CORREGIR,
    {
      method: 'POST',
      headers: {
        ...cabecerasConSesion(),
        'Content-Type': 'application/json'
      },
      body: JSON.stringify( {
        paciente_id: fichaEnPantalla.id,
        nombre: document.querySelector( '#ficha-nombre' ).value,
        apellido: document.querySelector( '#ficha-apellido' ).value,
        telefono: telefono,
        email: correo,
        email_repetido: repetido,
        fecha_nacimiento: nacimiento,

        // 🔴 EL DNI VIAJA TAL CUAL, SIN CAMPO EN PANTALLA, y es una defensa, no
        // un descuido: el portero lee un campo ausente como «borrá lo que
        // había». Sin este renglón, corregir un teléfono borraría el DNI.
        //
        // 🔑 Y SE PUEDE ESCRIBIR RECIÉN AHORA: antes del tramo C la pantalla no
        // tenía de dónde sacarlo —la fila del buscador no lo trae—. Hoy
        // `abrirLaFichaPorId` lo dejó en `fichaEnPantalla`.
        dni: fichaEnPantalla.dni
      } )
    }
  );

  const datos = await respuesta.json();

  if ( !respuesta.ok ) {
    avisarEnPacientes( datos.error || 'No pudimos corregir la ficha.' );
    return;
  }

  // 🔑 «NO CAMBIÓ NADA» SE DICE, no se calla. El portero contesta 200 sin tocar
  // la base cuando el formulario se abrió y se cerró igual, y ése es el caso
  // más común de esta pantalla: sin cartel, quien guardó no tiene forma de
  // distinguirlo de un cambio que sí entró.
  if ( datos.sinCambios ) {
    avisarEnPacientes( 'No había nada que cambiar: la ficha quedó igual.' );
    return;
  }

  // La ficha se vuelve a dibujar con lo que contestó el portero y NO con lo que
  // se tipeó: el correo pudo haber bajado a minúsculas en el camino, y lo que
  // tiene que quedar en pantalla es lo que la base guardó.
  abrirLaFicha( datos.corregido );

  // 🔴 EL AVISO DE QUE EL AVISO NO SALIÓ, igual que en el alta (2-ene-2027).
  //
  // 🔑 POR QUÉ TAMBIÉN ACÁ, que es lo que el 1-ene quedó afuera sin que nadie
  // lo decidiera: cuando lo que se corrigió es EL CORREO, este aviso es la
  // relectura de una dirección recién tipeada, lo mismo que el del alta. Y
  // una dirección mal escrita que existe no rebota nunca.
  //
  // ⚠ Y acá pesa MÁS que en el alta, no menos: esta ficha ya puede tener
  // turnos colgando, así que el próximo aviso de turno sale hacia la
  // dirección equivocada. En el alta todavía no hay ninguno.
  //
  // ⚠ VA DESPUÉS de `abrirLaFicha( … )` y no antes: esa función termina con
  // `avisarEnPacientes( '' )`, así que un cartel puesto antes lo borraría
  // ella. Es la misma trampa que `elegirPaciente( … )` en el alta.
  //
  // ⚠ Y LLEVA `return`: sin él, el «Listo» de abajo pisaría el cartel y el
  // fallo quedaría invisible otra vez — que es justo lo que se vino a cerrar.
  if ( datos.avisoSalio === false ) {

    avisarEnPacientes(
      'La corrección quedó guardada, pero el aviso al consultorio no salió.'
      + ' Releé el correo que figura acá arriba: es el que se guardó.'
    );
    return;
  }

  avisarEnPacientes( 'Listo: la ficha quedó corregida.' );
}


// ── LOS OYENTES DE LA SOLAPA DE PACIENTES ─────────────────────────────────

document.querySelector( '#ir-a-pacientes' ).addEventListener( 'click', () => {

  // `avanzarA` y no `reemplazarPor`, igual que el plantel y las ausencias: la
  // solapa es un DESVÍO de la agenda y el «atrás» del navegador tiene que
  // traer de vuelta a la agenda.
  avanzarA( '#paso-pacientes' );

  volverAlBuscadorDeFichas();
} );


document.querySelector( '#volver-de-pacientes' ).addEventListener( 'click', () => {
  reemplazarPor( '#paso-agenda' );
} );


document.querySelector( '#ficha-cancelar' ).addEventListener(
  'click',
  volverAlBuscadorDeFichas
);


// La misma escucha que en el alta. Acá además es el control de que la fecha se
// leyó bien del portero: si la ficha se abre y al lado dice «98 años» de alguien
// que tiene 34, lo que está mal es el dato guardado, y por eso hay un campo
// para corregirlo. *Ése fue el motivo de Juan para pedir la edad también acá.*
document.querySelector( '#ficha-nacimiento' ).addEventListener(
  'input',
  () => dibujarLaEdad( 'ficha' )
);


document.querySelector( '#ficha-guardar' ).addEventListener( 'click', () => {
  guardarLaFicha();
} );


engancharElBuscador( {

  campo: '#pacientes-buscar',

  // 🔒 ESTA SOLAPA ES SÓLO DE ADMIN —sus tres endpoints contestan 403 al
  // resto—, así que acá la puerta es siempre la COMPLETA: el correo y el
  // teléfono son justamente lo que se viene a mirar y a corregir.
  direccion: () => DIRECCION_DE_BUSCAR,

  alEscribirPoco: () => {

    document.querySelector( '#pacientes-resultados' ).hidden = true;

    const ayuda = document.querySelector( '#pacientes-ayuda' );

    ayuda.hidden = false;
    ayuda.textContent = 'Escribí al menos dos letras.';
  },

  alFallar: () => {
    avisarEnPacientes( 'No pudimos buscar. Probá de nuevo.' );
  },

  alResponder: ( pacientes ) => {

    dibujarResultados(
      pacientes,
      '#pacientes-resultados',
      abrirLaFichaPorId,
      true,
    );

    // ⚠️ ACÁ EL CERO NO ABRE NINGÚN ALTA, al revés que en la carga de un turno:
    // en esta pantalla no hay ficha que crear. Si no está, no hay nada que
    // corregir, y lo único honesto es decirlo.
    const nadie = pacientes.length === 0;

    const ayuda = document.querySelector( '#pacientes-ayuda' );

    ayuda.hidden = !nadie;

    if ( nadie ) {
      ayuda.textContent = 'No aparece nadie con ese dato.';
    }
  }
} );
