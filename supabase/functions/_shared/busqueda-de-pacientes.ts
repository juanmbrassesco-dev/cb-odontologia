// EL SANEADO DEL TÉRMINO DE BÚSQUEDA — una sola vez, para las DOS puertas que
// buscan pacientes.
//
// 🔴 POR QUÉ VIVE ACÁ Y NO ADENTRO DE CADA ENDPOINT, que es donde estaba hasta
// el 2-ene-2027: esto es una DEFENSA, no una comodidad. Copiada, se
// desincroniza — el día que una de las dos sume un carácter a la lista, la otra
// queda atrás contestando 200 y nadie se entera. Es exactamente lo que el panel
// ya aprendió con el buscador del front: «un arreglo copiado no se rompe, se
// desincroniza».
//
// Lo usan `buscar-pacientes` (la solapa «Pacientes», sólo admin) y
// `buscar-pacientes-para-turno` (la carga de un turno, todo el plantel).


// Menos de esto devuelve media tabla y no ayuda a nadie: con una letra, la
// lista es tan larga como buscar a ojo.
export const MINIMO_DE_LETRAS = 2


/**
 * Le saca al término tipeado los caracteres que no son parte de un nombre.
 *
 * El `.or( … )` de PostgREST recibía los filtros como UN SOLO TEXTO, separados
 * por comas: `nombre.ilike.%ana%,apellido.ilike.%ana%`. Si el término que
 * escribe el usuario entraba ahí con una coma adentro, dejaba de ser un valor y
 * pasaba a ser un SEPARADOR — o sea que el que busca podía escribir filtros
 * propios dentro de la consulta. Es la misma familia que una inyección SQL
 * (SQL injection), aplicada a la sintaxis de PostgREST: INYECCIÓN DE FILTRO
 * (filter injection).
 *
 * Los paréntesis hacían lo mismo porque `or( )` los usa para agrupar. Y `%` y
 * `_` son los comodines de `ilike`: no rompen nada, pero convierten una
 * búsqueda en «traeme todo», así que salen por la misma puerta.
 *
 * Se SACAN en vez de escaparse: no hay ningún nombre de paciente que los
 * necesite, y una lista de lo que se permite es más corta de auditar que una de
 * lo que se escapa.
 *
 * ⚠ DESDE EL 9-oct-2026 LA INYECCIÓN DE FILTRO YA NO ES POSIBLE: la búsqueda
 * pasó a una función de la base y el término viaja como PARÁMETRO, que no se
 * puede confundir con la consulta que lo lleva. Esto se queda igual porque `%`
 * y `_` SIGUEN siendo comodines de `ilike` adentro de la función — y porque una
 * defensa que ya está probada no se saca cuando aparece otra.
 */
export function limpiarTermino( crudo: string ): string {

  return crudo
    .replace( /[,()%_\\*]/g, ' ' )
    .trim()
}
