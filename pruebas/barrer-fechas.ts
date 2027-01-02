// ¿REBOTA EL CAMPO ALGUNA FECHA QUE EXISTE?
//
// QUÉ PREGUNTA CONTESTA: si escribo a mano, día por día, TODAS las fechas que
// una persona viva puede tener de nacimiento, ¿alguna es rechazada?
//
// 🔴 ESTA PRUEBA ESTÁ ESCRITA PARA DAR EN ROJO, no para confirmar nada. La
// sospecha que la originó —la planteó Juan el 2-ene-2027— es razonable: un
// validador que decidiera a mano cuántos días tiene cada mes se equivocaría en
// los años bisiestos, y rebotaría a una persona nacida el 29 de febrero. Si eso
// pasa, acá aparece.
//
// 🔑 POR QUÉ NO ALCANZA CON BARRER LAS FECHAS BUENAS: si el validador aceptara
// TODO, el barrido daría verde y no querría decir nada. Por eso hay dos
// controles que tienen que dar lo contrario — los 29 de febrero que NO
// existieron deben ser rechazados, y los que sí existieron, aceptados. Una
// prueba que sólo mide lo que la confirma no mide.
//
// CÓMO SE CORRE:  deno run --allow-read pruebas/barrer-fechas.ts

// Los dos archivos REALES del navegador, sin copiar una línea. Va primero
// `js/fechas.js` porque `js/fecha-de-nacimiento.js` usa su
// `ZONA_DEL_CONSULTORIO`, igual que en la página: ahí el orden lo fija el
// orden de los `<script>` de `panel.html`.
const CODIGO = await Deno.readTextFile(
  new URL( '../js/fechas.js', import.meta.url )
)
  + '\n'
  + await Deno.readTextFile(
    new URL( '../js/fecha-de-nacimiento.js', import.meta.url )
  );

// El archivo del navegador no exporta nada —lo carga un `<script>`—, así que se
// evalúa y se cuelgan sus funciones de `globalThis` para poder llamarlas.
eval(
  CODIGO
  + '\nglobalThis.normalizada = fechaDeNacimientoNormalizada;'
  + '\nglobalThis.tipeada = fechaDeNacimientoTipeada;'
  + '\nglobalThis.motivo = motivoDeFechaDeNacimientoInvalida;'
);

const normalizada = ( globalThis as never as {
  normalizada: ( crudo: string ) => string | null
} ).normalizada;

const tipeada = ( globalThis as never as {
  tipeada: ( iso: string ) => string
} ).tipeada;

const motivo = ( globalThis as never as {
  motivo: ( iso: string ) => string | null
} ).motivo;


let correctas = 0;
let rebotadas = 0;

const EJEMPLOS_DEL_REBOTE: string[] = [];


// ─── ① TODAS LAS FECHAS QUE EXISTEN, DÍA POR DÍA ─────────────────────────────
//
// Desde el 1 de enero de 1900 —el piso que la base exige— hasta hoy. Son unos
// cuarenta y seis mil días, y se recorren uno por uno: no hay muestreo, porque
// un muestreo es justo lo que se saltearía el caso raro que se viene a buscar.
//
// ⚠️ EL PASEO SE HACE EN UTC y sumando un día por vez. Sumar en hora local
// tropieza con los cambios de huso, que agregan o sacan una hora y pueden
// hacer que un día se visite dos veces o ninguna.
//
// 🔑 EL PISO ES MÓVIL —hace 120 años— Y NO EL 1900 DE LA BASE, y la diferencia
// es un hallazgo de esta misma prueba: el primer barrido arrancó en 1900 y dio
// 2193 días en rojo, todos entre 1900 y hace 120 años. No es un error de
// ninguno de los dos lados: LOS DOS PISOS SON DISTINTOS A PROPÓSITO. El de la
// base tiene que ser una fecha fija, porque un `check` de Postgres no puede
// mirar qué día es hoy; el del campo sí puede, y una edad máxima es un límite
// que se corre solo con el almanaque. Mientras la persona más longeva
// registrada llegó a 122 años, la franja que la base acepta y el campo no es
// gente que no está viva.
const HOY = new Date();

const DESDE = Date.UTC(
  HOY.getUTCFullYear() - 120,
  HOY.getUTCMonth(),
  HOY.getUTCDate()
);

const HASTA = Date.now();

for ( let t = DESDE; t <= HASTA; t += 86_400_000 ) {

  const iso = new Date( t ).toISOString().slice( 0, 10 );

  // El camino completo, el mismo que recorre una persona: la fecha se escribe
  // como la vería en pantalla, y se la vuelve a leer como si la hubiera
  // tipeado.
  const comoSeEscribe = tipeada( iso );

  const comoSeGuarda = normalizada( comoSeEscribe );

  const porQueNo = comoSeGuarda === null
    ? 'no se entendió'
    : motivo( comoSeGuarda );

  if ( comoSeGuarda === iso && porQueNo === null ) {

    correctas += 1;

    continue;
  }

  rebotadas += 1;

  if ( EJEMPLOS_DEL_REBOTE.length < 10 ) {
    EJEMPLOS_DEL_REBOTE.push( `${ comoSeEscribe } → ${ porQueNo }` );
  }
}


// ─── ② CONTROL: los 29 de febrero que NO existieron ──────────────────────────
//
// 1900 es el caso que separa un calendario de verdad de una regla inventada:
// es divisible por 4 y NO fue bisiesto, porque los años de siglo sólo lo son si
// además son divisibles por 400. 2000 sí lo fue.
const FEBRERO_29_QUE_NO_EXISTEN = [
  '29/02/1900',
  '29/02/1901',
  '29/02/1971',
  '29/02/2021',
  '29/02/2100'
];

const COLADOS = FEBRERO_29_QUE_NO_EXISTEN
  .filter( ( f ) => normalizada( f ) !== null );


// ─── ③ CONTROL: los 29 de febrero que SÍ existieron ──────────────────────────

const FEBRERO_29_QUE_EXISTEN = [
  '29/02/1904',
  '29/02/1936',
  '29/02/1972',
  '29/02/2000',
  '29/02/2024'
];

const RECHAZADOS_MAL = FEBRERO_29_QUE_EXISTEN
  .filter( ( f ) => normalizada( f ) === null );


// ─── EL VEREDICTO ────────────────────────────────────────────────────────────

console.log( `① Fechas reales barridas: ${ correctas + rebotadas }` );
console.log( `   aceptadas: ${ correctas }` );
console.log( `   REBOTADAS: ${ rebotadas }` );

for ( const caso of EJEMPLOS_DEL_REBOTE ) {
  console.log( `   ✗ ${ caso }` );
}

console.log(
  `② 29 de febrero inexistentes que se colaron: ${ COLADOS.length }`
);

for ( const caso of COLADOS ) {
  console.log( `   ✗ ${ caso }` );
}

console.log( `③ 29 de febrero reales rechazados: ${ RECHAZADOS_MAL.length }` );

for ( const caso of RECHAZADOS_MAL ) {
  console.log( `   ✗ ${ caso }` );
}

const SANO = rebotadas === 0
  && COLADOS.length === 0
  && RECHAZADOS_MAL.length === 0;

console.log( SANO ? '\nVERDE' : '\nROJO' );

Deno.exit( SANO ? 0 : 1 );
