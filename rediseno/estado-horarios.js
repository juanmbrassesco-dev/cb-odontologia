/* ══════════════════════════════════════════════════════════════════════
   EL ESTADO EN VIVO DE LOS HORARIOS.

   QUÉ HACE: marca el día de hoy en la fila y escribe «Abierto ahora» o
   «Cerrado · abre el martes a las 11:00».

   POR QUÉ EXISTE: la pregunta que alguien se hace con el teléfono en la
   mano no es «¿qué horario tienen?», es «¿está abierto AHORA?». Una
   tabla la contesta sólo después de que uno busque el día de hoy y
   compare la hora. El script hace esa cuenta y entrega el resultado.

   🔴 DE DÓNDE SALEN LAS HORAS, Y ES LO ÚNICO DELICADO DE ESTE ARCHIVO:
   se LEEN DEL HTML que ya está en la página, no se escriben acá. Si
   estuvieran escritas acá serían una CUARTA copia del horario —ya hay
   tres: la tabla `horarios_base` de la base, el JSON-LD que lee Google y
   la lista visible— y una copia más es una copia más para
   desincronizar. El script parsea lo que se ve: si alguien corrige la
   lista, el estado se corrige solo.

   ⚠️ LA HORA ES LA DEL VISITANTE, no la del consultorio. Alguien que
   abra la página desde España va a leer un estado equivocado. Se acepta
   a sabiendas —el público es de Santa Fe— y queda escrito para que no
   se descubra como un bug: arreglarlo pide la zona horaria del
   consultorio, que es un dato que hoy no está en ninguna parte.
   ══════════════════════════════════════════════════════════════════════ */

( function () {

  var lista = document.getElementById( "dias" );
  var caja = document.getElementById( "estado-ahora" );

  if ( !lista || !caja ) {
    return;
  }

  var NOMBRES = [
    "domingo",
    "lunes",
    "martes",
    "miércoles",
    "jueves",
    "viernes",
    "sábado"
  ];

  /* Convierte «08:00 – 14:00» en { desde: 480, hasta: 840 }, o sea en
     minutos desde la medianoche. Comparar minutos es una resta; comparar
     textos de hora no lo es. */
  function leerFranja ( texto ) {
    var partes = texto.split( /[–-]/ );

    if ( partes.length !== 2 ) {
      return null;
    }

    function aMinutos ( t ) {
      var hm = t.trim().split( ":" );
      return ( parseInt( hm[ 0 ], 10 ) * 60 ) + parseInt( hm[ 1 ], 10 );
    }

    return {
      desde: aMinutos( partes[ 0 ] ),
      hasta: aMinutos( partes[ 1 ] )
    };
  }

  /* El horario completo, leído de la lista visible: un arreglo por día
     de la semana, cada uno con sus franjas. */
  var semana = {};

  Array.prototype.forEach.call( lista.children, function ( fila ) {
    var dia = parseInt( fila.getAttribute( "data-dia" ), 10 );
    var franjas = [];

    Array.prototype.forEach.call(
      fila.querySelectorAll( ".franja" ),
      function ( f ) {
        var r = leerFranja( f.textContent );

        if ( r ) {
          franjas.push( r );
        }
      }
    );

    semana[ dia ] = {
      fila: fila,
      franjas: franjas
    };
  } );

  var ahora = new Date();
  var hoy = ahora.getDay();
  var minutos = ( ahora.getHours() * 60 ) + ahora.getMinutes();

  /* ── Marcar el día de hoy ── */
  if ( semana[ hoy ] ) {
    semana[ hoy ].fila.classList.add( "hoy" );
  }

  /* ── ¿Está abierto? ── */
  var abierto = false;

  if ( semana[ hoy ] ) {
    semana[ hoy ].franjas.forEach( function ( f ) {
      if ( minutos >= f.desde && minutos < f.hasta ) {
        abierto = true;
      }
    } );
  }

  /* ── Si está cerrado: cuándo vuelve a abrir ──
     Se recorren los siete días siguientes empezando por hoy. El primero
     que tenga una franja que todavía no pasó es la respuesta. */
  function proximaApertura () {
    for ( var salto = 0; salto < 8; salto++ ) {
      var dia = ( hoy + salto ) % 7;
      var datos = semana[ dia ];

      if ( !datos ) {
        continue;
      }

      for ( var i = 0; i < datos.franjas.length; i++ ) {
        var f = datos.franjas[ i ];

        if ( salto > 0 || minutos < f.desde ) {
          return {
            dia: dia,
            salto: salto,
            minuto: f.desde
          };
        }
      }
    }

    return null;
  }

  function comoHora ( m ) {
    var h = Math.floor( m / 60 );
    var min = m % 60;
    return h + ":" + ( min < 10 ? "0" : "" ) + min;
  }

  var texto = caja.querySelector( ".estado-texto" );

  if ( abierto ) {
    caja.classList.add( "abierto" );
    texto.textContent = "Abierto ahora";
  }
  else {
    caja.classList.add( "cerrado" );

    var prox = proximaApertura();

    if ( prox === null ) {
      texto.textContent = "Cerrado ahora";
    }
    else if ( prox.salto === 0 ) {
      texto.textContent = "Cerrado · abre hoy a las " + comoHora( prox.minuto );
    }
    else if ( prox.salto === 1 ) {
      texto.textContent = "Cerrado · abre mañana a las " + comoHora( prox.minuto );
    }
    else {
      texto.textContent = "Cerrado · abre el " + NOMBRES[ prox.dia ] +
                          " a las " + comoHora( prox.minuto );
    }
  }

} )();
