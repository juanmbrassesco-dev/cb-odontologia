// Portero de CB Odontología — endpoint GET /buscar-pacientes?q=texto
//
// El buscador de la SOLAPA «PACIENTES». Contesta una sola pregunta: ¿qué fichas
// de paciente coinciden con lo que Cecilia está tipeando?
//
// ⚠ HASTA EL 2-ene-2027 ERA TAMBIÉN EL DE LA CARGA DE UN TURNO, y acá decía
// eso. Dejó de serlo el día que esta puerta se cerró a admin: la carga de un
// turno la hace todo el plantel y pasó a `buscar-pacientes-para-turno`, que
// devuelve tres columnas y ningún dato de contacto.
//
// 🔴 POR QUÉ EXISTE, y no es comodidad. El paciente se elige de una LISTA,
// nunca se tipea su correo. Tipearlo reintroduce el agujero que el disparador
// de minúsculas tapó y agrega uno peor: una letra de más crea una ficha
// DUPLICADA, y el paciente deja de ver sus turnos porque están colgados de la
// otra. Elegir de una lista no tiene ese modo de falla.
//
// ⚠ NO ES `mis-pacientes`, aunque suene parecido. Aquél contesta «¿a qué
// pacientes puede pedirle turno el que está conectado?» y filtra por el correo
// del token: es del PACIENTE. Éste es del CONSULTORIO y busca en toda la
// tabla, por eso lleva la cerradura del panel.
//
// 🔒 QUIÉN PUEDE: SÓLO ADMIN — hoy, sólo Cecilia. *(Cerrado el 2-ene-2027 por
// decisión de Juan. Antes lo podía llamar cualquier profesional activo.)*
//
// 🔴 EL ARGUMENTO VIEJO SE DEJA ESCRITO, PORQUE NO ERA MALO: decía que «un
// profesional carga turnos propios, y para eso necesita encontrar al paciente;
// la diferencia admin / no admin aparece en de QUIÉN es el turno, no en a
// quién se puede buscar». Lo que lo tumba es QUÉ devuelve esta puerta: no un
// nombre para elegir de una lista, sino el CORREO y el TELÉFONO de cualquier
// persona de la tabla, con dos letras tipeadas. Eso es la agenda de contactos
// del consultorio entero, no una ayuda para cargar un turno.
//
// ⚠ LO QUE ESTE CIERRE ROMPE, dicho antes de que pase: un profesional no-admin
// ya no va a poder cargar el turno de un paciente que no encuentra. Hoy NO se
// nota —el único profesional real es Cecilia, y es admin— y se separa el día
// que entre el segundo. La salida de ese día no es aflojar este permiso: es
// una puerta de búsqueda mínima, que devuelva nombre, apellido e id y nada
// más.
//
// 🔒 QUÉ DEVUELVE, y por qué más que `mis-pacientes`: ahí van tres columnas
// porque las mira un paciente; acá las mira el consultorio y necesita el
// CORREO —para saber si esa ficha va a recibir el aviso, o si no tiene— y el
// TELÉFONO, que es con lo que lo llama si no lo tiene. Siguen quedando afuera
// el DNI y la fecha de nacimiento: no hacen falta para elegir una ficha.
//
// ⚠ NO LLEVA BLOQUE EN `config.toml`: la plataforma exige JWT por defecto y
// acá se lo deja prendido. Un pedido sin token muere antes de llegar.

import { withSupabase } from 'npm:@supabase/server@^1'

import type { Database } from '../_shared/tipos-de-la-base.ts'

import { quienPide } from '../_shared/quien-pide.ts'

// 🔑 EL SANEADO DEL TÉRMINO Y EL MÍNIMO DE LETRAS VIVÍAN ACÁ ADENTRO hasta el
// 2-ene-2027. Se mudaron a `_shared/` el día que apareció la segunda puerta que
// busca pacientes: el saneado es una DEFENSA, y una defensa copiada se
// desincroniza. El porqué completo —la inyección de filtro, y por qué se saca
// en vez de escaparse— se fue con el código, que es donde tiene que estar.
import {
  MINIMO_DE_LETRAS,
  limpiarTermino,
} from '../_shared/busqueda-de-pacientes.ts'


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
    { error: 'No se pudo buscar' },
    { status: 500 },
  )
}


// 🔴 ESTO NO ES COSMÉTICA: ES LO QUE EVITA UNA INYECCIÓN DE FILTRO.
//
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
      // ella, cualquier profesional con sesión válida lee el correo y el
      // teléfono de cualquier paciente de la tabla. El `esAdmin` sale de la
      // cerradura, nunca del pedido.
      if ( !quien.esAdmin ) {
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

      // 🔴 LA BÚSQUEDA LA HACE LA BASE, no un filtro armado acá, y el motivo se
      // midió: el filtro comparaba el término contra CADA COLUMNA POR
      // SEPARADO, así que «rafa b» no coincidía con nadie —nadie tiene ese
      // texto adentro de su nombre ni adentro de su apellido— aunque «rafa»
      // devolviera a esa misma persona.
      //
      // El síntoma era peor que un cero: la pantalla abre el alta de ficha
      // cuando no hay coincidencias, así que al escribir el apellido los
      // resultados buenos desaparecían y aparecía el formulario para crear un
      // paciente que ya existía. Exactamente el agujero que este buscador
      // existe para tapar. Lo levantó Juan probándolo.
      //
      // `nombre || ' ' || apellido` no se puede expresar en un filtro de
      // PostgREST —comparan columnas contra valores, no saben concatenar—, y
      // en una función de la base es una línea. Detalle en la migración
      // 20261009160141.
      const pacientes = await ctx.supabaseAdmin
        .rpc( 'buscar_pacientes', { termino: termino } )

      if ( pacientes.error ) {
        return falloDeBase()
      }

      // Ninguna coincidencia NO es un error: es el caso que abre el alta en el
      // acto. La pantalla lo convierte en «no está, ¿lo creo?».
      return Response.json( { pacientes: pacientes.data } )
    },
  ),

}
