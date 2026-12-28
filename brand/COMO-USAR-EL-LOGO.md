# Cómo usar el logo — CB Odontología y Estética

Guía corta para saber **qué archivo mandar en cada caso**. Si tenés dudas, la
regla general está en la última sección.

---

## 1. Las cinco versiones, y cuándo va cada una

| versión | cuándo se usa |
|---|---|
| **Wordmark** — `CB \| Odontología y Estética` | **La principal.** Sitio web, papelería, firma de correo, cartelería. Es la única que dice el nombre completo, así que es la que va donde alguien tiene que *enterarse* de quiénes somos. Es larga y baja: entra donde sobra ancho. |
| **Apilada** — el mismo contenido, en vertical | **La misma información, para cuando el ancho aprieta**: encabezado del sitio en el celular, firma de correo, tarjeta. Al ir el nombre debajo y no al lado, la palabra se queda con todo el ancho de la pieza y **se lee a tamaños donde el wordmark ya no**. No es una versión nueva: es la disposición que el manual de marca ya usaba en la señalética. |
| **Emblema** — el círculo con las iniciales y la sonrisa | **Secundaria.** Redes sociales, sellos, detalles. Va donde el nombre ya se sabe o está escrito al lado. |
| **Submarca** — el disco con `CB` | **El ícono.** Favicon del navegador, y foto de perfil **donde el nombre ya está escrito al lado** (Instagram, por ejemplo). Va donde el espacio es cuadrado y chico. |
| **Ícono** — el arco solo en un disco marfil | **Sólo la pestaña del navegador y el atajo del teléfono.** No se usa para nada más: es la pieza de 16 px. Ver § 1.b. |

📌 **Las iniciales no son la tipografía tal cual.** Están dibujadas a partir de
ella: la `C` va más angosta y la `B` más ancha, en la misma medida, para que las
dos midan lo mismo y la rayita dorada caiga justo en el centro del círculo. Los
grosores de trazo quedaron intactos. **Por eso el logo no se puede rehacer
escribiendo las letras — hay que usar estos archivos.** La fuente para
regenerarlo vive en `tools/letras-cb/`.

## 1.b. El ícono, y por qué NO es la submarca achicada

🔴 **Hasta el 28-dic-2026 este manual mandaba `cb-submarca-32` al favicon, y
dos renglones más abajo avisaba que a ese tamaño las iniciales no se leen.**
Estaba escrito que no funcionaba y estaba asignado como si funcionara. Lo cazó
Juan mirando la pestaña.

**El diagnóstico, medido en píxeles cuando el dibujo se sirve a 16:**

| elemento de la identidad | a 16 px |
|---|---|
| aro dorado | **0,17 px** |
| barra dorada | **0,15 px** |
| media luna | **0,06 px** |
| letras `C` y `B` | se empastan |

Un trazo por debajo de 1 px no se dibuja: se reparte en grises. **Las cuatro
piezas de CB están hechas de trazo fino, así que ninguna sobrevive.** No
faltaba un archivo: faltaba entender que no hay recorte, agrandado ni
engrosado que salve un sistema construido con filetes. *(Se probaron los tres,
y los tres fallaron: la evidencia está en el historial de esa fecha.)*

**Qué es el ícono, entonces.** La práctica llama a esto `responsive logo
system` (sistema de logo responsivo): una escalera donde el nivel más chico
**no es el logo achicado, sino una pieza diseñada aparte**. Sus cuatro reglas
son quitar los `hairlines` (filetes), abrir los `counters` (contraformas),
simplificar las curvas y **preferir masa antes que contorno**.

**Qué conserva de CB, para que siga siendo la marca:**

- las dos puntas y el ángulo de apertura de la media luna del emblema — su
  flecha mide **0,819** de la semicuerda, y en el ícono vale lo mismo;
- que las puntas **se afinen solas**, con el mismo truco que el logo ya usa:
  dos arcos con las mismas puntas y distinta hondura, donde la diferencia
  entre los dos *es* el grosor y en las puntas vale cero;
- el dorado del emblema.

**Lo único que cambia es cuánto.** El grosor pasa de 0,69 a 10 unidades del
mismo lienzo, que a 16 px son 1,67 — por encima del píxel, que es el umbral
que decide.

⚠️ **Esto rompe a propósito el «no le agregues contornos» de la § 5**, y está
previsto: según la práctica, el favicon es el lugar donde una marca de línea
fina rompe su propia regla de línea fina. Si no se rompe ahí, no se ve nada.

📌 **No se edita a mano.** Sale de `icono()` en `tools/letras-cb/componer.py` y
se reconstruye con `tools/construir-pack.py`. Cambiar el grosor o el color es
cambiar esos argumentos, no el SVG.

## 2. Las dos variantes de color

| variante | sobre qué fondo |
|---|---|
| **De color** *(la normal)* | Fondos **claros**: blanco, marfil, gris muy claro, una foto clara. |
| **Blanca** *(termina en `-blanco`)* | Fondos **oscuros** o **fotos**. |

⚠️ **El emblema dorado sobre fondo oscuro DESAPARECE.** Está medido, no es una
impresión. Sobre oscuro va la versión blanca, siempre.

## 3. Qué archivo mandar

| si te lo pide… | mandale |
|---|---|
| **una imprenta o un cartelero** | el **PDF** (`logo/pdf/`). Si te dice que no lo abre, el **EPS** (`logo/eps/`). |
| **una diseñadora, una agencia** | el **SVG** (`logo/curvas/`). Es el mismo dibujo, editable. |
| **una web, un sistema, una plantilla** | el **PNG** del tamaño que corresponda (`logo/png/`). |
| **un documento de Word, una presentación** | el **PNG** de 1200. |

**Los PNG están nombrados por su ancho en píxeles**, y cada uno tiene su uso:

| archivo | para qué |
|---|---|
| `cb-icono.svg` | **el favicon** (el iconito de la pestaña). El SVG primero: se dibuja nítido a cualquier densidad |
| `cb-icono-32` · `-180` | el mismo, en PNG, para el navegador que no entienda el SVG · y el atajo en un iPhone |
| `cb-submarca-32` · `-180` | el disco con `CB`, para donde SÍ se lee. **No es el favicon** — ver § 1.b |
| `cb-submarca-640-avatar` · `-1000-avatar` | foto de perfil donde el nombre va escrito al lado |
| `cb-apilado-640-avatar` · `-1000-avatar` | foto de perfil **que tiene que decir el nombre completo** |
| `cb-wordmark-600` | firma de correo |
| `cb-wordmark-1200` · `-2400` | encabezado del sitio, en pantalla ancha |
| `cb-apilado-600` · `-1200` | encabezado en el celular, y donde el ancho no alcance |
| `cb-emblema-512` · `-1024` | posteos de redes |

📌 **Las fotos de perfil van sobre marfil y no transparentes a propósito:**
WhatsApp e Instagram rellenan la transparencia con un fondo que elige la app, y
puede tocarte negro.

🔴 **Y NO SE MUESTRAN CUADRADAS: LAS RECORTAN EN CÍRCULO.** El archivo que se
sube es cuadrado, pero lo que queda fuera del círculo no lo ve nadie. Por eso
los `-avatar` del apilado no son el logo estirado hasta el borde: llevan
adentro el aire que manda el espacio de reserva, medido contra la
circunferencia. **Se fabrican solos** — el lienzo lo arma
`tools/print-pack/lienzo_cuadrado.py` dentro de `construir-pack.py`.

**Cuál de los dos, y no es empate.** El apilado dice el nombre completo, pero
en la lista de chats WhatsApp muestra la foto a unos **48 px** y ahí el nombre
no se lee — el mínimo medido del apilado es 240 px (ver «Tamaño mínimo»). Se
lee cuando alguien **abre** el perfil, que es a los 200 px.

| | sirve para |
|---|---|
| **apilado** | **marca todavía desconocida**: lo que importa es que quien entra al perfil se entere del nombre |
| **submarca** | **marca ya conocida**, o red donde el nombre va escrito al lado: se reconoce de un vistazo, incluso a 48 px |

📌 **Decisión del 3-sep-2026: WhatsApp arranca con el APILADO**, a pedido de
Cecilia, mientras la marca se da a conocer. Cuando ya se la reconozca, el
cambio a la submarca es reemplazar el archivo.

## 4. Dos reglas que no se negocian

**Espacio de reserva.** Alrededor del logo tiene que quedar un aire libre de por
lo menos **la altura de la letra "C"**. Nada entra ahí: ni texto, ni una foto,
ni el borde de la placa.

**Tamaño mínimo.** Medidos, no estimados.

🔑 **Lo que decide si algo se lee no es el alto de la letra: es el grosor de su
trazo.** Un trazo de menos de un píxel y medio no se puede dibujar entero — la
pantalla lo reparte entre dos píxeles a media tinta, y ahí el color se aclara
solo y la palabra se apaga. Por eso los números de abajo salen del trazo más
fino de cada pieza y no de su altura.

**Y el ancho no alcanza para saberlo: importa la DENSIDAD de la pantalla.** El
mismo logo en un celular moderno tiene el triple de píxeles que en un monitor
común. La columna que hay que mirar es la peor: la de densidad sencilla.

| pieza | monitor común | pantalla retina | celular moderno |
|---|---|---|---|
| **wordmark** | **300 px de ancho** | 150 px | 100 px |
| **apilada** | **240 px** | 120 px | 80 px |
| **emblema** | **160 px** | 80 px | 55 px |
| **submarca** | **96 px** | 48 px | 32 px |

⚠️ **El mínimo del wordmark estuvo mal cumplido hasta el 2-sep-2026, y el
número no tenía la culpa: el archivo sí.** El nombre estaba compuesto en un peso
de tipografía más liviano que el del manual de marca, así que a 300 px no
llegaba a leerse aunque la guía dijera 300. Corregido el peso, el número vuelve
a ser cierto. *Si algún día el logo se ve apagado a un tamaño que esta tabla
declara válido, el sospechoso es el archivo, no la tabla.*

⚠️ **La submarca no se lee a 32 px ni a 16: se ve un disco oscuro con una marca
clara.** No es un defecto del archivo — es que la letra tiene trazos finos y a ese
tamaño el trazo no entra. Comprobado: agrandar las letras tampoco lo arregla, y
engrosarlas **empeora** —las dos letras se empastan en una sola mancha—.

✅ **Por eso existe `cb-icono`, que es la pieza de ese tamaño. Ver § 1.b.** Este
renglón describía el problema desde el principio; lo que faltaba era la salida.

**Impreso, el mínimo depende de la TÉCNICA**: cada una tiene un grosor de línea
abajo del cual no reproduce, y el trazo más fino del logo tiene que llegarle.

**No hay una sola "medida segura": cada técnica tiene su mínimo de línea, y son
muy distintos entre sí.** Buscá la fila de la técnica y la columna de la pieza.

| técnica | su línea mínima | wordmark | apilada | emblema | submarca |
|---|---|---|---|---|---|
| **grabado** *(placa de bronce)* | 0,35 mm | 6,3 cm | 5,6 cm | 3,7 cm | 1,7 cm |
| **serigrafía** | 0,71 mm | 12,6 cm | 11,3 cm | 7,5 cm | 3,4 cm |
| **serigrafía invertida** *(claro sobre oscuro)* | 1,06 mm | 18,8 cm | 16,9 cm | 11,2 cm | 5,2 cm |
| **bordado** *(el ambo)* | 1,00 mm | 17,8 cm | 16,0 cm | 10,6 cm | **4,9 cm** |

🔴 **La consecuencia práctica más importante de esta tabla: en el ambo va la
submarca.** Un bordado de pecho mide unos 8,9 cm de ancho. El wordmark necesita
17,8 y el emblema 10,6 — no entran. **La submarca necesita 4,9 cm y entra
holgada.** La prueba del oficio, para comprobarlo sin instrumentos: reducilo a
8,9 cm en pantalla y si no leés cada letra, la máquina de bordar tampoco.

📌 **La submarca se mide distinto y por eso su número es más grande de lo que
parecería:** sus letras están **caladas**, así que lo que tiene que aguantar es
el hueco y no la tinta — y un hueco es más difícil que una línea, porque la
tinta se le mete desde los dos lados.

*Offset es la más fina de todas y perdona mucho más; el digital queda en el
medio. Si te confirman que la tirada es offset, estos números bajan bastante.*

⚠️ **Hasta el 2-sep-2026 esta guía decía que 11 cm era "la medida segura, la que
aguanta bordado, serigrafía y grabado".** No era cierto: a 11 cm el trazo del
nombre llega al grabado y no le alcanza ni a la serigrafía ni al bordado. Los
11 cm eran el número del grabado con las otras dos pegadas al lado sin haberlas
medido.

⚠️ **Antes de una tirada, preguntale a quien imprime cuál es su mínimo de línea.**
Estos números salen de los valores de referencia del oficio, no de su máquina.

## 5. Qué NO hacer

- **No lo estires ni lo achates.** Si lo agrandás, agarrá una esquina.
- **No le cambies los colores** ni lo pongas en un dorado "parecido".
- **No lo rehagas escribiendo el texto a mano**: las letras del archivo son
  dibujos y ya no dependen de tener la tipografía instalada. Reescribirlo con
  otra tipografía es otro logo.
- **No le agregues sombras, contornos ni brillos.**
- **No lo pongas sobre un fondo que no lo deje leer** — para eso está la versión
  blanca.

## 6. Los colores

| | HEX *(pantalla)* | CMYK *(orientativo)* |
|---|---|---|
| dorado | `#B08D57` | C0 M20 Y51 K31 |
| dorado claro | `#E4D6BC` | C0 M6 Y18 K11 |
| grafito | `#33322F` | C0 M2 Y8 K80 |
| gris del nombre | `#615E58` | C0 M4 Y10 K62 |
| marfil *(fondo)* | `#FAF7F2` | C0 M1 Y3 K2 |

📌 **La barra del wordmark es dorado `#B08D57`, el mismo de la tabla.** Hasta el
2-sep-2026 tenía un `#D9CBAA` que ninguna tabla del manual nombraba, y que era
además más pálido que la barra del emblema — dos barras distintas haciendo el
mismo trabajo. Ahora las dos son el mismo dorado.

🔴 **Los CMYK de esta tabla son una cuenta directa y NO están aprobados para
imprimir.** El color de pantalla y el de tinta no son lo mismo, y el dorado es
justo el que peor se porta al pasar a papel. **Antes de una tirada grande hay
que pedirle a la imprenta una prueba impresa y aprobar el dorado sobre el papel
real.** Si en algún momento se busca que el dorado *brille* de verdad, eso ya no
es CMYK: es tinta metálica o estampado con foil, y se cotiza aparte.

## 7. La regla general, si nada de esto aplica

**Ante la duda: PDF para papel, SVG para quien diseña, PNG para pantalla. Y si
el fondo es oscuro, la versión blanca.**
