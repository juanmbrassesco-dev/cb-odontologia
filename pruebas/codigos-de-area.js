// LOS CÓDIGOS DE ÁREA DE ARGENTINA — los 300, tal como los publica ENACOM.
//
// DE DÓNDE SALEN, y esto importa más que la lista: del archivo oficial
// «Indicativos interurbanos» de ENACOM, que se baja de
// https://www.enacom.gob.ar/indicativos-interurbanos_p143
// El archivo dice por dentro que fue guardado el 27 de marzo de 2024. La
// página NO publica fecha de actualización ni número de resolución: ésa es la
// única fecha que hay, y sale del archivo, no del organismo.
//
// 🔴 POR ESO ESTA LISTA AVISA, NO RECHAZA. Una copia de una lista ajena
// envejece en silencio: el día que ENACOM habilite un código nuevo, acá no va
// a estar, y bloquear con eso sería rebotarle el teléfono a un paciente real
// sin que nadie se entere. El rechazo lo sigue decidiendo el conteo de diez
// cifras, que no caduca; la lista sólo sirve para decir «ese código no lo
// reconocemos» y para mostrar de qué ciudad es.
//
// 🔑 LA LOCALIDAD ES EL CONTROL DE TIPEO DEL CÓDIGO DE ÁREA, y es la misma
// idea que la edad al lado de la fecha de nacimiento: «342» y «3422» se
// parecen tipeados, y no se parecen cuando al lado dice «SANTA FE» contra
// «SAN JUSTO». Releer lo escrito mientras el error todavía es barato.
//
// ⚠️ DE LOS 300, UNO tiene dos cifras (el 11), 38 tienen tres y 261 tienen
// cuatro — Y 49 SON PREFIJO DE OTRO: el 220 es MERLO y el 2202 es GONZALEZ
// CATAN. Por eso un número de diez cifras seguidas NO SE PUEDE REPARTIR SOLO:
// viendo «2202...» no hay manera de saber dónde termina el área. El corte lo
// tiene que poner la persona, que sí sabe cuál es el suyo.
//
//
// ─── LO QUE SE VERIFICÓ ANTES DE DARLA POR BUENA (2-ene-2027) ────────────────
//
// La lista se auditó porque se dudó de ella, no porque fallara. La duda era
// razonable: GONZALEZ CATAN, GLEW y ALEJANDRO KORN parecen barrios del
// conurbano, que marcan con el 11. **Tienen código propio**: no están en el
// AMBA. Verificado contra fuentes ajenas a ENACOM.
//
// 🔴 Y LA AUDITORÍA ENCONTRÓ ALGO QUE CONVIERTE EL «AVISA, NO RECHAZA» DE
// PRECAUCIÓN EN HECHO MEDIDO: los códigos de área argentinos YA CAMBIARON, y
// no hace mucho. En enero de 2012 la Secretaría de Comunicaciones renumeró 21
// ciudades: BARILOCHE pasó de 2944 a 294 y GENERAL ROCA de 2941 a 298, con un
// «4» que se sumó adelante del número de abonado. El motivo fue que un
// prefijo de cuatro cifras dejaba sólo 99.999 números posibles.
//
// ⚠️ CONSECUENCIA PRÁCTICA, Y ES LA RAZÓN DE QUE ESTO NO BLOQUEE: mucha gente
// sigue escribiendo el código viejo. Quien tipee 2944 va a leer «no
// reconocemos ese código de área» —que es la ayuda correcta— y su teléfono va
// a entrar igual si las diez cifras están. Si esto rechazara, le estaríamos
// cerrando la puerta a un paciente por una renumeración de 2012.
//
//
// ─── POR QUÉ NO SE USA `libphonenumber`, QUE ES LO QUE USA TODO EL MUNDO ─────
//
// La biblioteca de Google es el estándar de la industria para validar
// teléfonos, y la recomendación que aparece en todos lados. No se usa acá, y
// son DOS motivos, cada uno suficiente:
//
// ① NO SABE DECIR LA CIUDAD. El puerto de JavaScript —`libphonenumber-js`—
//    declara explícitamente que no trae geolocalización: valida la forma del
//    número y no contesta de dónde es. Justamente lo único que esta lista
//    aporta, que es el control de relectura, la biblioteca no lo da. Habría
//    que mantener la lista IGUAL, más la biblioteca encima.
//
// ② SON ~125 KB MINIFICADOS QUE NADIE DE ESTE PROYECTO PUEDE LEER. CB eligió
//    HTML, CSS y JavaScript a mano para que se entienda y se pueda arreglar.
//    La regla que la biblioteca traería —«acá van diez cifras»— ya está
//    escrita en `js/telefono.js` en treinta líneas legibles.
//
// ⬜ DONDE SÍ CONVIENE MIRARLA ES EL DÍA QUE HAYA SMS O WhatsApp. La
// recomendación unánime es guardar en **E.164** —`+543424720321`, con el país
// adelante— y acá se guardan diez cifras peladas. Para correo y para llamar
// desde Santa Fe da igual; para un proveedor de mensajería, no. Es deuda
// anotada, no un error de hoy.


const CODIGOS_DE_AREA = {
  '11': 'AMBA',
  '220': 'MERLO (PROV. BUENOS AIRES)',
  '221': 'LA PLATA',
  '223': 'MAR DEL PLATA',
  '230': 'PILAR (PROV. BUENOS AIRES)',
  '236': 'JUNIN (PROV. BUENOS AIRES)',
  '237': 'MORENO',
  '249': 'TANDIL',
  '260': 'SAN RAFAEL (PROV. MENDOZA)',
  '261': 'MENDOZA',
  '263': 'SAN MARTIN (PROV. MENDOZA)',
  '264': 'SAN JUAN',
  '266': 'SAN LUIS (PROV. SAN LUIS)',
  '280': 'TRELEW',
  '291': 'BAHIA BLANCA',
  '294': 'SAN CARLOS DE BARILOCHE',
  '297': 'COMODORO RIVADAVIA',
  '298': 'GENERAL ROCA (PROV. RIO NEGRO)',
  '299': 'NEUQUEN',
  '336': 'SAN NICOLAS',
  '341': 'ROSARIO',
  '342': 'SANTA FE',
  '343': 'PARANA',
  '345': 'CONCORDIA',
  '348': 'ESCOBAR',
  '351': 'CORDOBA',
  '353': 'VILLA MARIA',
  '358': 'RIO CUARTO',
  '362': 'RESISTENCIA',
  '364': 'PRESIDENCIA ROQUE SAENZ PEÑA',
  '370': 'FORMOSA',
  '376': 'POSADAS',
  '379': 'CORRIENTES',
  '380': 'LA RIOJA',
  '381': 'SAN MIGUEL DE TUCUMAN',
  '383': 'CATAMARCA',
  '385': 'SANTIAGO DEL ESTERO',
  '387': 'SALTA',
  '388': 'SAN SALVADOR DE JUJUY',
  '2202': 'GONZALEZ CATAN',
  '2221': 'MAGDALENA',
  '2223': 'CORONEL BRANDSEN',
  '2224': 'GLEW',
  '2225': 'ALEJANDRO KORN',
  '2226': 'CAÑUELAS',
  '2227': 'LOBOS',
  '2229': 'JUAN MARIA GUTIERREZ',
  '2241': 'CHASCOMUS',
  '2242': 'LEZAMA',
  '2243': 'GENERAL BELGRANO',
  '2244': 'LAS FLORES (PROV. BUENOS AIRES)',
  '2245': 'DOLORES (PROV. BUENOS AIRES)',
  '2246': 'SANTA TERESITA',
  '2252': 'SAN CLEMENTE DEL TUYU',
  '2254': 'PINAMAR',
  '2255': 'VILLA GESELL',
  '2257': 'MAR DE AJO',
  '2261': 'LOBERIA',
  '2262': 'NECOCHEA',
  '2264': 'LA DULCE',
  '2265': 'CORONEL VIDAL',
  '2266': 'BALCARCE',
  '2267': 'GENERAL MADARIAGA',
  '2268': 'MAIPU (PROV. BUENOS AIRES)',
  '2271': 'MONTE',
  '2272': 'NAVARRO',
  '2273': 'CARMEN DE ARECO',
  '2274': 'CARLOS SPEGAZZINI',
  '2281': 'AZUL',
  '2283': 'TAPALQUE',
  '2284': 'OLAVARRIA',
  '2285': 'LAPRIDA',
  '2286': 'GENERAL LAMADRID',
  '2291': 'MIRAMAR (PROV. BUENOS AIRES)',
  '2292': 'BENITO JUAREZ',
  '2296': 'AYACUCHO',
  '2297': 'RAUCH',
  '2302': 'GENERAL PICO',
  '2314': 'BOLIVAR',
  '2316': 'DAIREAUX',
  '2317': '9 DE JULIO (PROV. BUENOS AIRES)',
  '2320': 'JOSE C. PAZ',
  '2323': 'LUJAN (PROV. BUENOS AIRES)',
  '2324': 'MERCEDES (PROV. BUENOS AIRES)',
  '2325': 'SAN ANDRES DE GILES',
  '2326': 'SAN ANTONIO DE ARECO',
  '2331': 'REALICO',
  '2333': 'QUEMU QUEMU',
  '2334': 'EDUARDO CASTEX',
  '2335': 'CALEUFU',
  '2336': 'HUINCA RENANCO',
  '2337': 'AMERICA',
  '2338': 'VICTORICA',
  '2342': 'BRAGADO',
  '2343': 'NORBERTO DE LA RIESTRA',
  '2344': 'SALADILLO (PROV. BUENOS AIRES)',
  '2345': '25 DE MAYO (PROV. BUENOS AIRES)',
  '2346': 'CHIVILCOY',
  '2352': 'CHACABUCO',
  '2353': 'GENERAL ARENALES',
  '2354': 'VEDIA',
  '2355': 'LINCOLN',
  '2356': 'GENERAL PINTO',
  '2357': 'CARLOS TEJEDOR',
  '2358': 'LOS TOLDOS (PROV. BUENOS AIRES)',
  '2392': 'TRENQUE LAUQUEN',
  '2393': 'SALAZAR',
  '2394': 'TRES LOMAS',
  '2395': 'CARLOS CASARES',
  '2396': 'PEHUAJO',
  '2473': 'COLON (PROV. BUENOS AIRES)',
  '2474': 'SALTO',
  '2475': 'ROJAS',
  '2477': 'PERGAMINO',
  '2478': 'ARRECIFES',
  '2622': 'TUNUYAN',
  '2624': 'USPALLATA',
  '2625': 'GENERAL ALVEAR (PROV. MENDOZA)',
  '2626': 'LA PAZ (PROV. MENDOZA)',
  '2646': 'SAN AGUSTIN DEL VALLE FERTIL',
  '2647': 'JACHAL',
  '2648': 'CALINGASTA',
  '2651': 'SAN FRANCISCO DEL MONTE DE ORO',
  '2655': 'LA TOMA',
  '2656': 'TILISARAO',
  '2657': 'MERCEDES (PROV. SAN LUIS)',
  '2658': 'BUENA ESPERANZA',
  '2901': 'USHUAIA',
  '2902': 'RIO TURBIO',
  '2903': 'RIO MAYO',
  '2920': 'VIEDMA',
  '2921': 'CORONEL DORREGO',
  '2922': 'CORONEL PRINGLES',
  '2923': 'PIGÜE',
  '2924': 'DARREGUEIRA',
  '2925': 'VILLA IRIS',
  '2926': 'CORONEL SUAREZ',
  '2927': 'MEDANOS (PROV. BUENOS AIRES)',
  '2928': 'PEDRO LURO',
  '2929': 'GUAMINI',
  '2931': 'RIO COLORADO (PROV. RIO NEGRO)',
  '2932': 'PUNTA ALTA',
  '2933': 'HUANGUELEN SUR',
  '2934': 'SAN ANTONIO OESTE',
  '2935': 'RIVERA',
  '2936': 'CARHUE',
  '2940': 'INGENIERO JACOBACCI',
  '2942': 'ZAPALA',
  '2945': 'ESQUEL',
  '2946': 'CHOELE CHOEL',
  '2948': 'CHOS MALAL',
  '2952': 'GENERAL ACHA',
  '2953': 'MACACHIN',
  '2954': 'SANTA ROSA (PROV. LA PAMPA)',
  '2962': 'SAN JULIAN',
  '2963': 'PERITO MORENO',
  '2964': 'RIO GRANDE (PROV. TIERRA DEL FUEGO)',
  '2966': 'RIO GALLEGOS',
  '2972': 'SAN MARTIN DE LOS ANDES',
  '2982': 'ORENSE',
  '2983': 'TRES ARROYOS',
  '3327': 'LOPEZ CAMELO',
  '3329': 'SAN PEDRO (PROV. BUENOS AIRES)',
  '3382': 'RUFINO',
  '3385': 'LABOULAYE',
  '3387': 'BOUCHARD',
  '3388': 'GENERAL VILLEGAS',
  '3400': 'VILLA CONSTITUCION',
  '3401': 'EL TREBOL',
  '3402': 'ARROYO SECO',
  '3404': 'SAN CARLOS CENTRO',
  '3405': 'SAN JAVIER (PROV. SANTA FE)',
  '3406': 'SAN JORGE (PROV. SANTA FE)',
  '3407': 'RAMALLO',
  '3408': 'SAN CRISTOBAL',
  '3409': 'MOISES VILLE',
  '3435': 'NOGOYA',
  '3436': 'VICTORIA',
  '3437': 'LA PAZ (PROV. ENTRE RIOS)',
  '3438': 'BOVRIL',
  '3442': 'CONCEPCION DEL URUGUAY',
  '3444': 'GUALEGUAY',
  '3445': 'ROSARIO DEL TALA',
  '3446': 'GUALEGUAYCHU',
  '3447': 'COLON (PROV. ENTRE RIOS)',
  '3454': 'FEDERAL',
  '3455': 'VILLAGUAY',
  '3456': 'CHAJARI',
  '3458': 'SAN JOSE DE FELICIANO',
  '3460': 'SANTA TERESA (PROV. SANTA FE)',
  '3462': 'VENADO TUERTO',
  '3463': 'CANALS',
  '3464': 'CASILDA',
  '3465': 'FIRMAT',
  '3466': 'BARRANCAS (PROV. SANTA FE)',
  '3467': 'CRUZ ALTA',
  '3468': 'CORRAL DE BUSTOS',
  '3469': 'ACEBAL',
  '3471': 'CAÑADA DE GOMEZ',
  '3472': 'MARCOS JUAREZ',
  '3476': 'SAN LORENZO (PROV. SANTA FE)',
  '3482': 'RECONQUISTA',
  '3483': 'VERA',
  '3487': 'ZARATE',
  '3489': 'CAMPANA',
  '3491': 'CERES',
  '3492': 'RAFAELA',
  '3493': 'SUNCHALES',
  '3496': 'ESPERANZA (PROV. SANTA FE)',
  '3497': 'LLAMBI CAMPBELL',
  '3498': 'SAN JUSTO (PROV. SANTA FE)',
  '3521': 'DEAN FUNES',
  '3522': 'VILLA DE MARIA DE RIO SECO',
  '3524': 'VILLA DEL TOTORAL',
  '3525': 'JESUS MARIA',
  '3532': 'OLIVA',
  '3533': 'LAS VARILLAS',
  '3537': 'BELL VILLE',
  '3541': 'VILLA CARLOS PAZ',
  '3542': 'SALSACATE',
  '3543': 'ARGÜELLO',
  '3544': 'VILLA DOLORES',
  '3546': 'SANTA ROSA DE CALAMUCHITA',
  '3547': 'ALTA GRACIA',
  '3548': 'LA FALDA',
  '3549': 'CRUZ DEL EJE',
  '3562': 'MORTEROS',
  '3563': 'BALNEARIA',
  '3564': 'SAN FRANCISCO (PROV. CORDOBA)',
  '3571': 'RIO TERCERO',
  '3572': 'RIO SEGUNDO',
  '3573': 'VILLA DEL ROSARIO (PROV. CORDOBA)',
  '3574': 'RIO PRIMERO',
  '3575': 'LA PUERTA (PROV. CORDOBA)',
  '3576': 'ARROYITO (PROV. CORDOBA)',
  '3582': 'SAMPACHO',
  '3583': 'VICUÑA MACKENNA',
  '3584': 'LA CARLOTA',
  '3585': 'ADELIA MARIA',
  '3711': 'INGENIERO GUILLERMO N. JUAREZ',
  '3715': 'LAS LOMITAS',
  '3716': 'IBARRETA',
  '3718': 'CLORINDA',
  '3721': 'CHARADAI',
  '3725': 'GENERAL JOSE DE SAN MARTIN',
  '3731': 'CHARATA',
  '3734': 'PRESIDENCIA DE LA PLAZA',
  '3735': 'VILLA ANGELA',
  '3741': 'BERNARDO DE IRIGOYEN',
  '3743': 'PUERTO RICO',
  '3751': 'ELDORADO',
  '3754': 'LEANDRO N. ALEM (PROV. MISIONES)',
  '3755': 'OBERA',
  '3756': 'SANTO TOME',
  '3757': 'PUERTO IGUAZU',
  '3758': 'APOSTOLES',
  '3772': 'PASO DE LOS LIBRES',
  '3773': 'MERCEDES (PROV. CORRIENTES)',
  '3774': 'CURUZU CUATIA',
  '3775': 'MONTE CASEROS',
  '3777': 'GOYA',
  '3781': 'CAA CATI',
  '3782': 'SALADAS',
  '3786': 'ITUZAINGO',
  '3821': 'CHEPES',
  '3825': 'CHILECITO',
  '3826': 'CHAMICAL',
  '3827': 'AIMOGASTA',
  '3832': 'RECREO (PROV. CATAMARCA)',
  '3835': 'ANDALGALA',
  '3837': 'TINOGASTA',
  '3838': 'SANTA MARIA (PROV. CATAMARCA)',
  '3841': 'MONTE QUEMADO',
  '3843': 'QUIMILI',
  '3844': 'AÑATUYA',
  '3845': 'LORETO',
  '3846': 'TINTINA',
  '3854': 'FRIAS',
  '3855': 'SUNCHO CORRAL',
  '3856': 'OJO DE AGUA (PROV. SANTIAGO DEL ESTERO)',
  '3857': 'BANDERA',
  '3858': 'TERMAS DE RIO HONDO',
  '3861': 'NUEVA ESPERANZA',
  '3862': 'TRANCAS',
  '3863': 'MONTEROS',
  '3865': 'CONCEPCION (PROV. TUCUMAN)',
  '3867': 'TAFI DEL VALLE',
  '3868': 'CAFAYATE',
  '3869': 'RANCHILLOS',
  '3873': 'TARTAGAL (PROV. SALTA)',
  '3876': 'METAN',
  '3877': 'JOAQUIN V. GONZALEZ',
  '3878': 'ORAN',
  '3885': 'LA QUIACA',
  '3886': 'LIBERTADOR GENERAL SAN MARTIN',
  '3887': 'HUMAHUACA',
  '3888': 'SAN PEDRO (PROV. JUJUY)',
  '3891': 'LA MADRID',
  '3892': 'AMAICHA DEL VALLE',
  '3894': 'BURRUYACU',
};


/**
 * La ciudad de un código de área, o `null` si no está en la lista.
 */
function ciudadDelCodigoDeArea( codigo ) {

  return CODIGOS_DE_AREA[ codigo ] || null;
}


/**
 * Cuántas cifras le tocan al número, una vez que se sabe el área.
 *
 * En Argentina área y abonado suman SIEMPRE diez, así que el largo del número
 * es lo que sobra. Con el área conocida el aviso deja de ser «faltan cifras» y
 * pasa a ser «a SANTA FE le faltan dos», que dice dónde mirar.
 */
function cifrasDelNumero( codigo ) {

  return 10 - codigo.length;
}
