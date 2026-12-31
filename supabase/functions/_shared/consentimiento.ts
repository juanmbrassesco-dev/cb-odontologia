// EL MURO DE CONSENTIMIENTO (consent gate) -- la cerradura legal, una sola vez
// y en un solo lugar.
//
// Qué es: dado un pedido ya autenticado, contesta si la cuenta que lo manda
// aceptó LA VERSIÓN VIGENTE del aviso de privacidad.
//
// 🔴 POR QUÉ EXISTE, y es la ley antes que el código: los datos de este sistema
// salen del país -- Supabase guarda en San Pablo y Resend en Estados Unidos --,
// y ni Brasil ni Estados Unidos están en la lista argentina de países con
// protección adecuada (Resolución AAIP 34/2019, art. 1). El art. 12 inc. 2 de
// la Ley 25.326 permite esa salida SÓLO con consentimiento expreso del titular.
//
// 🔴 POR QUÉ NO ALCANZA CON LA VENTANA DEL NAVEGADOR, que es la pregunta que
// hay que contestar antes de que a alguien le parezca que esto sobra: un tilde
// en una pantalla no frena a nadie que le hable al endpoint con su token. La
// validación del lado del cliente no es un control (client-side validation is
// not a control): es una comodidad para el que usa bien el sitio. La ventana
// hace que este 403 no ocurra nunca en la práctica; este archivo hace que
// ocurra cuando tiene que ocurrir.
//
// 🔴 POR QUÉ VIVE EN `_shared/` Y NO ADENTRO DE UN ENDPOINT, igual que
// `quien-pide.ts`: la necesita más de una puerta y tiene que valer en todas.
// Una cerradura que está en algunas puertas no es una cerradura.

import type { SupabaseContext } from 'npm:@supabase/server@^1'

import type { Database } from './tipos-de-la-base.ts'


// ─── CONTRA QUÉ TEXTO SE ESTÁ ACEPTANDO ──────────────────────────────────────
//
// 🔴 ESTE ES EL ÚNICO LUGAR DONDE VIVE LA VERSIÓN. El navegador no la manda y
// el endpoint no la recibe: un cliente que eligiera su propia versión podría
// dejar asentado que aceptó un texto que nunca vio.
//
// EL VALOR TIENE DOS MITADES Y CADA UNA SIRVE PARA ALGO DISTINTO:
//
//   · la FECHA, para que una fila de la tabla se pueda leer -- "esta persona
//     aceptó el texto del 31 de diciembre";
//   · el HASH, que son los primeros ocho caracteres del SHA-256 del texto de
//     `privacidad.html`, para que la coincidencia se pueda VERIFICAR. Una fecha
//     sola se puede olvidar de mover; un hash no miente.
//
// 🔑 Y DE ACÁ SALE LA REGLA DE RE-ACEPTACIÓN, que la dictó Juan y es mecánica a
// propósito: abajo se pregunta "¿aceptó ESTA versión?", no "¿aceptó alguna
// vez?". Si el texto cambia, la próxima vez que esa persona entre le sale la
// ventana como si fuera la primera. Nadie tiene que juzgar si el cambio
// "ameritaba" volver a pedirlo, y ese juicio era justo el agujero.
//
// ⚠️ QUIÉN SE ASEGURA DE QUE ESTE VALOR ESTÉ AL DÍA: no una persona.
// `tools/verificar-version-de-terminos.py` recalcula el hash del texto y falla
// ruidoso si no coincide con esta línea. Sin ese chequeo la regla dependería de
// que alguien se acuerde, y lo que se olvida es exactamente el caso que la
// regla vino a cubrir -- el texto cambió y nadie volvió a aceptar.
export const VERSION_DE_LOS_TERMINOS = '2026-12-31-f6c67db5'


/**
 * ¿La cuenta que manda este pedido aceptó la versión vigente del aviso?
 *
 * 🔑 EL CORREO SALE DEL TOKEN Y NUNCA DEL PEDIDO, igual que en
 * `quien-pide.ts`: el portero no le pregunta al cliente quién es, se lo
 * pregunta al papel que el sistema de cuentas firmó.
 *
 * ⚠️ LEVANTA el error de base en vez de devolver `false`, y la diferencia
 * importa: "la consulta falló" no es "no aceptó". Confundirlos manda al que
 * busca el problema a mirar los permisos cuando lo que se cayó es la red.
 */
export async function yaAcepto(
  ctx: SupabaseContext< Database >,
): Promise< boolean > {

  const correo = ctx.userClaims?.email

  // Un token válido sin correo no debería existir con las cuentas de hoy, pero
  // el tipo dice que la casilla puede venir vacía. Sin correo no hay a quién
  // buscar, y acá se falla CERRADO: sin constancia, no pasa.
  if ( !correo ) {
    return false
  }

  // 🔴 LOS DOS FILTROS SON LA REGLA. Buscar sólo por `email` contestaría
  // "aceptó alguna vez", que es la pregunta equivocada: alguien que aceptó el
  // texto viejo pasaría sin ver el nuevo.
  const fila = await ctx.supabaseAdmin
    .from( 'consentimientos' )
    .select( 'id' )
    .eq( 'email', correo )
    .eq( 'version', VERSION_DE_LOS_TERMINOS )
    .maybeSingle()

  if ( fila.error ) {
    throw fila.error
  }

  // Sin fila, esta cuenta no aceptó esta versión. No es un error: es la
  // respuesta, y el endpoint la convierte en 403.
  return fila.data !== null
}


/**
 * Deja la constancia de que esta cuenta aceptó la versión vigente.
 *
 * 🔑 VIVE ACÁ Y NO ADENTRO DEL ENDPOINT para que haya UNA sola puerta a esta
 * tabla. La versión y el correo se arman en el mismo archivo que los lee: el
 * día que la forma cambie, cambia en un lugar y no en dos que se pueden
 * desincronizar.
 *
 * Devuelve `false` sólo si no hay correo en el token -- lo demás levanta.
 */
export async function registrarQueAcepto(
  ctx: SupabaseContext< Database >,
): Promise< boolean > {

  const correo = ctx.userClaims?.email

  if ( !correo ) {
    return false
  }

  const alta = await ctx.supabaseAdmin
    .from( 'consentimientos' )
    .insert( {
      email: correo,
      version: VERSION_DE_LOS_TERMINOS,
    } )

  // 🔑 ACEPTAR DOS VECES ES ACEPTAR, Y ACÁ SE DECIDE QUE NO SEA UN ERROR.
  //
  // `23505` es el código de Postgres para "chocaste contra un `unique`", y en
  // esta tabla ese choque significa que la fila YA ESTABA: la persona tocó
  // «Aceptar» dos veces, o se le fue la conexión justo después del primer
  // intento y el navegador reintentó. El estado que el pedido quería dejar es
  // el que hay.
  //
  // ⚠ SE MIRA EL CÓDIGO Y NO EL TEXTO DEL ERROR. El mensaje de Postgres está
  // escrito para una persona y cambia entre versiones; el código es contrato.
  // Comparar textos es el chequeo que se rompe solo el día de una
  // actualización.
  if ( alta.error && alta.error.code !== '23505' ) {
    throw alta.error
  }

  return true
}
