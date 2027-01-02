// LA EDAD — una sola función, y el único lugar del proyecto donde se calcula.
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
