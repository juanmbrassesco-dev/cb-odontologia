// SONDA DEL MODO `NINGUNO` — prueba que los avisos NO salen, sin mandar ninguno.
//
//     deno run --allow-env pruebas/probar-modo-ninguno.ts
//
// 🔴 POR QUÉ ESTA SONDA Y NO UNA BATERÍA CONTRA PRODUCCIÓN, y es el punto
// entero: lo que hay que demostrar es que NO SALE UN CORREO. Una batería que
// mide eso mandando correos para ver si salen se gasta justo el cupo que el
// modo existe para cuidar. Y mirarlo en el panel de Resend tampoco sirve: el
// contador del día ya tiene adentro todo lo demás.
//
// 🔑 CÓMO SE MIDE ENTONCES: se le pone una MINA al `fetch`. Si alguien llama a
// Resend, explota y la sonda se entera. El modo no se cree: se comprueba que la
// puerta no se abrió.
//
// 🔴 Y LA MITAD QUE HACE QUE ESTO VALGA — la mina tiene que poder explotar.
// Por eso la sonda corre los DOS modos: con `NINGUNO` puesto NO debe explotar, y
// con una casilla de prueba cualquiera SÍ debe explotar. Si nunca explotara, la
// sonda estaría midiendo «el código no anda» y lo leeríamos como «no manda
// correos». *Un instrumento que sólo sabe dar verde no es un instrumento.*

import {
  AVISOS_SIN_SALIR,
  enviarAvisoDeCorreccion,
} from '../supabase/functions/_shared/avisos.ts'

let bien = 0
let mal = 0


// La mina. Cuenta las veces que alguien intentó salir a la red.
let intentosDeSalida = 0

globalThis.fetch = ( ( entrada: string | URL | Request ) => {

  intentosDeSalida = intentosDeSalida + 1

  throw new Error( `MINA: alguien llamó a ${ String( entrada ) }` )

} ) as typeof fetch


// Lo mínimo que `armarAvisoDeCorreccion` necesita para armar un mensaje. Sin
// `CORREO_DEL_CONSULTORIO` devuelve lista vacía y nunca llega a la puerta: la
// sonda daría verde sin haber probado nada.
Deno.env.set( 'CORREO_DEL_CONSULTORIO', 'consultorio@ejemplo.invalid' )
Deno.env.set( 'CORREO_REMITENTE', 'avisos@ejemplo.invalid' )
Deno.env.set( 'RESEND_API_KEY', 'no-es-una-clave-de-verdad' )

const correccionDeMentira = {
  nombre: 'Prueba',
  apellido: 'Zzzmodo',
  cambios: [ { etiqueta: 'Teléfono', valor: '3420000000' } ],
  porQuien: 'Sonda Local',
}


// ══════════════════════════════════════════════════════════════════════
//  ① CON EL MODO PUESTO: la mina NO tiene que explotar
// ══════════════════════════════════════════════════════════════════════

Deno.env.set( 'CORREO_DE_PRUEBA', AVISOS_SIN_SALIR )

intentosDeSalida = 0

const salioConElModo = await enviarAvisoDeCorreccion( correccionDeMentira )

if ( intentosDeSalida === 0 ) {
  console.log( `✅ con \`${ AVISOS_SIN_SALIR }\` puesto, NADIE llamó a Resend` )
  bien = bien + 1
}
else {
  console.log( `❌ con \`${ AVISOS_SIN_SALIR }\` puesto, se llamó a Resend ${ intentosDeSalida } vez/veces` )
  mal = mal + 1
}

// ⚠ ESTE CASO MIDE LA MENTIRA, no la verdad, y por eso el mensaje lo dice: el
// endpoint tiene que recibir `true` para comportarse igual que en producción.
// Es el costo del modo, escrito donde se lo puede ver.
if ( salioConElModo === true ) {
  console.log( '✅ y devolvió `true` — que es MENTIRA a propósito: el endpoint' )
  console.log( '   se tiene que comportar igual que en producción' )
  bien = bien + 1
}
else {
  console.log( `❌ devolvió ${ salioConElModo }: el endpoint se comportaría distinto` )
  mal = mal + 1
}


// ══════════════════════════════════════════════════════════════════════
//  ② 🔴 SIN EL MODO: la mina TIENE que explotar
// ══════════════════════════════════════════════════════════════════════
//
// Sin esto, el verde de arriba no dice nada: una función rota que no manda
// nunca da exactamente el mismo resultado.

Deno.env.set( 'CORREO_DE_PRUEBA', 'casilla-de-prueba@ejemplo.invalid' )

intentosDeSalida = 0

const salioSinElModo = await enviarAvisoDeCorreccion( correccionDeMentira )

if ( intentosDeSalida === 1 ) {
  console.log( '✅ sin el modo, SÍ se llamó a Resend — la mina funciona, y por' )
  console.log( '   lo tanto el caso de arriba midió algo' )
  bien = bien + 1
}
else {
  console.log( `❌ sin el modo se llamó ${ intentosDeSalida } vez/veces: la mina no` )
  console.log( '   está midiendo lo que dice, así que NINGÚN caso de esta sonda vale' )
  mal = mal + 1
}

// La mina hace que la llamada falle, y `mandarElLote` no deja escapar nada:
// tiene su propio `catch`. Que devuelva `false` es la prueba de que el aviso se
// dio por no salido, que es lo correcto cuando la red se cae.
if ( salioSinElModo === false ) {
  console.log( '✅ y devolvió `false`, que es lo que corresponde cuando no sale' )
  bien = bien + 1
}
else {
  console.log( `❌ devolvió ${ salioSinElModo } con la red caída` )
  mal = mal + 1
}


console.log( `\n${ bien } en verde · ${ mal } en rojo` )

if ( mal > 0 ) {
  Deno.exit( 1 )
}
