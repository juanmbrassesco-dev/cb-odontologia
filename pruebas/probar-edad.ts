// SONDA LOCAL DE LA FECHA DE NACIMIENTO — corre sin tocar la base ni
// internet. Mide las DOS funciones de `_shared/edad.ts`: la edad y el rango.
//
//     deno run pruebas/probar-edad.ts
//
// 🔴 POR QUÉ EXISTE ADEMÁS DE `probar-fecha-de-nacimiento.sh`, y no es una
// copia: esa batería mide contra PRODUCCIÓN, con el reloj del día en que se
// corre. Hay un modo de falla que NO puede ver por eso mismo — **la ventana
// entre las 21:00 y la medianoche de Santa Fe**, que es cuando en UTC ya es el
// día siguiente. Una edad calculada en UTC devuelve un año de menos durante
// esas tres horas y está bien el resto del día: la batería corrida a las 11 de
// la mañana da verde con el bug adentro.
//
// 🔑 Acá el instante ENTRA POR PARÁMETRO, así que se puede pararse en las 22:30
// de Santa Fe a voluntad. Es justo lo que `edadEnAnios` permite al no mirar el
// reloj por su cuenta: la regla de diseño y la posibilidad de probarla son la
// misma cosa.
//
// ✅ REFUTADA, no sólo confirmada (2-ene-2027). Se rompió el código a propósito
// dos veces para ver si esta sonda lo cazaba:
//   ① cambiando `fechaEnSantaFe( ahora )` por UTC  → rompió 1 caso
//   ② cambiando `diaHoy < diaNac` por `<=`         → rompió 2 casos
// **Un verde que no se sabe romper no dice nada.** Si algún día se toca
// `edadEnAnios`, el chequeo no es correr esto: es volver a romperlo y ver que
// esta sonda se entere.

import {
  edadEnAnios,
  motivoDeFechaDeNacimientoInvalida,
} from '../supabase/functions/_shared/edad.ts'

let bien = 0
let mal = 0


function caso( titulo: string, esperado: number | null, obtenido: number | null ) {

  if ( obtenido === esperado ) {
    console.log( `✅ ${ titulo } → ${ obtenido }` )
    bien = bien + 1
  }
  else {
    console.log( `❌ ${ titulo } → ${ obtenido }, se esperaba ${ esperado }` )
    mal = mal + 1
  }
}


// ── El mediodía del 2 de enero de 2027 en Santa Fe ───────────────────────────
//
// Las 15:00 UTC son las 12:00 de Santa Fe. A esta hora el día es el mismo en
// los dos husos, así que estos tres casos miden SÓLO la cuenta del almanaque.

const mediodia = new Date( '2027-01-02T15:00:00Z' )

caso( 'cumplió ayer (1987-01-01)',  40, edadEnAnios( '1987-01-01', mediodia ) )
caso( 'cumple hoy (1987-01-02)',    40, edadEnAnios( '1987-01-02', mediodia ) )
caso( 'cumple mañana (1987-01-03)', 39, edadEnAnios( '1987-01-03', mediodia ) )


// ── 🔴 LA VENTANA DE LA NOCHE, que es lo que esta sonda existe para medir ────
//
// Las 01:30 UTC del 3 de enero son las 22:30 del 2 de enero en Santa Fe. Para
// el consultorio todavía es el 2. Quien cumple el 3 NO cumplió: tiene 39.

const nocheDeSantaFe = new Date( '2027-01-03T01:30:00Z' )

caso( 'a las 22:30 de Santa Fe, cumple el 3-ene', 39,
      edadEnAnios( '1987-01-03', nocheDeSantaFe ) )

caso( 'a las 22:30 de Santa Fe, cumplió el 2-ene', 40,
      edadEnAnios( '1987-01-02', nocheDeSantaFe ) )


// ── El MES que cambia, no sólo el día ───────────────────────────────────────
//
// Una cuenta que sólo mira el día —y no el mes— pasa los tres primeros casos y
// rompe acá.

caso( 'nació en diciembre, hoy es enero', 40, edadEnAnios( '1986-12-31', mediodia ) )
caso( 'nació en febrero, hoy es enero',   39, edadEnAnios( '1987-02-01', mediodia ) )


// ── El 29 de febrero ────────────────────────────────────────────────────────
//
// El caso que rompe cualquier cuenta hecha restando milisegundos y dividiendo
// por los de un año: los bisiestos no caben en esa división.

const findeFebrero = new Date( '2027-03-01T15:00:00Z' )

caso( 'nació el 29-feb-1988, hoy 1-mar-2027', 39,
      edadEnAnios( '1988-02-29', findeFebrero ) )


// ── Sin fecha: `null`, NUNCA cero ───────────────────────────────────────────
//
// Un cero se dibujaría en la agenda como «0 años». Hoy casi ninguna ficha tiene
// la fecha cargada, así que sería el caso más común, no el raro.

caso( 'sin fecha',   null, edadEnAnios( null, mediodia ) )
caso( 'texto vacío', null, edadEnAnios( '', mediodia ) )


// ═══════════════════════════════════════════════════════════════════════════
//  EL RANGO — `motivoDeFechaDeNacimientoInvalida`
// ═══════════════════════════════════════════════════════════════════════════
//
// 🔴 EL CASO QUE JUSTIFICA QUE ESTO SEA UNA SONDA LOCAL Y NO UN CASO MÁS DE LA
// BATERÍA es el primero de abajo, y es el mismo agujero que la edad: a las
// 22:30 de Santa Fe, en UTC YA ES EL DÍA SIGUIENTE. Un portero que mire el
// reloj en UTC acepta como «de hoy» una fecha que en el consultorio todavía es
// MAÑANA — y una fecha de nacimiento de mañana no existe.
//
// **Eso es lo que tumbaría la función, así que es lo que se mide.** La batería
// contra producción no puede verlo salvo que se la corra en esas tres horas.

const sinMotivo = null

caso( 'a las 22:30 del 2, una fecha del 3 es FUTURA',
      'La fecha de nacimiento no puede ser posterior a hoy',
      motivoDeFechaDeNacimientoInvalida( '2027-01-03', nocheDeSantaFe ) )

caso( 'a las 22:30 del 2, una fecha del 2 ES VÁLIDA (nació hoy)',
      sinMotivo,
      motivoDeFechaDeNacimientoInvalida( '2027-01-02', nocheDeSantaFe ) )


// ── El control positivo: sin él, una función que rechace TODO daría verde ───

caso( 'una fecha normal pasa',
      sinMotivo,
      motivoDeFechaDeNacimientoInvalida( '1987-01-03', mediodia ) )


// ── El tope por arriba, que es el tipeo que de verdad pasa ──────────────────
//
// `1892` por `1992`: dos dígitos cruzados. 135 años es absurdo y 119 no.

caso( 'nacido en 1892 — más de 120 años',
      'La fecha de nacimiento no puede ser de hace más de 120 años',
      motivoDeFechaDeNacimientoInvalida( '1892-03-04', mediodia ) )

caso( 'nacido hace 119 años — entra',
      sinMotivo,
      motivoDeFechaDeNacimientoInvalida( '1908-03-04', mediodia ) )


// 🔑 EL BORDE EXACTO, que es donde viven los errores de «por uno»: 120 años
// cumplidos PASA y 121 no. El `>` de la función es lo que decide esto, y si
// alguien lo cambiara por `>=` este caso es el único que se enteraría.

caso( 'justo 120 años cumplidos — entra',
      sinMotivo,
      motivoDeFechaDeNacimientoInvalida( '1907-01-01', mediodia ) )

console.log( `\n${ bien } en verde · ${ mal } en rojo` )

if ( mal > 0 ) {
  Deno.exit( 1 )
}
