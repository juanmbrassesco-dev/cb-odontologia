// LA FECHA DE NACIMIENTO — la edad que sale de ella, y el rango que se le
// acepta. Es el único lugar del proyecto donde se calcula cualquiera de las dos.
//
// ⚠ ESTE ARCHIVO ABRÍA DICIENDO «LA EDAD — una sola función», y el renglón se
// corrige en vez de borrarse: eran dos funciones desde el tramo C y la primera
// línea seguía prometiendo una. Viven juntas porque las dos tienen que
// contestar contra el MISMO «hoy» —el de Santa Fe, no el del servidor—, y
// separarlas duplicaría ese paso, que es justo el que se equivoca solo.
//
// Qué es: dada una fecha de nacimiento, contesta cuántos años CUMPLIDOS tiene
// esa persona hoy en Santa Fe.
//
// 🔴 POR QUÉ LA EDAD NO ES UNA COLUMNA, y está MEDIDO contra la base, no
// argumentado: Postgres rechaza la columna generada con
// `ERROR: 42P17: generation expression is not immutable`. `age( a, b )` es
// inmutable; `age( nacimiento )` —contra hoy— no lo es, porque "hoy" cambia.
//
// 🔑 Y EL MOTIVO DE FONDO ES PEOR QUE EL TÉCNICO: una edad guardada se vuelve
// falsa el día del cumpleaños SIN DAR NINGÚN ERROR. Un dato que caduca solo y
// en silencio es peor que uno que falta.
//
// 🔴 POR QUÉ VIVE EN `_shared/` Y NO EN LA PANTALLA, que era la otra opción:
// la edad se muestra en DOS lugares —la ficha y la agenda del día— y el día
// que aparezca en un tercero se copiaría. Este proyecto ya pagó esa lección
// con el buscador de pacientes: *un arreglo copiado no se rompe, se
// desincroniza* — y una edad desincronizada no falla: contesta un número que
// existe, que está bien escrito y que es el equivocado.
//
// 🔴 EL INSTANTE ENTRA POR PARÁMETRO, no se mira el reloj acá adentro. Es la
// misma regla que ya sostiene `fechaEnSantaFe` en `disponibilidad.ts`, y está
// escrita ahí: "una función que mira el reloj por su cuenta devuelve algo
// distinto cada vez que se la llama y no se la puede probar". El reloj se mira
// una sola vez, arriba de todo, y el instante se pasa de mano en mano.

import { fechaEnSantaFe } from './disponibilidad.ts'


// Cuántos años cumplidos, o `null` si no hay fecha.
//
// 🔴 `null` NO ES CERO Y NO ES UN ERROR. Hoy casi ninguna ficha tiene la fecha
// cargada, y la pantalla tiene que poder distinguir "todavía no la sabemos" de
// "tiene 0 años". Devolver 0 llenaría la agenda de recién nacidos.
//
// ⚠ LA FECHA LLEGA COMO 'AAAA-MM-DD' Y ESO ESTÁ VERIFICADO CONTRA LA BASE, no
// supuesto: `pacientes.fecha_nacimiento` es de tipo `date`
// (`information_schema.columns`, 2-ene-2027), y una columna `date` viaja como
// esas diez letras exactas. Si algún día fuera `timestamptz` vendría con hora
// pegada y habría que cortarla antes.
export function edadEnAnios(
  fechaNacimiento: string | null,
  ahora: Date,
): number | null {

  if ( !fechaNacimiento ) {
    return null
  }

  // 🔴 "HOY" ES EL DÍA DEL CONSULTORIO, NO EL DEL SERVIDOR, que corre en UTC.
  // Sin esta línea, quien cumple años aparece con un año de menos entre las
  // 21:00 y la medianoche de Santa Fe — todos los días, durante tres horas, y
  // sin ningún error de por medio.
  const hoy = fechaEnSantaFe( ahora )

  // 🔴 LA CUENTA ES ARITMÉTICA SOBRE LOS NÚMEROS DEL ALMANAQUE, no una resta
  // de instantes, y no es una preferencia de estilo: restar dos fechas y
  // dividir por los milisegundos de un año da mal cada cuatro años, porque los
  // bisiestos no caben en esa división. Acá no hay nada que redondear — se
  // restan años y se descuenta uno si todavía no llegó el cumpleaños.
  const [ anioHoy, mesHoy, diaHoy ] = hoy
    .split( '-' )
    .map( Number )

  const [ anioNac, mesNac, diaNac ] = fechaNacimiento
    .split( '-' )
    .map( Number )

  let anios = anioHoy - anioNac

  // ¿Todavía no llegó su cumpleaños este año? Entonces le falta un año.
  //
  // Se mira el mes primero y el día SÓLO si el mes empata, que es como se
  // compara una fecha a mano. En una sola línea entraría; habría que leerla
  // dos veces para creerle.
  if (
    mesHoy < mesNac
    || ( mesHoy === mesNac && diaHoy < diaNac )
  ) {
    anios = anios - 1
  }

  return anios
}


// ─── EL RANGO QUE SE ACEPTA ──────────────────────────────────────────────────
//
// 🔴 ESTA ES LA SEGUNDA DE LAS TRES CAPAS, y es LA QUE MANDA: la base tapa lo
// que entra por un costado y la pantalla pone el error donde se tipeó, pero
// ésta es la única que no se puede saltear. Un campo obligatorio del navegador
// no frena a nadie con un token. Es la misma repartija, escrita igual, que ya
// sostiene al teléfono en `telefono.ts`.
//
// 🔴 Y ES LA CAPA QUE TIENE LAS DOS MITADES. La base se quedó con el piso solo
// —un `check` no puede mirar qué día es hoy, ver la migración
// `20270102185012_acotar_fecha_de_nacimiento`—, así que «no futura» existe acá
// o no existe en ningún lado del lado del servidor.
const ANIOS_MAXIMOS = 120


/**
 * ¿Por qué esta fecha NO puede ser una fecha de nacimiento? Devuelve el motivo
 * en castellano y listo para mostrar, o `null` si la fecha está bien.
 *
 * 🔑 DEVUELVE EL MOTIVO Y NO UN `true`/`false` A PROPÓSITO: quien llama
 * contesta un 400 con un detalle, y el detalle tiene que decir CUÁL de las dos
 * reglas se rompió. «Fecha inválida» manda a quien carga la ficha a adivinar
 * entre un año futuro y un año demasiado viejo.
 *
 * ⚠ ESPERA LA FORMA YA VALIDADA (`AAAA-MM-DD`). El control de forma es
 * `esFechaValida`, de `disponibilidad.ts`, y va ANTES que ésta: sin eso, un
 * texto cualquiera se compararía como texto y pasaría por bueno.
 */
export function motivoDeFechaDeNacimientoInvalida(
  fechaNacimiento: string,
  ahora: Date,
): string | null {

  // 🔴 «HOY» ES EL DÍA DEL CONSULTORIO, NO EL DEL SERVIDOR, que corre en UTC.
  // Sin esta línea, entre las 21:00 y la medianoche de Santa Fe el portero
  // rechazaría por «futura» la fecha de un bebé nacido hoy — y al revés,
  // aceptaría un mañana. Tres horas por día, todos los días, sin un error.
  const hoy = fechaEnSantaFe( ahora )

  // Las dos fechas son texto `AAAA-MM-DD`, y en esa forma el orden alfabético
  // ES el orden del almanaque: el año va primero y todo viene con ceros
  // adelante. Por eso acá se comparan como texto y no hace falta convertirlas.
  if ( fechaNacimiento > hoy ) {
    return 'La fecha de nacimiento no puede ser posterior a hoy'
  }

  // Se apoya en la función de arriba en vez de restar años a mano. Es el mismo
  // motivo por el que la edad vive acá: dos cuentas de la misma edad no se
  // rompen, se desincronizan — y una de las dos terminaría aceptando por un
  // día lo que la otra rechaza.
  const anios = edadEnAnios( fechaNacimiento, ahora )

  if ( anios !== null && anios > ANIOS_MAXIMOS ) {
    return `La fecha de nacimiento no puede ser de hace más de ${ ANIOS_MAXIMOS } años`
  }

  return null
}
