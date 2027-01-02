// Portero de CB Odontología — endpoint POST /corregir-paciente
//
// Corrige los datos de una ficha de paciente que YA EXISTE. SÓLO ADMIN — hoy,
// sólo Cecilia.
//
// 🔴 POR QUÉ EXISTE, y no es una comodidad: `/privacidad` está PUBLICADA y
// promete por escrito «corregir los que estén mal, actualizarlos y pedir que
// los borremos», con plazo de cinco días hábiles (art. 16, inc. 2 de la ley de
// datos personales). Hasta hoy eso sólo se podía cumplir entrando al Table
// Editor de Supabase, que es el rodeo que el panel vino a eliminar y que
// Cecilia no sabe hacer. Una promesa publicada que depende de un rodeo que la
// persona que atiende no sabe hacer no está cumplida.
//
// 🔒 SÓLO ADMIN, y acá estaba escrito lo contrario *(cerrado el 2-ene-2027 por
// decisión de Juan)*. El argumento viejo se deja, porque no era malo y porque
// se cayó por un motivo que se puede nombrar: decía que «corregir un teléfono
// lo hace quien atiende el teléfono; es el mismo nivel que `buscar-pacientes`,
// que ya deja ver esos mismos datos a todo el plantel — pedir admin para
// cambiar un número que ya se puede leer no protege nada».
//
// 🔴 LO QUE LO TUMBA ES QUE SU PREMISA DEJÓ DE SER CIERTA: `buscar-pacientes`
// se cerró a admin el mismo día. Con la regla nueva el dato tampoco se puede
// LEER, así que el «ya se puede leer» que sostenía todo el razonamiento no
// existe más. No se cambió de opinión sobre el nivel de permiso: se movió el
// hecho sobre el que se había decidido.
//
// APAGAR y SUPRIMIR también son de admin, y viven en otros dos endpoints: son
// acciones que cambian si la ficha se puede usar, no qué dice.
//
// 🔴 LA FICHA LLEGA ENTERA, NO POR CAMPOS SUELTOS, y es una decisión de forma.
// La pantalla abre el formulario ya cargado con lo que hay, así que mandar
// todo es lo natural del lado del panel — y del lado del portero evita la
// ambigüedad que hunde a estos endpoints: con campos sueltos habría que
// decidir qué significa «el campo no vino» contra «el campo vino vacío», y las
// dos cosas se escriben casi igual desde el navegador. Acá no hay que
// adivinar: lo que vino es lo que la ficha tiene que decir.
//
// 🔑 SE COMPARA ANTES DE ESCRIBIR. Si no cambió nada, no se toca la base y no
// sale ningún aviso: guardar un formulario que se abrió y se cerró sin editar
// nada es lo más común que va a pasar en esta pantalla, y escribiría
// `actualizado_en` con una corrección que no ocurrió. Un rastro que miente es
// peor que no tenerlo.
//
// 🔑 LAS MINÚSCULAS DEL CORREO NO SE HACEN ACÁ: las baja el disparador
// `pacientes_email_en_minusculas`, que cubre `insert or update`. Su propia
// migración dice por qué —«el agujero no se cierra en el alta: una corrección
// posterior lo reabriría igual»—, o sea que ese disparador se escribió
// pensando exactamente en este endpoint.
//
// ⚠ UNA FICHA APAGADA TAMBIÉN SE PUEDE CORREGIR, a propósito: arreglarle un
// dato mal tipeado a alguien que ya no viene es inofensivo, y bloquearlo
// obligaría a prenderla para corregirla y volver a apagarla.
//
// ⚠ NO LLEVA BLOQUE EN `config.toml`: la plataforma exige JWT por defecto y
// acá se lo deja prendido.
//
// ✅ MIGRACIONES: `agregar_rastro_a_pacientes` (las dos columnas del rastro) y
// `permitir_editar_fichas_de_pacientes`, que da el `update` sobre EXACTAMENTE
// diez columnas — sin `id` ni `created_at`. Un error de programación acá no
// puede reescribir la identidad de la ficha: la base lo rechaza con un 42501
// antes de que pase.

import { withSupabase } from 'npm:@supabase/server@^1'

import type { Database } from '../_shared/tipos-de-la-base.ts'

import { quienPide } from '../_shared/quien-pide.ts'

import { esFechaValida } from '../_shared/disponibilidad.ts'
import { motivoDeFechaDeNacimientoInvalida } from '../_shared/edad.ts'

import {
  LARGO_MAXIMO_CORREO,
  LARGO_MAXIMO_DNI,
  LARGO_MAXIMO_NOMBRE,
  pareceCorreo,
  textoLimpio,
} from '../_shared/texto.ts'

import { telefonoNormalizado } from '../_shared/telefono.ts'

// El aviso de que la ficha cambió. Va al final de todo y no puede cambiar la
// respuesta: el detalle, abajo, donde se llama.
import {
  enviarAvisoDeCorreccion,
  type RenglonDeFicha,
} from '../_shared/avisos.ts'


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
    { error: 'No se pudo corregir la ficha' },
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
      // ella, cualquier profesional con sesión válida reescribe la ficha de
      // cualquier paciente. El `esAdmin` sale de la cerradura, nunca del pedido.
      if ( !quien.esAdmin ) {
        return sinAcceso()
      }

      // ── 2. El cuerpo y a quién se corrige ─────────────────────────────────

      let cuerpo

      try {
        cuerpo = await req.json()
      }
      catch {
        return pedidoInvalido( 'El cuerpo del pedido no es JSON válido' )
      }

      const pacienteId = Number( cuerpo.paciente_id )

      // La presencia se chequea ANTES de convertir, por lo mismo que cazó el
      // caso 24 de la batería del panel: `Number( null )` da CERO, no NaN.
      if (
        cuerpo.paciente_id === undefined
        || cuerpo.paciente_id === null
        || !Number.isInteger( pacienteId )
        || pacienteId < 1
      ) {
        return pedidoInvalido(
          'Falta paciente_id, o no es un número entero válido',
        )
      }

      // ── 3. La ficha que hay hoy ───────────────────────────────────────────
      //
      // 🔴 SE LEE PRIMERO Y NO ES UN PASO DE MÁS: sin el valor viejo no se
      // puede saber QUÉ cambió, y sin eso el aviso no tiene contenido y el
      // `update` se dispara siempre.

      const ficha = await ctx.supabaseAdmin
        .from( 'pacientes' )
        // ⚠ LAS MISMAS COLUMNAS QUE EL `select` DEL FINAL, y no es de más: la
        // respuesta de «no cambió nada» devuelve ESTA fila, así que si acá
        // faltaran `activo` y el rastro, la pantalla recibiría un objeto con
        // DOS FORMAS distintas según si hubo cambios o no. Lo destapó la
        // primera corrida de la batería, el 2-ene-2027: el caso 13 contestaba
        // 200 con tres campos menos.
        .select( 'id, nombre, apellido, email, telefono, dni, fecha_nacimiento, activo, actualizado_en, actualizado_por' )
        .eq( 'id', pacienteId )
        .maybeSingle()

      if ( ficha.error ) {
        console.error( 'No se pudo leer la ficha:', ficha.error )
        return falloDeBase()
      }

      // 404 y no 400: el pedido está bien formado, lo que no existe es esa
      // ficha. Quien lo lea tiene que buscar el problema en el id, no en la
      // forma del pedido.
      if ( !ficha.data ) {
        return Response.json(
          { error: 'No existe ninguna ficha con ese id' },
          { status: 404 },
        )
      }

      const antes = ficha.data

      // ── 4. Los campos obligatorios ────────────────────────────────────────

      const nombre = textoLimpio( cuerpo.nombre, LARGO_MAXIMO_NOMBRE )

      if ( !nombre ) {
        return pedidoInvalido( 'El nombre es obligatorio' )
      }

      const apellido = textoLimpio( cuerpo.apellido, LARGO_MAXIMO_NOMBRE )

      if ( !apellido ) {
        return pedidoInvalido( 'El apellido es obligatorio' )
      }

      // 🔴 EL TELÉFONO SE PUEDE CORREGIR PERO NO VACIAR: la columna es
      // `not null` desde el 31-dic-2026 y el motivo no cambia por ser una
      // corrección — Cecilia necesita poder llamar. Vaciarlo lo rebotaría la
      // base igual, con un error feo; acá rebota con un mensaje que explica el
      // formato.
      const telefono = telefonoNormalizado( cuerpo.telefono )

      if ( telefono === null ) {
        return pedidoInvalido(
          'Hace falta el teléfono, con el código de área sin el 0 y el número sin el 15',
        )
      }

      // ── 5. El correo, y la repetición SÓLO SI CAMBIÓ ──────────────────────
      //
      // 🔑 ACÁ ESTÁ LA ÚNICA DIFERENCIA DE FONDO CON EL ALTA. En el alta el
      // correo se pide dos veces siempre, porque siempre se está tipeando uno
      // nuevo. Acá el formulario se abre con el correo que ya está guardado, y
      // exigir que lo retipeen para corregir un apellido sería pedir dos veces
      // un dato que nadie tocó — con el efecto conocido: se copia y se pega, y
      // la segunda casilla deja de ser un control.
      //
      // ⚠ UN CORREO VACÍO ES VÁLIDO: `pacientes.email` acepta nulo porque
      // Cecilia carga gente que sólo dejó un teléfono. Borrarlo es un cambio
      // legítimo, no un error.

      let correo: string | null = null

      const correoCrudo = textoLimpio( cuerpo.email, LARGO_MAXIMO_CORREO )

      if ( correoCrudo ) {

        if ( !pareceCorreo( correoCrudo ) ) {
          return pedidoInvalido( 'El correo no tiene forma de correo' )
        }

        correo = correoCrudo
      }

      // La comparación va en minúsculas de los dos lados: la base guarda en
      // minúsculas por el disparador, así que un correo que vuelve con otra
      // capitalización NO es un cambio.
      const correoCambio =
        ( correo?.toLowerCase() ?? null ) !== ( antes.email?.toLowerCase() ?? null )

      if ( correoCambio && correo !== null ) {

        const repetido = textoLimpio(
          cuerpo.email_repetido,
          LARGO_MAXIMO_CORREO,
        )

        if (
          !repetido
          || repetido.toLowerCase() !== correo.toLowerCase()
        ) {
          return pedidoInvalido( 'Los dos correos no coinciden' )
        }
      }

      // ── 6. Los opcionales ─────────────────────────────────────────────────
      //
      // A diferencia del alta, acá el campo vacío SÍ tiene significado: es
      // «borrá lo que había». Por eso no se distingue ausente de vacío —ver el
      // encabezado: la ficha llega entera.

      let dni: string | null = null

      if ( cuerpo.dni !== undefined && cuerpo.dni !== null && cuerpo.dni !== '' ) {

        dni = textoLimpio( cuerpo.dni, LARGO_MAXIMO_DNI )

        if ( !dni ) {
          return pedidoInvalido( 'El DNI no es válido' )
        }
      }

      // EL RELOJ, una sola vez para todo el pedido: lo miran la validación de
      // rango de la fecha de nacimiento y el `actualizado_en` de más abajo.
      // Dos lecturas del reloj en el mismo pedido pueden caer en días
      // distintos —a la medianoche— y nada avisaría.
      const ahora = new Date()

      let fechaNacimiento: string | null = null

      if (
        cuerpo.fecha_nacimiento !== undefined
        && cuerpo.fecha_nacimiento !== null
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

      // ── 7. QUÉ CAMBIÓ ─────────────────────────────────────────────────────
      //
      // 🔴 EL VALOR DEL DNI Y DE LA FECHA DE NACIMIENTO NO ENTRAN AL AVISO,
      // sólo la noticia de que cambiaron. Es la misma regla que ya decidió qué
      // NO viaja en el correo del alta: cada dato personal de más es un dato
      // que sale del sistema hacia un buzón de Gmail que no controlamos. Que
      // el DNI se corrigió es lo que hay que saber; cuál quedó se mira en el
      // panel, que es donde corresponde.

      const cambios: RenglonDeFicha[] = []

      if ( nombre !== antes.nombre ) {
        cambios.push( { etiqueta: 'Nombre', valor: nombre } )
      }

      if ( apellido !== antes.apellido ) {
        cambios.push( { etiqueta: 'Apellido', valor: apellido } )
      }

      if ( telefono !== antes.telefono ) {
        cambios.push( { etiqueta: 'Teléfono', valor: telefono } )
      }

      if ( correoCambio ) {
        cambios.push( {
          etiqueta: 'Correo',
          valor: correo ?? 'se borró',
        } )
      }

      if ( dni !== antes.dni ) {
        cambios.push( {
          etiqueta: 'DNI',
          valor: dni === null ? 'se borró' : 'se corrigió',
        } )
      }

      if ( fechaNacimiento !== antes.fecha_nacimiento ) {
        cambios.push( {
          etiqueta: 'Fecha de nacimiento',
          valor: fechaNacimiento === null ? 'se borró' : 'se corrigió',
        } )
      }

      // El formulario se abrió y se cerró sin editar nada. Se contesta 200
      // porque no hay ningún error: el mundo ya está como el que pidió quería
      // que estuviera. Es el mismo criterio que el `yaEstaba` de
      // `baja-de-profesional`.
      if ( cambios.length === 0 ) {

        return Response.json( {
          corregido: antes,
          sinCambios: true,
        } )
      }

      // ── 8. La corrección ──────────────────────────────────────────────────
      //
      // 🔑 EL RASTRO VIAJA EN EL MISMO `update`, no en un disparador: un
      // disparador sabe CUÁNDO pero no QUIÉN, y tener dos mecanismos para una
      // sola cosa es justo lo que este proyecto ya decidió no hacer.
      //
      // `actualizado_por` sale de `quien.id`, o sea del token firmado. Nunca
      // del cuerpo del pedido: si viniera de ahí, el rastro lo escribiría el
      // que se quiere esconder.

      const corregido = await ctx.supabaseAdmin
        .from( 'pacientes' )
        .update( {
          nombre: nombre,
          apellido: apellido,
          email: correo,
          telefono: telefono,
          dni: dni,
          fecha_nacimiento: fechaNacimiento,
          actualizado_en: ahora.toISOString(),
          actualizado_por: quien.id,
        } )
        .eq( 'id', pacienteId )
        // ⚠ LA LISTA VA EN UNA SOLA LÍNEA AUNQUE SEA LARGA, y es la única
        // excepción al formato vertical que hay en este archivo: partirla en
        // dos trozos concatenados ROMPE la inferencia de tipos de la librería
        // —lee el texto del `select` para saber qué forma tiene la respuesta, y
        // una suma de dos pedazos ya no es un texto que pueda leer—. Medido:
        // con la suma, `corregido.data` pasaba a ser un error y no una fila.
        .select( 'id, nombre, apellido, email, telefono, dni, fecha_nacimiento, activo, actualizado_en, actualizado_por' )
        .single()

      if ( corregido.error ) {
        console.error( 'No se pudo corregir la ficha:', corregido.error )
        return falloDeBase()
      }

      // ── 9. El aviso ───────────────────────────────────────────────────────
      //
      // 🔴 LO QUE PASE ACÁ NO CAMBIA LA RESPUESTA, igual que en el alta y en
      // `reservar`. Se espera a que salga —para que un fallo se vea en el
      // momento y no suelto media hora después—, pero salga o no, abajo se
      // contesta 200: la ficha YA está corregida. Si esto devolviera 500,
      // Cecilia volvería a guardar el mismo formulario, que la segunda vez no
      // cambia nada y no manda ningún aviso: quedaría convencida de que no se
      // guardó.
      //
      // `enviarAvisoDeCorreccion` no lanza nunca, así que no lleva `try`: ya
      // trae el suyo.
      // El nombre sale de las variables ya validadas y no de lo que volvió de
      // la base, que para estos dos campos es lo mismo: no hay ningún
      // disparador que los transforme. (El del correo sí existe —baja las
      // minúsculas— y por eso el correo del aviso se arma con `cambios`, que se
      // calculó contra la base.)
      //
      // 🔴 EL RESULTADO SE GUARDA Y VIAJA EN LA RESPUESTA (2-ene-2027), igual
      // que en el alta. Antes se tiraba, y el comentario de
      // `paciente-del-panel` decía por qué: lo que informa este aviso queda
      // igual en la base, en `actualizado_en` y `actualizado_por`, así que el
      // correo sería sólo una comodidad.
      //
      // 🔑 ESE ARGUMENTO ES CIERTO PARA UNOS CAMPOS Y FALSO PARA OTRO, que es
      // la parte fina y la que lo dio vuelta. Cuando lo corregido es el nombre
      // o el teléfono, este aviso es un RASTRO y la base guarda lo mismo. Pero
      // cuando lo corregido es EL CORREO, el aviso pasa a ser exactamente lo
      // que es el del alta: la RELECTURA de una dirección recién tipeada. Una
      // dirección mal escrita QUE EXISTE —`juan@` donde iba `juana@`— no
      // rebota nunca, así que si el aviso no sale no queda ningún otro
      // control, y la base no puede suplirlo: `actualizado_en` dice que el
      // correo cambió, no que esté bien escrito.
      //
      // ⚠ Y ACÁ LA FICHA YA TIENE TURNOS COLGANDO, que es lo que el alta no
      // tenía: el próximo aviso de turno sale hacia la dirección equivocada.
      //
      // ⚠ NO CAMBIA EL CÓDIGO DE ESTADO, igual que en el alta: sigue siendo
      // 200. La ficha YA está corregida y un 500 haría que Cecilia volviera a
      // guardar el mismo formulario, que la segunda vez no cambia nada y no
      // manda ningún aviso: quedaría convencida de que no se guardó.
      const avisoSalio = await enviarAvisoDeCorreccion( {
        nombre: nombre,
        apellido: apellido,
        cambios: cambios,
        porQuien: `${ quien.nombre } ${ quien.apellido }`,
      } )

      return Response.json( {
        corregido: corregido.data,
        sinCambios: false,
        avisoSalio: avisoSalio,
      } )
    },
  ),

}
