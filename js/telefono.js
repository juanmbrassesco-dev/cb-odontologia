// EL TELÉFONO DEL PACIENTE, del lado del navegador.
//
// Qué hace: dado lo que una persona tipeó, devuelve el número en la notación
// que se guarda, o `null` si no hay un teléfono adentro.
//
// 🔴 POR QUÉ ES UN ARCHIVO PROPIO Y NO UN RENGLÓN DE `quien.js`: la misma
// pregunta se hace en DOS pantallas distintas —la reserva del sitio y el alta
// de ficha del panel— y dos copias de una validación no fallan, se
// desincronizan. Una sube el largo, la otra no, y el mismo número entra por una
// puerta y rebota por la otra sin que nada avise. Es la misma razón que explica
// `supabase/functions/_shared/texto.ts`, escrita en su encabezado.
//
// ⚠️ LO CARGAN `reservar.html` Y `panel.html`. Una pantalla nueva que pida un
// teléfono tiene que sumar su `<script>`, o la función no existe y el clic
// falla en silencio.


// ─── EL FORMATO ──────────────────────────────────────────────────────────────
//
// Diez dígitos: el código de área sin el 0 y el número sin el 15. En Argentina
// área + abonado suman siempre diez, así que el 15 —que agrega dos— rompe el
// conteo y se caza solo, sin tener que saber dónde termina el área.
//
// ⚠️ ESTA REGLA ESTÁ ESCRITA DOS VECES, acá y en
// `supabase/functions/_shared/telefono.ts`, Y ESO NO ES UN DESCUIDO: el
// navegador y el portero son dos mundos distintos y no comparten archivos.
// La del portero es la que MANDA —es la única que no se puede saltear—; ésta
// existe para que el error aparezca en la pantalla donde se escribió el número
// y no cinco pantallas después. Si alguna vez hay que tocar el formato, se
// tocan LAS DOS.
const LARGO_DEL_TELEFONO = 10;


/**
 * El número que escribió una persona, en diez dígitos, o `null` si no hay un
 * teléfono adentro.
 *
 * Se sacan los prefijos que están en una POSICIÓN FIJA —el 0 de larga
 * distancia, el 54 del país y el 9 de los celulares desde afuera—, que son los
 * que trae un número copiado de WhatsApp. El 15 NO se saca: encontrarlo exige
 * saber dónde termina el código de área, y eso es adivinar.
 */
function telefonoNormalizado( crudo ) {

  // `/\D/g` es «todo lo que NO sea un dígito, todas las veces»: se van los
  // guiones, los paréntesis del área y los espacios, que son adorno de quien
  // escribe y no dato.
  let digitos = crudo.replace( /\D/g, '' );

  digitos = digitos.replace( /^0+/, '' );

  if ( digitos.startsWith( '54' ) ) {
    digitos = digitos.slice( 2 );
  }

  // El 9 sólo se saca si SOBRA uno, para no comerle el primer dígito a un
  // número que ya venía bien.
  if (
    digitos.startsWith( '9' )
    && digitos.length === LARGO_DEL_TELEFONO + 1
  ) {
    digitos = digitos.slice( 1 );
  }

  if ( digitos.length !== LARGO_DEL_TELEFONO ) {
    return null;
  }

  return digitos;
}
