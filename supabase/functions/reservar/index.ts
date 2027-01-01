// Portero de CB Odontología — endpoint POST /reservar
//
// EL PRIMERO QUE ESCRIBE. Los tres anteriores leen; éste anota una fila en
// `turnos`, y la anota A NOMBRE DE UNA PERSONA. De ahí salen las dos cosas que
// no hicieron falta hasta hoy: saber quién está pidiendo el turno, y que dos
// personas no puedan quedarse con la misma hora.
//
// 🔒 EXIGE SESIÓN INICIADA, igual que `/mis-pacientes`, y por eso tampoco lleva
// bloque en `config.toml`: la plataforma pide un JWT válido por defecto y acá
// no se lo apaga. El correo del paciente sale del token, NUNCA del cuerpo del
// pedido — si viniera en el cuerpo, cualquiera reservaría a nombre de
// cualquiera.
//
// LO QUE HACE, en orden:
//   1. mira quién es (el token)
//   2. revalida TODO lo que `GET /horarios-disponibles` ya había calculado,
//      reusando `_shared/disponibilidad.ts`
//   3. resuelve para quién es el turno (uno ya registrado, o uno nuevo)
//   4. inserta, y traduce el choque de la base a un 409
//
// 🔴 EL PASO 2 NO ES LA DEFENSA CONTRA LA DOBLE RESERVA, y conviene tenerlo
// claro para no borrarlo por "redundante": entre "miré que estaba libre" y "lo
// anoté" pasan milisegundos, y ahí entra el otro pedido. Lo único que impide de
// verdad el solapamiento es la restricción `turnos_sin_solapar` de la base. El
// paso 2 existe para contestar el MOTIVO correcto —"ese tratamiento no se
// reserva por la web"— en vez de un 409 que no explica nada.

import { withSupabase } from 'npm:@supabase/server@^1'

// Los tipos de la base entran por acá. No cambian NADA de lo que el endpoint
// hace: son para que TypeScript sepa qué columnas existen y avise en el editor
// cuando una consulta pide algo que no está.

import type { Database } from '../_shared/tipos-de-la-base.ts'

import {
  esFechaValida,
  esInstanteValido,
  diaSemanaISO,
  desfaseDeSantaFe,
  bloquesDelTramo,
  diaTapado,
  sumarMeses,
  fechaEnSantaFe,
  fueraDePlazo,
  unificarBloques,
  HORAS_DE_ANTICIPACION,
  MESES_DE_HORIZONTE,
} from '../_shared/disponibilidad.ts'

import { estadoDeLaPareja } from '../_shared/parejas.ts'

import { yaAcepto } from '../_shared/consentimiento.ts'

import { telefonoNormalizado } from '../_shared/telefono.ts'

import { conQueArranca } from '../_shared/arranque.ts'

// Los avisos por correo. Van al final de todo y no pueden cambiar la
// respuesta: el detalle, abajo, donde se llaman.

import { enviarAvisos } from '../_shared/avisos.ts'

// El saneado de lo que escribe una persona vive en `_shared` desde el
// 9-oct-2026: lo usa también el alta de paciente del panel, y dos copias de
// una validación se desincronizan.
import {
  LARGO_MAXIMO_DNI,
  LARGO_MAXIMO_NOMBRE,
  LARGO_MAXIMO_OBSERVACIONES,
  textoLimpio,
} from '../_shared/texto.ts'

// El error que devuelve Postgres cuando la fila nueva se pisa con una que ya
// está. Es el código de "violación de exclusión", y en esta base sólo lo puede
// producir `turnos_sin_solapar`: no hay otra restricción de ese tipo.
//
// Se escribe con nombre y no suelto adentro del `if` porque un código de cinco
// caracteres no dice nada al que lo lee dentro de un año.
const CHOQUE_DE_TURNOS = '23P01'

// El error que levanta el trigger `turnos_limite_por_paciente` cuando el
// paciente ya tiene un turno web abierto con ese profesional. No es un código
// de Postgres: lo elegimos nosotros en la migración, y por eso no se parece a
// ninguno de los estándar. Cualquier cadena de cinco caracteres vale mientras no
// termine en tres ceros, que son códigos de categoría.
const LIMITE_DE_TURNOS = 'CB001'

// Topes de largo para lo que escribe una persona. No son reglas del
// consultorio: son el freno para que un pedido armado a mano no meta un texto
// de un megabyte en una columna que no tiene límite.

// Un pedido mal armado se contesta con el motivo: lo escribió quien está
// construyendo la pantalla y necesita saber qué corregir.
function pedidoInvalido( mensaje: string ): Response {

  return Response.json(
    { error: mensaje },
    { status: 400 },
  )
}

// Un fallo de la base se contesta SIN el detalle. El texto de Postgres nombra
// tablas, columnas y roles, y esto lo ve cualquiera.
function falloDeBase(): Response {

  return Response.json(
    { error: 'No se pudo reservar el turno' },
    { status: 500 },
  )
}

// 🔒 LA RESPUESTA ÚNICA PARA LAS DOS FORMAS DE FALLAR CON `paciente_id`: que la
// fila no exista, y que exista pero sea de otro. Tienen que ser
// INDISTINGUIBLES —mismo número y mismo texto—, y el motivo es concreto: si se
// contestaran distinto, cualquiera con una sesión válida manda `paciente_id` 1,
// 2, 3… y el código de respuesta le va diciendo qué números existen. No ve los
// nombres, pero arma el mapa. Eso se llama ENUMERACIÓN (enumeration).
//
// Es el mismo patrón que `horarios-disponibles` ya usa con el profesional dado
// de baja, tratado igual que uno inexistente.
//
// Va en 403 y no en 404 porque acá hay sesión: la respuesta honesta es "estás
// identificado y esto no te corresponde". Un 404 afirmaría "eso no existe", que
// en la mitad de los casos es mentira.
function noEsTuyo(): Response {

  return Response.json(
    { error: 'Ese paciente no está disponible' },
    { status: 403 },
  )
}

// El choque: llegaste segundo. No es un error del pedido —estaba bien armado— y
// no es un error nuestro; es que el mundo cambió entre que miraste y anotaste.
function horaTomada(): Response {

  return Response.json(
    {
      error: 'Esa hora se acaba de ocupar. Elegí otra, por favor',
      codigo: 'hora_tomada',
    },
    { status: 409 },
  )
}

// 🔴 LOS DOS 409 LLEVAN `codigo`, Y NO ES DECORACIÓN: la pantalla tiene que
// mandarlos a lugares DISTINTOS —al que llegó segundo, de vuelta a la agenda;
// al que ya tiene un turno, a «mis turnos», porque elegir otra hora no le
// arregla nada— y hasta hoy lo único que los separaba era el TEXTO del error.
// Distinguir por texto significa que el día que alguien mejore una frase, la
// pantalla manda al paciente al lugar equivocado y nada avisa. El código es
// nuestro, no de Postgres, y no cambia cuando cambia la redacción.
//
// El tope: ya tiene un turno abierto con ese profesional. Comparte el 409 con
// el choque de horarios porque es la misma familia —el pedido estaba bien armado
// y el estado del sistema lo rechaza—, pero el texto tiene que ser distinto: al
// que llegó segundo se le dice que elija otra hora, y acá elegir otra hora no
// arregla nada. Se le dice qué hacer.
//
// La pantalla además se lo va a avisar ANTES de mostrarle la grilla, con los
// turnos que ya le devuelve `GET /mis-turnos`. Esto sigue existiendo igual: la
// pantalla es una comodidad, la garantía está en la base.
function limiteAlcanzado(): Response {

  return Response.json(
    {
      error: 'Ya tenés un turno con este profesional. '
        + 'Podés cancelarlo desde «mis turnos», o escribinos si necesitás otro.',
      codigo: 'limite_alcanzado',
    },
    { status: 409 },
  )
}

export default {

  fetch: withSupabase< Database >(
    { auth: 'user' },
    async ( req, ctx ) => {

      if ( req.method !== 'POST' ) {
        return Response.json(
          { error: 'Este endpoint sólo acepta POST' },
          { status: 405 },
        )
      }

      // ── Quién pide ────────────────────────────────────────────────────────
      //
      // Mismo razonamiento que en `/mis-pacientes`: `userClaims` son los datos
      // de adentro del token, ya verificados por la librería contra las claves
      // del proyecto. No es lo que el cliente dice ser, es lo que el sistema de
      // cuentas firmó.
      const correo = ctx.userClaims?.email

      if ( !correo ) {
        return Response.json(
          { error: 'Sesión no válida' },
          { status: 403 },
        )
      }

      // ── El muro de consentimiento (consent gate) ──────────────────────────
      //
      // 🔴 VA ACÁ Y NO MÁS ABAJO: antes de leer el cuerpo y antes de tocar la
      // base. Un 403 que llega después de haber escrito algo no es un muro, es
      // un aviso.
      //
      // 🔴 POR QUÉ ESTÁ, SI LA VENTANA DEL NAVEGADOR YA LO PIDE. Porque un
      // tilde en una pantalla no frena a nadie que le hable a esta dirección
      // con su token: la validación del lado del cliente no es un control
      // (client-side validation is not a control). La ventana hace que este 403
      // no ocurra nunca en la práctica; esta línea hace que ocurra cuando tiene
      // que ocurrir. Y lo que se protege no es un dato ajeno -- el que esquiva
      // la ventana reserva para sí mismo --: es que el sistema no guarde datos
      // de salud fuera del país sin el consentimiento que el art. 12 inc. 2 de
      // la Ley 25.326 exige.
      //
      // 🔑 EL MENSAJE ES PARA EL NAVEGADOR, NO PARA LA PERSONA: `js/terminos.js`
      // reconoce este 403 y REABRE LA VENTANA, en vez de mostrar un error muerto
      // al que acaba de perder el turno que estaba sacando.
      let aceptoLosTerminos

      try {
        aceptoLosTerminos = await yaAcepto( ctx )
      }
      catch {
        return Response.json(
          { error: 'No se pudo verificar el consentimiento' },
          { status: 500 },
        )
      }

      if ( !aceptoLosTerminos ) {
        return Response.json(
          { error: 'Faltan los términos' },
          { status: 403 },
        )
      }

      // ── El cuerpo del pedido ──────────────────────────────────────────────
      //
      // `req.json()` es la única línea del archivo que puede EXPLOTAR en vez de
      // devolver un error: si el cuerpo no es JSON, lanza. Por eso va adentro
      // de un `try`. Sin él, un cuerpo mal armado tumba la función entera y el
      // que llama recibe un 500 que no explica nada.
      let cuerpo: Record< string, unknown >

      try {
        cuerpo = await req.json()
      }
      catch {
        return pedidoInvalido( 'El cuerpo del pedido no es JSON válido' )
      }

      if ( !cuerpo || typeof cuerpo !== 'object' ) {
        return pedidoInvalido( 'El cuerpo del pedido tiene que ser un objeto' )
      }

      // ── Lo que se puede rechazar sin preguntarle nada a la base ───────────
      //
      // Se valida TODO del lado del servidor, incluso lo que la pantalla ya va
      // a validar. El navegador corre en la máquina del paciente y cualquiera
      // edita lo que manda: la validación del front es comodidad para el que la
      // usa bien, no una defensa.

      const profesionalId = Number( cuerpo.profesional )
      const tratamientoId = Number( cuerpo.tratamiento )

      if ( !Number.isInteger( profesionalId ) || !Number.isInteger( tratamientoId ) ) {
        return pedidoInvalido( 'profesional y tratamiento tienen que ser números' )
      }

      // La cobertura con la que se saca el turno. Es OBLIGATORIA, y el pedido
      // que no la trae se rechaza acá: sin ella, el consultorio no sabe bajo qué
      // concepto viene el paciente, que es justo para lo que existe el campo.
      //
      // `Particular` es una fila más de la tabla, así que el que paga de su
      // bolsillo manda un número igual que todos. "Obligatorio" no deja a nadie
      // afuera.
      const obraSocialId = Number( cuerpo.obra_social )

      if ( !Number.isInteger( obraSocialId ) ) {
        return pedidoInvalido(
          'obra_social es obligatorio y tiene que ser un número',
        )
      }

      const inicio = cuerpo.inicio

      if ( typeof inicio !== 'string' || !esInstanteValido( inicio ) ) {
        return pedidoInvalido(
          'inicio va con fecha, hora y desfase: 2026-09-01T09:00:00-03:00',
        )
      }

      // Para quién es el turno. Son dos caminos y va EXACTAMENTE UNO: o el id
      // de un paciente ya registrado, o los datos de uno nuevo.
      //
      // La comparación de los dos `tiene…` entre sí cubre las dos formas de
      // equivocarse con una sola pregunta: si son iguales, o no vino ninguno o
      // vinieron los dos, y las dos cosas son un pedido ambiguo.
      const tienePacienteId = cuerpo.paciente_id !== undefined
      const tienePacienteNuevo = cuerpo.paciente_nuevo !== undefined

      if ( tienePacienteId === tienePacienteNuevo ) {
        return pedidoInvalido(
          'Mandá paciente_id o paciente_nuevo, uno de los dos',
        )
      }

      // ⚠ `observaciones` PUEDE TRAER DATOS DE SALUD. Se valida, se guarda, y
      // de acá en adelante no se vuelve a nombrar: no se devuelve en la
      // respuesta y no se escribe en ningún log.
      let observaciones: string | null = null

      if ( cuerpo.observaciones !== undefined ) {

        observaciones = textoLimpio( cuerpo.observaciones, LARGO_MAXIMO_OBSERVACIONES )

        if ( !observaciones ) {
          return pedidoInvalido(
            `Las observaciones tienen que ser un texto de hasta ${ LARGO_MAXIMO_OBSERVACIONES } caracteres`,
          )
        }
      }

      // ── Lo que hay que ir a preguntarle a la base ─────────────────────────

      const profesional = await ctx.supabaseAdmin
        .from( 'profesionales' )
        .select( 'id, activo, nombre, apellido, email' )
        .eq( 'id', profesionalId )
        .maybeSingle()

      if ( profesional.error ) {
        return falloDeBase()
      }

      // Un profesional dado de baja se contesta igual que uno inexistente, por
      // lo mismo de siempre: "existe pero no atiende más" es información del
      // consultorio.
      if ( !profesional.data || !profesional.data.activo ) {
        return pedidoInvalido( 'Ese profesional no está disponible' )
      }

      const tratamiento = await ctx.supabaseAdmin
        .from( 'tratamientos' )
        .select( 'id, duracion_web_min, nombre' )
        .eq( 'id', tratamientoId )
        .maybeSingle()

      if ( tratamiento.error ) {
        return falloDeBase()
      }

      if ( !tratamiento.data ) {
        return pedidoInvalido( 'Ese tratamiento no existe' )
      }

      // El id tiene que ser de una fila que exista y que siga vigente. No
      // alcanza con que sea un número: el cuerpo del pedido lo arma el
      // navegador, y el navegador corre en la máquina del paciente.
      const obraSocial = await ctx.supabaseAdmin
        .from( 'obras_sociales' )
        .select( 'id, nombre, activa' )
        .eq( 'id', obraSocialId )
        .maybeSingle()

      if ( obraSocial.error ) {
        return falloDeBase()
      }

      // Apagada se contesta igual que inexistente, por lo mismo de siempre: que
      // el consultorio haya dejado de trabajar un convenio es información suya,
      // y responder distinto la reparte a cualquiera que pruebe números.
      if ( !obraSocial.data || !obraSocial.data.activa ) {
        return pedidoInvalido( 'Esa obra social no está disponible' )
      }

      // 🔴 LA DURACIÓN LA PONE LA BASE, NO EL CUERPO DEL PEDIDO. Si la mandara
      // el front, un pedido armado a mano pediría una limpieza de 60 minutos
      // declarando que dura 30, y el turno siguiente quedaría pisado (§ 6).
      //
      // 🔴 Y ACÁ HABÍA UN 400 QUE YA NO EXISTE: hasta el 27-ago-2026, un
      // tratamiento sin `duracion_web_min` se rechazaba con "no se reserva por
      // la web". Ahora NO SE RECHAZA: SE CONVIERTE. El paciente que entra por
      // ortodoncia consigue su turno, y lo que se agenda es la consulta de 30
      // que el consultorio le pone adelante a todo. La regla vive en
      // `_shared/arranque.ts` porque `horarios-disponibles` tiene que aplicar
      // exactamente la misma o la grilla ofrecería bloques de un largo y el
      // turno saldría de otro.
      const arranque = await conQueArranca( ctx, tratamiento.data )

      // `null` significa que el catálogo se quedó sin envase —alguien renombró,
      // borró o vació la fila `consulta`—. Es un fallo de base y no un pedido
      // inválido: el paciente pidió bien, lo que está roto es de este lado.
      if ( !arranque ) {
        return falloDeBase()
      }

      const duracion = arranque.duracionMin

      // La consulta vive en `_shared/parejas.ts`: la hacen los dos endpoints y
      // la condición `activo` tiene que valer en los dos o no vale en ninguno.
      const pareja = await estadoDeLaPareja(
        ctx,
        profesionalId,
        tratamientoId,
      )

      if ( pareja === 'error-de-base' ) {
        return falloDeBase()
      }

      if ( pareja === 'no-la-hace' ) {
        return pedidoInvalido( 'Ese profesional no hace ese tratamiento' )
      }

      // ── La ventana de reserva ─────────────────────────────────────────────
      //
      // El reloj se mira UNA sola vez y el instante viaja de mano en mano, igual
      // que en `horarios-disponibles`: dos preguntas de la misma respuesta no
      // pueden quedar contestadas con relojes distintos.
      const ahora = new Date()

      const arranca = Date.parse( inicio )
      const fecha = fechaEnSantaFe( new Date( arranca ) )

      const ultimoDiaReservable = sumarMeses(
        fechaEnSantaFe( ahora ),
        MESES_DE_HORIZONTE,
      )

      if ( fecha > ultimoDiaReservable ) {
        return pedidoInvalido(
          `Todavía no se puede reservar tan lejos: el calendario llega hasta ${ MESES_DE_HORIZONTE } meses`,
        )
      }

      if ( fueraDePlazo( inicio, ahora ) ) {
        return pedidoInvalido(
          `Ese turno hay que sacarlo con ${ HORAS_DE_ANTICIPACION } horas de anticipación`,
        )
      }

      // ── ¿Ese bloque existe de verdad en la agenda de ese día? ─────────────
      //
      // No alcanza con que sea una hora en punto. Tiene que ser un bloque que
      // este profesional efectivamente ofrece ese día, y el tratamiento tiene
      // que entrar ahí adentro.

      const excepciones = await ctx.supabaseAdmin
        .from( 'excepciones' )
        .select( 'tipo, fecha_desde, fecha_hasta, semana_del_mes' )
        .eq( 'activa', true )
        .or( `profesional_id.is.null,profesional_id.eq.${ profesionalId }` )

      if ( excepciones.error ) {
        return falloDeBase()
      }

      if ( diaTapado( fecha, excepciones.data ) ) {
        return pedidoInvalido( 'Ese día el consultorio no atiende' )
      }

      const agenda = await ctx.supabaseAdmin
        .from( 'horarios_base' )
        .select( 'dia_semana, inicio, fin, fin_maximo' )
        .eq( 'profesional_id', profesionalId )
        .order( 'dia_semana' )
        .order( 'inicio' )

      if ( agenda.error ) {
        return falloDeBase()
      }

      const desfase = desfaseDeSantaFe( fecha )
      const dia = diaSemanaISO( fecha )

      const tramosDelDia = agenda.data.filter(
        ( tramo ) => tramo.dia_semana === dia,
      )

      const bloquesDelDia = unificarBloques(
        tramosDelDia.flatMap(
          ( tramo ) => bloquesDelTramo( fecha, tramo, duracion, desfase ),
        ),
      )

      // La comparación va por INSTANTE y no por texto, a propósito. El bloque
      // se arma con el desfase de Santa Fe ('-03:00') y el pedido podría venir
      // escrito en 'Z': son dos textos distintos para el mismo momento, y lo
      // que se compara es el momento.
      const bloque = bloquesDelDia.find(
        ( candidato ) => Date.parse( candidato.inicio ) === arranca,
      )

      if ( !bloque ) {
        return pedidoInvalido( 'Ese horario no está en la agenda de ese día' )
      }

      // `no_entra` viene decidido desde el tramo: el bloque existe, pero el
      // tratamiento no termina antes del cierre. Es el caso de la limpieza de
      // 60 minutos a las 16:30 un día que cierra a las 17:00.
      if ( bloque.estado === 'no_entra' ) {
        return pedidoInvalido( 'Ese tratamiento no entra en ese horario' )
      }

      // ── Para quién es el turno ────────────────────────────────────────────

      let pacienteId: number
      let pacienteNombre: string
      let pacienteApellido: string
      // Va al aviso operativo para que el consultorio pueda LLAMAR. Se declara
      // acá arriba con los otros tres porque los dos caminos de abajo la llenan
      // desde lugares distintos: el que ya existe la trae de la base, el alta
      // nueva la tiene del pedido, ya normalizada.
      let pacienteTelefono: string

      if ( tienePacienteId ) {

        const pedido = Number( cuerpo.paciente_id )

        if ( !Number.isInteger( pedido ) ) {
          return pedidoInvalido( 'paciente_id tiene que ser un número' )
        }

        // 🔒 LAS DOS CONDICIONES VAN EN LA MISMA CONSULTA, y eso ES la defensa
        // contra la enumeración. Preguntando primero "¿existe?" y después "¿es
        // tuyo?" habría dos respuestas distintas que distinguir; preguntando
        // las dos juntas, la fila aparece o no aparece, y el que pide no puede
        // saber cuál de las dos falló.
        const paciente = await ctx.supabaseAdmin
          .from( 'pacientes' )
          .select( 'id, nombre, apellido, telefono' )
          .eq( 'id', pedido )
          .eq( 'email', correo )
          .maybeSingle()

        if ( paciente.error ) {
          return falloDeBase()
        }

        if ( !paciente.data ) {
          return noEsTuyo()
        }

        pacienteId = paciente.data.id
        pacienteNombre = paciente.data.nombre
        pacienteApellido = paciente.data.apellido
        pacienteTelefono = paciente.data.telefono
      }
      else {

        const datos = cuerpo.paciente_nuevo

        if ( !datos || typeof datos !== 'object' ) {
          return pedidoInvalido( 'paciente_nuevo tiene que ser un objeto' )
        }

        const nuevo = datos as Record< string, unknown >

        const nombre = textoLimpio( nuevo.nombre, LARGO_MAXIMO_NOMBRE )
        const apellido = textoLimpio( nuevo.apellido, LARGO_MAXIMO_NOMBRE )

        if ( !nombre || !apellido ) {
          return pedidoInvalido( 'El paciente nuevo va con nombre y apellido' )
        }

        // El DNI y la fecha de nacimiento siguen siendo opcionales.
        // `undefined` significa "no lo mandaron" y se guarda `null`; mandarlos
        // mal sí es un error, porque el que llama creyó que estaba cargando un
        // dato que no se cargó.
        let dni: string | null = null
        let fechaNacimiento: string | null = null

        // ── EL TELÉFONO, QUE NO ES OPCIONAL ─────────────────────────────────
        //
        // 🔴 POR QUÉ SE EXIGE ACÁ Y NO SÓLO EN LA PANTALLA: un campo obligatorio
        // del navegador no frena a nadie que le hable al endpoint con su token.
        // La validación del lado del cliente no es un control (client-side
        // validation is not a control). La pantalla hace que este 400 no pase
        // nunca en la práctica; esto hace que pase cuando tiene que pasar.
        let telefono = telefonoNormalizado( nuevo.telefono )

        // Lo mandaron y no sirve: eso SÍ es un error del que llama, y no se
        // tapa buscando otro número en la base. Decirle "no es válido" cuando
        // escribió algo es distinto de no haber preguntado.
        if ( telefono === null && nuevo.telefono !== undefined ) {
          return pedidoInvalido(
            'El teléfono va con el código de área sin el 0 y el número sin el 15'
          )
        }

        // 🔑 NO LO MANDARON: SE COPIA EL DE LA CUENTA, y esto es lo que hace que
        // la pregunta salga UNA SOLA VEZ. La madre que anota a su segundo hijo
        // no vuelve a tipear su número: el portero lo busca entre los pacientes
        // que ya tiene esa casilla. Y lo busca ACÁ, no en el navegador, para no
        // depender de que el navegador se acuerde de mandarlo.
        if ( telefono === null ) {

          // ⚠️ EL `order` NO ES ADORNO: un grupo de contacto puede tener varios
          // números distintos, así que sin ordenar quien elige cuál es la base.
          // Se toma el de la fila más nueva, que es el último que esa persona
          // confirmó.
          const yaCargado = await ctx.supabaseAdmin
            .from( 'pacientes' )
            .select( 'telefono' )
            .eq( 'email', correo )
            .not( 'telefono', 'is', null )
            .order( 'id', { ascending: false } )
            .limit( 1 )
            .maybeSingle()

          if ( yaCargado.error ) {
            return falloDeBase()
          }

          if ( yaCargado.data !== null ) {
            telefono = yaCargado.data.telefono
          }
        }

        // Ni lo mandaron ni la cuenta tenía uno: no hay por dónde seguir.
        if ( telefono === null ) {
          return pedidoInvalido( 'Hace falta un teléfono de contacto' )
        }

        if ( nuevo.dni !== undefined ) {

          dni = textoLimpio( nuevo.dni, LARGO_MAXIMO_DNI )

          if ( !dni ) {
            return pedidoInvalido( 'El DNI no es válido' )
          }
        }

        if ( nuevo.fecha_nacimiento !== undefined ) {

          if (
            typeof nuevo.fecha_nacimiento !== 'string'
            || !esFechaValida( nuevo.fecha_nacimiento )
          ) {
            return pedidoInvalido( 'La fecha de nacimiento va en formato AAAA-MM-DD' )
          }

          fechaNacimiento = nuevo.fecha_nacimiento
        }

        // 🔒 EL CORREO SALE DE LA SESIÓN, NO DEL CUERPO. Si el cuerpo pudiera
        // traerlo, cualquiera daría de alta un paciente bajo la casilla de otro
        // y después lo vería en su propia lista de `/mis-pacientes`.
        //
        // El alta va acá abajo y no antes a propósito: todo lo que se podía
        // rechazar ya se rechazó, así que un pedido inválido no deja una fila
        // de paciente colgada. Lo que SÍ puede pasar es que el turno choque con
        // otro (409) y el paciente quede creado igual — decidido el 23-ago-2026
        // con Juan: no se deduplica acá. La deduplicación vive en la mano de
        // Cecilia, con el buscador del panel ⑤ (9.7). El modo de falla de la
        // alternativa era peor: fundir en una sola fila a dos personas que
        // comparten casilla y nombre, y eso no falla con error.
        const alta = await ctx.supabaseAdmin
          .from( 'pacientes' )
          .insert( {
            nombre: nombre,
            apellido: apellido,
            email: correo,
            telefono: telefono,
            dni: dni,
            fecha_nacimiento: fechaNacimiento,
          } )
          .select( 'id' )
          .single()

        if ( alta.error ) {
          return falloDeBase()
        }

        pacienteId = alta.data.id
        pacienteNombre = nombre
        pacienteApellido = apellido
        pacienteTelefono = telefono
      }

      // ── La reserva ────────────────────────────────────────────────────────
      //
      // 🔑 LAS DOS COLUMNAS DE TRATAMIENTO GUARDAN COSAS DISTINTAS, y confundirlas
      // rompe la agenda o la ficha, según cuál se invierta:
      //
      //   tratamiento_id       → lo que SE AGENDA. Manda sobre la duración y
      //                          sobre el hueco que ocupa en la grilla.
      //   motivo_consulta_id   → lo que el paciente ELIGIÓ. No ocupa tiempo:
      //                          es para que Cecilia sepa a qué vino.
      //
      // En una limpieza los dos valen lo mismo, y se guarda igual. La regla es
      // sin excepciones a propósito: así el vacío de `motivo_consulta_id` nunca
      // es ambiguo — significa "no eligió nadie", o sea un turno cargado por el
      // consultorio, nunca "eligió lo mismo".

      const turno = await ctx.supabaseAdmin
        .from( 'turnos' )
        .insert( {
          paciente_id: pacienteId,
          profesional_id: profesionalId,
          tratamiento_id: arranque.tratamientoId,
          motivo_consulta_id: tratamientoId,
          inicio: inicio,
          duracion_min: duracion,
          obra_social_id: obraSocialId,
          canal: 'web',
          activo: true,
          // 🔑 UN TURNO WEB ESTÁ CONFIRMADO POR CONSTRUCCIÓN: lo acaba de
          // sacar el paciente, con su sesión iniciada. No hay nada que
          // preguntarle. El que nace vacío es el turno que carga el
          // consultorio a mano, y esa diferencia es toda la columna.
          //
          // La hora sale de acá y no de `now()` de la base porque un insert de
          // supabase-js manda valores, no expresiones SQL. La diferencia entre
          // las dos son milisegundos, y lo que este dato responde es «qué día
          // confirmó», no a qué microsegundo.
          confirmado_en: new Date().toISOString(),
          observaciones_paciente: observaciones,
        } )
        .select( 'id, inicio, duracion_min' )
        .single()

      if ( turno.error ) {

        // 🔴 ACÁ ES DONDE LA BASE HACE DE ÁRBITRO. Los dos pedidos pasaron
        // todas las validaciones de arriba —los dos miraron y estaba libre—, y
        // el segundo se estrella contra `turnos_sin_solapar`. Ese choque no es
        // una falla del sistema: es el sistema funcionando.
        if ( turno.error.code === CHOQUE_DE_TURNOS ) {
          return horaTomada()
        }

        if ( turno.error.code === LIMITE_DE_TURNOS ) {
          return limiteAlcanzado()
        }

        return falloDeBase()
      }

      // ── Los avisos ────────────────────────────────────────────────────────
      //
      // 🔴 LO QUE PASE ACÁ NO CAMBIA LA RESPUESTA. Se espera a que salgan —para
      // que un fallo se vea en el momento y no suelto media hora después—, pero
      // salgan o no, abajo se contesta 201: el turno YA está anotado. Si esto
      // devolviera 500, el paciente reservaría de nuevo y quedarían dos turnos
      // para la misma persona.
      //
      // `enviarAvisos` no lanza nunca, así que no lleva `try`: ya trae el suyo.
      // El segundo argumento —el MOTIVO— es lo que decide qué textos salen.
      // `_shared/avisos.ts` sabe escribir los de reserva y los de cancelación;
      // acá se le dice cuál de los dos. Sumado el 25-ago-2026, con ④.
      const avisosSalieron = await enviarAvisos( {
        turnoId: turno.data.id,
        inicio: turno.data.inicio,
        duracionMin: turno.data.duracion_min,
        // Todo lo que entra por acá es 'web' por definición: éste ES el
        // endpoint de la web. No se lee de la fila, se afirma — y la fila dice
        // lo mismo, porque unas líneas más arriba la escribe este mismo código.
        canal: 'web',
        // El correo nombra LO QUE SE AGENDA. Si dijera el elegido, un turno
        // de 30 minutos llegaría anunciado como "ortodoncia" y la agenda del
        // consultorio no coincidiría con la ficha. El motivo entra aparte, en
        // su propio renglón (fase 3), que es este de abajo.
        tratamiento: arranque.nombre,
        // A qué vino. `avisos.ts` lo escribe SÓLO en el aviso operativo y sólo
        // cuando difiere de lo que se agenda.
        motivoConsulta: tratamiento.data.nombre,
        pacienteNombre: pacienteNombre,
        pacienteApellido: pacienteApellido,
        pacienteCorreo: correo,
        pacienteTelefono: pacienteTelefono,
        profesionalNombre: profesional.data.nombre,
        profesionalApellido: profesional.data.apellido,
        profesionalCorreo: profesional.data.email,
        // Sale de la fila que se validó más arriba, no del cuerpo del pedido: lo
        // que viaja en el correo es el nombre que tiene la tabla, no un texto
        // que haya mandado el navegador.
        obraSocial: obraSocial.data.nombre,
        tieneObservaciones: observaciones !== null,
      },
      'reserva' )

      // ── La marca ──────────────────────────────────────────────────────────
      //
      // 🔴 VA DESPUÉS DEL ENVÍO Y CONDICIONADA A QUE HAYA SALIDO. Ese `if` es
      // toda la pieza. `aviso_estado` no dice qué ES el turno —eso lo dice
      // `activo`—: dice lo último que el paciente SABE de él. Marcarlo sin que
      // el correo hubiera salido sería anotar una mentira, y la repesca de la
      // fase 6 —que busca justamente los turnos sin marca— pasaría de largo
      // sobre el único paciente que no se enteró de nada.
      //
      // Al revés no hay drama: si el correo salió y esta escritura falla, la
      // marca queda vacía y la repesca vuelve a mandar. Un correo repetido es
      // el lado benigno del error; un turno del que nadie avisó, no.
      //
      // Y no cambia la respuesta, por lo mismo que los avisos: el turno ya
      // está anotado.
      if ( avisosSalieron ) {

        await ctx.supabaseAdmin
          .from( 'turnos' )
          .update( {
            aviso_estado: 'reservado',
            aviso_at: new Date().toISOString(),
            // Qué hora se le dijo. Se escribe acá, junto a la marca y con su
            // misma condición, porque las dos anotan lo mismo desde ángulos
            // distintos: QUÉ sabe el paciente y CUÁNDO le dijimos que era.
            // Separarlas en dos escrituras abriría un hueco donde una entra y
            // la otra no.
            inicio_avisado: turno.data.inicio,
          } )
          .eq( 'id', turno.data.id )
      }

      // Lo mínimo, y nada de lo que entró por el cuerpo: ni el nombre del
      // paciente ni las observaciones vuelven.
      return Response.json(
        {
          id: turno.data.id,
          inicio: turno.data.inicio,
          duracion_min: turno.data.duracion_min,
          profesional: profesionalId,
          tratamiento: tratamientoId,
          se_agenda: arranque.tratamientoId,
        },
        { status: 201 },
      )
    },
  ),

}
