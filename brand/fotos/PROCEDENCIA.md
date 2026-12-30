# Procedencia de las fotos

**Hay DOS grupos en esta carpeta y no se mezclan:** las **propias**, que son las
que publica el sitio, y las de **ejemplo** —banco de imágenes—, que ya no se
publican y siguen acá porque los tableros de marca las usan.

---

## 🏁 LAS PROPIAS — son las que están en el sitio *(28-dic-2026)*

Salen de la sesión de fotos que Cecilia encargó en **noviembre de 2026**, la que
pidió `brand/BRIEF-PARA-EL-FOTOGRAFO.md`. **Juan confirmó que la autorización de
imagen está dada.**

| archivo | medida | dónde va |
|---|---|---|
| `hero.jpg` | 1181 × 1772 *(2:3)* | la portada del sitio |
| `nosotros.jpg` | 1200 × 1500 *(4:5)* | el bloque «Nosotros» |
| `entrar.jpg` | 1600 × 900 *(16:9)* | las tres pantallas de entrar, en teléfono y tablet |
| `entrar-ancha.jpg` | 1600 × 492 *(≈3,25:1)* | las mismas tres, de 1280 para arriba |
| `fachada.jpg` | 960 × 640 *(3:2)* | el bloque «Contacto», colgada del dato de la dirección |
| `og-compartir.jpg` | 1200 × 630 *(1,905:1)* | **no la muestra ninguna página**: es la vista previa del enlace |

### `og-compartir.jpg` no se ve en el sitio, y por eso se olvida

Es `entrar.jpg` recortada a 1200 × 630 y centrada. **Ninguna página la
muestra**: la pide el servidor de WhatsApp, de Instagram o del correo cuando
alguien pega el enlace, para armar la tarjeta de vista previa. 1200 × 630 es
la medida que piden esos servidores, no una elección de diseño.

⚠️ **Es exactamente la clase de archivo que el verificador de enlaces NO
mira**, porque vive en un `<meta>` y no en un `src`. Si falta, el enlace se
comparte sin foto y nada avisa.

**Las cuatro vienen RECORTADAS en el archivo, no por el navegador** — es la
misma decisión que ya estaba escrita más abajo para `nosotros-ejemplo.jpg`: con
`object-fit: cover` el recorte lo elige el navegador y siempre por el centro;
recortando antes, **el encuadre es una decisión**.

**Y a las CINCO se les sacaron los metadatos**, verificado en 0 campos EXIF. No
es prolijidad: una foto sacada con teléfono puede traer **coordenadas GPS del
consultorio** adentro, y el archivo se publica.

### 🔴 `fachada.jpg` ES LA ÚNICA CON RETOQUE GENERATIVO, y no sale de la sesión *(29-dic-2026)*

**No la sacó el fotógrafo.** La sacó Juan con un teléfono, de tarde, y es la
única que hay del frente: el brief del fotógrafo no pidió la fachada —ese es el
fallo del brief, no del fotógrafo—.

**Qué se le hizo, en orden:**

1. **Se le sacaron DOS AUTOS estacionados delante, con IA.** Lo hizo Juan antes
   de mandarla.
2. **Recorte 3:2 desde el 22 % del alto** —el original es vertical de
   960 × 1280—: deja la fachada entera, saca la mitad del asfalto y casi todo
   el cielo con cables. Recortada en el ARCHIVO, como las otras cuatro.
3. **Luz: `brightness` 1,05 · `contrast` 1,06 · `saturate` 1,04.** Ajuste
   corriente, del que se le hace a cualquier foto. **No se le tocó la luz con
   IA**, aunque esa fue la primera idea.
4. **Metadatos verificados en 0 campos** de GPS, modelo y fecha, como las
   otras.

🔑 **DÓNDE ESTÁ LA FRONTERA DEL RETOQUE, porque este archivo la cruza por
primera vez y conviene dejarla escrita:** sacar **objetos de paso** —dos autos
que mañana no están— no cambia el lugar. Cambiar la **luz**, el **color del
revoque** o un **detalle de la fachada** sí lo cambiaría, porque la foto existe
para que alguien RECONOZCA la casa al llegar: si no coincide con lo que ve
desde la vereda, la foto deja de hacer su trabajo y pasa a estorbarlo.

⚠️ **Y ESTA FOTO NO SE AMPLÍA.** Ampliada ×3 se le ve una **banda de asfalto
sin grano** donde estaban los autos y un **empalme raro en el cordón**. Al
tamaño en que se publica, no. De ahí sale el techo de **420 px en escritorio**
que tiene el CSS: a ese ancho el archivo de 960 se dibuja a 2,3× —nítido en una
pantalla retina—; en los 640 px que deja la columna caería a 1,5× y el retoque
empezaría a asomar. **No sirve para imprenta.**

🏁 **Lo que la reemplaza el día que exista:** una foto del frente sacada con
cámara, de mañana o al atardecer, sin autos de verdad delante y con 3000 px de
lado largo. Está anotada en el brief corregido.

### ⚠️ `entrar-ancha.jpg` es un SEGUNDO RECORTE del mismo original, y hace falta

Es `entrar.jpg` sin el techo ni el piso —del 20 % al 74,7 % del alto—, y existe
porque **la sala es ANCHA**. En una pantalla de escritorio el 16/9 sólo entra
achicándose: queda un cuadrado chico en el medio y **las sillas de espera no se
leen**. Con el panorámico la foto entra a todo el ancho y las sillas pasan de
237 a 470 px.

**Al revés también sería malo, y por eso son dos archivos y no uno:** el
panorámico en un teléfono es una tira de 127 px de alto. El HTML sirve uno u
otro con `<picture>` + `<source media>`; el porqué completo está en el comentario
de `mis-turnos.html`.

🔑 **Lo que dejó este caso, y NO se escribe como regla general a propósito:**
acá el tope estaba puesto en el ALTO, y sobre una foto que no se puede recortar
el alto no es libre —lo fija el ancho por la proporción—, así que ese tope sólo
se podía cumplir recortando. **Lo que se achicó fue el ancho.**

⚠️ **Pero cuál es la salida depende del caso concreto, y eso lo decidió Juan el
28-dic-2026:** acá funcionó porque la sala es ancha y el techo y el piso no
decían nada. **Con otra foto —una vertical, una con el motivo arriba— la
respuesta puede ser otra, y es una decisión artística y de diseño antes que
geométrica.** Se mira foto por foto; esto es el precedente, no la norma.

### Lo que TODAVÍA no está cerrado con las propias

- 🔴 **La CESIÓN DE USO por escrito.** Por la **Ley 11.723** el autor de una foto
  es quien la saca, no quien la encarga: la cesión *(sitio, redes, impreso y
  publicidad, sin límite de tiempo ni territorio)* tiene que figurar en el
  presupuesto o la factura del fotógrafo.
- 🔴 **El par ANTES / DESPUÉS sigue sin foto propia**, y por eso sigue fuera —
  el motivo es el Art. 53 del código de ética, explicado más abajo.

---

## Fotos de ejemplo — YA NO SE PUBLICAN, pero siguen acá

**Son de banco.** Estuvieron para que la maqueta se pudiera mirar con contenido
real en vez de con un rectángulo gris, y **las reemplazaron las propias el
28-dic-2026**. No se borran porque **los tableros de marca las siguen usando**.

| archivo | autor | fuente | licencia |
|---|---|---|---|
| `hero-ejemplo.jpg` | Brooke Balentine (@brookebalentine) | Unsplash, `xSEFkIAopxA` | Unsplash License |
| `nosotros-ejemplo.jpg` | Jonathan Borba (@jonathanborba) | Unsplash, `ctrQhye5SWs` | Unsplash License |
| `antes-ejemplo.jpg` | Ozkan Guner (@dentistozkanguner) | Unsplash, `Uyv7g3kroJM` | Unsplash License |
| `despues-ejemplo.jpg` | Tony Litvyak (@justatony) | Unsplash, `glPVwPr1FKo` | Unsplash License |
| `entrar-ejemplo.jpg` | Enio Pereira da Silva (@eniopereira) | Unsplash, `HDzusPWNtds` | Unsplash License |

⚠️ **Unsplash tiene DOS licencias y la diferencia no se ve en la foto.** Las que
publica **Getty Images** —y cualquiera marcada `plus`— son **Unsplash+**, de
suscripción paga: **no entran acá**. Al elegir `nosotros-ejemplo.jpg` la mitad
de las candidatas buenas eran de ésas y se descartaron por eso, no por la
imagen. *El dato se verifica en la ficha de la foto: `plus: true`.*

**Qué permite la Unsplash License:** usar la foto gratis, incluso con fines
comerciales, sin pedir permiso y sin atribución obligatoria. Lo que prohíbe es
vender copias sin modificar y armar con ellas un servicio que compita con
Unsplash. **Redistribuirla como parte de este proyecto está permitido**, y la
atribución va igual porque cuesta un renglón.

🔴 **LO QUE LA LICENCIA NO CUBRE, y hay que resolver antes de producción:** la
persona que aparece es identificable, y **la licencia de la foto no es lo mismo
que el permiso de esa persona**. Para publicidad de un servicio de salud hace
falta autorización de imagen. **Para una maqueta interna no hace falta; para el
sitio en el aire, sí.** Es un motivo más para que las fotos propias existan
antes de noviembre — cómo se sacan está en `brand/COMO-SACAR-LAS-FOTOS.md`.

---

## 📐 `nosotros-ejemplo.jpg` VIENE RECORTADO, y eso es a propósito *(11-sep-2026)*

El original de Unsplash es **5464 × 8192** (2:3). Acá vive recortado y reducido
a **900 × 1125**, que es **4:5 exacto** — la misma proporción del hueco que le
da el bloque «Nosotros». **Por qué se recorta el archivo en vez de dejar que lo
recorte el navegador:** con `object-fit: cover` el recorte lo decide el
navegador, siempre por el centro; recortándolo antes, **lo que se aprueba en el
tablero es exactamente lo que se ve**, y el encuadre —cara en el tercio de
arriba, corte por el antebrazo y no por las manos— es una decisión y no una
casualidad.

**Los cuatro bordes, medidos contra el marfil `#FAF7F2`:** arriba **11,82** ·
abajo **4,78** · izquierda **9,53** · derecha **15,36**. **Los cuatro pasan el
piso de 3,0**, así que esta foto no se disuelve contra la página por ningún
lado. *(La del hero da **2,92 abajo** y por eso existe el filo de 1 px del
bloque. El filo se queda igual: es una regla, no un arreglo — las fotos
definitivas las va a cargar Cecilia y un filo que aparece «cuando hace falta»
obliga a medir cada foto nueva.)*

⚠️ **LO QUE ESTA FOTO NO RESUELVE: no muestra el consultorio.** El fondo es
liso. Sirve para juzgar encuadre, peso y jerarquía del bloque; **no** para
juzgar si «Nosotros» transmite el lugar. Eso se contesta con el retrato real.

---

## 🔴 EL PAR «ANTES / DESPUÉS» ES DE DOS BOCAS DISTINTAS, Y NO SE PUBLICA

`antes-ejemplo.jpg` y `despues-ejemplo.jpg` **no son la misma persona ni el
mismo tratamiento**: son dos fotos de banco sin relación entre sí, puestas una
al lado de la otra para poder decidir **tamaño, proporción y aire** de la
sección Prueba. *Lo decidió Juan el 8-sep-2026, con el criterio de que para
juzgar la forma alcanza — y alcanza.*

**Por qué esto es más fuerte que "reemplazar por fotos propias", que es lo que
pide el resto de este archivo:** el **Código Argentino de Ética y Deontología
Dental**, en su **Art. 53**, dice que el odontólogo no puede avalar documentos
o informes *"que reflejen resultados de actuaciones profesionales que no haya
efectuado y comprobado personalmente"*. Un par antes/después publicado **es
exactamente eso**. Y el **Art. 49.3** pide que la publicidad no pueda *"dar
lugar a falsas esperanzas"*.

**En criollo: el hero con una cara de banco es un ambiente y se puede discutir;
este par publicado sería un resultado clínico fabricado.** Al desplegar van
casos propios de Cecilia, con su autorización de imagen, **o la sección va sin
el par** — que por eso se maquetó de modo que se sostenga sin él.

⚠️ **Y falta el dato que manda:** en Santa Fe el régimen de anuncios lo dicta el
**Colegio de Odontólogos por Ley 3950**, la consulta está hecha y **no
contestó**. El código de la AOA es el marco de la profesión, no el reglamento
local.

**Fuente:** Código Argentino de Ética y Deontología Dental, arts. 49 a 53 —
`legisalud.gov.ar/pdf/aoa.pdf` *(bajado y leído el 8-sep-2026; el sitio tiene
el certificado vencido y hay que forzarlo con `curl -k`)*.


---

## 🪑 `entrar-ejemplo.jpg` — POR QUÉ ES UN LUGAR Y NO UNA PERSONA *(24-sep-2026)*

Es la foto de la **pantalla ① de `reservar.html`**, y la pidió Juan: *«buscá
alguna de archivo más descriptiva, tipo una recepción, una recepcionista o algo
por el estilo»*.

**Se eligió una SALA DE ESPERA y no una recepcionista, y el motivo no es
estético:** una persona en un rol promete **personal que este consultorio puede
no tener**. Si el ejemplo muestra una recepcionista y Cecilia atiende sola, la
foto propia no puede ocupar el lugar del ejemplo y hay que rediseñar la pieza.
**Un ejemplo sirve si la definitiva puede reemplazarlo sin tocar nada.**

**Y lo que la evidencia agrega, que empuja en la misma dirección:** lo que
genera confianza en un sitio de salud son **fotos reales del lugar y del
equipo**; el banco genérico es justamente lo que se recomienda reemplazar. Eso
no invalida usarlo como ejemplo — invalida publicarlo.

**Viene RECORTADA a 16/9 en el archivo** (1200 × 675), igual que
`nosotros-ejemplo.jpg` y por el mismo motivo: el encuadre es una decisión, no
lo que le toque al navegador. El original de Unsplash es vertical (2400 × 2808)
y el recorte toma la franja media: los tres cuadros en tonos dorados —que son la paleta de CB sin buscarlo—, la lámpara cálida y la persona esperando.

🔴 **LA PRIMERA CANDIDATA SE CAYÓ Y LA CAZÓ JUAN: TENÍA UN CARTEL EN INGLÉS.**
*(Era `pxOQ-P97sA8`, de Amy Vosters: una sala de espera con un cartel que decía
«SMILE LIKE YOU MEAN IT — THE KILLERS».)* Se había declarado como limitación
—ilegible a 390, legible en pantalla grande— y **declararla no la arregla**:
un cartel en inglés de una banda de rock no es lo que dice la sala de espera de
un consultorio en Santa Fe. **Su reemplazo se eligió con esa condición
adelante, no como un empate a desempatar.**

🔑 **Y buscando el reemplazo apareció un criterio más duro que el idioma, que
vale para CUALQUIER foto de ejemplo de este proyecto: NINGUNA puede mostrar la
MARCA DE OTRO NEGOCIO.** De cuatro candidatas revisadas, **dos tenían logo
ajeno a la vista** —«CareMe®» en letras de 40 cm sobre la pared, y «KELLY
ORIENTAL AESTHETIC CLINIC» con un cartel de promoción de «$399»—. **Una maqueta
con el logo de otro consultorio adentro no es una maqueta con relleno: es la
marca de un competidor puesta en la pantalla de reserva de Cecilia.** Se
descartan sin discutir la imagen. *Dos más se cayeron por turquesa, que choca
de frente con la paleta.*

⚠️ **LO QUE ESTA FOTO SÍ ARRASTRA, declarado:**
1. **El borde de ARRIBA es pared casi blanca contra el marfil de la barra.**
   Hoy no se disuelve porque **el encabezado tiene su línea dorada de 1 px**,
   que es la que las separa. *Si esa línea se saca, este borde hay que volver a
   mirarlo.*
2. **Hay una persona identificable**, así que le corre entero el aviso de
   arriba sobre autorización de imagen: para maqueta alcanza, para el sitio en
   el aire no.
3. **La remera es fucsia**, el único color saturado de la escena y no está en
   la paleta. Es ropa, no diseño, y por eso no la descarta — pero si el día de
   mañana choca con algo, el motivo ya está escrito.

**Qué tiene que mostrar la foto DEFINITIVA:** la sala de espera o la entrada
reales, con luz cálida y sin equipamiento clínico a la vista — el paciente que
llega a esta pantalla ya decidió, y lo que necesita ver es **dónde va a ir**,
no el sillón. *Entra al brief de fotos junto con las otras.*
