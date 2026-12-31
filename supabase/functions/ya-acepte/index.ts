// Portero de CB Odontología -- endpoint GET /ya-acepte
//
// LA PUERTA QUE EL NAVEGADOR GOLPEA ANTES DE DIBUJAR NADA: contesta si la
// cuenta que entró ya aceptó la versión vigente del aviso de privacidad.
//
// 🔴 POR QUÉ ES UN ENDPOINT PROPIO Y NO UNA CASILLA COLGADA DE `mis-pacientes`,
// que es lo que ahorraría un viaje de red. Porque si la respuesta trajera la
// lista de pacientes Y «no aceptaste» en el mismo paquete, LOS DATOS
// PERSONALES YA HABRÍAN VIAJADO a un navegador que todavía no aceptó. El muro
// tiene que contestar ANTES del pedido de datos, no junto con él.
//
// 🔑 ES EL HERMANO EXACTO DE `quien-soy`, y por los mismos dos motivos: el
// navegador lo llama al abrir para saber qué dibujar -- sin esto tendría que
// enterarse por el síntoma, pidiendo la agenda y deduciéndolo del error -- y es
// el sujeto de prueba del muro, porque `yaAcepto( … )` es una función
// compartida y una función no se puede golpear con `curl`.
//
// 🔒 NO DICE NADA MÁS QUE SÍ O NO. Ni el correo, ni la versión que aceptó, ni
// cuándo. El que pregunta ya sabe quién es; lo único que no sabe es si tiene
// que mostrar la ventana.
//
// ⚠ NO LLEVA BLOQUE EN `config.toml`, y la ausencia es la decisión -- igual que
// en `quien-soy` y en `mis-pacientes`: la plataforma exige un JWT válido por
// defecto, así que un pedido sin token muere ANTES de llegar acá y la respuesta
// es 401.

import { withSupabase } from 'npm:@supabase/server@^1'

import type { Database } from '../_shared/tipos-de-la-base.ts'

import { yaAcepto } from '../_shared/consentimiento.ts'


// Un fallo de la base se contesta SIN el detalle: el texto de Postgres nombra
// tablas, columnas y roles.
function falloDeBase(): Response {

  return Response.json(
    { error: 'No se pudo verificar el consentimiento' },
    { status: 500 },
  )
}


export default {

  fetch: withSupabase< Database >(
    { auth: 'user' },
    async ( req, ctx ) => {

      if ( req.method !== 'GET' ) {
        return Response.json(
          { error: 'Este endpoint sólo acepta GET' },
          { status: 405 },
        )
      }

      // 🔴 EL ERROR DE BASE NO SE PUEDE CONTESTAR COMO `aceptado: false`, y es
      // el mismo cuidado que en `quien-soy`: un 500 manda al navegador a
      // reintentar, mientras que un `false` le haría abrir la ventana a alguien
      // que YA ACEPTÓ. Pedirle dos veces lo mismo a un paciente es el modo de
      // falla que no se detecta, porque nada se rompe.
      let aceptado

      try {
        aceptado = await yaAcepto( ctx )
      }
      catch {
        return falloDeBase()
      }

      return Response.json( { aceptado } )
    },
  ),

}
