// EL TELÉFONO DEL PACIENTE, en el único formato que vale -- una sola vez y en
// un solo lugar.
//
// Qué hace: dado lo que una persona tipeó, devuelve el número en la notación
// que decidió Juan, o `null` si no hay número adentro.
//
// 🔴 POR QUÉ ES OBLIGATORIO, que es la pregunta de fondo: Cecilia necesita
// poder llamar al paciente para reacomodar un turno. Sin teléfono, el sistema
// la deja con un turno que hay que mover y nadie a quien avisarle.
//
// 🔴 POR QUÉ VIVE EN `_shared/` Y NO ADENTRO DE UN ENDPOINT: lo reciben dos
// puertas distintas -- la reserva del sitio y el alta del panel -- y dos copias
// de una validación no fallan, se desincronizan. Es la misma razón que explica
// `texto.ts`, escrita en su encabezado.
//
// 🔴 POR QUÉ UN ARCHIVO PROPIO Y NO UN RENGLÓN DE `texto.ts`, que también
// valida formularios: lo de `texto.ts` es saneamiento genérico -- sacar
// espacios, medir el largo-- y no sabe de qué país es nadie. Acá adentro hay
// conocimiento de dominio argentino. Mezclarlos le mete un país a un módulo
// neutro, y el día que haya que tocar la regla del país no se sabe dónde vive.

import {
  LARGO_MAXIMO_TELEFONO,
  textoLimpio,
} from './texto.ts'


// ─── LA NOTACIÓN, Y POR QUÉ ES ÉSTA ──────────────────────────────────────────
//
// En Argentina el código de área más el número de abonado suman SIEMPRE diez
// dígitos (fuente: la ITU, el organismo técnico de la ONU; el abonado tiene
// seis, siete u ocho según cuánto ocupe el área). Entonces:
//
//   · el código de área va SIN el 0 -- 0342 se escribe 342;
//   · el número va SIN el 15.
//
// 🔑 Y DE AHÍ SALE EL CONTROL, que es más fuerte de lo que parece: el 15 agrega
// dos dígitos, así que un número que lo lleve adentro NO SUMA DIEZ y el conteo
// lo caza solo, sin que este archivo tenga que saber dónde termina el área.
export const LARGO_DEL_TELEFONO = 10


/**
 * El número que tipeó una persona, en la notación de arriba, o `null`.
 *
 * ⚠️ QUÉ PREFIJOS SE SACAN Y CUÁL ES EL LÍMITE, porque acá es donde una
 * validación de teléfonos se convierte en adivinanza:
 *
 *   · SE SACAN los que están en una POSICIÓN FIJA y no dependen de nada -- el
 *     0 de larga distancia al principio, el 54 del país, y el 9 que el país
 *     pide para los celulares desde afuera. Son los que trae un número copiado
 *     de WhatsApp, que es de donde la gente los copia.
 *   · NO SE SACA el 15, aunque sea el error más común. Para encontrarlo habría
 *     que saber dónde termina el código de área, y eso exige una tabla de áreas
 *     que envejece. Se rechaza y la pantalla explica el formato: un control que
 *     adivina es peor que uno que pide bien el dato.
 */
export function telefonoNormalizado( crudo: unknown ): string | null {

  // El tope de largo va ANTES de tocar el texto: sin esto, una cadena enorme
  // entra igual a la expresión de abajo.
  const texto = textoLimpio( crudo, LARGO_MAXIMO_TELEFONO )

  if ( texto === null ) {
    return null
  }

  // Se tira todo lo que no sea un dígito: los guiones, los paréntesis del
  // código de área y los espacios son adorno de quien escribe, no dato.
  let digitos = texto.replace( /\D/g, '' )

  // Los prefijos de posición fija, en el orden en que aparecen al escribirlos.
  digitos = digitos.replace( /^0+/, '' )

  if ( digitos.startsWith( '54' ) ) {
    digitos = digitos.slice( 2 )
  }

  // El 9 sólo se saca si SOBRA uno: así un número que legítimamente empieza con
  // 9 -- no existe área que empiece así, pero el control no depende de eso --
  // no se queda sin su primer dígito.
  if ( digitos.startsWith( '9' ) && digitos.length === LARGO_DEL_TELEFONO + 1 ) {
    digitos = digitos.slice( 1 )
  }

  if ( digitos.length !== LARGO_DEL_TELEFONO ) {
    return null
  }

  return digitos
}
