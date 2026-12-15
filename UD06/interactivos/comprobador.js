/* Comprobador de apps de App Inventor (.aia) de la UD06.
   Lo usan interactivos/comprobador.html y la versión del profesor (profesorado/aules/UD06/corregir.html).
   Las pruebas automáticas están en img/src/pruebas_comprobador.py.

   1. ZIP       Un .aia es un archivo ZIP: componentes en Screen1.scm (JSON) y bloques en Screen1.bky (XML).
   2. Modelo    leerAia junta todas las pantallas en un modelo (componentes, bloques, archivos).
   3. Ayudas    Funciones para buscar eventos, llamadas, variables...
   4. Retos     Las comprobaciones de cada sesión.
   5. Pantalla  La página del alumnado.

   Los nombres internos de App Inventor están en inglés (Click, Text, Speak...); la interfaz en
   castellano los traduce. En las pistas se usan los nombres que ve el alumnado.
*/
'use strict';

/* =====================================================================
   1. ZIP
   ===================================================================== */
async function leerZip(buf) {
  const v = new DataView(buf), u8 = new Uint8Array(buf);
  let fin = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 66000); i--) {
    if (v.getUint32(i, true) === 0x06054b50) { fin = i; break; }
  }
  if (fin < 0) throw new Error('nozip');
  const total = v.getUint16(fin + 10, true);
  let p = v.getUint32(fin + 16, true);
  const dec = new TextDecoder();
  const entradas = new Map();
  for (let k = 0; k < total; k++) {
    if (v.getUint32(p, true) !== 0x02014b50) throw new Error('nozip');
    const metodo = v.getUint16(p + 10, true), tam = v.getUint32(p + 20, true);
    const ln = v.getUint16(p + 28, true), le = v.getUint16(p + 30, true), lc = v.getUint16(p + 32, true);
    const local = v.getUint32(p + 42, true);
    entradas.set(dec.decode(u8.subarray(p + 46, p + 46 + ln)), { metodo, tam, local });
    p += 46 + ln + le + lc;
  }
  async function texto(nombre) {
    const e = entradas.get(nombre);
    if (!e) return null;
    const ini = e.local + 30 + v.getUint16(e.local + 26, true) + v.getUint16(e.local + 28, true);
    const datos = u8.subarray(ini, ini + e.tam);
    if (e.metodo === 0) return dec.decode(datos);
    const s = new Blob([datos]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return dec.decode(await new Response(s).arrayBuffer());
  }
  return { tiene: n => entradas.has(n), texto, nombres: () => [...entradas.keys()] };
}

/* =====================================================================
   2. MODELO
   ===================================================================== */
async function analizar(buf, nombreArchivo) {
  const n = (nombreArchivo || '').toLowerCase();
  if (n.endsWith('.apk')) throw new Error('apk');
  if (n.endsWith('.aab')) throw new Error('apk');
  const zip = await leerZip(buf);
  const nombres = zip.nombres();
  const scms = nombres.filter(x => /^src\/.+\.scm$/.test(x));
  if (!scms.length) throw new Error(nombres.some(x => x.endsWith('.xml') && x.startsWith('word/')) || nombres.includes('content.xml') ? 'otro' : 'noaia');
  const m = { proyecto: '', pantallas: [], comps: [], archivos: [], bloques: [], props: {} };
  const props = await zip.texto('youngandroidproject/project.properties');
  if (props) props.split('\n').forEach(l => { const i = l.indexOf('='); if (i > 0) m.props[l.slice(0, i).trim()] = l.slice(i + 1).trim(); });
  m.proyecto = m.props.name || (scms[0].split('/').slice(-2, -1)[0]);
  m.archivos = nombres.filter(x => x.startsWith('assets/') && !x.endsWith('/')).map(x => x.slice(7));
  for (const ruta of scms) {
    const pantalla = ruta.split('/').pop().replace(/\.scm$/, '');
    const t = await zip.texto(ruta);
    const json = JSON.parse(t.replace(/^#\|\s*\$JSON\s*/, '').replace(/\|#\s*$/, ''));
    const comps = [];
    (function rec(c, padre) {
      comps.push({ tipo: c.$Type, nombre: c.$Name, props: c, padre, pantalla });
      (c.$Components || []).forEach(h => rec(h, c.$Name));
    })(json.Properties, null);
    const bky = await zip.texto(ruta.replace(/\.scm$/, '.bky'));
    let raiz = null;
    if (bky && bky.trim()) {
      raiz = new DOMParser().parseFromString(bky, 'application/xml');
      if (raiz.getElementsByTagName('parsererror').length) raiz = null;
    }
    const arriba = raiz ? [...raiz.documentElement.children].filter(e => e.localName === 'block' && e.getAttribute('disabled') !== 'true') : [];
    m.pantallas.push({ nombre: pantalla, comps, arriba });
    m.comps.push(...comps);
    m.bloques.push(...arriba);
  }
  m.pantallas.sort((a, b) => (a.nombre === 'Screen1' ? -1 : b.nombre === 'Screen1' ? 1 : a.nombre.localeCompare(b.nombre)));
  return m;
}

/* =====================================================================
   3. AYUDAS
   ===================================================================== */
const ok = (cond, pista) => ({ ok: !!cond, pista: cond ? '' : pista });
const mut = b => [...b.children].find(e => e.localName === 'mutation');
const att = (b, a) => { const x = mut(b); return x ? x.getAttribute(a) : null; };
const campo = (b, nombre) => { const f = [...b.children].find(e => e.localName === 'field' && e.getAttribute('name') === nombre); return f ? f.textContent : null; };
const hijoValor = (b, nombre) => { const v = [...b.children].find(e => (e.localName === 'value' || e.localName === 'statement') && e.getAttribute('name') === nombre); return v ? [...v.children].find(e => e.localName === 'block') : null; };
/** El bloque y todos los que lleva dentro (también los de debajo, unidos con «next»), sin los desactivados. */
function todos(b) {
  if (!b) return [];
  if (Array.isArray(b)) return b.flatMap(todos);
  return [b, ...b.getElementsByTagName('block')].filter(x => x.getAttribute('disabled') !== 'true');
}
const tipos = (m, t) => m.comps.filter(c => c.tipo === t);
const comp = (m, nombre) => m.comps.find(c => c.nombre === nombre);
const tipoDe = (m, nombre) => (comp(m, nombre) || {}).tipo;
function eventos(m, tipoComp, ev) {
  return m.bloques.filter(b => b.getAttribute('type') === 'component_event' && (!tipoComp || att(b, 'component_type') === tipoComp) && (!ev || att(b, 'event_name') === ev));
}
const instancia = b => att(b, 'instance_name');
function llamadas(donde, tipoComp, metodo) {
  return todos(donde).filter(b => b.getAttribute('type') === 'component_method' && (!tipoComp || att(b, 'component_type') === tipoComp) && (!metodo || att(b, 'method_name') === metodo));
}
function pone(donde, tipoComp, prop) {
  return todos(donde).filter(b => b.getAttribute('type') === 'component_set_get' && att(b, 'set_or_get') === 'set' && (!tipoComp || att(b, 'component_type') === tipoComp) && (!prop || att(b, 'property_name') === prop));
}
function toma(donde, tipoComp, prop) {
  return todos(donde).filter(b => b.getAttribute('type') === 'component_set_get' && att(b, 'set_or_get') === 'get' && (!tipoComp || att(b, 'component_type') === tipoComp) && (!prop || att(b, 'property_name') === prop));
}
const deTipo = (donde, t) => todos(donde).filter(b => b.getAttribute('type') === t);
const globales = m => m.bloques.filter(b => b.getAttribute('type') === 'global_declaration');
const nombreGlobal = b => campo(b, 'NAME');
function usosGlobal(donde, nombre, tipo) {
  return todos(donde).filter(b => (!tipo || b.getAttribute('type') === tipo) && /^lexical_variable_(get|set)$/.test(b.getAttribute('type')) && campo(b, 'VAR') === 'global ' + nombre);
}
const ponGlobal = (donde, nombre) => usosGlobal(donde, nombre, 'lexical_variable_set');
const procedimientos = m => m.bloques.filter(b => /^procedures_def/.test(b.getAttribute('type')));
function llamadasProc(donde, nombre) {
  return todos(donde).filter(b => /^procedures_call/.test(b.getAttribute('type')) && (!nombre || campo(b, 'PROCNAME') === nombre));
}
/** Un evento y los procedimientos a los que llama (una vez cada uno). */
function conProcs(m, b) {
  const vistos = new Set(), lista = [b];
  for (let i = 0; i < lista.length; i++) {
    llamadasProc(lista[i]).forEach(c => {
      const n = campo(c, 'PROCNAME');
      if (vistos.has(n)) return;
      vistos.add(n);
      const def = procedimientos(m).find(d => campo(d, 'NAME') === n);
      if (def) lista.push(def);
    });
  }
  return lista;
}
const textos = donde => deTipo(donde, 'text').map(b => campo(b, 'TEXT') || '');
const numeros = donde => deTipo(donde, 'math_number').map(b => Number(campo(b, 'NUM')));
const ifs = donde => deTipo(donde, 'controls_if');
const elseifs = b => Number(att(b, 'elseif') || 0);
const tieneElse = b => att(b, 'else') === '1';
const param = (donde, nombre) => todos(donde).filter(b => b.getAttribute('type') === 'lexical_variable_get' && campo(b, 'VAR') === nombre);
const nombreUI = { Button: 'Botón', Label: 'Etiqueta', TextBox: 'CampoDeTexto', Image: 'Imagen', Canvas: 'Lienzo', ImageSprite: 'SpriteImagen', Ball: 'Pelota', Clock: 'Reloj', TinyDB: 'TinyBD', ListView: 'VisorDeLista', Sound: 'Sonido', Player: 'Reproductor', TextToSpeech: 'TextoAVoz', SpeechRecognizer: 'ReconocimientoDeVoz', AccelerometerSensor: 'SensorAcelerómetro', OrientationSensor: 'SensorDeOrientación', Notifier: 'Notificador', HorizontalArrangement: 'DisposiciónHorizontal', VerticalArrangement: 'DisposiciónVertical', Slider: 'Deslizador', ListPicker: 'SelectorDeLista', Form: 'Pantalla', DatePicker: 'SelectorDeFecha' };
const ui = t => nombreUI[t] || t;
/** Eventos Clic de botones que contienen algo (función sobre el evento con sus procedimientos). */
const clics = (m, f) => eventos(m, 'Button', 'Click').filter(b => !f || f(conProcs(m, b)));
const uno = l => l.length > 0;
/** Variables globales que se cambian dentro de un trozo. */
const globalesCambiadas = donde => [...new Set(deTipo(donde, 'lexical_variable_set').map(b => campo(b, 'VAR')).filter(v => v && v.startsWith('global ')).map(v => v.slice(7)))];
/** ¿Hay un bloque de suma/resta que use esa variable? */
function cambiaConCuenta(donde, nombre, tipo) {
  return ponGlobal(donde, nombre).some(s => deTipo(hijoValor(s, 'VALUE'), tipo).some(op => usosGlobal(op, nombre, 'lexical_variable_get').length));
}

/** '+' si alguna asignación suma a la variable, '-' si resta (o suma un negativo). */
function sentido(sets, nombre) {
  for (const s of sets) {
    const v = hijoValor(s, 'VALUE');
    if (!v || !usosGlobal(v, nombre, 'lexical_variable_get').length) continue;
    if (v.getAttribute('type') === 'math_subtract') return '-';
    if (v.getAttribute('type') === 'math_add') return numeros(v).some(x => x < 0) ? '-' : '+';
  }
  return null;
}

/* =====================================================================
   4. RETOS
   ===================================================================== */
const RETOS = {};
function reto(id, titulo, proyecto, comprobaciones, extras = []) { RETOS[id] = { titulo, proyecto, comprobaciones, extras }; }
const C = (id, texto, f) => ({ id, texto, f });

// ---------------------------------------------------------------- S01 Mi mascota
reto('01', '1. Mi mascota', 'MiMascota', [
  C('boton-imagen', 'Hay un <b>Botón</b> con la foto de la mascota', m => {
    const b = tipos(m, 'Button');
    return ok(b.some(x => x.props.Image), b.length ? 'Selecciona el botón y, en Propiedades, elige la foto en <b>Imagen</b> (antes súbela en <b>Medios</b>).' : 'Arrastra un <b>Botón</b> desde la Paleta (Interfaz de usuario).');
  }),
  C('sonido', 'Hay un componente <b>Sonido</b> con el maullido', m => {
    const s = tipos(m, 'Sound');
    return ok(s.some(x => x.props.Source), s.length ? 'Selecciona el Sonido y elige el archivo en su propiedad <b>Origen</b>.' : 'Añade un <b>Sonido</b> (cajón Medios). Aparece debajo del móvil, en «Componentes no visibles».');
  }),
  C('titulo', 'Has cambiado el <b>título</b> de la pantalla', m => {
    const s = m.comps.find(c => c.tipo === 'Form' && c.nombre === 'Screen1');
    return ok(s && s.props.Title && s.props.Title !== 'Screen1', 'Selecciona <b>Screen1</b> y cambia su propiedad <b>Título</b>.');
  }),
  C('nombre', 'El botón tiene un <b>nombre</b> que explica qué es', m => ok(tipos(m, 'Button').some(b => !/^Button\d+$/.test(b.nombre)),
    'Selecciona el botón, pulsa <b>Cambiar nombre</b> (debajo de la lista de Componentes) y llámalo, por ejemplo, <b>BotónGato</b>.')),
  C('clic-sonido', 'Al pulsar el botón suena: <b>cuando … .Clic</b> → <b>llamar … .Reproducir</b>', m => {
    const c = clics(m);
    return ok(c.some(b => uno(llamadas(b, 'Sound', 'Play'))), c.length ? 'Dentro del bloque «cuando … .Clic» falta «llamar Sonido.Reproducir».' : 'Haz clic en el botón (en Bloques) y arrastra el bloque dorado «cuando … .Clic».');
  }),
  C('vibrar', 'Al pulsar, el móvil <b>vibra</b>', m => ok(clics(m).some(b => uno(llamadas(b, 'Sound', 'Vibrate'))),
    'Añade «llamar Sonido.Vibrar» dentro del clic, con un número de milisegundos (300 = 0,3 segundos).')),
], [
  C('largo', 'Ampliación: el gato ronronea con un <b>clic largo</b>', m => ok(uno(eventos(m, 'Button', 'LongClick')), 'Busca el bloque «cuando … .ClicLargo» en tu botón.')),
  C('agitar', 'Ampliación: reacciona al <b>agitar</b> el móvil', m => ok(uno(eventos(m, 'AccelerometerSensor', 'Shaking')), 'Añade un SensorAcelerómetro (cajón Sensores) y usa «cuando … .Agitar».')),
]);

// ---------------------------------------------------------------- S02 Loro políglota
function botonesQueHablan(m) {
  return clics(m, d => uno(llamadas(d, 'TextToSpeech', 'Speak')));
}
reto('02', '2. El loro políglota', 'LoroPoliglota', [
  C('campo', 'Hay un <b>CampoDeTexto</b> para escribir la frase', m => ok(uno(tipos(m, 'TextBox')), 'Arrastra un CampoDeTexto (Interfaz de usuario).')),
  C('voz', 'Hay un componente <b>TextoAVoz</b>', m => ok(uno(tipos(m, 'TextToSpeech')), 'Arrastra un TextoAVoz desde el cajón Medios.')),
  C('tres', 'Al menos <b>3 botones</b> hacen hablar al loro', m => {
    const n = botonesQueHablan(m).length;
    return ok(n >= 3, `Ahora hablan ${n} botones. Cada botón necesita su «cuando … .Clic» con «llamar TextoAVoz.Hablar».`);
  }),
  C('frase', 'El loro dice <b>lo que escribes</b> en el campo', m => {
    const b = botonesQueHablan(m);
    return ok(b.length && b.every(e => llamadas(e, 'TextToSpeech', 'Speak').some(s => uno(toma(s, 'TextBox', 'Text')))),
      'En el hueco «mensaje» de Hablar pon el bloque verde claro «CampoFrase.Texto» (está en el cajón del campo de texto).');
  }),
  C('idioma', 'Cada botón <b>cambia el idioma</b> antes de hablar', m => {
    const b = botonesQueHablan(m);
    return ok(b.length && b.every(e => uno(pone(e, 'TextToSpeech', 'Language'))), 'Antes de Hablar, pon «poner TextoAVoz.Idioma como “en”» (o el idioma de ese botón).');
  }),
  C('codigos', 'Hay al menos <b>3 idiomas distintos</b> con códigos de dos letras (es, en, fr…)', m => {
    const cods = new Set(pone(m.bloques, 'TextToSpeech', 'Language').flatMap(s => textos(s)).map(t => t.trim().toLowerCase()));
    const buenos = [...cods].filter(c => /^[a-z]{2}$/.test(c));
    return ok(buenos.length >= 3, cods.size ? `Códigos encontrados: ${esc([...cods].join(', ')) || 'ninguno'}. Usa dos letras: es, en, fr, ca, it, de, pt…` : 'Escribe el código del idioma en el bloque de texto rosa.');
  }),
], [
  C('tono', 'Ampliación: voz de pito o de ogro con un <b>Deslizador</b>', m => ok(uno(pone(m.bloques, 'TextToSpeech', 'Pitch')), 'Usa «cuando Deslizador.PosiciónCambiada» y pon TextoAVoz1.Elevación como «tomar posiciónDelPulsador».')),
  C('dictar', 'Ampliación: <b>dictar</b> la frase con la voz', m => ok(uno(llamadas(m.bloques, 'SpeechRecognizer', 'GetText')), 'Añade ReconocimientoDeVoz (cajón Medios) y llama a ObtenerTexto.')),
]);

// ---------------------------------------------------------------- S03 Pizarra mágica
reto('03', '3. La pizarra mágica', 'PizarraMagica', [
  C('lienzo', 'Hay un <b>Lienzo</b> para dibujar', m => ok(uno(tipos(m, 'Canvas')), 'Arrastra un Lienzo (cajón Dibujo y animación) y pon su Alto y Ancho en «Ajustar al contenedor».')),
  C('arrastrar', 'Al arrastrar el dedo se dibuja una línea (<b>Arrastrado</b> → <b>DibujarLínea</b>)', m => {
    const e = eventos(m, 'Canvas', 'Dragged');
    return ok(e.some(b => uno(llamadas(b, 'Canvas', 'DrawLine'))), e.length ? 'Dentro de «cuando Lienzo.Arrastrado» falta «llamar Lienzo.DibujarLínea».' : 'Usa el bloque «cuando Lienzo.Arrastrado».');
  }),
  C('params', 'La línea va del punto anterior al actual (<b>XPrevio, YPrevio, XActual, YActual</b>)', m => {
    const d = eventos(m, 'Canvas', 'Dragged').flatMap(b => llamadas(b, 'Canvas', 'DrawLine'));
    return ok(d.some(l => ['prevX', 'prevY', 'currentX', 'currentY'].every(n => uno(param(l, n)))),
      'Pasa el ratón por encima de «XPrevio» en el evento y arrastra «tomar XPrevio» a x1. Igual con YPrevio → y1, XActual → x2, YActual → y2.');
  }),
  C('colores', 'Al menos <b>2 botones</b> cambian el color de pintura', m => {
    const n = clics(m, d => uno(pone(d, 'Canvas', 'PaintColor'))).length;
    return ok(n >= 2, `Ahora ${n}. En cada botón: «poner Lienzo1.Color como» y un color del cajón Colores.`);
  }),
  C('borrar', 'Un botón <b>borra</b> la pizarra (Limpiar)', m => ok(clics(m, d => uno(llamadas(d, 'Canvas', 'Clear'))).length, 'En el clic del botón Borrar: «llamar Lienzo.Limpiar».')),
  C('puntos', 'Al tocar se dibuja un punto (<b>Tocado</b> → <b>DibujarCírculo</b>)', m => ok(eventos(m, 'Canvas', 'Touched').some(b => uno(llamadas(b, 'Canvas', 'DrawCircle'))),
    'Usa «cuando Lienzo.Tocado» con «llamar Lienzo.DibujarCírculo» en x, y, radio 4 y relleno verdadero.')),
], [
  C('grosor', 'Ampliación: el grosor cambia con un <b>Deslizador</b>', m => ok(uno(pone(m.bloques, 'Canvas', 'LineWidth')), 'Pon Lienzo1.AnchoDeLínea como «tomar posiciónDelPulsador».')),
  C('agitar', 'Ampliación: <b>agitar</b> para borrar', m => ok(eventos(m, 'AccelerometerSensor', 'Shaking').some(b => uno(llamadas(b, 'Canvas', 'Clear'))), 'SensorAcelerómetro.Agitar → Lienzo.Limpiar.')),
]);

// ---------------------------------------------------------------- S04 Tira y afloja
function varsJuego(m) {
  // variables que cambian dentro de clics de botones
  const porVar = {};
  clics(m).forEach(b => globalesCambiadas(conProcs(m, b)).forEach(v => { (porVar[v] = porVar[v] || []).push(b); }));
  return porVar;
}
reto('04', '4. Tira y afloja', 'TiraYAfloja', [
  C('pelota', 'Hay un <b>Lienzo</b> con una <b>Pelota</b> (el nudo de la cuerda)', m => ok(uno(tipos(m, 'Canvas')) && (uno(tipos(m, 'Ball')) || uno(tipos(m, 'ImageSprite'))),
    'Arrastra un Lienzo y, dentro de él, una Pelota (cajón Dibujo y animación).')),
  C('variable', 'Hay una <b>variable global</b> que empieza en un número', m => ok(globales(m).some(g => { const v = hijoValor(g, 'VALUE'); return v && v.getAttribute('type') === 'math_number'; }),
    'Cajón Variables → «inicializar global … como» y encájale un 0 del cajón Matemáticas. Ponle un nombre: posicion.')),
  C('dos', 'Los <b>dos botones</b> cambian la misma variable: uno suma y otro resta', m => {
    const bien = globales(m).map(nombreGlobal).some(v => {
      const sentidos = new Set(clics(m).map(b => sentido(ponGlobal(conProcs(m, b), v), v)).filter(Boolean));
      return sentidos.has('+') && sentidos.has('-');
    });
    return ok(bien, 'Azul: «poner global posicion a (tomar global posicion + 1)». Rojo: igual, pero con «−» (resta).');
  }),
  C('mueve', 'Al tirar, la <b>pelota se mueve</b> según la variable', m => {
    const mov = clics(m).some(b => pone(conProcs(m, b), 'Ball', 'Y').concat(pone(conProcs(m, b), 'ImageSprite', 'Y'), llamadas(conProcs(m, b), 'Ball', 'MoveTo'))
      .some(s => deTipo(s, 'lexical_variable_get').some(g => (campo(g, 'VAR') || '').startsWith('global '))));
    return ok(mov, 'Después de cambiar la variable, pon «poner Nudo.Y como 136 + posicion × 12».');
  }),
  C('ganar', 'Un <b>si</b> comprueba si alguien ha llegado a la meta', m => ok(clics(m).some(b => ifs(conProcs(m, b)).some(i => uno(deTipo(hijoValor(i, 'IF0'), 'lexical_variable_get')))),
    'Dentro del clic: «si posicion = 10 entonces…» (el bloque = está en Matemáticas).')),
  C('fin', 'Al ganar se <b>desactivan</b> los botones', m => ok(ifs(m.bloques).some(i => pone(i, 'Button', 'Enabled').some(s => textos(s).length === 0 && deTipo(s, 'logic_boolean').some(x => campo(x, 'BOOL') === 'FALSE'))),
    'Dentro del «si»: «poner BotónAzul.Habilitado como falso» y lo mismo con BotónRojo.')),
  C('revancha', 'Un botón de <b>revancha</b> vuelve a poner la variable a 0', m => ok(clics(m).some(b => deTipo(b, 'lexical_variable_set').some(s => { const v = hijoValor(s, 'VALUE'); return v && v.getAttribute('type') === 'math_number' && Number(campo(v, 'NUM')) === 0; })),
    'En el clic de Revancha: «poner global posicion a 0», el nudo al centro y los botones habilitados.')),
], [
  C('victoria', 'Ampliación: suena una <b>fanfarria</b> al ganar', m => ok(ifs(m.bloques).some(i => uno(llamadas(i, 'Sound', 'Play'))), 'Sube victoria.wav, añade un Sonido y llama a Reproducir dentro del «si».')),
  C('mejor3', 'Ampliación: <b>al mejor de 3</b> (variables de partidas ganadas)', m => ok(globales(m).length >= 3, 'Crea dos variables más (ganadasAzul, ganadasRojo) y súmales 1 al ganar.')),
]);

// ---------------------------------------------------------------- S05 Duelo de reflejos
reto('05', '5. Duelo de reflejos', 'DueloDeReflejos', [
  C('reloj', 'Hay un <b>Reloj</b> que empieza <b>parado</b>', m => {
    const r = tipos(m, 'Clock');
    return ok(r.some(x => x.props.TimerEnabled === 'False'), r.length ? 'En las propiedades del Reloj, desmarca <b>TemporizadorHabilitado</b> y pon <b>IntervaloDelTemporizador</b> en 3000.' : 'Añade un Reloj (cajón Sensores).');
  }),
  C('vars', 'Hay variables para el <b>estado</b> y los <b>puntos</b> de cada jugador', m => ok(globales(m).length >= 3, `Tienes ${globales(m).length} variables globales. Necesitas estado, puntosAzul y puntosRojo.`)),
  C('empezar', 'Al pulsar el semáforo, se <b>pone en marcha el reloj</b>', m => ok(clics(m).some(b => pone(b, 'Clock', 'TimerEnabled').some(s => deTipo(s, 'logic_boolean').some(x => campo(x, 'BOOL') === 'TRUE'))),
    'En el clic del semáforo: «poner Reloj1.TemporizadorHabilitado como verdadero».')),
  C('verde', 'Cuando salta el reloj, el semáforo se pone <b>verde</b>', m => {
    const t = eventos(m, 'Clock', 'Timer');
    return ok(t.some(b => uno(pone(b, 'Button', 'BackgroundColor')) || uno(pone(b, null, 'BackgroundColor'))) && t.some(b => globalesCambiadas(b).length),
      t.length ? 'Dentro de «cuando Reloj1.Temporizador»: estado a “verde”, color verde y parar el reloj.' : 'Usa el bloque «cuando Reloj1.Temporizador».');
  }),
  C('sinosi', 'Cada jugador usa <b>si / si no, si</b> para saber si gana o ha hecho salida falsa', m => {
    const n = clics(m, d => ifs(d).some(i => elseifs(i) >= 1 || ifs(hijoValor(i, 'ELSE')).length)).length;
    return ok(n >= 2, `Ahora ${n} botones. Pulsa la rueda azul del «si» y arrastra «si no, si» dentro. Hazlo en los dos botones de jugador.`);
  }),
  C('falsa', 'Una <b>salida falsa</b> para el reloj', m => ok(clics(m, d => uno(ifs(d))).some(b => pone(b, 'Clock', 'TimerEnabled').some(s => deTipo(s, 'logic_boolean').some(x => campo(x, 'BOOL') === 'FALSE'))),
    'En la rama «si no, si estado = esperando», pon «Reloj1.TemporizadorHabilitado como falso».')),
  C('marcador', 'Cada jugador ve <b>sus puntos</b> en su etiqueta', m => {
    // vale la versión nueva (una etiqueta por jugador) y la antigua (una sola etiqueta con unir y las dos variables)
    const s = pone(m.bloques, 'Label', 'Text').filter(x => uno(deTipo(x, 'lexical_variable_get')));
    return ok(new Set(s.map(instancia)).size >= 2 || s.some(x => deTipo(x, 'lexical_variable_get').length >= 2),
      '«poner EtiquetaPuntosAzul.Texto como tomar global puntosAzul», y lo mismo con el rojo. Ojo: en la salida falsa el punto es del rival, así que cambia <b>su</b> etiqueta.');
  }),
], [
  C('reaccion', 'Ampliación: muestra el <b>tiempo de reacción</b> en milisegundos', m => ok(uno(llamadas(m.bloques, 'Clock', 'SystemTime')), 'Guarda «llamar Reloj1.HoraDelSistema» al ponerse verde y réstalo al pulsar.')),
  C('azar', 'Ampliación: la espera es <b>al azar</b>', m => ok(pone(m.bloques, 'Clock', 'TimerInterval').some(s => uno(deTipo(s, 'math_random_int'))), 'Lo verás en la sesión 6: «entero aleatorio entre 1000 y 5000».')),
]);

// ---------------------------------------------------------------- S06 El dado codicioso
reto('06', '6. El dado codicioso', 'DadoCodicioso', [
  C('dados', 'Hay una <b>Imagen</b> y has subido las 6 caras del dado', m => {
    const faltan = [1, 2, 3, 4, 5, 6].filter(i => !m.archivos.includes(`dado${i}.png`));
    return ok(uno(tipos(m, 'Image')) && !faltan.length, faltan.length ? `Faltan en Medios: ${faltan.map(i => 'dado' + i + '.png').join(', ')}.` : 'Añade un componente Imagen.');
  }),
  C('azar', 'Se tira el dado con un <b>entero aleatorio entre 1 y 6</b>', m => ok(deTipo(m.bloques, 'math_random_int').some(b => {
    const d = hijoValor(b, 'FROM'), h = hijoValor(b, 'TO');
    return d && h && Number(campo(d, 'NUM')) === 1 && Number(campo(h, 'NUM')) === 6;
  }), 'Cajón Matemáticas → «entero aleatorio entre 1 y 6». Guárdalo en la variable dado.')),
  C('imagen', 'La imagen cambia con <b>unir</b> “dado” + número + “.png”', m => ok(pone(m.bloques, 'Image', 'Picture').some(s => uno(deTipo(s, 'text_join')) && textos(s).some(t => /\.png$/i.test(t))),
    '«poner ImagenDado.Foto como unir “dado” (tomar global dado) “.png”».')),
  C('uno', 'Un <b>si</b> comprueba si ha salido un <b>1</b>', m => ok(ifs(m.bloques).some(i => numeros(hijoValor(i, 'IF0')).includes(1) && uno(deTipo(hijoValor(i, 'IF0'), 'lexical_variable_get'))),
    '«si tomar global dado = 1 entonces …» (pierde el turno) «si no …» (suma los puntos).')),
  C('turno', 'Una variable dice <b>a quién le toca</b> y va cambiando', m => ok(globales(m).map(nombreGlobal).some(v => {
    const valores = new Set(ponGlobal(m.bloques, v).map(s => { const x = hijoValor(s, 'VALUE'); return x ? x.getAttribute('type') + ':' + (campo(x, 'TEXT') ?? campo(x, 'NUM')) : ''; }).filter(x => /^(text|math_number):/.test(x)));
    return valores.size >= 2 && ifs(m.bloques).some(i => usosGlobal(hijoValor(i, 'IF0'), v, 'lexical_variable_get').length);
  }), 'En cambiarTurno: «si turno = “AZUL” entonces poner turno a “ROJO” si no poner turno a “AZUL”».')),
  C('total', 'Al plantarse, los puntos del turno se <b>suman al total</b> de quien juega', m => ok(clics(m).some(b => globalesCambiadas(b).filter(v => cambiaConCuenta(b, v, 'math_add')).length >= 2),
    'En «cuando BotónPlantarse.Clic»: si es AZUL, totalAzul + puntosTurno; si no, totalRojo + puntosTurno.')),
  C('proc', 'Usas al menos un <b>procedimiento</b> tuyo', m => ok(procedimientos(m).some(d => uno(llamadasProc(m.bloques, campo(d, 'NAME')))),
    'Cajón Procedimientos → «como procedimiento». Ponle nombre (cambiarTurno) y úsalo con «llamar cambiarTurno».')),
  C('meta', 'Se comprueba si alguien llega a la <b>meta</b> (50 puntos)', m => ok(deTipo(m.bloques, 'math_compare').some(c => ['GTE', 'GT', 'EQ'].includes(campo(c, 'OP')) && numeros(c).some(x => x >= 10)),
    '«si totalAzul ≥ 50 o totalRojo ≥ 50 entonces Notificador.MostrarAlerta …».')),
], [
  C('triste', 'Ampliación: sale el <b>dado triste</b> cuando pierdes', m => ok(pone(m.bloques, 'Image', 'Picture').some(s => textos(s).includes('dado-triste.png')), 'Pon ImagenDado.Foto como “dado-triste.png” cuando sale un 1.')),
  C('rueda', 'Ampliación: el dado <b>rueda</b> (un reloj cambia la cara)', m => ok(eventos(m, 'Clock', 'Timer').some(b => uno(pone(b, 'Image', 'Picture'))),
    'En «cuando RelojDado.Temporizador», cambia ImagenDado.Foto por una cara al azar y, a la décima vuelta, para el reloj y llama a tirarDado.')),
]);

// ---------------------------------------------------------------- S07 Atrapa al topo
function mueveSprite(m, d) { return uno(llamadas(conProcs(m, d), 'ImageSprite', 'MoveTo')) || uno(pone(conProcs(m, d), 'ImageSprite', 'X')); }
/** Bloque de primer nivel (evento o procedimiento) que contiene a b. */
function superior(b) { while (b.parentElement && b.parentElement.localName !== 'xml') b = b.parentElement; return b; }
/** El aleatorio puede ir dentro de MoverA (rejilla) o justo antes, en el mismo procedimiento (índice de una lista). */
const moverAlAzar = b => uno(deTipo(b, 'math_random_int')) || uno(deTipo(superior(b), 'math_random_int'));
reto('07', '7. Atrapa al topo', 'AtrapaAlTopo', [
  C('topo', 'Hay un <b>Lienzo</b> con un <b>SpriteImagen</b> (el topo) con su imagen', m => ok(uno(tipos(m, 'Canvas')) && tipos(m, 'ImageSprite').some(s => s.props.Picture), 'Arrastra un SpriteImagen dentro del Lienzo y elige topo.png en su propiedad Foto.')),
  C('reloj', 'Un <b>Reloj</b> mueve el topo cada poco tiempo', m => ok(eventos(m, 'Clock', 'Timer').some(b => mueveSprite(m, b)), '«cuando RelojTopo.Temporizador» → «llamar moverTopo» (o directamente Topo.MoverA).')),
  C('azar', 'El topo aparece en un <b>agujero al azar</b>', m => ok(llamadas(m.bloques, 'ImageSprite', 'MoveTo').some(moverAlAzar), 'En x e y de MoverA usa 15 + 100 × «entero aleatorio entre 0 y 2».')),
  C('tocar', 'Al <b>tocar el topo</b> se suma un punto', m => ok(eventos(m, 'ImageSprite', 'Touched').some(b => globalesCambiadas(conProcs(m, b)).some(v => cambiaConCuenta(b, v, 'math_add'))),
    '«cuando Topo.Tocado» → «poner global puntos a puntos + 1» y actualiza la etiqueta.')),
  C('cuenta', 'Hay una <b>cuenta atrás</b>: otro reloj resta 1 al tiempo', m => ok(eventos(m, 'Clock', 'Timer').some(b => globalesCambiadas(b).some(v => cambiaConCuenta(b, v, 'math_subtract'))),
    '«cuando RelojJuego.Temporizador» (cada 1000 ms) → «poner global tiempo a tiempo − 1».')),
  C('fin', 'Al llegar a 0 se <b>paran los relojes</b>', m => ok(eventos(m, 'Clock', 'Timer').some(b => ifs(b).some(i => pone(i, 'Clock', 'TimerEnabled').length >= 1)),
    '«si tiempo = 0 entonces» poner los dos relojes con TemporizadorHabilitado falso.')),
  C('empezar', 'Un botón <b>empieza</b> la partida y pone los relojes en marcha', m => ok(clics(m).some(b => pone(b, 'Clock', 'TimerEnabled').some(s => deTipo(s, 'logic_boolean').some(x => campo(x, 'BOOL') === 'TRUE'))),
    'En el clic de Empezar: puntos a 0, tiempo a 30 y los dos relojes habilitados.')),
], [
  C('rapido', 'Ampliación: el topo va <b>cada vez más rápido</b>', m => ok(uno(pone(m.bloques, 'Clock', 'TimerInterval')), 'Resta 30 al IntervaloDelTemporizador de RelojTopo en cada acierto.')),
  C('cesped', 'Ampliación: tocar el <b>césped</b> resta puntos', m => ok(eventos(m, 'Canvas', 'Touched').some(b => uno(param(b, 'touchedAnySprite'))), 'Usa «cuando Lienzo1.Tocado» y comprueba «no cualquierSpriteTocado».')),
  C('agujeros', 'Ampliación: los agujeros están en <b>listas</b> y el topo sale en uno al azar', m => ok(llamadas(m.bloques, 'ImageSprite', 'MoveTo').some(b => uno(deTipo(b, 'lists_select_item')) && moverAlAzar(b)),
    'Guarda las x en listaX y las y en listaY; en moverTopo, elige «agujero» al azar entre 1 y la longitud de la lista y usa «seleccionar elemento de la lista».')),
]);

// ---------------------------------------------------------------- S08 Teletenis
reto('08', '8. Teletenis a dobles', 'Teletenis', [
  C('pista', 'La pista tiene una <b>Pelota</b> y dos <b>palas</b> (SpriteImagen)', m => ok(uno(tipos(m, 'Ball')) && tipos(m, 'ImageSprite').length >= 2, 'Descarga Teletenis.aia de los apuntes: ya trae la pista con la pelota y las palas.')),
  C('rebote', 'La pelota <b>rebota</b> en las paredes', m => ok(eventos(m, 'Ball', 'EdgeReached').some(b => uno(llamadas(b, 'Ball', 'Bounce'))), '«cuando Pelota.BordeAlcanzado» → «llamar Pelota.Botar» con «tomar borde».')),
  C('puntos', 'Si sale por arriba o por abajo, es <b>punto</b>', m => ok(eventos(m, 'Ball', 'EdgeReached').some(b => ifs(b).some(i => uno(param(hijoValor(i, 'IF0'), 'edge'))) && globalesCambiadas(conProcs(m, b)).length),
    '«si borde = −1» (abajo) punto para ROJO; «si no, si borde = 1» (arriba) punto para AZUL; si no, Botar.')),
  C('choque', 'Al chocar con una pala, la pelota <b>cambia de dirección</b>', m => ok(eventos(m, 'Ball', 'CollidedWith').some(b => uno(pone(b, 'Ball', 'Heading'))),
    '«cuando Pelota.EnColisiónCon» → «poner Pelota.Dirección como 360 − Pelota.Dirección».')),
  C('botones', 'Los <b>botones</b> mueven las palas', m => {
    const ev = m.bloques.filter(b => b.getAttribute('type') === 'component_event' && att(b, 'component_type') === 'Button');
    return ok(ev.filter(b => globalesCambiadas(b).length || uno(pone(b, 'ImageSprite', 'X'))).length >= 4, 'Cada flecha: «cuando … .Presionar» pone movAzul a −1 o 1, y «cuando … .Soltar» la pone a 0.');
  }),
  C('palas', 'Las palas se mueven y <b>no se salen</b> de la pista', m => ok(pone(m.bloques, 'ImageSprite', 'X').length >= 2 && (uno(llamadas(m.bloques, 'ImageSprite', 'MoveIntoBounds')) || pone(m.bloques, 'ImageSprite', 'X').length >= 2),
    '«cuando RelojPalas.Temporizador» → PalaAzul.X como PalaAzul.X + movAzul × 8, y lo mismo con la roja. Después, MoverDentroDeLímites.')),
  C('saque', 'Al tocar la pista se <b>saca</b> en una dirección al azar', m => ok(pone(m.bloques, 'Ball', 'Speed').some(s => numeros(s).some(x => x > 0)) && pone(m.bloques, 'Ball', 'Heading').some(s => uno(deTipo(s, 'math_random_int'))),
    '«cuando Pista.Tocado» → si la velocidad es 0: Dirección al azar y Velocidad 5.')),
], [
  C('mando', 'Ampliación: mueves la pala <b>deslizando el dedo</b> por un Lienzo', m => ok(eventos(m, 'Canvas', 'Dragged').some(b => pone(b, 'ImageSprite', 'X').some(s => uno(param(s, 'currentX')))),
    'Añade un Lienzo «MandoAzul» de 300 × 60 y, en «cuando MandoAzul.Arrastrado», pon PalaAzul.X como XActual − 45.')),
  C('robot', 'Ampliación: juega contra el <b>móvil</b> (la pala roja sigue a la pelota)', m => ok(pone(m.bloques, 'ImageSprite', 'X').some(s => uno(toma(s, 'Ball', 'X'))), 'Pon PalaRoja.X como Pelota.X − 40 en el reloj.')),
]);

// ---------------------------------------------------------------- S09 ¿Quién sabe más?
const PREGUNTAS_PARTIDA = ['¿Quién escribió El Quijote?', '¿En qué año llegó Colón a América?', '¿Cuál es el plural de «el régimen»?'];
function listaPreguntas(m) {
  let mejor = [];
  globales(m).forEach(g => {
    const v = hijoValor(g, 'VALUE');
    if (v && v.getAttribute('type') === 'lists_create_with') {
      const t = [...v.children].filter(e => e.localName === 'value').map(e => { const b = [...e.children].find(x => x.localName === 'block'); return b && b.getAttribute('type') === 'text' ? campo(b, 'TEXT') || '' : ''; });
      if (t.length > mejor.length) mejor = t;
    }
  });
  return mejor;
}
reto('09', '9. ¿Quién sabe más?', 'QuienSabeMas', [
  C('lista', 'La <b>lista de preguntas</b> tiene al menos 6 preguntas', m => { const n = listaPreguntas(m).length; return ok(n >= 6, `Ahora tiene ${n}. Pulsa la rueda azul de «construir una lista» para añadir huecos.`); }),
  C('propias', 'Has escrito al menos <b>3 preguntas tuyas</b>', m => {
    const propias = listaPreguntas(m).filter(t => !PREGUNTAS_PARTIDA.includes((t.split(';')[0] || '').trim()));
    return ok(propias.length >= 3, `Preguntas nuevas: ${propias.length}. Inventa preguntas de lengua, literatura, historia, inglés o valenciano.`);
  }),
  C('formato', 'Cada pregunta tiene <b>5 partes</b> separadas por <b>;</b> y la última es 1, 2 o 3', m => {
    const l = listaPreguntas(m);
    const malas = l.filter(t => { const p = t.split(';'); return p.length !== 5 || !/^[123]$/.test(p[4].trim()); });
    return ok(l.length && !malas.length, malas.length ? `Revisa: «${esc(malas[0].slice(0, 60))}». Formato: pregunta;opción 1;opción 2;opción 3;número de la correcta` : 'Crea la lista de preguntas.');
  }),
  C('dividir', 'Usas <b>recorta … en “;”</b> para dividir la pregunta en partes', m => ok(deTipo(m.bloques, 'text_split').some(b => textos(b).includes(';')), 'Cajón Texto → «recorta texto … en “;”» (aunque dice «recorta», divide el texto en una lista).')),
  C('indice', 'Eliges la pregunta con <b>seleccionar elemento</b> y una variable', m => ok(deTipo(m.bloques, 'lists_select_item').some(b => { const n = hijoValor(b, 'NUM'); return n && n.getAttribute('type') === 'lexical_variable_get'; }),
    '«seleccionar elemento de la lista tomar global preguntas índice tomar global numero».')),
  C('fin', 'Al pasar de pregunta se comprueba si se ha <b>acabado la lista</b>', m => ok(deTipo(m.bloques, 'math_compare').some(c => uno(deTipo(c, 'lists_length'))),
    '«si numero > longitud de la lista preguntas entonces» → fin de la partida.')),
  C('pulsador', 'Los <b>pulsadores</b> solo dejan responder al primero', m => ok(clics(m, d => ifs(d).some(i => uno(deTipo(hijoValor(i, 'IF0'), 'lexical_variable_get')))).length >= 2,
    '«si responde = “” entonces poner responde a “AZUL” …» en cada pulsador.')),
  C('inicio', 'Al abrir la app se muestra la <b>primera pregunta</b>', m => ok(eventos(m, 'Form', 'Initialize').some(b => uno(llamadasProc(b)) || uno(pone(b, 'Label', 'Text'))), '«cuando Screen1.Inicializar» → «llamar mostrarPregunta».')),
], [
  C('diez', 'Ampliación: <b>10 preguntas</b> o más', m => ok(listaPreguntas(m).length >= 10, 'Añade más preguntas a la lista.')),
]);

// ---------------------------------------------------------------- S10 Agenda de deberes
reto('10', '10. Agenda de deberes', 'AgendaDeberes', [
  C('comps', 'Hay <b>CampoDeTexto</b>, <b>VisorDeLista</b> y <b>TinyBD</b>', m => {
    const f = ['TextBox', 'ListView', 'TinyDB'].filter(t => !tipos(m, t).length);
    return ok(!f.length, 'Falta: ' + f.map(ui).join(', ') + '. TinyBD está en el cajón Almacenamiento.');
  }),
  C('lista', 'Una variable global empieza con una <b>lista vacía</b>', m => ok(globales(m).some(g => { const v = hijoValor(g, 'VALUE'); return v && v.getAttribute('type') === 'lists_create_with' && Number(att(v, 'items') || 0) === 0; }),
    '«inicializar global tareas como crear una lista vacía» (cajón Listas).')),
  C('anadir', 'El botón <b>añade</b> la tarea a la lista', m => ok(clics(m, d => deTipo(d, 'lists_add_items').some(a => uno(toma(a, 'TextBox', 'Text')))).length,
    '«añadir elementos a la lista tomar global tareas elemento CampoTarea.Texto».')),
  C('vacio', 'No deja añadir una tarea <b>vacía</b>', m => ok(clics(m, d => ifs(d).some(i => uno(deTipo(hijoValor(i, 'IF0'), 'text_isEmpty')) || textos(hijoValor(i, 'IF0')).includes(''))).length,
    '«si está vacío CampoTarea.Texto entonces Notificador.MostrarAlerta … si no …».')),
  C('guardar', 'La lista se <b>guarda</b> en TinyBD', m => ok(llamadas(m.bloques, 'TinyDB', 'StoreValue').some(b => uno(deTipo(b, 'lexical_variable_get'))), '«llamar TinyBD1.GuardarValor etiqueta “tareas” valorAGuardar tomar global tareas».')),
  C('recuperar', 'Al abrir la app se <b>recupera</b> la lista guardada', m => ok(eventos(m, 'Form', 'Initialize').some(b => uno(llamadas(b, 'TinyDB', 'GetValue'))),
    '«cuando Screen1.Inicializar» → «poner global tareas a TinyBD1.ObtenerValor etiqueta “tareas” valorSiEtiquetaNoExiste crear una lista vacía».')),
  C('mostrar', 'El <b>VisorDeLista</b> muestra las tareas', m => ok(pone(m.bloques, 'ListView', 'Elements').some(s => uno(deTipo(s, 'lexical_variable_get'))), '«poner VisorTareas.Elementos como tomar global tareas».')),
  C('borrar', 'Se puede <b>borrar</b> una tarea hecha', m => ok(deTipo(m.bloques, 'lists_remove_item').some(b => uno(toma(b, 'ListView', 'SelectionIndex'))),
    '«eliminar elemento de la lista tareas índice VisorTareas.ÍndiceSelección».')),
], [
  C('procs', 'Ampliación: usas <b>procedimientos</b> (guardar, mostrar)', m => ok(procedimientos(m).length >= 2, 'Crea «guardar» y «mostrar» para no repetir bloques.')),
  C('todo', 'Ampliación: botón para <b>borrar todo</b>', m => ok(uno(llamadas(m.bloques, 'TinyDB', 'ClearAll')), 'TinyBD1.LimpiarTodo y la variable a lista vacía.')),
]);

// ---------------------------------------------------------------- S11-12 Proyecto
reto('11', '11-12. Mi app', '', [
  C('titulo', 'La app tiene <b>título</b> y <b>nombre</b> propios', m => { const s = m.comps.find(c => c.tipo === 'Form' && c.nombre === 'Screen1'); return ok(s && s.props.Title && s.props.Title !== 'Screen1', 'Selecciona Screen1 y cambia el Título (y NombreApp).'); }),
  C('eventos', 'Responde al menos a <b>3 eventos</b> distintos', m => { const n = new Set(eventos(m).map(b => instancia(b) + '.' + att(b, 'event_name'))).size; return ok(n >= 3, `Ahora ${n}.`); }),
  C('variable', 'Usa al menos una <b>variable</b>', m => ok(globales(m).some(g => uno(usosGlobal(m.bloques, nombreGlobal(g)))), 'Crea una variable global y úsala (puntos, turno, número de pregunta…).')),
  C('si', 'Toma <b>decisiones</b> con un si', m => ok(uno(ifs(m.bloques)), 'Añade al menos un «si … entonces».')),
  C('datos', 'Usa una <b>lista</b> o guarda datos con <b>TinyBD</b>', m => ok(uno(deTipo(m.bloques, 'lists_create_with')) || uno(llamadas(m.bloques, 'TinyDB')), 'Una lista de preguntas, de tareas, de nombres… o TinyBD para guardar el récord.')),
  C('proc', 'Tiene al menos un <b>procedimiento</b>', m => ok(procedimientos(m).some(d => uno(llamadasProc(m.bloques, campo(d, 'NAME')))), 'Agrupa bloques que se repiten en un procedimiento.')),
  C('medios', 'Lleva <b>imágenes o sonidos</b> (en Medios)', m => ok(m.archivos.length >= 1, 'Sube imágenes o sonidos con licencia libre o hechos por vosotros.')),
  C('nombres', 'Los componentes tienen <b>nombres claros</b>', m => { const malos = m.comps.filter(c => /^[A-Za-z]+\d+$/.test(c.nombre) && !/^Screen\d+$/.test(c.nombre) && !['HorizontalArrangement', 'VerticalArrangement', 'Notifier', 'TinyDB', 'TextToSpeech'].includes(c.tipo)); return ok(malos.length <= 2, 'Cambia el nombre de: ' + esc(malos.slice(0, 5).map(c => c.nombre).join(', ')) + '.'); }),
], [
  C('pantallas', 'Ampliación: tiene <b>varias pantallas</b>', m => ok(m.pantallas.length >= 2, 'Añade una pantalla de inicio o de instrucciones.')),
  C('icono', 'Ampliación: tiene <b>icono</b> propio', m => { const s = m.comps.find(c => c.tipo === 'Form' && c.nombre === 'Screen1'); return ok(s && s.props.Icon, 'Screen1 → Icono.'); }),
]);

function evaluar(m, idReto) {
  const r = RETOS[idReto];
  const pasar = lista => lista.map(c => {
    let res;
    try { res = c.f(m); } catch (e) { res = { ok: false, pista: 'No he podido comprobarlo (' + e.message + ').' }; }
    return { id: c.id, texto: c.texto, ok: !!res.ok, pista: res.pista || '' };
  });
  return { res: pasar(r.comprobaciones), extras: pasar(r.extras || []) };
}

/* =====================================================================
   5. PANTALLA
   ===================================================================== */
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ICONO_APP = '<svg class="ico" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><rect x="6" y="2" width="12" height="20" rx="2.5" fill="#fff" stroke="#E65100" stroke-width="2"/><path d="M10 18.5h4" stroke="#E65100" stroke-width="2" stroke-linecap="round"/><path d="M9 7h6M9 10h6M9 13h4" stroke="#1E88E5" stroke-width="1.8" stroke-linecap="round"/></svg>';
let ultimo = null;

function rellenarRetos() {
  const sel = $('reto');
  sel.innerHTML = Object.entries(RETOS).sort((a, b) => a[0].localeCompare(b[0])).map(([id, r]) => `<option value="${id}">${esc(r.titulo)}</option>`).join('');
  const h = location.hash.match(/reto=(\w+)/);
  if (h && RETOS[h[1]]) sel.value = h[1];
  sel.addEventListener('change', () => { history.replaceState(null, '', '#reto=' + sel.value); if (ultimo) mostrar(); });
}

function nombreEvento(b) { return `${instancia(b)}.${att(b, 'event_name')}`; }

function esquema(m) {
  const filas = [];
  m.pantallas.forEach(p => {
    const vis = p.comps.filter(c => c.tipo !== 'Form');
    filas.push(`<div class="pant"><b>${esc(p.nombre)}</b> · ${vis.length} componentes · ${p.arriba.length} bloques de primer nivel</div>`);
    vis.forEach(c => filas.push(`<div><span class="est">${esc(ui(c.tipo))}</span><span class="txt">${esc(c.nombre)}</span></div>`));
    const ev = p.arriba.filter(b => b.getAttribute('type') === 'component_event').map(nombreEvento);
    const gl = p.arriba.filter(b => b.getAttribute('type') === 'global_declaration').map(nombreGlobal);
    const pr = p.arriba.filter(b => /^procedures_def/.test(b.getAttribute('type'))).map(b => campo(b, 'NAME'));
    if (ev.length) filas.push(`<div class="ev"><span class="est">Eventos</span><span class="txt">${esc(ev.join(' · '))}</span></div>`);
    if (gl.length) filas.push(`<div class="va"><span class="est">Variables</span><span class="txt">${esc(gl.join(' · '))}</span></div>`);
    if (pr.length) filas.push(`<div class="pr"><span class="est">Procedimientos</span><span class="txt">${esc(pr.join(' · '))}</span></div>`);
  });
  if (m.archivos.length) filas.push(`<div><span class="est">Medios</span><span class="txt">${esc(m.archivos.join(' · '))}</span></div>`);
  return filas.join('');
}

function mostrar() {
  const { modelo: m, nombre } = ultimo;
  const id = $('reto').value, r = RETOS[id];
  const { res, extras } = evaluar(m, id);
  const bien = res.filter(x => x.ok).length;
  let aviso = '';
  if (r.proyecto && m.proyecto && m.proyecto.toLowerCase() !== r.proyecto.toLowerCase())
    aviso = `<div class="aviso">Tu proyecto se llama <b>${esc(m.proyecto)}</b> y en este reto se llama <b>${esc(r.proyecto)}</b>. Si es el proyecto correcto, no pasa nada; si no, elige arriba el reto de tu app.</div>`;
  if (bien === res.length) aviso += `<div class="aviso ok">¡Todo correcto! ✔ Pruébala en el móvil y entrega el .aia en Aules.</div>`;
  const li = x => `<li class="${x.ok ? 'ok' : 'mal'}" data-id="${x.id}">${x.texto}<span class="pista">${x.pista}</span></li>`;
  $('resultado').innerHTML = `
    <div class="cabecera"><span class="archivo">${ICONO_APP} ${esc(nombre)}</span><span class="cuenta ${bien === res.length ? 'todo' : ''}">${bien} de ${res.length} ✔</span></div>
    <div class="barra"><div style="width:${Math.round(100 * bien / res.length)}%"></div></div>
    <ul class="lista">${res.map(li).join('')}</ul>
    ${extras.length ? `<h2 class="extras">⭐ Ampliaciones (no cuentan para la nota)</h2><ul class="lista extra">${extras.map(li).join('')}</ul>` : ''}
    ${aviso}
    <details class="esquema"><summary>Así ve el comprobador tu app</summary><div class="esq">${esquema(m)}</div></details>`;
}

async function cargar(archivo) {
  $('resultado').innerHTML = '<div class="aviso">Leyendo…</div>';
  try {
    const modelo = await analizar(await archivo.arrayBuffer(), archivo.name);
    ultimo = { modelo, nombre: archivo.name };
    mostrar();
  } catch (e) {
    const msg = {
      apk: 'Es un .apk (la app instalable). El comprobador necesita el proyecto: Proyectos → Exportar a mi ordenador el proyecto (.aia) seleccionado.',
      nozip: 'Este archivo no es un proyecto de App Inventor (.aia).',
      noaia: 'Es un ZIP, pero no tiene dentro un proyecto de App Inventor. Exporta el .aia desde App Inventor.',
      otro: 'Es un documento de texto, no un proyecto de App Inventor (.aia).',
    }[e.message] || 'No he podido leer el archivo (' + e.message + ').';
    $('resultado').innerHTML = `<div class="aviso mal">${esc(msg)}</div>`;
  }
}

// Para las pruebas automáticas y la versión del profesor
if (typeof window !== 'undefined') window.Comprobador = { analizar, evaluar, RETOS };

// Pantalla del alumnado (solo si la página tiene sus elementos)
if (typeof document !== 'undefined' && document.getElementById('reto') && document.getElementById('archivo') && document.getElementById('suelta')) {
  rellenarRetos();
  $('archivo').addEventListener('change', e => { if (e.target.files[0]) cargar(e.target.files[0]); e.target.value = ''; });
  const zona = $('suelta');
  ['dragenter', 'dragover'].forEach(t => zona.addEventListener(t, e => { e.preventDefault(); zona.classList.add('encima'); }));
  ['dragleave', 'drop'].forEach(t => zona.addEventListener(t, e => { e.preventDefault(); zona.classList.remove('encima'); }));
  zona.addEventListener('drop', e => { const f = e.dataTransfer.files[0]; if (f) cargar(f); });
}
