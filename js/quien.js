// LA PANTALLA ② — «¿para quién es el turno?».
//
// QUÉ HACE ESTE ARCHIVO, en una línea: le pregunta al portero qué pacientes
// figuran bajo el correo del que entró, y arma la pantalla según cuántos sean.
//
// LOS TRES CASOS QUE PUEDE CONTESTAR EL PORTERO, y cada uno es otra pantalla:
//
//   · NINGUNO → el que reserva por primera vez. No hay lista: van los dos
//     campos solos, y la pregunta cambia a «¿Cómo te llamás?».
//   · UNO     → la lista igual, con su única fila ya marcada y OTRA ayuda. No
//     se saltea, y el porqué está escrito entero abajo, sobre la función.
//   · VARIOS  → la lista, que es el caso que se maquetó.


// De acá salen los pacientes. `SUPABASE_URL` y `SUPABASE_CLAVE_PUBLICA` las
// declara `js/auth.js`, que se carga antes.
const DIRECCION_DE_MIS_PACIENTES = SUPABASE_URL + '/functions/v1/mis-pacientes';


// A QUIÉN SE LE SACA EL TURNO, que es lo único que esta pantalla le deja al
// resto del flujo.
//
// GUARDA DOS COSAS DISTINTAS Y A PROPÓSITO: `pedido` es lo que viaja a
// `POST /reservar` —`paciente_id` si la persona ya existe, `paciente_nuevo` si
// hay que darla de alta, UNO de los dos y nunca los dos—, y `nombre` es sólo
// para mostrarlo en la tarjeta de la pantalla ⑤. Son dos usos que no se pueden
// servir con el mismo valor: el portero no quiere el nombre y el paciente no
// reconoce un id.
let pacienteElegido = null;


/**
 * Le pide al portero la lista de pacientes del correo que entró.
 *
 * Devuelve la lista, o `null` si el pedido falló. Quien llama decide qué
 * mostrar: este archivo no dibuja errores.
 */
async function pedirLosPacientes() {

  const respuesta = await fetch(
    DIRECCION_DE_MIS_PACIENTES,
    {
      headers: {
        // La clave pública dice a qué proyecto de Supabase le hablamos; el
        // token dice quién es el paciente. El portero saca el correo del
        // token, nunca del pedido — por eso acá no viaja ningún correo.
        'apikey': SUPABASE_CLAVE_PUBLICA,
        'Authorization': 'Bearer ' + tokenDeLaSesion()
      }
    }
  );

  if ( !respuesta.ok ) {
    console.error( 'No se pudo leer la lista. Estado:', respuesta.status );
    return null;
  }

  return await respuesta.json();
}


/**
 * Arma UNA fila de la lista: el <label> con su radio adentro.
 *
 * 🔴 EL NOMBRE SE ESCRIBE CON `textContent` Y NO PEGANDO HTML, y no es estilo:
 * es la defensa contra XSS (Cross-Site Scripting). Un nombre de la base es
 * texto que escribió una persona; pegado como HTML, un nombre que trajera
 * `<script>` se ejecutaría en la página. `textContent` lo pone como letras y
 * nunca como código.
 */
function filaDePaciente( paciente, esLaPrimera ) {

  const fila = document.createElement( 'label' );
  fila.className = 'opcion';

  const marca = document.createElement( 'input' );
  marca.type  = 'radio';
  marca.name  = 'paciente';
  marca.value = paciente.id;

  // La primera viene elegida, como en el maquetado aprobado. Con un solo
  // paciente eso es lo que convierte la pantalla en una confirmación: no hay
  // nada que decidir, sólo seguir.
  marca.checked = esLaPrimera;

  const nombre = document.createElement( 'span' );
  nombre.className   = 'nombre';
  nombre.textContent = paciente.nombre + ' ' + paciente.apellido;

  fila.append( marca, nombre );

  return fila;
}


/**
 * Deja la pantalla ② lista para mostrarse, y dice qué pasó.
 *
 * Contesta una de estas tres palabras, y quien llama hace algo distinto con
 * cada una. Son tres y no un `true`/`false` porque «no hay que mostrarla»
 * significa dos cosas opuestas: seguir de largo, o frenar y avisar.
 *
 *   'mostrar' → hay algo para preguntar: la lista, o los campos del que entra
 *               por primera vez.
 *   'falló'   → no se pudo leer la lista. Hay que avisarle a la persona.
 *
 * 🔴 YA NO EXISTE UN CASO «SALTEAR», y hasta el 29-sep-2026 existía: con un
 * solo paciente la pantalla no se mostraba, citando el maquetado —«mostrar una
 * lista de un elemento es pedirle a alguien que elija entre una cosa»—.
 *
 * Lo abrió Juan queriendo probar justamente ese caso, y el argumento se cae
 * solo: la lista de un paciente NO tiene un elemento, tiene dos —esa persona y
 * «es para otra persona»—. Salteándola, la madre que se registró sola y ahora
 * quiere anotar a su hijo **no tiene ninguna otra pantalla donde hacerlo**.
 *
 * El costo que se paga, y se paga a conciencia: el que reserva para sí mismo
 * toca «Continuar» una vez más. No elige nada — su fila viene ya marcada.
 *
 * RECIBE la lista en vez de pedirla, y eso no es un detalle: así se la puede
 * correr con una lista inventada y mirar los tres casos sin entrar con Google
 * ni tocar la base. Es lo que hace `pruebas/pantalla-quien.html`.
 */
function prepararLaPantallaDeQuien( pacientes ) {

  if ( pacientes === null ) {
    return 'falló';
  }

  const opciones = document.querySelector( '#quien-opciones' );
  const otra     = document.querySelector( '#quien-otra' );
  const alta     = document.querySelector( '#quien-alta' );

  // ── EL QUE ENTRA POR PRIMERA VEZ ──────────────────────────────────────────
  //
  // Sin lista y sin la opción «es para otra persona»: no hay ninguna otra. Los
  // campos quedan a la vista desde el arranque, y sin la clase que les dibuja
  // el filo y la sangría — ese filo existe para mostrar que la caja COLGABA de
  // una opción de la lista, y acá no hay lista de la que colgar.
  if ( pacientes.length === 0 ) {

    // EL TÍTULO YA NO PUEDE SER «¿Cómo te llamás?»: la pantalla pasó a pedir
    // dos cosas, y un encabezado que anuncia una sola deja al teléfono
    // pareciendo un campo colado de otro formulario.
    document.querySelector( '#quien-titulo' ).textContent = 'Tus datos';

    document.querySelector( '#quien-ayuda' ).textContent =
      'Es la primera vez que reservás con este correo. Con estos datos queda tu turno a tu nombre.';

    // ── EL TELÉFONO, SÓLO ACÁ ───────────────────────────────────────────────
    //
    // Va en esta rama y no antes de los dos casos a propósito. El portero
    // guarda el teléfono únicamente cuando CREA la fila del paciente, así que
    // preguntarlo junto a la lista dejaría que alguien escriba su número,
    // elija a una persona que ya existe, y el número se pierda sin que nada
    // avise. Acá la pregunta vive en el único momento en que se guarda.
    //
    // Del segundo paciente en adelante no hace falta: el portero copia el
    // número que la casilla ya tenía.
    document.querySelector( '#quien-telefono' ).hidden = false;

    otra.closest( '.opcion' ).hidden = true;

    alta.classList.remove( 'alta-abierta' );
    alta.hidden = false;

    document.querySelector( '#quien-alta-ayuda' ).hidden = true;

    return 'mostrar';
  }

  // ── HAY GENTE: LA LISTA ───────────────────────────────────────────────────
  //
  // La ayuda del maquetado dice «con tu correo figura más de una persona», y
  // con una sola eso es falso. Un texto que afirma algo que la pantalla
  // desmiente es peor que no tener texto.
  if ( pacientes.length === 1 ) {
    document.querySelector( '#quien-ayuda' ).textContent =
      'Si el turno es para otra persona, agregala acá abajo.';
  }

  // Las filas van ANTES de «Es para otra persona», que ya está escrita en el
  // HTML y tiene que quedar última: es una salida, no una persona.
  for ( const paciente of pacientes ) {

    const esLaPrimera = paciente === pacientes[ 0 ];

    opciones.insertBefore(
      filaDePaciente( paciente, esLaPrimera ),
      otra.closest( '.opcion' )
    );
  }

  // LOS CAMPOS SE ABREN Y SE CIERRAN CON LA ELECCIÓN.
  //
  // El evento es 'change' y no 'click': en un grupo de radios, elegir uno
  // APAGA al que estaba, y ese otro no recibe ningún clic. Con 'click' los
  // campos se abrirían y no se cerrarían nunca más.
  //
  // El oyente va sobre la lista entera y no sobre cada radio: el evento sube
  // desde el que se tocó hasta ella, y ahí se pregunta cuál quedó elegido.
  //
  // 🔴 Y VIVE ACÁ ADENTRO, NO AL CARGAR EL ARCHIVO — lo cazó Juan el
  // 29-sep-2026: «me escondió la barra para poner el nombre». Puesto afuera,
  // corría también para el que entra por primera vez, y ahí hace daño: los dos
  // campos de texto están DENTRO de `#quien-opciones`, un campo de texto
  // dispara 'change' al salir de él, el evento subía hasta acá, y como en ese
  // caso «es para otra persona» ni siquiera existe, la respuesta era «no está
  // elegida» y los campos se escondían mientras escribía.
  //
  // 🔑 Sin lista no hay nada que abrir ni cerrar. El oyente sólo tiene sentido
  // donde hay una lista de la que la caja cuelgue.
  opciones.addEventListener( 'change', () => {
    alta.hidden = !otra.checked;
  } );

  return 'mostrar';
}


// EL «CONTINUAR» DE LA PANTALLA ②. Vive acá y no en `pasos.js` porque la
// decisión de si se puede avanzar es de ESTA pantalla: `pasos.js` sabe mostrar
// pantallas y no sabe qué hay adentro de ninguna.
//
// El oyente se cuelga al cargar el archivo, y acá sí es seguro —a diferencia
// del de la lista, que tuvo que mudarse adentro de la función el 29-sep—:
// escucha un CLIC sobre un botón que existe siempre, no un 'change' que sube
// desde cualquier campo de la pantalla.
document.querySelector( '#quien-continuar' ).addEventListener( 'click', () => {

  const alta     = document.querySelector( '#quien-alta' );
  const nombre   = document.querySelector( '#nombre' );
  const apellido = document.querySelector( '#apellido' );
  const caja     = document.querySelector( '#quien-telefono' );
  const telefono = document.querySelector( '#telefono' );

  // ── EL TELÉFONO, QUE SE VALIDA PRIMERO PORQUE SE PREGUNTA PRIMERO ─────────
  //
  // Mismo criterio que los campos de abajo: sólo cuenta cuando está a la vista.
  // Si la casilla ya nos dio un número, esta caja está escondida y vacía, y
  // exigirla dejaría trabado a quien no tiene nada que completar.
  if ( !caja.hidden ) {

    const numero = telefonoNormalizado( telefono.value );

    if ( numero === null ) {
      telefono.focus();
      return;
    }

    // Se escribe de vuelta lo normalizado, y no es cosmética: la persona ve
    // exactamente el número que se va a guardar. Si escribió +54 9 342…, acá
    // lee los diez dígitos y puede corregir antes de seguir.
    telefono.value = numero;
  }

  // Los campos sólo cuentan cuando están A LA VISTA: si el turno es para
  // alguien que ya figura en la lista, están escondidos y vacíos, y exigirlos
  // dejaría trabado al que no tiene nada que completar.
  if ( !alta.hidden ) {

    // `.trim( )` saca los espacios de los bordes: un nombre de puros espacios
    // no es un nombre, y sin esto pasaría el control.
    if ( nombre.value.trim() === '' ) {
      nombre.focus();
      return;
    }

    if ( apellido.value.trim() === '' ) {
      apellido.focus();
      return;
    }
  }

  // ── A QUIÉN SE ELIGIÓ, dicho de la única forma que sirve afuera ──────────
  //
  // Los campos a la vista son lo que decide el caso, y no la lista: tanto el
  // que entra por primera vez —que no tiene lista— como el que eligió «es para
  // otra persona» terminan acá con los campos abiertos, y los dos son un alta.
  if ( !alta.hidden ) {

    const nuevo = {
      nombre: nombre.value.trim(),
      apellido: apellido.value.trim()
    };

    // EL TELÉFONO SE MANDA SÓLO SI SE PREGUNTÓ.
    //
    // 🔑 No mandarlo no es lo mismo que mandarlo vacío, y de esa diferencia
    // depende el caso de la madre que anota al segundo hijo: el portero, si no
    // le llega un teléfono, copia el que la casilla ya tenía. Mandarle una
    // cadena vacía sería decirle «la persona escribió esto», y rebotaría.
    if ( !caja.hidden ) {
      nuevo.telefono = telefono.value;
    }

    pacienteElegido = {
      pedido: { paciente_nuevo: nuevo },
      nombre: nombre.value.trim() + ' ' + apellido.value.trim()
    };

  } else {

    // La fila elegida de la lista. `:checked` pide «el que está marcado», y
    // sobre `[name="paciente"]` hay uno solo marcado por definición: son
    // radios, no casillas.
    const marcado = document.querySelector( 'input[name="paciente"]:checked' );

    pacienteElegido = {
      pedido: { paciente_id: Number( marcado.value ) },

      // El nombre se lee de la pantalla y no de la lista que llegó del
      // portero: es el mismo texto que el paciente tiene delante, así que la
      // tarjeta de la ⑤ no puede decir un nombre distinto del que acaba de
      // tocar.
      nombre: marcado.closest( '.opcion' ).querySelector( '.nombre' ).textContent
    };
  }

  avanzarA( '#paso-tratamiento' );
} );
