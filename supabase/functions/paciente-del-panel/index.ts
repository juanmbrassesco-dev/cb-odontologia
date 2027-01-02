// Portero de CB Odontología — endpoint POST /paciente-del-panel
//
// El alta de ficha EN EL ACTO (§ 9.4): Cecilia va a cargar un turno de alguien
// que no está en la base y crea la ficha ahí mismo, sin salir del flujo.
//
// 🔴 POR QUÉ ES UN ENDPOINT PROPIO Y NO PARTE DEL TURNO. Son dos cosas, y la
// regla del proyecto es «una cosa, un trabajo». Lo concreto: si el turno choca
// con otro y la base lo rechaza con un 409, la ficha ya creada NO es basura —
// Cecilia la quería igual y va a volver a intentar el turno. Metidos en el
// mismo endpoint habría que decidir si se deshace el alta, y la respuesta
// correcta sería «no», o sea código para no hacer nada.
//
// 🔒 QUIÉN PUEDE: SÓLO ADMIN — hoy, sólo Cecilia. *(Cerrado el 2-ene-2027 por
// decisión de Juan; antes este archivo ni nombraba el tema, que es peor que
// haberlo decidido mal: una puerta que crea filas en la tabla de pacientes
// estaba abierta a todo el plantel sin que ninguna línea dijera que ésa era la
// intención.)* Va junto con `buscar-pacientes` y `corregir-paciente`: las tres
// puertas de la solapa «Pacientes» tienen el mismo nivel, porque una cerradura
// que está en dos de tres puertas no es una cerradura.
//
// 🔒 EL CORREO SE PIDE DOS VECES, Y ES LA ÚNICA DEFENSA QUE HAY ACÁ.
//
// En `POST /reservar` el correo sale del token de la sesión: lo puso Google,
// nadie lo tipeó. Acá lo tipea Cecilia escuchando un teléfono, y una letra de
// más produce una dirección que EXISTE, no rebota y pasa cualquier validación
// de formato — `juan@` donde iba `juana@`. A partir de ahí los avisos de esa
// persona le llegan a un desconocido, y nadie se entera nunca.
//
// Repetirlo no lo resuelve del todo —se puede tipear mal dos veces igual—,
// pero cuesta un campo y ataca el error real, que es el dedo, no el formato.
// La otra mitad del problema la cubre el DOUBLE OPT-IN (doble aceptación) de
// la etapa ⑤.3.b: hasta que el paciente conteste, `turnos.confirmado_en` queda
// vacío y el panel puede mostrarlo.
//
// ⚠ EL CORREO PUEDE FALTAR, y no es un descuido: `pacientes.email` acepta nulo
// porque Cecilia carga gente que sólo dejó un teléfono. Un paciente sin correo
// es una ficha válida — lo que no tiene es aviso, y el sistema no lo disimula.
//
// 🔑 LAS MINÚSCULAS NO SE HACEN ACÁ: las baja el disparador de la base. Hacerlo
// en los dos lados invita a que un día coincidan menos.
//
// ⚠ NO LLEVA BLOQUE EN `config.toml`: la plataforma exige JWT por defecto y
// acá se lo deja prendido.

import { withSupabase } from 'npm:@supabase/server@^1'

import type { Database } from '../_shared/tipos-de-la-base.ts'

import { quienPide } from '../_shared/quien-pide.ts'

import { esFechaValida } from '../_shared/disponibilidad.ts'
import {
  edadEnAnios,
  motivoDeFechaDeNacimientoInvalida,
} from '../_shared/edad.ts'

import {
  LARGO_MAXIMO_CORREO,
  LARGO_MAXIMO_DNI,
  LARGO_MAXIMO_NOMBRE,
  pareceCorreo,
  textoLimpio,
} from '../_shared/texto.ts'

import { telefonoNormalizado } from '../_shared/telefono.ts'

// El aviso de que se cargó la ficha. Va al final de todo y no puede cambiar la
// respuesta: el detalle, abajo, donde se llama.
import { enviarAvisoDeAlta } from '../_shared/avisos.ts'


// Los dos rechazos de la cerradura contestan lo MISMO a propósito: el que
// prueba no se entera de si no es del plantel, o de si lo es y no es admin.
// Separarlos le diría cuál de las dos cosas le falta. Es la misma forma que ya
// usa `plantel-del-panel`.
function sinAcceso(): Response {

  return Response.json(
    { error: 'Sin acceso al panel' },
    { status: 403 },
  )
}


function falloDeBase(): Response {

  return Response.json(
    { error: 'No se pudo crear la ficha' },
    { status: 500 },
  )
}


function pedidoInvalido( detalle: string ): Response {

  return Response.json(
    { error: detalle },
    { status: 400 },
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

      // ── 1. La cerradura, antes de mirar el cuerpo ─────────────────────────

      let quien

      try {
        quien = await quienPide( ctx )
      }
      catch {
        return falloDeBase()
      }

      if ( !quien ) {
        return sinAcceso()
      }

      // 🔴 LA LÍNEA DEL CIERRE A ADMIN, y no hay ninguna otra que la cubra: sin
      // ella, cualquier profesional con sesión válida crea fichas de pacientes en
      // la tabla del consultorio. El `esAdmin` sale de la cerradura, nunca del
      // pedido.
      if ( !quien.esAdmin ) {
        return sinAcceso()
      }

      // ── 2. El cuerpo ──────────────────────────────────────────────────────

      let cuerpo

      try {
        cuerpo = await req.json()
      }
      catch {
        return pedidoInvalido( 'El cuerpo del pedido no es JSON válido' )
      }

      const nombre = textoLimpio( cuerpo.nombre, LARGO_MAXIMO_NOMBRE )

      if ( !nombre ) {
        return pedidoInvalido( 'El nombre es obligatorio' )
      }

      const apellido = textoLimpio( cuerpo.apellido, LARGO_MAXIMO_NOMBRE )

      if ( !apellido ) {
        return pedidoInvalido( 'El apellido es obligatorio' )
      }

      // ── 3. El correo, con su repetición ───────────────────────────────────

      let correo: string | null = null

      // `cuerpo.email` vacío o ausente significa «esta persona no dejó correo»,
      // que es un caso real y previsto. Lo que no se acepta es un correo a
      // medias: si vino algo, tiene que ser válido y estar repetido.
      const correoCrudo = textoLimpio( cuerpo.email, LARGO_MAXIMO_CORREO )

      if ( correoCrudo ) {

        if ( !pareceCorreo( correoCrudo ) ) {
          return pedidoInvalido( 'El correo no tiene forma de correo' )
        }

        const repetido = textoLimpio(
          cuerpo.email_repetido,
          LARGO_MAXIMO_CORREO,
        )

        // La comparación va en minúsculas de los dos lados: que alguien escriba
        // la segunda vez con una mayúscula distinta NO es un error de tipeo, y
        // rebotarlo sería inventar un problema. La base guarda en minúsculas
        // igual, por el disparador.
        if (
          !repetido
          || repetido.toLowerCase() !== correoCrudo.toLowerCase()
        ) {
          return pedidoInvalido( 'Los dos correos no coinciden' )
        }

        correo = correoCrudo
      }

      // ── 4. EL TELÉFONO, que NO es opcional ────────────────────────────────
      //
      // 🔴 POR QUÉ SE EXIGE TAMBIÉN ACÁ, que es la parte que se olvida: la
      // mayoría de los turnos entra por este canal -- los que llaman o vienen
      // al mostrador y los carga Cecilia. Exigirlo sólo en el sitio mudaría el
      // agujero a la puerta por la que entra casi todo el mundo.
      //
      // ⚠️ Y SÍ TRABA A CECILIA A PROPÓSITO, decidido por Juan: si el paciente
      // no da el número, la ficha no se crea. El modo de falla de la
      // alternativa era peor -- una ficha con el teléfono vacío no se
      // distingue de una completa hasta el día que hay que llamar.
      const telefono = telefonoNormalizado( cuerpo.telefono )

      if ( telefono === null ) {
        return pedidoInvalido(
          'Hace falta el teléfono, con el código de área sin el 0 y el número sin el 15'
        )
      }

      // ── 5. Lo que sigue siendo opcional ───────────────────────────────────

      let dni: string | null = null

      if ( cuerpo.dni !== undefined && cuerpo.dni !== '' ) {

        dni = textoLimpio( cuerpo.dni, LARGO_MAXIMO_DNI )

        if ( !dni ) {
          return pedidoInvalido( 'El DNI no es válido' )
        }
      }

      // EL RELOJ, una sola vez: lo usa la validación de rango de la fecha de
      // nacimiento. Se lee acá y se pasa por parámetro, nunca adentro de la
      // función que compara — ver el comentario de abajo.
      const ahora = new Date()

      let fechaNacimiento: string | null = null

      if (
        cuerpo.fecha_nacimiento !== undefined
        && cuerpo.fecha_nacimiento !== ''
      ) {

        if (
          typeof cuerpo.fecha_nacimiento !== 'string'
          || !esFechaValida( cuerpo.fecha_nacimiento )
        ) {
          return pedidoInvalido(
            'La fecha de nacimiento va en formato AAAA-MM-DD',
          )
        }


        // ── EL RANGO, que es la mitad que la base no puede mirar ───────────
        //
        // La forma ya se validó arriba; esto pregunta si esa fecha PUEDE ser
        // una fecha de nacimiento. Hasta el tramo C no se preguntaba, y un
        // `1850-03-04` entraba sin una queja.
        //
        // 🔴 EL INSTANTE SE LEE UNA SOLA VEZ Y SE PASA DE MANO EN MANO, que es
        // la regla que ya sostienen `edadEnAnios` y `fechaEnSantaFe`: una
        // función que mira el reloj por su cuenta devuelve algo distinto cada
        // vez que se la llama y no se la puede probar. La sonda local
        // `pruebas/probar-edad.ts` se para a las 22:30 de Santa Fe gracias a
        // esto.
        const motivo = motivoDeFechaDeNacimientoInvalida(
          cuerpo.fecha_nacimiento,
          ahora,
        )

        if ( motivo ) {
          return pedidoInvalido( motivo )
        }

        fechaNacimiento = cuerpo.fecha_nacimiento
      }

      // ── 6. El alta ────────────────────────────────────────────────────────
      //
      // 🔑 NO SE DEDUPLICA ACÁ, y es la misma decisión del 23-ago-2026 que
      // tomó `reservar`: fundir en una sola ficha a dos personas que comparten
      // casilla y apellido —una madre y su hijo— es un error que NO falla con
      // error, y se descubre tarde. La deduplicación vive en la mano de
      // Cecilia, con el buscador que corre ANTES de llegar acá.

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
        .select( 'id, nombre, apellido, email, telefono' )
        .single()

      if ( alta.error ) {
        return falloDeBase()
      }

      // ── 7. El aviso ───────────────────────────────────────────────────────
      //
      // 🔴 LO QUE PASE ACÁ NO CAMBIA LA RESPUESTA, igual que en `reservar`. Se
      // espera a que salga —para que un fallo se vea en el momento y no suelto
      // media hora después—, pero salga o no, abajo se contesta 201: la ficha
      // YA está cargada. Si esto devolviera 500, Cecilia la cargaría de nuevo y
      // quedarían dos fichas de la misma persona, que es justo lo que el punto
      // 6 de arriba explica que no se puede deshacer solo.
      //
      // `enviarAvisoDeAlta` no lanza nunca, así que no lleva `try`: ya trae el
      // suyo.
      //
      // 🔴 EL RESULTADO SE MIRA Y VIAJA EN LA RESPUESTA (decisión de Juan,
      // 2-ene-2027). Antes se tiraba, y eso dejaba el único modo de falla
      // SILENCIOSO que quedaba en el camino del alta: si el correo no salía, el
      // rastro quedaba sólo en el log del panel de Supabase, que no mira nadie.
      //
      // 🔑 ESTE AVISO **ES** LA RELECTURA DEL CORREO TIPEADO: si no sale, no
      // queda nada que lo sustituya, porque una ficha guardada no sabe que su
      // dirección está mal.
      //
      // 🔴 ACÁ DECÍA «POR QUÉ ACÁ SÍ Y EN `corregir-paciente` NO», Y SE
      // CORRIGIÓ EL 2-ene-2027: la corrección TAMBIÉN lo devuelve. El
      // argumento viejo era que lo que informa el aviso de una corrección
      // queda igual en la base, en `actualizado_en` y `actualizado_por`, así
      // que allá el correo sería comodidad. **Es cierto para el nombre y el
      // teléfono, y falso para el correo:** cuando lo que se corrige es la
      // dirección, ese aviso deja de ser un rastro y pasa a ser esta misma
      // relectura — y `actualizado_en` dice que el correo cambió, nunca que
      // esté bien escrito. *El comentario se deja escrito, y no se borra, para
      // que nadie vuelva a deducir de la base lo que la base no contesta.*
      //
      // ⚠ Y NO CAMBIA EL CÓDIGO DE ESTADO, a propósito: sigue siendo 201. La
      // ficha YA está cargada y un 500 haría que Cecilia la cargara de nuevo,
      // que es el duplicado que el punto 6 explica que no se puede deshacer. El
      // dato va en el cuerpo para que lo diga la PANTALLA, que es donde hay
      // alguien mirando.
      //
      // 🔑 Los cinco endpoints de TURNO ya hacían esto y le daban un uso más
      // fuerte: con el resultado deciden si escriben `inicio_avisado`, y por eso
      // un aviso que no sale lo repesca después `repescar-avisos`. Acá no hay
      // marca ni repesca —no existe la columna—, así que el único lugar donde el
      // fallo puede aparecer es la pantalla del momento.
      const avisoSalio = await enviarAvisoDeAlta( {
        nombre: alta.data.nombre,
        apellido: alta.data.apellido,
        correo: alta.data.email,
        telefono: alta.data.telefono,
      } )

      return Response.json(
        {
          // La misma forma que contesta `ficha-del-paciente`: la edad va ADENTRO
          // del paciente y se calcula en el portero, nunca en la pantalla.
          //
          // 🔑 VIAJA LA EDAD Y NO LA FECHA, y es el mismo criterio que la
          // agenda: el número de años no identifica a nadie; la fecha exacta
          // sí. Un dato que no sale no se puede filtrar por accidente mañana.
          paciente: {
            ...alta.data,
            edad: edadEnAnios( fechaNacimiento, ahora ),
          },
          avisoSalio: avisoSalio,
        },
        { status: 201 },
      )
    },
  ),

}
