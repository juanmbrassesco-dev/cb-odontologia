// LA FECHA DE NACIMIENTO DEL PACIENTE, del lado del navegador.
//
// Qué hace: traduce entre lo que una persona TIPEA —`DD/MM/AAAA`, como se
// escribe una fecha acá— y el `AAAA-MM-DD` que viaja al portero y que guarda la
// base. Y contesta la edad, que es el control de tipeo del campo.
//
// 🔴 POR QUÉ EL CAMPO NO ES UN `<input type="date">`, que era la primera idea y
// la descartaron las fuentes: un selector de calendario es justo lo que se
// desaconseja para una fecha de nacimiento. Nielsen Norman Group dice que
// tipear «en muchos casos es lo más eficiente, especialmente cuando la fecha
// está lejos en el pasado (por ejemplo, la fecha de nacimiento)», y el sistema
// de diseño del gobierno de EE.UU. lo pone como regla dura en su patrón de
// fecha de nacimiento —«no uses un selector de calendario»—, y agrega que EN
// MÓVIL el beneficio es mayor, porque se puede tipear el año en vez de girar
// una rueda. CB es mobile-first.
//   · nngroup.com/articles/date-input/
//   · designsystem.digital.gov/patterns/create-a-user-profile/date-of-birth/
//
// 🔴 POR QUÉ ES UN ARCHIVO PROPIO: la misma pregunta se va a hacer en DOS
// pantallas —el alta y la corrección de ficha del panel, y el formulario de
// reserva del sitio cuando entre el tramo E—. Es el mismo motivo, escrito
// igual, que explica `js/telefono.js`: dos copias de una validación no fallan,
// se desincronizan.
//
// ⚠️ LO CARGA `panel.html`. La pantalla que pida una fecha de nacimiento tiene
// que sumar su `<script>`, o la función no existe y el clic falla en silencio.
//
// ⚠️ Y USA `ZONA_DEL_CONSULTORIO`, que vive en `js/fechas.js`: ese `<script>`
// va ANTES que éste. La zona tiene UN solo lugar en todo el front y no se
// copia acá.


// ─── LA REGLA, Y ESTÁ ESCRITA DOS VECES A PROPÓSITO ──────────────────────────
//
// ⚠️ ESTE TOPE TAMBIÉN VIVE EN `supabase/functions/_shared/edad.ts`, Y NO ES UN
// DESCUIDO: el navegador y el portero son dos mundos distintos y no comparten
// archivos. LA DEL PORTERO ES LA QUE MANDA —es la única que no se puede
// saltear, porque un campo del navegador no frena a nadie con un token—; ésta
// existe para que el error aparezca en la pantalla donde se escribió la fecha
// y no después de guardar. Si alguna vez hay que tocar el tope, se tocan LAS
// DOS. Es la misma repartija, con el mismo comentario, que `js/telefono.js`.
//
// 🔑 Y hay una TERCERA capa que no es copia de ésta: el `check` de la base
// (`20270102185012_acotar_fecha_de_nacimiento`) pone un piso fijo en 1900,
// porque un `check` no puede mirar qué día es hoy.
const ANIOS_MAXIMOS = 120;


/**
 * El día de HOY en el consultorio, como `AAAA-MM-DD`.
 *
 * 🔴 POR QUÉ NO ALCANZA CON EL RELOJ DE LA COMPUTADORA: quien carga una ficha
 * podría estar en otro huso —o tener la máquina mal puesta—, y la fecha de
 * nacimiento se compara contra el día del CONSULTORIO. Es la misma decisión, y
 * la misma zona, que el portero toma en `fechaEnSantaFe`.
 */
function hoyEnElConsultorio() {

  // `en-CA` no es un idioma elegido por gusto: es el único formato corto que
  // escribe la fecha como `AAAA-MM-DD`, que es justo la forma que se compara
  // y que viaja. Pedirla así evita armarla a mano pedazo por pedazo.
  return new Intl.DateTimeFormat( 'en-CA', {
    timeZone: ZONA_DEL_CONSULTORIO,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  } ).format( new Date() );
}


/**
 * Lo que se tipeó, convertido en el `AAAA-MM-DD` que viaja, o `null` si no se
 * entiende como fecha.
 *
 * ⚠️ UN CAMPO VACÍO TAMBIÉN DA `null`, y quien llama tiene que distinguirlo
 * ANTES de preguntar acá: en el panel la fecha es opcional y vacío significa
 * «todavía no la sabemos»; en el formulario del sitio va a ser obligatoria.
 * Son dos clases de vacío distintas y las decide la pantalla, no este archivo.
 */
function fechaDeNacimientoNormalizada( crudo ) {

  const texto = crudo.trim();

  // Se aceptan las tres formas con que se escribe una fecha a mano —`4/3/1992`,
  // `04-03-1992`, `4.3.1992`— porque rechazar por el separador es pelearse con
  // quien tipea por algo que no es el dato.
  const partes = texto.split( /[\/\-.]/ );

  if ( partes.length !== 3 ) {
    return null;
  }

  const [ dia, mes, anio ] = partes;

  // 🔴 EL AÑO VA COMPLETO, y es una decisión, no un descuido: con dos dígitos
  // no hay forma de saber si `30` es 1930 o 2030, y la regla que se suele usar
  // —una ventana alrededor de hoy— falla justo en los pacientes mayores, que
  // son los que más importa identificar. Mejor pedir cuatro que adivinar dos.
  if ( !/^\d{4}$/.test( anio ) ) {
    return null;
  }

  if ( !/^\d{1,2}$/.test( dia ) || !/^\d{1,2}$/.test( mes ) ) {
    return null;
  }

  // `padStart( 2, '0' )` rellena con ceros a la izquierda hasta llegar a dos
  // caracteres: `4` pasa a `04`. La base quiere los ceros; quien tipea, no.
  const armada = anio
    + '-' + mes.padStart( 2, '0' )
    + '-' + dia.padStart( 2, '0' );

  // 🔴 EL CONTROL QUE ATRAPA AL 31 DE FEBRERO, y sin él todo lo de arriba es
  // decorado: `31/02/1992` pasa las tres pruebas de forma —dos dígitos, dos
  // dígitos, cuatro dígitos— y es un día que no existe. El navegador lo
  // corrige solo al 2 o 3 de marzo, así que la comparación es contra lo que el
  // navegador entendió: si no coincide con lo que se escribió, la fecha no
  // existía. Es el mismo control que hace `esFechaValida` en el portero.
  const entendida = new Date( armada + 'T00:00:00Z' );

  if ( Number.isNaN( entendida.getTime() ) ) {
    return null;
  }

  if ( entendida.toISOString().slice( 0, 10 ) !== armada ) {
    return null;
  }

  return armada;
}


/**
 * ¿La fecha está TERMINADA de escribir, aunque no exista?
 *
 * 🔑 PARA QUÉ HACE FALTA, y es una distinción que cuesta cuatro líneas y
 * cambia lo que ve quien escribe: `fechaDeNacimientoNormalizada` contesta
 * `null` por DOS motivos que no son el mismo. `04/03/19` es una fecha a medio
 * tipear —todavía le falta— y rezongarle ahí es rezongarle por estar
 * escribiendo. `31/02/1992` está terminada, tiene las tres partes completas, y
 * es un día que no existe: eso sí hay que cantarlo en el momento, porque
 * seguir tecleando no lo va a arreglar.
 *
 * Mira SÓLO LA FORMA —dos, dos y cuatro cifras—, nunca si el día existe. De
 * eso se ocupa el almanaque del navegador, dentro de `normalizada`.
 */
function laFechaEstaTerminada( crudo ) {

  return /^\s*\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{4}\s*$/.test( crudo );
}


/**
 * Al revés: el `AAAA-MM-DD` que contestó el portero, escrito como se tipea.
 *
 * Se corta el texto en vez de convertirlo a `Date` a propósito: una fecha sola
 * —sin hora— significa lo mismo en cualquier huso, así que no hay nada que
 * trasladar. Pasarla por `Date` sería abrir la puerta al corrimiento de un día
 * sin ganar nada.
 */
function fechaDeNacimientoTipeada( iso ) {

  if ( !iso ) {
    return '';
  }

  const [ anio, mes, dia ] = iso.split( '-' );

  return dia + '/' + mes + '/' + anio;
}


/**
 * Cuántos años cumplidos tiene quien nació en esa fecha, o `null` si no hay
 * fecha.
 *
 * ⚠️ ESTA CUENTA ESTÁ ESCRITA DOS VECES, acá y en `edadEnAnios` de
 * `supabase/functions/_shared/edad.ts`. Ver el comentario del tope, arriba: la
 * del portero es la que manda y viaja en la respuesta; ésta existe para que el
 * número aparezca MIENTRAS SE TIPEA, que es todo el punto del control.
 *
 * 🔑 Y es lo que distingue a este control de un aviso por correo: un número que
 * se mueve al lado del campo se lee en el momento en que el error es barato.
 */
function edadDeLaFecha( iso ) {

  if ( !iso ) {
    return null;
  }

  const [ anioHoy, mesHoy, diaHoy ] = hoyEnElConsultorio()
    .split( '-' )
    .map( Number );

  const [ anioNac, mesNac, diaNac ] = iso
    .split( '-' )
    .map( Number );

  let anios = anioHoy - anioNac;

  // ¿Todavía no llegó su cumpleaños este año? Entonces le falta un año. Se mira
  // el mes primero y el día SÓLO si el mes empata, que es como se compara una
  // fecha a mano.
  if (
    mesHoy < mesNac
    || ( mesHoy === mesNac && diaHoy < diaNac )
  ) {
    anios = anios - 1;
  }

  return anios;
}


/**
 * ¿Por qué esa fecha NO puede ser una fecha de nacimiento? Devuelve el motivo
 * listo para mostrar, o `null` si está bien.
 *
 * Espera el `AAAA-MM-DD` que devuelve `fechaDeNacimientoNormalizada`.
 */
function motivoDeFechaDeNacimientoInvalida( iso ) {

  if ( iso > hoyEnElConsultorio() ) {
    return 'La fecha de nacimiento no puede ser posterior a hoy.';
  }

  const anios = edadDeLaFecha( iso );

  if ( anios !== null && anios > ANIOS_MAXIMOS ) {
    return 'Revisá el año: esa fecha da más de '
      + ANIOS_MAXIMOS + ' años.';
  }

  return null;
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


// EL DÍA QUE NO EXISTE. Dice QUÉ mirar —el día y el mes— y no repite el
// formato, que en este caso ya está bien: quien escribió `31/02/1992` tipeó la
// forma correcta y se equivocó en el dato.
const DIA_QUE_NO_EXISTE =
  'Ese día no existe. Revisá el día y el mes.';


/**
 * Escribe debajo del campo la edad, el motivo del rechazo, o la ayuda.
 *
 * 🔑 EL MISMO RENGLÓN HACE LOS TRES TRABAJOS A PROPÓSITO, y no es ahorro de
 * lugar: los tres contestan la misma pregunta —«¿lo que acabo de tipear dice lo
 * que yo quise decir?»—. Tres renglones distintos obligarían a mirar en tres
 * lados para la misma duda, y en un teléfono ni siquiera entran juntos.
 */
function escribirDebajo( prefijo, texto, esRechazo ) {

  const campo = document.querySelector( '#' + prefijo + '-nacimiento' );

  const renglon = document.querySelector( '#' + prefijo + '-nacimiento-edad' );

  renglon.textContent = texto;

  renglon.classList.toggle( 'ayuda-campo--rechazo', esRechazo );

  // El filo del campo se pinta junto con el texto: el rechazo tiene que
  // señalar DÓNDE está el problema, y el renglón solo no lo hace cuando la
  // pantalla tiene siete campos iguales uno debajo del otro.
  campo.classList.toggle( 'caja-error', esRechazo );

  // ⚠️ `aria-invalid` ES LO QUE HACE QUE EL ROJO EXISTA PARA QUIEN NO VE LA
  // PANTALLA. Sin esto el lector anuncia el texto del renglón —el `aria-live`
  // ya estaba— pero no dice que el campo esté mal, así que el aviso se oye
  // como un comentario y no como un rechazo.
  if ( esRechazo ) {
    campo.setAttribute( 'aria-invalid', 'true' );
  } else {
    campo.removeAttribute( 'aria-invalid' );
  }
}


function dibujarLaEdad( prefijo ) {

  const crudo = document.querySelector( '#' + prefijo + '-nacimiento' )
    .value
    .trim();

  if ( crudo === '' ) {
    escribirDebajo( prefijo, AYUDA_DE_LA_FECHA, false );
    return;
  }

  const iso = fechaDeNacimientoNormalizada( crudo );

  if ( iso === null ) {

    // Mientras la fecha está A MEDIO ESCRIBIR no se grita nada: `04/03/19` no
    // es un error de quien tipea, es una fecha sin terminar.
    if ( !laFechaEstaTerminada( crudo ) ) {
      escribirDebajo( prefijo, AYUDA_DE_LA_FECHA, false );
      return;
    }

    // Terminada y aun así no se entendió: el día no existe. El 31 de febrero,
    // el 31 de abril, o el 29 de febrero de un año que no fue bisiesto.
    escribirDebajo( prefijo, DIA_QUE_NO_EXISTE, true );
    return;
  }

  const motivo = motivoDeFechaDeNacimientoInvalida( iso );

  // Una fecha COMPLETA y fuera de rango sí se canta en el momento, y EN ROJO:
  // acá ya no hay nada que esperar a que termine de escribir.
  if ( motivo ) {
    escribirDebajo( prefijo, motivo, true );
    return;
  }

  escribirDebajo(
    prefijo,
    textoDeLaEdad( edadDeLaFecha( iso ) ),
    false
  );
}


/**
 * La edad escrita para mostrar, o `''` si todavía no se sabe.
 *
 * 🔑 ESTÁ EXTRAÍDA Y NO COPIADA, y el motivo es el mismo que ya se pagó con el
 * buscador de pacientes: desde el tramo D la edad se escribe en DOS pantallas
 * —debajo del campo mientras se tipea, y al lado del nombre en la agenda del
 * día—. Copiar el renglón no lo rompe: lo desincroniza, y un día una pantalla
 * diría «1 años» y la otra no.
 *
 * ⚠️ `null` NO ES CERO: es «todavía no la sabemos». Por eso devuelve texto
 * vacío y no «0 años», que llenaría la agenda de recién nacidos.
 */
function textoDeLaEdad( anios ) {

  if ( anios === null || anios === undefined ) {
    return '';
  }

  // «1 año», no «1 años». Es un detalle de una sola línea y es el único caso
  // que se lee mal — y justo en los pacientes chiquitos, que son el motivo por
  // el que este campo existe.
  if ( anios === 1 ) {
    return '1 año';
  }

  return anios + ' años';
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

  // 🔑 EL FRENO PINTA EL CAMPO, no sólo el cartel de arriba. Mientras se
  // escribe, una fecha sin terminar se deja pasar en gris a propósito; al
  // guardar ya no hay nada que esperar, así que el mismo renglón que venía
  // enseñando el formato pasa a decir qué está mal, en rojo y con el filo
  // marcado. Es el mismo mecanismo que usa `dibujarLaEdad`: uno solo, o el
  // campo tendría dos maneras de decir que algo no va.
  if ( iso === null ) {

    const AVISO = laFechaEstaTerminada( crudo )
      ? DIA_QUE_NO_EXISTE
      : 'Revisá la fecha de nacimiento: va como DD/MM/AAAA.';

    escribirDebajo( prefijo, AVISO, true );
    avisar( AVISO );
    campo.focus();
    return false;
  }

  const motivo = motivoDeFechaDeNacimientoInvalida( iso );

  if ( motivo ) {
    escribirDebajo( prefijo, motivo, true );
    avisar( motivo );
    campo.focus();
    return false;
  }

  return iso;
}
