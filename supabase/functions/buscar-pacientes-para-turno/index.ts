// Portero de CB Odontología — endpoint GET /buscar-pacientes-para-turno?q=texto
//
// El buscador que va ANTES de cargar un turno a mano. Contesta una sola
// pregunta: ¿qué fichas de paciente coinciden con lo que se está tipeando?
//
// 🔒 QUIÉN PUEDE: CUALQUIER PROFESIONAL ACTIVO, y eso es justamente lo que
// este endpoint existe para permitir.
//
// 🔴 POR QUÉ EXISTE, Y ES UNA DECISIÓN DE PERMISOS TOMADA POR JUAN EL
// 2-ene-2027. Ese día las tres puertas de la solapa «Pacientes» se cerraron a
// admin. Pero el buscador no se usaba sólo ahí: la pantalla de CARGAR UN TURNO
// arranca eligiendo al paciente de esa misma lista, y cargar un turno lo hace
// cualquier profesional del plantel. Cerrar `buscar-pacientes` y no hacer nada
// más dejaba a un profesional no-admin sin poder cargar NINGÚN turno — no sólo
// el de alguien que no encuentra: el paciente se elige de una lista, y la otra
// salida, el alta en el acto, se cerró el mismo día.
//
// Las tres opciones estaban escritas con su costo y Juan eligió ésta: el que
// carga un turno puede ENCONTRAR al paciente, y no puede LEERLE nada.
//
// 🔒 QUÉ DEVUELVE, Y POR QUÉ ES LA MITAD DE LO QUE DEVUELVE EL OTRO: `id`,
// `nombre` y `apellido`. Nada más. `buscar-pacientes` suma el correo y el
// teléfono porque los mira Cecilia en la solapa de fichas, para saber si esa
// persona va a recibir el aviso. Para ELEGIR a quién cargarle un turno no hace
// falta ninguno de los dos.
//
// 🔴 Y EL RECORTE NO SE HACE ACÁ, SE HACE EN LA BASE. La función
// `buscar_pacientes_para_turno` devuelve tres columnas; este archivo no podría
// devolver el correo aunque alguien lo escribiera, porque no lo recibe.
// Filtrarlo acá andaría igual hoy y dejaría la cerradura en una línea que no
// falla si se borra: el endpoint seguiría contestando 200, con dos columnas de
// más. Es el mismo criterio que ya está escrito en `mis-pacientes`: «un dato
// que no sale no se puede filtrar por accidente mañana».
//
// ⚠ QUÉ NO RESUELVE, dicho acá para que no se busque dos veces: un profesional
// no-admin puede encontrar al paciente y cargarle el turno, pero si el paciente
// NO ESTÁ en la base no puede crearlo — el alta en el acto
// (`paciente-del-panel`) es de admin. La pantalla no le ofrece el alta y le
// dice que se la pida a Cecilia. Es el costo aceptado de esta opción.
//
// ⚠ NO LLEVA BLOQUE EN `config.toml`: la plataforma exige JWT por defecto y acá
// se lo deja prendido. Un pedido sin token muere antes de llegar.

import { withSupabase } from 'npm:@supabase/server@^1'

import type { Database } from '../_shared/tipos-de-la-base.ts'

import { quienPide } from '../_shared/quien-pide.ts'

// El saneado es el MISMO que el de la otra puerta, y viene de un solo lado a
// propósito: es una defensa, y una defensa copiada se desincroniza.
import {
  MINIMO_DE_LETRAS,
  limpiarTermino,
} from '../_shared/busqueda-de-pacientes.ts'


// Los dos rechazos de la cerradura contestan lo MISMO a propósito: el que
// prueba no se entera de si no es del plantel, o de si lo es y está de baja.
function sinAcceso(): Response {

  return Response.json(
    { error: 'Sin acceso al panel' },
    { status: 403 },
  )
}


function falloDeBase(): Response {

  return Response.json(
    { error: 'No se pudo buscar' },
    { status: 500 },
  )
}


export default {

  fetch: withSupabase< Database >(
    { auth: 'user' },
    async ( req, ctx ) => {

      // ── 1. La cerradura, antes de mirar el pedido ─────────────────────────

      // 🔒 ACÁ NO VA NINGÚN `esAdmin`, y es el punto del endpoint. `quienPide`
      // ya exige ser del plantel y estar activo; ese es todo el nivel que esta
      // puerta pide, porque todo el plantel carga turnos.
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

      // ── 2. El término ─────────────────────────────────────────────────────

      const url = new URL( req.url )

      const termino = limpiarTermino( url.searchParams.get( 'q' ) ?? '' )

      // Devolver 400 acá sería castigar a quien todavía está tipeando: la
      // pantalla llama a este endpoint en cada tecla. Una lista vacía es la
      // respuesta correcta a «todavía no escribiste suficiente».
      if ( termino.length < MINIMO_DE_LETRAS ) {
        return Response.json( { pacientes: [] } )
      }

      // ── 3. La consulta ────────────────────────────────────────────────────

      // La búsqueda la hace la base y no un filtro armado acá. El porqué está
      // escrito entero en `20261009160141_crear_busqueda_de_pacientes` —
      // `nombre || ' ' || apellido` no se puede expresar en un filtro de
      // PostgREST— y no se repite.
      const pacientes = await ctx.supabaseAdmin
        .rpc( 'buscar_pacientes_para_turno', { termino: termino } )

      if ( pacientes.error ) {
        return falloDeBase()
      }

      // Ninguna coincidencia NO es un error. Para un admin, es el caso que abre
      // el alta en el acto; para el resto, el aviso de que hay que pedirla.
      return Response.json( { pacientes: pacientes.data } )
    },
  ),

}
