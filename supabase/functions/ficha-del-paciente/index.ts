// Portero de CB Odontología — endpoint GET /ficha-del-paciente?id=<número>
//
// Contesta la ficha COMPLETA de UN paciente. SÓLO ADMIN — hoy, sólo Cecilia.
//
// 🔴 POR QUÉ EXISTE, Y ES LA TRAMPA QUE DESTRABA TODA LA FASE ⑧. No es "un
// endpoint de lectura más": sin él, el panel BORRA la fecha de nacimiento en
// silencio la primera vez que alguien guarda una ficha.
//
// El recorrido del bug, que es lo que hay que entender antes de tocar esto:
//   ① `corregir-paciente` recibe la ficha ENTERA y lee un campo ausente como
//      "borrá lo que había". Está así A PROPÓSITO: es lo que permite vaciar un
//      correo, y es el caso 15 de `probar-pacientes.sh`.
//   ② El formulario del panel se llena con lo que devolvió el BUSCADOR.
//   ③ `buscar_pacientes` devuelve cinco columnas —id, nombre, apellido, email,
//      telefono— y la fecha NO está entre ellas *(verificado contra `pg_proc`)*.
//   ④ Entonces el formulario nunca tuvo la fecha, el guardado la manda ausente,
//      y el portero la borra obedeciendo una regla correcta.
//
// ⚠ EL MODO DE FALLA ES EL PEOR QUE HAY: contesta 200, el panel dice "ficha
// corregida", y el dato desapareció. Nadie se entera hasta que alguien abre la
// ficha meses después.
//
// 🔴 POR QUÉ NO SE RESUELVE SUMÁNDOLE COLUMNAS AL BUSCADOR, que era la otra
// salida y es la que parece más corta *(elegido por Juan)*: el buscador
// contesta en CADA TECLA y devuelve TODAS las coincidencias. Sumarle el DNI y
// la fecha haría viajar datos identificatorios de veinte personas porque
// alguien tipeó dos letras. El criterio ya está escrito en el encabezado de
// `mis-pacientes`: "un dato que no sale no se puede filtrar por accidente
// mañana". Acá se pide UNA ficha, por `id`, a propósito.
//
// 🔒 SÓLO ADMIN, con la misma forma que los tres del tramo A
// *(`buscar-pacientes`, `paciente-del-panel`, `corregir-paciente`)*. Esta
// puerta devuelve la ficha completa de una persona: correo, teléfono, DNI y
// fecha de nacimiento. Es el conjunto de datos más identificatorio que el
// sistema guarda de alguien que no es personal.
//
// ⚠ Y OJO CON UNA ASIMETRÍA QUE EL TRAMO A CREÓ, dicha acá para que no se
// resuelva mal el día que aparezca: la solapa «Pacientes» es de admin, pero
// CARGAR UN TURNO no lo es. Este endpoint es de la solapa, así que va admin
// only. El día que algo del flujo de carga de turno necesite leer una ficha,
// la respuesta NO es aflojarle el permiso a éste: es otro endpoint con menos
// columnas, exactamente como se hizo con `buscar-pacientes-para-turno`.
//
// 🔑 LA EDAD SE CALCULA ACÁ Y VIAJA EN LA RESPUESTA, no se manda sólo la fecha
// para que la cuente el navegador. El porqué completo vive en `_shared/edad.ts`
// —donde está el código— y se resume en una línea: calculada en la pantalla se
// copiaría el día que la edad aparezca en otro lado, y una edad desincronizada
// contesta un número que existe y es el equivocado.
//
// ⚠ NO LLEVA BLOQUE EN `config.toml`: la plataforma exige JWT por defecto y acá
// se lo deja prendido. Un pedido sin token muere antes de llegar.
//
// ✅ NO NECESITA NINGUNA MIGRACIÓN, y está verificado contra el código y no
// contra una lista: `corregir-paciente` ya hace un `select` de estas MISMAS
// diez columnas (sus líneas 195 y 412) y corre en producción desde el 2-ene.
// El permiso de lectura ya está probado.

import { withSupabase } from 'npm:@supabase/server@^1'

import type { Database } from '../_shared/tipos-de-la-base.ts'

import { quienPide } from '../_shared/quien-pide.ts'

import { edadEnAnios } from '../_shared/edad.ts'


// ⚠ LAS MISMAS DIEZ COLUMNAS QUE LOS DOS `select` DE `corregir-paciente`, y la
// coincidencia NO es casual: este endpoint llena el formulario que ESE endpoint
// recibe de vuelta. Una columna de menos acá es una columna que el formulario
// manda ausente, y "ausente" ahí significa "borrá lo que había".
//
// 🔑 Por eso la lista se escribe una sola vez y con nombre: si mañana la ficha
// gana un campo, lo que hay que mirar es que las tres listas sigan empatando.
const COLUMNAS_DE_LA_FICHA =
  'id, nombre, apellido, email, telefono, dni, fecha_nacimiento, activo, actualizado_en, actualizado_por'


// Los dos rechazos de la cerradura contestan lo MISMO a propósito: el que
// prueba no se entera de si no es del plantel, o de si lo es y no es admin.
// Separarlos le diría cuál de las dos cosas le falta. Es la misma forma que ya
// usan `plantel-del-panel` y los tres del tramo A.
function sinAcceso(): Response {

  return Response.json(
    { error: 'Sin acceso al panel' },
    { status: 403 },
  )
}


function falloDeBase(): Response {

  return Response.json(
    { error: 'No se pudo leer la ficha' },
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

      // ── 1. La cerradura, antes de mirar el pedido ─────────────────────────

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
      // ella, cualquier profesional con sesión válida lee la ficha completa de
      // cualquier paciente de la tabla, con sólo probar números en el `id`. El
      // `esAdmin` sale de la cerradura, nunca del pedido.
      if ( !quien.esAdmin ) {
        return sinAcceso()
      }

      // ── 2. El id ──────────────────────────────────────────────────────────

      const url = new URL( req.url )

      const crudo = url.searchParams.get( 'id' )

      // 🔑 LA PRESENCIA SE CHEQUEA ANTES DE CONVERTIR, por lo mismo que cazó el
      // caso 24 de la batería del panel: `Number( null )` da CERO, no NaN. Sin
      // este `if`, un pedido sin `id` se convertiría en "la ficha 0" y saldría
      // por el 404, que manda a buscar el problema en el lugar equivocado.
      if ( crudo === null || crudo === '' ) {
        return pedidoInvalido( 'Falta el id del paciente' )
      }

      const pacienteId = Number( crudo )

      if ( !Number.isInteger( pacienteId ) || pacienteId < 1 ) {
        return pedidoInvalido( 'El id del paciente no es un número entero válido' )
      }

      // ── 3. La ficha ───────────────────────────────────────────────────────

      const ficha = await ctx.supabaseAdmin
        .from( 'pacientes' )
        .select( COLUMNAS_DE_LA_FICHA )
        .eq( 'id', pacienteId )
        .maybeSingle()

      if ( ficha.error ) {
        console.error( 'No se pudo leer la ficha:', ficha.error )
        return falloDeBase()
      }

      // 404 y no 400, igual que en `corregir-paciente`: el pedido está bien
      // formado, lo que no existe es esa ficha. Quien lo lea tiene que buscar
      // el problema en el id, no en la forma del pedido.
      if ( !ficha.data ) {
        return Response.json(
          { error: 'No existe ninguna ficha con ese id' },
          { status: 404 },
        )
      }

      // ── 4. La edad ────────────────────────────────────────────────────────
      //
      // 🔑 EL RELOJ SE MIRA UNA SOLA VEZ Y ACÁ, que es la regla que
      // `edadEnAnios` impone al pedir el instante por parámetro. Una ficha, un
      // `new Date()`: si mañana esto devolviera varias fichas, todas tienen que
      // contar su edad contra el MISMO "hoy".
      const ahora = new Date()

      // 🔴 UNA FICHA APAGADA TAMBIÉN SE DEVUELVE, a propósito y por el mismo
      // motivo que `corregir-paciente` deja corregirla: para arreglarle un dato
      // mal tipeado a alguien que ya no viene hay que poder abrir su ficha.
      // Filtrarla acá obligaría a prenderla para mirarla. El `activo` viaja en
      // la respuesta, así que la pantalla puede mostrar que está apagada.
      return Response.json( {
        paciente: {
          ...ficha.data,
          edad: edadEnAnios( ficha.data.fecha_nacimiento, ahora ),
        },
      } )
    },
  ),

}
