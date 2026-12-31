// Portero de CB Odontología -- endpoint POST /aceptar-terminos
//
// DEJA LA CONSTANCIA de que la cuenta que entró aceptó el aviso de privacidad.
// Es el único endpoint del sistema que existe por un motivo legal antes que
// funcional: sin esta fila no hay con qué probar el consentimiento que el art.
// 12 inc. 2 de la Ley 25.326 exige para que los datos salgan del país.
//
// 🔴 NO RECIBE CUERPO, Y ES LA DECISIÓN MÁS IMPORTANTE DEL ARCHIVO. Los dos
// datos que se guardan los pone el servidor:
//
//   · el CORREO sale del token, nunca del pedido -- el portero no le pregunta
//     al cliente quién es, se lo pregunta al papel que el sistema de cuentas
//     firmó;
//   · la VERSIÓN sale de una constante de `_shared/consentimiento.ts`.
//
// Si la versión viajara en el cuerpo, un cliente podría dejar asentado que
// aceptó un texto que nunca vio -- y esa fila es justamente la que después se
// muestra como prueba. El art. 157 bis inc. 3 del Código Penal castiga
// "insertare o hiciere insertar datos en un archivo de datos personales": el
// endpoint que deja elegir qué se asienta es el que lo habilita.
//
// ⚠ Y POR ESO TAMPOCO HAY NADA QUE VALIDAR acá adentro. No es que la
// validación «se dé por hecha»: es que no hay entrada que validar.
//
// ⚠ NO LLEVA BLOQUE EN `config.toml`, igual que `ya-acepte`: la plataforma
// contesta el 401 sola.

import { withSupabase } from 'npm:@supabase/server@^1'

import type { Database } from '../_shared/tipos-de-la-base.ts'

import { registrarQueAcepto } from '../_shared/consentimiento.ts'


function falloDeBase(): Response {

  return Response.json(
    { error: 'No se pudo registrar la aceptación' },
    { status: 500 },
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

      let quedoAsentado

      try {
        quedoAsentado = await registrarQueAcepto( ctx )
      }
      catch {
        return falloDeBase()
      }

      // Un token válido sin correo adentro. No debería existir con las cuentas
      // de hoy; si existiera, no hay a nombre de quién asentar nada.
      if ( !quedoAsentado ) {
        return Response.json(
          { error: 'Sesión no válida' },
          { status: 403 },
        )
      }

      // 🔑 NO SE DEVUELVE LA FILA NI LA VERSIÓN. El navegador no tiene que
      // saber contra qué texto quedó asentado: si lo supiera, alguien
      // terminaría usando ese valor para decidir algo, y ahí la versión
      // volvería a viajar por la red.
      return new Response( null, { status: 204 } )
    },
  ),

}
