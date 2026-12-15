/* Comprobador de documentos de la UD05 (Writer .odt y Word .docx).
   Lo usan interactivos/comprobador.html y la versión del profesor (profesorado/aules/UD05/corregir.html).
   Las pruebas automáticas están en img/src/pruebas_comprobador.py.

   1. ZIP       Un .odt y un .docx son archivos ZIP con XML dentro.
   2. Lectores  leerOdt y leerDocx convierten cada formato en el mismo modelo (ver nuevoModelo).
   3. Ayudas    Funciones para escribir los retos.
   4. Retos     Las comprobaciones de cada sesión.
   5. Pantalla  La página del alumnado.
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

async function xml(zip, nombre) {
  const t = await zip.texto(nombre);
  return t ? new DOMParser().parseFromString(t, 'application/xml') : null;
}

/* =====================================================================
   2. MODELO COMÚN
   ===================================================================== */
function nuevoModelo(formato) {
  return {
    formato,
    propiedades: {},   // propiedades personalizadas (la marca «ud07» del archivo de partida)
    bloques: [],       // en orden: p · sumario · indice · tabla
    estilos: {},       // nombre interno en minúsculas → {color, fuente, tamano}
    pagina: { ancho: 21, alto: 29.7, horizontal: false, margenes: { sup: 2, inf: 2, izq: 2, der: 2 }, columnas: 1 },
    cabecera: { texto: '', numero: false }, pie: { texto: '', numero: false },          // páginas normales
    portada: { cabecera: '', pie: '', numero: false },                                   // primera página
    imagenes: [],      // {alt, ancho}
    leyendas: [],      // {secuencia, tipo: figura|tabla|otro, texto}
    notas: 0, comentarios: [], cambios: [], camposCombinar: 0,
  };
}
/* Un bloque «p» (párrafo) tiene:
   texto, estilo (nombre interno: 'heading 1', 'title'...), nivel (0 = no es título), salto (empieza en página nueva),
   numerado (título con número automático), lista ({nivel, tipo: 'vinetas'|'numeros'} o null),
   alin ('izquierda'|'centro'|'derecha'|'justificado'), sangria1 y sangriaIzq (cm), despues (pt), interlineado (×),
   fuentes y tamanos (los que se ven en el párrafo), directo {fuente, tamano, color} (formato puesto a mano),
   todoNegrita, negritaInicio, grande (≥ 14 pt a mano), objeto (lleva imagen u otro objeto) */

const NS = {
  w: 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  r: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
  wp: 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing',
  a: 'http://schemas.openxmlformats.org/drawingml/2006/main',
  mc: 'http://schemas.openxmlformats.org/markup-compatibility/2006',
  text: 'urn:oasis:names:tc:opendocument:xmlns:text:1.0',
  style: 'urn:oasis:names:tc:opendocument:xmlns:style:1.0',
  fo: 'urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0',
  office: 'urn:oasis:names:tc:opendocument:xmlns:office:1.0',
  meta: 'urn:oasis:names:tc:opendocument:xmlns:meta:1.0',
  table: 'urn:oasis:names:tc:opendocument:xmlns:table:1.0',
  draw: 'urn:oasis:names:tc:opendocument:xmlns:drawing:1.0',
  svg: 'urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0',
  dc: 'http://purl.org/dc/elements/1.1/',
};
const hijos = el => el ? [...el.children] : [];
const hijo = (el, ns, n) => hijos(el).find(c => c.namespaceURI === NS[ns] && c.localName === n) || null;
const todos = (el, ns, n) => el ? [...el.getElementsByTagNameNS(NS[ns], n)] : [];
const at = (el, ns, n) => el ? (el.getAttributeNS(NS[ns], n) || '') : '';
const es = (el, ns, n) => !!el && el.namespaceURI === NS[ns] && el.localName === n;

// Medidas → cm o pt
function aCm(v) {
  if (!v) return null;
  const n = parseFloat(v);
  if (isNaN(n)) return null;
  if (v.endsWith('mm')) return n / 10;
  if (v.endsWith('in')) return n * 2.54;
  if (v.endsWith('pt')) return n / 72 * 2.54;
  if (v.endsWith('pc')) return n * 12 / 72 * 2.54;
  return n; // cm
}
const aPt = v => { const c = aCm(v); return c === null ? null : c / 2.54 * 72; };
const twCm = v => v === null || v === '' || v === undefined ? null : +v / 567;
const tipoSecuencia = n => /^(illustration|ilustraci|figur|dibujo|drawing|imagen|image)/i.test(n) ? 'figura' : /^(table|tabla)/i.test(n) ? 'tabla' : 'otro';
const ALIN = { start: 'izquierda', left: 'izquierda', center: 'centro', end: 'derecha', right: 'derecha', justify: 'justificado', both: 'justificado', distribute: 'justificado' };

/* ---------------------------------------------------------- ODT (Writer) */
async function leerOdt(zip) {
  const m = nuevoModelo('odt');
  const contenido = await xml(zip, 'content.xml');
  const estilosDoc = await xml(zip, 'styles.xml');
  const metaDoc = await xml(zip, 'meta.xml');
  if (!contenido) throw new Error('formato');

  for (const u of todos(metaDoc, 'meta', 'user-defined')) m.propiedades[at(u, 'meta', 'name')] = u.textContent;

  const decodifica = n => n.replace(/_([0-9a-fA-F]{2})_/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
  function leerEstilos(raiz, destino) {
    for (const s of hijos(raiz)) {
      const esDef = es(s, 'style', 'default-style');
      if (!es(s, 'style', 'style') && !esDef) continue;
      const tp = hijo(s, 'style', 'text-properties'), pp = hijo(s, 'style', 'paragraph-properties');
      const cp = hijo(s, 'style', 'table-cell-properties'), sp = hijo(s, 'style', 'section-properties');
      const nombre = esDef ? '__defecto_' + at(s, 'style', 'family') : at(s, 'style', 'name');
      destino[nombre] = {
        familia: at(s, 'style', 'family'), padre: at(s, 'style', 'parent-style-name') || (esDef ? '' : '__defecto_' + at(s, 'style', 'family')),
        nombre: esDef ? 'defecto' : decodifica(nombre).toLowerCase(),
        lista: at(s, 'style', 'list-style-name'), pagina: at(s, 'style', 'master-page-name'),
        tamano: at(tp, 'fo', 'font-size'), negrita: at(tp, 'fo', 'font-weight'), cursiva: at(tp, 'fo', 'font-style'),
        fuente: at(tp, 'style', 'font-name') || at(tp, 'fo', 'font-family'), color: at(tp, 'fo', 'color'),
        antes: at(pp, 'fo', 'break-before'), despues: at(pp, 'fo', 'break-after'),
        alin: at(pp, 'fo', 'text-align'), sangria1: at(pp, 'fo', 'text-indent'), margenIzq: at(pp, 'fo', 'margin-left'),
        espDespues: at(pp, 'fo', 'margin-bottom'), interlineado: at(pp, 'fo', 'line-height'),
        fondo: at(cp, 'fo', 'background-color') || at(pp, 'fo', 'background-color'),
        columnas: sp ? +(at(hijo(sp, 'style', 'columns'), 'fo', 'column-count') || 1) : 0,
      };
    }
  }
  const comunes = {}, autoEst = {}, autoCont = {};
  if (estilosDoc) {
    leerEstilos(todos(estilosDoc, 'office', 'styles')[0], comunes);
    leerEstilos(todos(estilosDoc, 'office', 'automatic-styles')[0], autoEst);
  }
  leerEstilos(todos(contenido, 'office', 'automatic-styles')[0], autoCont);
  for (const k in autoCont) autoCont[k]._auto = true;

  const cadena = n => { const r = []; while (n && comunes[n] && r.length < 25) { r.push(comunes[n]); n = comunes[n].padre; } return r; };
  const primero = (lista, campo) => { for (const s of lista) if (s && s[campo]) return s[campo]; return ''; };
  // Tamaño efectivo: los porcentajes se aplican sobre el del estilo padre
  function tamanoDe(lista) {
    let t = 12;
    for (const s of [...lista].reverse()) {
      if (!s || !s.tamano) continue;
      t = s.tamano.endsWith('%') ? t * parseFloat(s.tamano) / 100 : (aPt(s.tamano) || t);
    }
    return Math.round(t * 10) / 10;
  }
  for (const n in comunes) if (comunes[n].familia === 'paragraph') {
    const c = cadena(n);
    m.estilos[comunes[n].nombre] = { color: primero(c, 'color'), fuente: primero(c, 'fuente'), tamano: tamanoDe(c) };
  }

  // Listas y numeración de títulos
  const listas = {};
  for (const raiz of [estilosDoc, contenido]) for (const ls of todos(raiz, 'text', 'list-style')) {
    const niv = {};
    for (const l of hijos(ls)) niv[at(l, 'text', 'level')] = es(l, 'text', 'list-level-style-bullet') ? 'vinetas'
      : es(l, 'text', 'list-level-style-number') && at(l, 'style', 'num-format') ? 'numeros' : es(l, 'text', 'list-level-style-image') ? 'vinetas' : null;
    listas[at(ls, 'style', 'name')] = niv;
  }
  const numNivel = {};
  for (const os of todos(estilosDoc, 'text', 'outline-level-style')) numNivel[at(os, 'text', 'level')] = !!at(os, 'style', 'num-format');

  // Páginas: estilos de página (master-page) y su formato (page-layout)
  const disenos = {}, maestras = {};
  for (const pl of todos(estilosDoc, 'style', 'page-layout')) {
    const pp = hijo(pl, 'style', 'page-layout-properties');
    disenos[at(pl, 'style', 'name')] = {
      ancho: aCm(at(pp, 'fo', 'page-width')) || 21, alto: aCm(at(pp, 'fo', 'page-height')) || 29.7,
      orient: at(pp, 'style', 'print-orientation'),
      margenes: { sup: aCm(at(pp, 'fo', 'margin-top')) ?? 2, inf: aCm(at(pp, 'fo', 'margin-bottom')) ?? 2, izq: aCm(at(pp, 'fo', 'margin-left')) ?? 2, der: aCm(at(pp, 'fo', 'margin-right')) ?? 2 },
      columnas: +(at(hijo(pp, 'style', 'columns'), 'fo', 'column-count') || 1),
    };
  }
  const zonaTexto = el => {
    if (!el) return null;
    if (at(el, 'style', 'display') === 'false') return { texto: '', numero: false };
    return { texto: el.textContent.trim(), numero: todos(el, 'text', 'page-number').length > 0 };
  };
  for (const mp of todos(estilosDoc, 'style', 'master-page')) {
    maestras[at(mp, 'style', 'name')] = {
      diseno: at(mp, 'style', 'page-layout-name'), siguiente: at(mp, 'style', 'next-style-name'),
      cabecera: zonaTexto(hijo(mp, 'style', 'header')), pie: zonaTexto(hijo(mp, 'style', 'footer')),
      cabecera1: zonaTexto(hijo(mp, 'style', 'header-first')), pie1: zonaTexto(hijo(mp, 'style', 'footer-first')),
    };
  }

  // Comentarios y cambios
  for (const a of todos(contenido, 'office', 'annotation')) m.comentarios.push({ autor: (hijo(a, 'dc', 'creator') || {}).textContent || '' });
  for (const r of todos(contenido, 'text', 'changed-region')) {
    const c = hijos(r)[0];
    const autor = c ? (todos(c, 'dc', 'creator')[0] || {}).textContent || '' : '';
    m.cambios.push({ autor, tipo: c ? c.localName : '' });
  }
  m.camposCombinar = todos(contenido, 'text', 'database-display').length;

  let saltoPendiente = false;
  const paginasUsadas = [];

  function estiloInfo(nombre, fam) {
    const auto = autoCont[nombre];
    if (auto) return { propio: auto, cadena: cadena(auto.padre) };
    return { propio: null, cadena: cadena(nombre) };
  }

  function imagenDe(frame) {
    const t = hijo(frame, 'svg', 'title'), d = hijo(frame, 'svg', 'desc');
    m.imagenes.push({ alt: ((t ? t.textContent : '') + ' ' + (d ? d.textContent : '')).trim(), ancho: aCm(at(frame, 'svg', 'width')) });
  }
  // Un marco puede tener una imagen o un cuadro de texto (Writer mete la imagen y su leyenda dentro de un marco)
  function marco(frame, ac) {
    for (const h of hijos(frame)) {
      if (es(h, 'draw', 'image')) { imagenDe(frame); if (ac) ac.objeto = true; }
      else if (es(h, 'draw', 'text-box')) { const dentro = []; recorrer(h, dentro, null); }
      else if (es(h, 'draw', 'object') || es(h, 'draw', 'object-ole')) { if (ac) ac.objeto = true; }
    }
  }

  function textoDe(el, ac, estiloSpan) {
    for (const n of el.childNodes) {
      if (n.nodeType === 3) { ac.texto += n.data; ac.runs.push({ texto: n.data, estilo: estiloSpan }); continue; }
      if (n.nodeType !== 1) continue;
      if (es(n, 'text', 's')) { const c = +(at(n, 'text', 'c') || 1); ac.texto += ' '.repeat(c); ac.runs.push({ texto: ' '.repeat(c), estilo: estiloSpan }); continue; }
      if (es(n, 'text', 'tab')) { ac.texto += '\t'; continue; }
      if (es(n, 'text', 'line-break')) { ac.texto += '\n'; continue; }
      if (es(n, 'text', 'note')) { m.notas++; for (const nb of todos(n, 'text', 'note-body')) recorrer(nb, [], null); continue; }
      if (es(n, 'office', 'annotation') || es(n, 'office', 'annotation-end')) continue;
      if (es(n, 'text', 'sequence')) { ac.secuencias.push(at(n, 'text', 'name')); }
      if (es(n, 'draw', 'frame')) { marco(n, ac); continue; }
      if (es(n, 'draw', 'custom-shape') || es(n, 'draw', 'g') || es(n, 'draw', 'rect')) { ac.objeto = true; continue; }
      if (es(n, 'text', 'span')) {
        const st = autoCont[at(n, 'text', 'style-name')] || comunes[at(n, 'text', 'style-name')] || null;
        textoDe(n, ac, st ? [st, ...(estiloSpan || [])] : estiloSpan);
        continue;
      }
      textoDe(n, ac, estiloSpan); // text:a, text:sequence, campos...
    }
  }

  function parrafo(el, contexto) {
    const ac = { texto: '', runs: [], objeto: false, secuencias: [] };
    textoDe(el, ac, null);
    const { propio, cadena: c } = estiloInfo(at(el, 'text', 'style-name'));
    const cad = [propio, ...c];
    const nivel = es(el, 'text', 'h') ? +(at(el, 'text', 'outline-level') || 1) : 0;
    const mp = propio && propio.pagina;
    if (mp) paginasUsadas.push({ pagina: mp, nivel });
    const salto = saltoPendiente || primero(cad, 'antes') === 'page' || !!mp;
    saltoPendiente = primero(cad, 'despues') === 'page';
    // Formato de cada trozo de texto: el del span, o el del párrafo
    const conTexto = ac.runs.filter(r => r.texto.trim());
    const efecto = (r, campo) => primero([...(r.estilo || []), ...cad], campo);
    const directoDe = (r, campo) => (r.estilo || []).some(s => s && s._auto && s[campo]) || !!(propio && propio[campo]);
    const directo = {
      fuente: conTexto.some(r => directoDe(r, 'fuente')),
      tamano: conTexto.some(r => directoDe(r, 'tamano')),
      color: conTexto.some(r => directoDe(r, 'color') && !/^#?000000$/.test(efecto(r, 'color'))),
    };
    const negrita = r => /bold|[6-9]00/.test(efecto(r, 'negrita'));
    const tam = r => tamanoDe([...(r.estilo || []), ...cad]);
    let lista = null;
    if (contexto && contexto.lista) {
      const nomLista = contexto.lista.estilo || primero(cad, 'lista');
      const tipo = nomLista && listas[nomLista] ? listas[nomLista][String(contexto.lista.nivel)] : null;
      if (tipo && !contexto.lista.cabecera) lista = { nivel: contexto.lista.nivel, tipo };
    } else if (!nivel && primero(cad, 'lista')) {
      const t = (listas[primero(cad, 'lista')] || {})['1'];
      if (t) lista = { nivel: 1, tipo: t };
    }
    let numerado = false;
    if (nivel) {
      const l = primero(cad, 'lista');
      numerado = l ? (listas[l] || {})[String(nivel)] === 'numeros' : !!numNivel[nivel];
    }
    const lh = primero(cad, 'interlineado');
    const b = {
      tipo: 'p', texto: ac.texto, estilo: c[0] ? c[0].nombre : 'standard', nivel, salto, numerado, lista,
      alin: ALIN[primero(cad, 'alin')] || 'izquierda',
      sangria1: aCm(primero(cad, 'sangria1')) || 0, sangriaIzq: aCm(primero(cad, 'margenIzq')) || 0,
      despues: aPt(primero(cad, 'espDespues')) || 0,
      interlineado: lh && lh.endsWith('%') ? parseFloat(lh) / 100 : 1,
      fuentes: [...new Set(conTexto.map(r => efecto(r, 'fuente') || '?'))],
      tamanos: [...new Set(conTexto.map(tam))],
      directo, todoNegrita: conTexto.length > 0 && conTexto.every(negrita), negritaInicio: conTexto.length > 0 && negrita(conTexto[0]),
      grande: conTexto.some(r => directoDe(r, 'tamano') && tam(r) >= 14),
      objeto: ac.objeto,
    };
    for (const s of ac.secuencias) m.leyendas.push({ secuencia: s, tipo: tipoSecuencia(s), texto: ac.texto.trim() });
    return b;
  }

  function indice(el, destino) {
    const cuerpo = hijo(el, 'text', 'index-body');
    const dentro = [];
    for (const c of hijos(cuerpo)) {
      if (es(c, 'text', 'index-title')) { for (const t of hijos(c)) if (es(t, 'text', 'p')) dentro.push(Object.assign(parrafo(t), { tituloIndice: true })); }
      else if (es(c, 'text', 'p')) dentro.push(parrafo(c));
    }
    const tipo = es(el, 'text', 'table-of-content') ? 'sumario' : es(el, 'text', 'illustration-index') ? 'ilustraciones' : es(el, 'text', 'table-index') ? 'tablas' : 'otro';
    const entradas = dentro.filter(b => !b.tituloIndice).map(b => b.texto).filter(t => t.trim());
    destino.push(tipo === 'sumario' ? { tipo: 'sumario', salto: dentro.length ? dentro[0].salto : false, entradas } : { tipo: 'indice', clase: tipo, salto: dentro.length ? dentro[0].salto : false, entradas });
  }

  function tabla(el, destino) {
    const filas = [];
    const filasDe = cont => { for (const h of hijos(cont)) { if (es(h, 'table', 'table-row')) filas.push(h); else if (es(h, 'table', 'table-header-rows') || es(h, 'table', 'table-rows')) filasDe(h); } };
    filasDe(el);
    let columnas = 0;
    const cols = cont => { for (const h of hijos(cont)) { if (es(h, 'table', 'table-column')) columnas += +(at(h, 'table', 'number-columns-repeated') || 1); else if (es(h, 'table', 'table-columns') || es(h, 'table', 'table-header-columns')) cols(h); } };
    cols(el);
    const t = { tipo: 'tabla', filas: filas.length, columnas, encabezado: !!hijo(el, 'table', 'table-header-rows'), sombreado: false, parrafos: [], primeraFila: [] };
    filas.forEach((f, i) => {
      for (const celda of hijos(f)) {
        if (!es(celda, 'table', 'table-cell')) continue;
        const ps = [];
        recorrer(celda, ps, null);
        t.parrafos.push(...ps.filter(b => b.tipo === 'p'));
        if (i === 0) {
          t.primeraFila.push(ps.map(b => b.texto || '').join(' ').trim());
          const st = autoCont[at(celda, 'table', 'style-name')];
          const fondoP = ps.some(b => b.tipo === 'p' && b._fondo);
          if ((st && st.fondo && st.fondo !== 'transparent' && !/^#?ffffff$/i.test(st.fondo)) || fondoP) t.sombreado = true;
        }
      }
    });
    destino.push(t);
  }

  function recorrer(cont, destino, contexto) {
    for (const el of hijos(cont)) {
      if (es(el, 'text', 'p') || es(el, 'text', 'h')) {
        const b = parrafo(el, contexto);
        const st = autoCont[at(el, 'text', 'style-name')];
        if (st && st.fondo && st.fondo !== 'transparent') b._fondo = true;
        destino.push(b);
      }
      else if (es(el, 'text', 'list')) {
        const nivel = contexto && contexto.lista ? contexto.lista.nivel + 1 : 1;
        const estilo = at(el, 'text', 'style-name') || (contexto && contexto.lista ? contexto.lista.estilo : '');
        for (const it of hijos(el)) recorrer(it, destino, { lista: { nivel, estilo, cabecera: es(it, 'text', 'list-header') } });
      }
      else if (es(el, 'text', 'section')) {
        const st = autoCont[at(el, 'text', 'style-name')] || comunes[at(el, 'text', 'style-name')];
        if (st && st.columnas > m.pagina.columnas) m._colSeccion = Math.max(m._colSeccion || 1, st.columnas);
        recorrer(el, destino, contexto);
      }
      else if (es(el, 'text', 'table-of-content') || es(el, 'text', 'illustration-index') || es(el, 'text', 'table-index') ||
               es(el, 'text', 'alphabetical-index') || es(el, 'text', 'bibliography') || es(el, 'text', 'user-index') || es(el, 'text', 'object-index')) indice(el, destino);
      else if (es(el, 'table', 'table')) tabla(el, destino);
      else if (es(el, 'draw', 'frame')) marco(el, null);
    }
  }
  recorrer(todos(contenido, 'office', 'text')[0], m.bloques, null);

  // Página de la portada y del resto
  const nombreDefecto = maestras.Standard ? 'Standard' : Object.keys(maestras)[0];
  const primeraPag = primerMaestro() || nombreDefecto;
  function primerMaestro() {
    const cuerpo = todos(contenido, 'office', 'text')[0];
    const dentroDeCambios = e => { for (let x = e; x && x !== cuerpo; x = x.parentNode) if (es(x, 'text', 'tracked-changes') || es(x, 'office', 'annotation')) return true; return false; };
    const p1 = cuerpo ? [...cuerpo.getElementsByTagNameNS(NS.text, '*')].find(e => (es(e, 'text', 'p') || es(e, 'text', 'h')) && !dentroDeCambios(e)) : null;
    const st = p1 ? autoCont[at(p1, 'text', 'style-name')] : null;
    if (st && st.pagina) return st.pagina;
    const c = p1 ? cadena(st ? st.padre : at(p1, 'text', 'style-name')) : [];
    return primero(c, 'pagina') || null;
  }
  const mpPortada = maestras[primeraPag] || maestras[nombreDefecto] || null;
  const otra = paginasUsadas.find(u => u.pagina !== primeraPag);
  const nombreCuerpo = otra ? otra.pagina : (mpPortada && mpPortada.siguiente && maestras[mpPortada.siguiente] ? mpPortada.siguiente : primeraPag);
  const mpCuerpo = maestras[nombreCuerpo] || mpPortada;
  if (mpCuerpo) {
    const d = disenos[mpCuerpo.diseno];
    if (d) m.pagina = { ancho: d.ancho, alto: d.alto, horizontal: d.ancho > d.alto || d.orient === 'landscape', margenes: d.margenes, columnas: d.columnas };
    m.cabecera = mpCuerpo.cabecera || m.cabecera; m.pie = mpCuerpo.pie || m.pie;
  }
  if (m._colSeccion) m.pagina.columnas = Math.max(m.pagina.columnas, m._colSeccion);
  delete m._colSeccion;
  if (mpPortada) {
    const cab = mpPortada.cabecera1 || mpPortada.cabecera, pie = mpPortada.pie1 || mpPortada.pie;
    m.portada = { cabecera: cab ? cab.texto : '', pie: pie ? pie.texto : '', numero: !!(pie && pie.numero) || !!(cab && cab.numero) };
  }
  return m;
}

/* ---------------------------------------------------------- DOCX (Word) */
async function leerDocx(zip) {
  const m = nuevoModelo('docx');
  const doc = await xml(zip, 'word/document.xml');
  if (!doc) throw new Error('formato');
  const estDoc = await xml(zip, 'word/styles.xml');
  const numDoc = await xml(zip, 'word/numbering.xml');
  const custom = await xml(zip, 'docProps/custom.xml');
  const rels = await xml(zip, 'word/_rels/document.xml.rels');
  const comDoc = await xml(zip, 'word/comments.xml');
  if (custom) for (const p of custom.getElementsByTagName('*')) if (p.localName === 'property') m.propiedades[p.getAttribute('name')] = p.textContent;
  for (const c of todos(comDoc, 'w', 'comment')) m.comentarios.push({ autor: at(c, 'w', 'author') });

  const val = (el, n) => { const h = hijo(el, 'w', n); return h ? at(h, 'w', 'val') : null; };
  const activo = (el, n) => { const h = hijo(el, 'w', n); if (!h) return false; const v = at(h, 'w', 'val'); return !(v === '0' || v === 'false' || v === 'off'); };
  const tri = (el, n) => { const h = hijo(el, 'w', n); if (!h) return null; const v = at(h, 'w', 'val'); return !(v === '0' || v === 'false' || v === 'off'); };
  const fuenteDe = rPr => { const f = hijo(rPr, 'w', 'rFonts'); if (!f) return ''; return at(f, 'w', 'ascii') || at(f, 'w', 'hAnsi') || (at(f, 'w', 'asciiTheme') ? 'tema:' + at(f, 'w', 'asciiTheme') : ''); };
  const colorDe = rPr => { const c = val(rPr, 'color'); return c && c !== 'auto' ? '#' + c : ''; };
  function pProps(pPr) {
    const ind = hijo(pPr, 'w', 'ind'), sp = hijo(pPr, 'w', 'spacing');
    const fl = at(ind, 'w', 'firstLine'), hg = at(ind, 'w', 'hanging');
    return {
      alin: val(pPr, 'jc') || '',
      sangria1: hg ? -twCm(hg) : fl ? twCm(fl) : null,
      sangriaIzq: ind && (at(ind, 'w', 'left') || at(ind, 'w', 'start')) ? twCm(at(ind, 'w', 'left') || at(ind, 'w', 'start')) : null,
      despues: sp && at(sp, 'w', 'after') ? +at(sp, 'w', 'after') / 20 : null,
      interlineado: sp && at(sp, 'w', 'line') && (at(sp, 'w', 'lineRule') || 'auto') === 'auto' ? +at(sp, 'w', 'line') / 240 : null,
      nivel: val(pPr, 'outlineLvl'),
      num: hijo(pPr, 'w', 'numPr') ? { id: val(hijo(pPr, 'w', 'numPr'), 'numId'), ilvl: val(hijo(pPr, 'w', 'numPr'), 'ilvl') } : null,
      salto: tri(pPr, 'pageBreakBefore'),
    };
  }
  function rProps(rPr) {
    return { negrita: tri(rPr, 'b'), cursiva: tri(rPr, 'i'), tamano: val(rPr, 'sz') ? +val(rPr, 'sz') / 2 : null, fuente: fuenteDe(rPr), color: colorDe(rPr), rStyle: val(rPr, 'rStyle') };
  }

  // Estilos (con la herencia basedOn) y valores por defecto
  const est = {};
  let idDefecto = null;
  const defP = estDoc ? pProps(todos(estDoc, 'w', 'pPrDefault').map(e => hijo(e, 'w', 'pPr'))[0]) : {};
  const defR = estDoc ? rProps(todos(estDoc, 'w', 'rPrDefault').map(e => hijo(e, 'w', 'rPr'))[0]) : {};
  for (const s of hijos(estDoc && estDoc.documentElement)) {
    if (!es(s, 'w', 'style')) continue;
    const id = at(s, 'w', 'styleId');
    if (at(s, 'w', 'type') === 'paragraph' && /^(1|true)$/.test(at(s, 'w', 'default'))) idDefecto = id;
    const tblFila = hijos(s).filter(h => es(h, 'w', 'tblStylePr') && at(h, 'w', 'type') === 'firstRow')
      .map(h => hijo(hijo(h, 'w', 'tcPr'), 'w', 'shd')).find(Boolean);
    est[id] = {
      tipo: at(s, 'w', 'type'), nombre: (val(s, 'name') || id).toLowerCase(), padre: val(s, 'basedOn'),
      p: pProps(hijo(s, 'w', 'pPr')), r: rProps(hijo(s, 'w', 'rPr')),
      filaSombreada: !!(tblFila && at(tblFila, 'w', 'fill') && !/^(auto|ffffff)$/i.test(at(tblFila, 'w', 'fill'))),
    };
  }
  const cadena = id => { const r = []; while (id && est[id] && r.length < 25) { r.push(est[id]); id = est[id].padre; } return r; };
  const de = (lista, f) => { for (const x of lista) { const v = f(x); if (v !== null && v !== undefined && v !== '') return v; } return null; };
  for (const id in est) if (est[id].tipo === 'paragraph') {
    const c = cadena(id);
    m.estilos[est[id].nombre] = { color: de(c, s => s.r.color) || '', fuente: de(c, s => s.r.fuente) || defR.fuente || '', tamano: de(c, s => s.r.tamano) || defR.tamano || 10 };
  }

  // Numeración
  const abstractos = {}, nums = {};
  for (const a of hijos(numDoc && numDoc.documentElement)) {
    if (es(a, 'w', 'abstractNum')) {
      const lv = {};
      for (const l of hijos(a)) if (es(l, 'w', 'lvl')) lv[at(l, 'w', 'ilvl')] = { fmt: val(l, 'numFmt') || 'decimal', texto: val(l, 'lvlText') || '' };
      abstractos[at(a, 'w', 'abstractNumId')] = lv;
    } else if (es(a, 'w', 'num')) nums[at(a, 'w', 'numId')] = val(a, 'abstractNumId');
  }
  const tipoNum = (id, ilvl) => {
    if (!id || id === '0') return null;
    const lv = (abstractos[nums[id]] || {})[ilvl || '0'];
    if (!lv || lv.fmt === 'none' || lv.texto === '') return null;
    return lv.fmt === 'bullet' ? 'vinetas' : 'numeros';
  };

  // Cabeceras y pies: sectores (secciones) con sus referencias
  const destinos = {};
  for (const r of rels ? [...rels.documentElement.children] : []) destinos[r.getAttribute('Id')] = r.getAttribute('Target');
  async function zona(id) {
    if (!id || !destinos[id]) return null;
    const x = await xml(zip, 'word/' + destinos[id].replace(/^\/?word\//, ''));
    if (!x) return null;
    const instr = todos(x, 'w', 'instrText').map(e => e.textContent).join(' ') + ' ' + todos(x, 'w', 'fldSimple').map(e => at(e, 'w', 'instr')).join(' ');
    return { texto: todos(x, 'w', 't').map(e => e.textContent).join('').trim(), numero: /\bPAGE\b/.test(instr) };
  }
  const secciones = [];   // {sectPr, primerBloque}

  let saltoPendiente = false;
  const campos = [];
  let indiceActual = null;

  function imagenesDe(dib) {
    for (const cont of hijos(dib)) {
      if (!es(cont, 'wp', 'inline') && !es(cont, 'wp', 'anchor')) continue;
      const d = hijo(cont, 'wp', 'docPr'), gd = hijo(hijo(cont, 'a', 'graphic'), 'a', 'graphicData');
      if (!d || !gd || !/picture/.test(gd.getAttribute('uri') || '')) continue;
      const ext = hijo(cont, 'wp', 'extent');
      m.imagenes.push({ alt: ((d.getAttribute('descr') || '') + ' ' + (d.getAttribute('title') || '')).trim(), ancho: ext ? +ext.getAttribute('cx') / 360000 : null });
    }
    for (const tx of todos(dib, 'w', 'txbxContent')) recorrer(tx, [], true);
  }
  function vml(pict) {
    for (const s of pict.getElementsByTagName('*')) if (s.localName === 'imagedata') m.imagenes.push({ alt: (s.parentNode.getAttribute('alt') || '').trim(), ancho: null });
    for (const tx of todos(pict, 'w', 'txbxContent')) recorrer(tx, [], true);
  }

  function parrafo(p) {
    const pPr = hijo(p, 'w', 'pPr');
    const propio = pProps(pPr);
    const idEstilo = val(pPr, 'pStyle') || idDefecto;
    const c = cadena(idEstilo);
    const pc = [propio, ...c.map(s => s.p), defP];
    const nivelTxt = de(pc, x => x.nivel);
    const nivel = nivelTxt !== null && +nivelTxt < 9 ? +nivelTxt + 1 : 0;
    let salto = saltoPendiente || !!de(pc, x => x.salto);
    saltoPendiente = false;
    const sect = hijo(pPr, 'w', 'sectPr');
    if (sect && val(sect, 'type') !== 'continuous') saltoPendiente = true;
    const num = de(pc, x => x.num);
    const tn = num ? tipoNum(num.id, num.ilvl || (propio.num ? '0' : String(Math.max(0, nivel - 1)))) : null;

    const ac = { texto: '', runs: [], objeto: false, secuencias: [] };
    let hayTexto = false, brPagina = false;
    function run(r) {
      const rPr = hijo(r, 'w', 'rPr');
      let t = '';
      for (const n of hijos(r)) {
        if (es(n, 'w', 't')) t += n.textContent;
        else if (es(n, 'w', 'tab')) t += '\t';
        else if (es(n, 'w', 'br')) {
          if (at(n, 'w', 'type') === 'page') { brPagina = true; if (!hayTexto && !t) salto = true; else saltoPendiente = true; }
          else if (!at(n, 'w', 'type') || at(n, 'w', 'type') === 'textWrapping') t += '\n';
        }
        else if (es(n, 'w', 'drawing')) { ac.objeto = true; imagenesDe(n); }
        else if (es(n, 'w', 'pict') || es(n, 'w', 'object')) { ac.objeto = true; vml(n); }
        else if (es(n, 'mc', 'AlternateContent')) { const ch = hijo(n, 'mc', 'Choice'); if (ch) for (const x of hijos(ch)) { if (es(x, 'w', 'drawing')) { ac.objeto = true; imagenesDe(x); } } }
        else if (es(n, 'w', 'footnoteReference') || es(n, 'w', 'endnoteReference')) m.notas++;
        else if (es(n, 'w', 'fldChar')) {
          const tipo = at(n, 'w', 'fldCharType');
          if (tipo === 'begin') campos.push({ instr: '' });
          else if (tipo === 'separate' && campos.length) campo(campos[campos.length - 1].instr, ac);
          else if (tipo === 'end') { const cp = campos.pop(); if (cp && cp.indice) ac.indiceFin = true; }
        }
        else if (es(n, 'w', 'instrText') && campos.length) campos[campos.length - 1].instr += n.textContent;
      }
      if (t) {
        if (t.trim()) hayTexto = true;
        const rp = rProps(rPr);
        const cs = cadena(rp.rStyle).map(s => s.r);
        const todasR = [rp, ...cs, ...c.map(s => s.r), defR];
        ac.runs.push({
          texto: t, negrita: !!de(todasR, x => x.negrita), cursiva: !!de(todasR, x => x.cursiva),
          tamano: de(todasR, x => x.tamano) || 10, fuente: de(todasR, x => x.fuente) || '?',
          dFuente: !!rp.fuente, dTamano: rp.tamano !== null, dColor: !!rp.color && !/^#000000$/.test(rp.color), dNegrita: !!rp.negrita,
        });
        ac.texto += t;
      }
    }
    function campo(instr, acc) {
      const top = campos[campos.length - 1];
      if (/^\s*TOC\b/.test(instr)) { top.indice = true; acc.indice = instr; }
      const sq = instr.match(/^\s*SEQ\s+"?([^"\s\\]+)/);
      if (sq) acc.secuencias.push(sq[1]);
      if (/^\s*MERGEFIELD\b/.test(instr)) m.camposCombinar++;
    }
    function inline(el) {
      for (const n of hijos(el)) {
        if (es(n, 'w', 'r')) run(n);
        else if (es(n, 'w', 'del') || es(n, 'w', 'moveFrom')) { m.cambios.push({ autor: at(n, 'w', 'author'), tipo: 'deletion' }); }
        else if (es(n, 'w', 'ins') || es(n, 'w', 'moveTo')) { m.cambios.push({ autor: at(n, 'w', 'author'), tipo: 'insertion' }); inline(n); }
        else if (es(n, 'w', 'pPr')) continue;
        else if (es(n, 'w', 'fldSimple')) {
          const instr = at(n, 'w', 'instr');
          campos.push({ instr }); campo(instr, ac); campos.pop();
          if (/^\s*TOC\b/.test(instr)) ac.indiceSimple = instr;
          inline(n);
        }
        else inline(n); // hyperlink, smartTag, sdt, customXml...
      }
    }
    inline(p);
    for (const s of ac.secuencias) m.leyendas.push({ secuencia: s, tipo: tipoSecuencia(s), texto: ac.texto.trim() });
    // Un párrafo con solo un salto de página (Ctrl+Intro) no cuenta: el salto pasa al siguiente.
    if (brPagina && !ac.texto.trim() && !ac.objeto && !ac.indice && !ac.indiceSimple) { saltoPendiente = true; return { tipo: 'salto', sect }; }
    const conTexto = ac.runs.filter(r => r.texto.trim());
    let lista = null;
    if (!nivel && tn) lista = { nivel: +(num.ilvl || 0) + 1, tipo: tn };
    const nombreEst = (est[idEstilo] && est[idEstilo].nombre) || 'normal';
    return {
      tipo: 'p', texto: ac.texto, estilo: nombreEst, nivel, salto, tituloIndice: /(index|contents|figures|toc|bibliography|illustration index|table index) heading|t[ií]tulo de tdc|t[ií]tulo del? [ií]ndice/.test(nombreEst) || undefined,
      numerado: nivel > 0 && tn === 'numeros', lista,
      alin: ALIN[de(pc, x => x.alin)] || 'izquierda',
      sangria1: de(pc, x => x.sangria1) || 0, sangriaIzq: de(pc, x => x.sangriaIzq) || 0,
      despues: de(pc, x => x.despues) || 0, interlineado: de(pc, x => x.interlineado) || 1,
      fuentes: [...new Set(conTexto.map(r => r.fuente))], tamanos: [...new Set(conTexto.map(r => r.tamano))],
      directo: { fuente: conTexto.some(r => r.dFuente), tamano: conTexto.some(r => r.dTamano), color: conTexto.some(r => r.dColor) },
      todoNegrita: conTexto.length > 0 && conTexto.every(r => r.negrita), negritaInicio: conTexto.length > 0 && conTexto[0].negrita,
      grande: conTexto.some(r => r.dTamano && r.tamano >= 14),
      objeto: ac.objeto, sect,
      _indice: ac.indice || ac.indiceSimple || null, _indiceFin: !!ac.indiceFin,
    };
  }

  const claseIndice = instr => { const c = (instr || '').match(/\\c\s+"?([^"\\]+?)"?\s*(\\|$)/); return c ? (tipoSecuencia(c[1].trim()) === 'figura' ? 'ilustraciones' : tipoSecuencia(c[1].trim()) === 'tabla' ? 'tablas' : 'otro') : 'sumario'; };
  const esTituloIndice = b => /toc heading|contents heading|t[ií]tulo de tdc|encabezado de tabla de contenido|table of figures heading/.test(b.estilo) && !b._indice;
  const bloqueIndice = (clase, salto) => clase === 'sumario' ? { tipo: 'sumario', salto, entradas: [] } : { tipo: 'indice', clase, salto, entradas: [] };

  function tabla(el, destino, dentroIndice) {
    const filas = hijos(el).filter(h => es(h, 'w', 'tr'));
    const grid = hijo(el, 'w', 'tblGrid');
    const tPr = hijo(el, 'w', 'tblPr');
    const estT = est[val(tPr, 'tblStyle')];
    const t = { tipo: 'tabla', filas: filas.length, columnas: grid ? hijos(grid).filter(g => es(g, 'w', 'gridCol')).length : 0,
      encabezado: filas.length > 0 && activo(hijo(filas[0], 'w', 'trPr'), 'tblHeader'), sombreado: false, parrafos: [], primeraFila: [] };
    const look = hijo(tPr, 'w', 'tblLook');
    const lookFila = look ? (at(look, 'w', 'firstRow') === '1' || (parseInt(at(look, 'w', 'val') || '0', 16) & 0x20) > 0) : true;
    if (estT && cadena(val(tPr, 'tblStyle')).some(s => s.filaSombreada) && lookFila) t.sombreado = true;
    filas.forEach((f, i) => {
      for (const tc of hijos(f).filter(h => es(h, 'w', 'tc'))) {
        const ps = [];
        recorrer(tc, ps, dentroIndice);
        t.parrafos.push(...ps.filter(b => b.tipo === 'p'));
        if (i === 0) {
          t.primeraFila.push(ps.map(b => b.texto || '').join(' ').trim());
          const shd = hijo(hijo(tc, 'w', 'tcPr'), 'w', 'shd');
          const fill = shd ? at(shd, 'w', 'fill') : '';
          if (fill && !/^(auto|ffffff)$/i.test(fill)) t.sombreado = true;
        }
      }
    });
    destino.push(t);
  }

  function recorrer(cont, destino, dentroIndice) {
    for (const el of hijos(cont)) {
      if (es(el, 'w', 'p')) {
        const b = parrafo(el);
        const sect = b.sect;
        delete b.sect;
        if (b.tipo === 'salto') { if (sect && destino === m.bloques) secciones.push({ sectPr: sect, hasta: m.bloques.length }); continue; }
        if (sect && destino === m.bloques) b._sect = sect;
        if (!dentroIndice && (b._indice || indiceActual)) {
          if (!indiceActual) { indiceActual = bloqueIndice(claseIndice(b._indice), b.salto); destino.push(indiceActual); }
          if (b.texto.trim() && !esTituloIndice(b)) indiceActual.entradas.push(b.texto);
          if (b._indiceFin || (b._indice && /^\s*TOC/.test(b._indice) && b._indiceFin)) indiceActual = null;
          continue;
        }
        delete b._indice; delete b._indiceFin;
        destino.push(b);
        if (b._sect) { secciones.push({ sectPr: b._sect, hasta: m.bloques.length }); delete b._sect; }
      } else if (es(el, 'w', 'tbl')) tabla(el, destino, dentroIndice);
      else if (es(el, 'w', 'sdt')) {
        const pr = hijo(el, 'w', 'sdtPr');
        const gal = pr ? todos(pr, 'w', 'docPartGallery')[0] : null;
        const sc = hijo(el, 'w', 'sdtContent');
        if (gal && /table of contents|table of figures/i.test(at(gal, 'w', 'val'))) {
          const dentro = [];
          recorrer(sc, dentro, true);
          const ps = dentro.filter(b => b.tipo === 'p');
          const conInstr = ps.find(b => b._indice);
          const bl = bloqueIndice(/figures/i.test(at(gal, 'w', 'val')) ? 'ilustraciones' : claseIndice(conInstr && conInstr._indice), ps.length ? ps[0].salto : false);
          bl.entradas = ps.filter(b => b.texto.trim() && !esTituloIndice(b)).map(b => b.texto);
          destino.push(bl);
          campos.length = 0; indiceActual = null;
        } else recorrer(sc, destino, dentroIndice);
      } else if (es(el, 'w', 'ins')) recorrer(el, destino, dentroIndice);
    }
  }
  const cuerpo = todos(doc, 'w', 'body')[0];
  recorrer(cuerpo, m.bloques, false);
  for (const b of m.bloques) if (b.tipo === 'p') { delete b._indice; delete b._indiceFin; delete b.sect; }
  for (const e of [...todos(cuerpo, 'w', 'rPrChange'), ...todos(cuerpo, 'w', 'pPrChange')]) m.cambios.push({ autor: at(e, 'w', 'author'), tipo: 'format' });

  // Secciones: la última es la del cuerpo (w:body/w:sectPr)
  const ultima = hijo(cuerpo, 'w', 'sectPr');
  if (ultima) secciones.push({ sectPr: ultima, hasta: m.bloques.length });
  const refs = sp => {
    const r = {};
    for (const h of hijos(sp)) if (es(h, 'w', 'headerReference') || es(h, 'w', 'footerReference')) r[h.localName.replace('Reference', '') + ':' + (at(h, 'w', 'type') || 'default')] = at(h, 'r', 'id');
    return r;
  };
  // Las secciones heredan cabecera y pie de la anterior si no los definen
  let heredadas = {};
  const info = [];
  for (const s of secciones) { heredadas = Object.assign({}, heredadas, refs(s.sectPr)); info.push({ refs: heredadas, sp: s.sectPr, hasta: s.hasta }); }
  if (info.length) {
    const iTitulo = m.bloques.findIndex(b => b.tipo === 'p' && b.nivel === 1);
    const sCuerpo = info.find(s => iTitulo < 0 || s.hasta > iTitulo) || info[info.length - 1];
    const sPortada = info[0];
    const pg = hijo(sCuerpo.sp, 'w', 'pgSz'), mg = hijo(sCuerpo.sp, 'w', 'pgMar'), cl = hijo(sCuerpo.sp, 'w', 'cols');
    const ancho = pg ? twCm(at(pg, 'w', 'w')) : 21, alto = pg ? twCm(at(pg, 'w', 'h')) : 29.7;
    m.pagina = {
      ancho, alto, horizontal: ancho > alto || at(pg, 'w', 'orient') === 'landscape',
      margenes: mg ? { sup: twCm(at(mg, 'w', 'top')), inf: twCm(at(mg, 'w', 'bottom')), izq: twCm(at(mg, 'w', 'left')), der: twCm(at(mg, 'w', 'right')) } : m.pagina.margenes,
      columnas: Math.max(1, ...info.map(s => +(at(hijo(s.sp, 'w', 'cols'), 'w', 'num') || 1))),
    };
    m.cabecera = (await zona(sCuerpo.refs['header:default'])) || m.cabecera;
    m.pie = (await zona(sCuerpo.refs['footer:default'])) || m.pie;
    const titulo1 = activo(sPortada.sp, 'titlePg');
    const cab = titulo1 ? await zona(sPortada.refs['header:first']) : await zona(sPortada.refs['header:default']);
    const pie = titulo1 ? await zona(sPortada.refs['footer:first']) : await zona(sPortada.refs['footer:default']);
    m.portada = { cabecera: cab ? cab.texto : '', pie: pie ? pie.texto : '', numero: !!((cab && cab.numero) || (pie && pie.numero)) };
  }
  return m;
}

async function analizar(buf, nombre) {
  let zip;
  try { zip = await leerZip(buf); } catch (e) { throw new Error(/\.doc$/i.test(nombre || '') ? 'doc' : /\.pdf$/i.test(nombre || '') ? 'pdf' : 'nozip'); }
  if (zip.tiene('word/document.xml')) return leerDocx(zip);
  if (zip.tiene('content.xml')) {
    const tipo = await zip.texto('mimetype');
    if (tipo && !/opendocument\.text/.test(tipo)) throw new Error('otro');
    return leerOdt(zip);
  }
  throw new Error('otro');
}

/* =====================================================================
   3. AYUDAS PARA LOS RETOS
   ===================================================================== */
const NOMBRES = {
  'title': 'Título general', 'subtitle': 'Subtítulo', 'heading 1': 'Título 1', 'heading 2': 'Título 2', 'heading 3': 'Título 3',
  'heading': 'Encabezado', 'standard': 'Predeterminado', 'normal': 'Predeterminado', 'defecto': 'Predeterminado',
  'text body': 'Cuerpo de texto', 'body text': 'Cuerpo de texto', 'caption': 'Leyenda', 'list paragraph': 'Lista', 'list bullet': 'Lista',
  'table contents': 'Contenido de tabla', 'table heading': 'Encabezado de tabla', 'figure': 'Figura', 'illustration': 'Ilustración',
};
const nombreEstilo = e => NOMBRES[e] || (e ? e.charAt(0).toUpperCase() + e.slice(1) : '—');
const norm = s => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const sinNumero = s => s.replace(/^\s*\d+(\.\d+)*\.?[\s\t]*/, '');
const clave = s => norm(sinNumero(s));
// Entrada de un índice: «1. Texto⇥3» (Writer) o «1.⇥Texto⇥3» (Word) → «texto»
const entradaClave = s => clave(s.replace(/[\t .]*\d+\s*$/, '').replace(/\.{3,}\s*$/, '').replace(/\t/g, ' '));
const cita = s => '«' + (s.length > 45 ? s.slice(0, 43) + '…' : s) + '»';
const lista = (xs, n = 3) => xs.slice(0, n).join(', ') + (xs.length > n ? ' y ' + (xs.length - n) + ' más' : '');
const cm = x => (Math.round(x * 10) / 10).toString().replace('.', ',') + ' cm';

const parrafosDe = m => m.bloques.filter(b => b.tipo === 'p');
const conTexto = m => parrafosDe(m).filter(b => b.texto.trim());
const buscar = (m, texto) => parrafosDe(m).find(b => clave(b.texto) === clave(texto));
const empieza = (m, texto) => parrafosDe(m).find(b => norm(b.texto).startsWith(norm(texto)));
const contiene = (m, texto) => parrafosDe(m).find(b => norm(b.texto).includes(norm(texto)));
const esTitulo = b => b.tipo === 'p' && b.nivel > 0;
const esTexto = b => b.tipo === 'p' && !b.nivel && !['title', 'subtitle'].includes(b.estilo) && b.texto.trim();
const pareceTitulo = b => esTexto(b) && !b.lista && !b.tituloIndice && b.texto.trim().length < 70 && !/[.:;,]$/.test(b.texto.trim()) && (b.todoNegrita || b.grande);
const textoTodo = m => [...parrafosDe(m).map(b => b.texto), ...m.bloques.filter(b => b.tipo === 'tabla').flatMap(t => t.parrafos.map(b => b.texto))].join('\n');
const sumarioDe = m => m.bloques.find(b => b.tipo === 'sumario');
const tablasDe = m => m.bloques.filter(b => b.tipo === 'tabla');
const ok = (cond, pista) => ({ ok: !!cond, pista });

function comprobarNiveles(m, textos, nivel) {
  const mal = [];
  for (const t of textos) {
    const b = buscar(m, t);
    if (!b) mal.push(cita(t) + ' no aparece (¿has cambiado el texto?)');
    else if (b.nivel !== nivel) mal.push(cita(t) + ' tiene el estilo ' + nombreEstilo(b.estilo));
  }
  return mal;
}
function maxVacios(m) {
  let max = 0, n = 0;
  for (const b of m.bloques) {
    if (b.tipo === 'p' && !b.texto.trim() && !b.objeto) { n++; max = Math.max(max, n); } else n = 0;
  }
  return max;
}
const colorCambiado = (m, estilo) => { const e = m.estilos[estilo]; return !!e && !!e.color && !/^#?(000000|auto)$/i.test(e.color); };
// Párrafos entre un título y el siguiente
function seccion(m, titulo) {
  const ps = m.bloques;
  const i = ps.findIndex(b => b.tipo === 'p' && b.nivel && clave(b.texto) === clave(titulo));
  if (i < 0) return null;
  const r = [];
  for (let k = i + 1; k < ps.length; k++) { if ((ps[k].tipo === 'p' && ps[k].nivel && ps[k].nivel <= ps[i].nivel) || ps[k].tituloIndice || ps[k].tipo === 'indice' || ps[k].tipo === 'sumario') break; r.push(ps[k]); }
  return r;
}

/* ---- comprobaciones que se repiten en varios retos ---- */
const C = {
  estilosHistoria: { id: 'estilos', texto: 'Los apartados siguen con sus estilos (Título 1 y Título 2)', f: m => {
    const mal = comprobarNiveles(m, DOCS.historia.h1, 1).concat(comprobarNiveles(m, DOCS.historia.h2, 2));
    return ok(!mal.length, 'Revisa: ' + lista(mal) + '. Es el reto de la sesión 4.');
  } },
  enter: { id: 'enter', texto: 'No usas Intro para bajar el texto (nunca 3 párrafos vacíos seguidos)', f: m => {
    const n = maxVacios(m);
    return ok(n < 3, 'Hay ' + n + ' párrafos vacíos seguidos. Bórralos y usa un salto de página (Ctrl+Intro) o el espacio entre párrafos.');
  } },
  sumarioActualizado: { id: 'actualizado', texto: 'El sumario está actualizado', f: m => {
    const s = sumarioDe(m);
    if (!s) return ok(false, 'Primero inserta el sumario.');
    const entradas = new Set(s.entradas.map(entradaClave));
    const titulos = parrafosDe(m).filter(b => b.nivel >= 1 && b.nivel <= 3 && b.texto.trim());
    const faltan = titulos.filter(b => !entradas.has(clave(b.texto)));
    const claves = new Set(titulos.map(b => clave(b.texto)));
    const sobran = s.entradas.filter(e => !claves.has(entradaClave(e)));
    return ok(!faltan.length && !sobran.length, 'Clic derecho sobre el sumario → Actualizar índice. ' + (faltan.length ? 'Faltan: ' + lista(faltan.map(b => cita(b.texto))) + '. ' : '') + (sobran.length ? 'Sobran: ' + lista(sobran.map(t => cita(sinNumero(t.replace(/[\t .]*\d+\s*$/, '').replace(/\t/g, ' '))))) + '.' : ''));
  } },
};

/* =====================================================================
   4. RETOS
   Cada reto: {titulo, doc (marca del archivo de partida), comprobaciones: [{id, texto, f(m) → {ok, pista}}]}
   ===================================================================== */
const DOCS = {
  detective: { titulo: 'MI TRABAJO DE HISTORIA', lista: ['Paleolítico', 'Neolítico'], apartado1: 'LA PREHISTORIA' },
  carta: {
    destinatario: ['Concejalía de Juventud', 'Ayuntamiento de Sant Vicent del Raspeig'],
    cuerpo: ['Me dirijo a usted', 'Durante las semanas de exámenes', 'Adjuntamos las firmas'],
  },
  programa: {
    titulo: 'Semana Cultural 2027',
    actividades: ['9:00 Inauguración', '10:00 Concurso de microrrelatos', '12:00 Exposición de fotografía', '9:00 Charla', '11:30 Talleres',
      '9:00 Gimcana', '11:30 Torneo de ajedrez', '12:30 Concierto', '9:00 Mesa redonda', '11:30 Teatro', '9:00 Mercadillo', '11:00 Entrega de premios', '12:00 Fiesta de clausura'],
    talleres: ['Fotografía con el móvil', 'Cómic y novela gráfica', 'Robótica con micro:bit', 'Cocina de la abuela'],
    normas: ['Apúntate a los talleres', 'Cada persona puede elegir', 'Sé puntual', 'Para el mercadillo'],
  },
  historia: {
    titulo: 'Breve historia de la escritura',
    subtitulo: 'Trabajo de Lengua castellana y Literatura · 4.º ESO',
    h1: ['Introducción', 'Los primeros sistemas de escritura', 'El alfabeto', 'Del manuscrito a la imprenta', 'La escritura digital', 'Conclusiones', 'Bibliografía'],
    h2: ['Mesopotamia: la escritura cuneiforme', 'Egipto: los jeroglíficos', 'Los códices medievales', 'La revolución de Gutenberg'],
    faltas: [['usava', 'usaba'], ['exijía', 'exigía'], ['facil', 'fácil'], ['tubo', 'tuvo'], ['ayudo a difundir', 'ayudó a difundir'], ['a echo', 'ha hecho']],
    tabla: ['Cuneiforme', 'Jeroglífica', 'Alfabeto fenicio', 'Alfabeto griego'],
    filaNueva: 'Alfabeto latino',
  },
  diploma: {
    participantes: [
      ['Aitana', 'Pastor Ruiz', 'Fotografía con el móvil'], ['Hugo', 'Sánchez Llorca', 'Robótica con micro:bit'], ['Nerea', 'Gómez Pérez', 'Cómic y novela gráfica'],
      ['Iker', 'Martínez Soler', 'Cocina de la abuela'], ['Valeria', 'López Ferrándiz', 'Fotografía con el móvil'], ['Marc', 'Navarro Ripoll', 'Robótica con micro:bit'],
      ['Lucía', 'Torres Agulló', 'Cómic y novela gráfica'], ['Youssef', 'El Amrani', 'Robótica con micro:bit'], ['Paula', 'Mira Cerdá', 'Cocina de la abuela'],
      ['Joan', 'Ferrer Boix', 'Fotografía con el móvil'], ['Sofía', 'Ivanova', 'Cómic y novela gráfica'], ['Álex', 'Moreno Vidal', 'Cocina de la abuela'],
      ['Carla', 'Román Esteve', 'Robótica con micro:bit'], ['Daniel', 'Castelló Pina', 'Fotografía con el móvil'], ['Laia', 'Juan Brotons', 'Cómic y novela gráfica'],
      ['Mateo', 'Ortiz Galiana', 'Cocina de la abuela'], ['Emma', 'Quiles Sempere', 'Robótica con micro:bit'], ['Adrián', 'Bernabéu Lledó', 'Fotografía con el móvil'],
      ['Martina', 'Santos Oliver', 'Cómic y novela gráfica'], ['Pablo', 'Rico Jover', 'Cocina de la abuela'], ['Irene', 'Costa Alemañ', 'Robótica con micro:bit'],
      ['Li', 'Wang', 'Fotografía con el móvil'], ['Noa', 'Selva Amorós', 'Cómic y novela gráfica'], ['Rubén', 'Gil Maciá', 'Cocina de la abuela'],
    ],
  },
};

const RETOS = {
  '01': {
    titulo: 'Sesión 1 · Detective de formato', doc: 'detective',
    comprobaciones: [
      { id: 'centrado', texto: 'El título está centrado con el botón <b>Centrar</b>, no con espacios', f: m => {
        const b = contiene(m, DOCS.detective.titulo);
        if (!b) return ok(false, 'No encuentro el título «MI TRABAJO DE HISTORIA».');
        return ok(b.alin === 'centro' && !/^\s/.test(b.texto), /^\s/.test(b.texto) ? 'Todavía hay espacios delante del título: bórralos.' : 'Pon el cursor en el título y pulsa Centrar (Ctrl+E).');
      } },
      { id: 'espacios', texto: 'No hay espacios para colocar el texto (ni sangrías con espacios ni espacios dobles)', f: m => {
        const mal = conTexto(m).filter(b => !norm(b.texto).includes(norm(DOCS.detective.titulo)) && /^[ \t]{2,}|\S {2,}\S/.test(b.texto));
        return ok(!mal.length, 'Revisa: ' + lista(mal.map(b => cita(b.texto.trim()))) + '. Activa las marcas de formato (Ctrl+F10) para ver los puntos de los espacios.');
      } },
      C.enter,
      { id: 'salto', texto: '«1. LA PREHISTORIA» empieza en una página nueva con un <b>salto de página</b>', f: m => {
        const b = contiene(m, DOCS.detective.apartado1);
        return ok(b && b.salto, 'Pon el cursor delante de «1. LA PREHISTORIA» y pulsa Ctrl+Intro.');
      } },
      { id: 'lista', texto: 'Paleolítico y Neolítico son una lista con <b>viñetas</b> de verdad', f: m => {
        const bs = DOCS.detective.lista.map(t => contiene(m, t));
        const mal = bs.filter(b => !b || !b.lista || /^\s*[-–•*]/.test(b.texto));
        return ok(!mal.length, bs.some(b => b && /^\s*[-–•*]/.test(b.texto)) ? 'Borra los guiones escritos a mano y pulsa el botón Lista no ordenada.' : 'Selecciona las dos líneas y pulsa el botón Lista no ordenada (Formato → Listas → Lista no ordenada).');
      } },
      { id: 'raro', texto: 'Has quitado la letra y el color «raros» (Comic Sans, fucsia...)', f: m => {
        const mal = conTexto(m).filter(b => b.directo.color || b.fuentes.some(f => /comic|times/i.test(f)));
        return ok(!mal.length, 'Selecciona ' + lista(mal.map(b => cita(b.texto.trim())), 2) + ' y usa Formato → Limpiar formato directo (Ctrl+M).');
      } },
      { id: 'pagina', texto: 'No hay números de página escritos a mano', f: m => {
        const b = conTexto(m).find(x => /^\s*p[aá]gina\s*\d+\s*$/i.test(x.texto));
        return ok(!b, 'Borra «Página 2»: el número de página se pone en el pie de página con un campo (sesión 8).');
      } },
    ],
  },
  '02': {
    titulo: 'Sesión 2 · Una carta formal', doc: 'carta',
    comprobaciones: [
      { id: 'fuente', texto: 'Todo el texto tiene <b>el mismo tipo de letra</b>, de 11 o 12 puntos, y no es el de por defecto', f: m => {
        const ps = conTexto(m);
        const fuentes = new Set(ps.flatMap(b => b.fuentes)), tams = new Set(ps.flatMap(b => b.tamanos));
        const defecto = [...fuentes].some(f => /liberation serif|times new roman|^\?$/i.test(f));
        const t = [...tams][0];
        return ok(fuentes.size === 1 && tams.size === 1 && t >= 11 && t <= 12 && !defecto,
          fuentes.size > 1 ? 'Hay ' + fuentes.size + ' tipos de letra: ' + lista([...fuentes].map(f => f.replace(/^tema:.*/, 'del tema')), 4) + '. Selecciona todo (Ctrl+A) y elige uno.'
          : tams.size > 1 ? 'Hay varios tamaños: ' + [...tams].join(', ') + ' pt. Selecciona todo y pon 11 o 12.'
          : defecto ? 'Cambia el tipo de letra por uno sin serifa, como Liberation Sans o Carlito.' : 'El tamaño debe ser 11 o 12 pt.');
      } },
      { id: 'derecha', texto: 'El destinatario y la fecha están <b>alineados a la derecha</b>', f: m => {
        const bs = [...DOCS.carta.destinatario.map(t => contiene(m, t)), parrafosDe(m).find(b => /\d{1,2} de [a-záéíóú]+ de \d{4}/i.test(b.texto))];
        const mal = bs.filter(b => !b || b.alin !== 'derecha');
        return ok(!mal.length, 'Sin alinear a la derecha: ' + lista(mal.filter(Boolean).map(b => cita(b.texto.trim()))) + '. Formato → Alinear texto → Derecha (Ctrl+R).');
      } },
      { id: 'justificado', texto: 'Los 3 párrafos del cuerpo están <b>justificados</b>', f: m => {
        const mal = DOCS.carta.cuerpo.map(t => empieza(m, t)).filter(b => !b || b.alin !== 'justificado');
        return ok(!mal.length, 'Sin justificar: ' + mal.length + ' de 3. Botón Justificar (Ctrl+J).');
      } },
      { id: 'sangria', texto: 'Los párrafos del cuerpo tienen <b>sangría de primera línea</b> (al menos 0,5 cm)', f: m => {
        const mal = DOCS.carta.cuerpo.map(t => empieza(m, t)).filter(b => !b || b.sangria1 < 0.45);
        return ok(!mal.length, 'Formato → Párrafo… → Sangrías y espaciado → Primer renglón: 1 cm.');
      } },
      { id: 'espacio', texto: 'Los párrafos se separan con <b>espacio después</b> (6 pt o más), no con líneas en blanco', f: m => {
        const cuerpo = DOCS.carta.cuerpo.map(t => empieza(m, t)).filter(Boolean);
        const poco = cuerpo.filter(b => b.despues < 5.5);
        return ok(cuerpo.length === 3 && !poco.length && maxVacios(m) === 0, maxVacios(m) ? 'Hay líneas en blanco (párrafos vacíos): bórralas y usa el espacio después.' : 'Formato → Párrafo… → Sangrías y espaciado → Bajo el párrafo: 0,21 cm (6 pt) o más.');
      } },
      { id: 'asunto', texto: '«Asunto:» está en <b>negrita</b>', f: m => {
        const b = empieza(m, 'Asunto');
        return ok(b && b.negritaInicio, 'Selecciona «Asunto:» y pulsa Ctrl+B.');
      } },
    ],
  },
  '03': {
    titulo: 'Sesión 3 · El programa de la Semana Cultural', doc: 'programa',
    comprobaciones: [
      { id: 'horizontal', texto: 'La página está en <b>horizontal</b>', f: m => ok(m.pagina.horizontal, 'Formato → Estilo de página… → Página → Orientación: Horizontal.') },
      { id: 'margenes', texto: 'Los cuatro <b>márgenes</b> miden 1,5 cm', f: m => {
        const g = m.pagina.margenes;
        const mal = Object.values(g).some(v => v === null || Math.abs(v - 1.5) > 0.06);
        return ok(!mal, 'Ahora: arriba ' + cm(g.sup) + ', abajo ' + cm(g.inf) + ', izquierda ' + cm(g.izq) + ', derecha ' + cm(g.der) + '. Formato → Estilo de página… → Página → Márgenes.');
      } },
      { id: 'columnas', texto: 'El programa está en <b>2 columnas</b>', f: m => ok(m.pagina.columnas === 2, 'Formato → Columnas… → 2 columnas (Aplicar a: Estilo de página).') },
      { id: 'vinetas', texto: 'Las 13 actividades son una lista con <b>viñetas</b>', f: m => {
        const mal = DOCS.programa.actividades.map(t => [t, empieza(m, t)]).filter(([, b]) => !b || !b.lista || b.lista.tipo !== 'vinetas' || b.lista.nivel !== 1);
        return ok(!mal.length, 'Faltan ' + mal.length + ': ' + lista(mal.map(([t]) => cita(t))) + '.');
      } },
      { id: 'subnivel', texto: 'Los 4 talleres están en un <b>segundo nivel</b> de la lista', f: m => {
        const mal = DOCS.programa.talleres.map(t => buscar(m, t)).filter(b => !b || !b.lista || b.lista.nivel < 2);
        return ok(!mal.length, 'Pon el cursor al principio de cada taller y pulsa Tab: baja un nivel en la lista.');
      } },
      { id: 'numerada', texto: 'Las 4 normas son una lista <b>numerada</b>', f: m => {
        const mal = DOCS.programa.normas.map(t => empieza(m, t)).filter(b => !b || !b.lista || b.lista.tipo !== 'numeros');
        return ok(!mal.length, 'Selecciona las normas y pulsa el botón Lista ordenada (Formato → Listas → Lista ordenada).');
      } },
      { id: 'dias', texto: 'Los días de la semana destacan en <b>negrita</b>', f: m => {
        const dias = parrafosDe(m).filter(b => /^(lunes|martes|mi[eé]rcoles|jueves|viernes)\b/i.test(b.texto.trim()));
        const mal = dias.filter(b => !b.todoNegrita && !b.nivel);
        return ok(dias.length === 5 && !mal.length, 'Pon en negrita: ' + lista(mal.map(b => cita(b.texto.trim()))) + '.');
      } },
    ],
  },
  '04': {
    titulo: 'Sesión 4 · Estilos: la historia de la escritura', doc: 'historia',
    comprobaciones: [
      { id: 'titulo', texto: 'El título del trabajo tiene el estilo <b>Título</b>', f: m => {
        const b = buscar(m, DOCS.historia.titulo);
        return ok(!!b && b.estilo === 'title', b ? 'Ahora tiene el estilo ' + nombreEstilo(b.estilo) + '. Haz clic en él y elige «Título general» (o «Título») en la lista de estilos.' : 'No encuentro el título «Breve historia de la escritura».');
      } },
      { id: 'h1', texto: 'Los 7 apartados principales tienen el estilo <b>Título 1</b>', f: m => {
        const mal = comprobarNiveles(m, DOCS.historia.h1, 1);
        return ok(!mal.length, 'Revisa: ' + lista(mal) + '.');
      } },
      { id: 'h2', texto: 'Los 4 subapartados tienen el estilo <b>Título 2</b>', f: m => {
        const mal = comprobarNiveles(m, DOCS.historia.h2, 2);
        return ok(!mal.length, 'Revisa: ' + lista(mal) + '.');
      } },
      { id: 'falsos', texto: 'No hay títulos «falsos» (negrita y letra grande puestas a mano)', f: m => {
        const f = parrafosDe(m).filter(pareceTitulo);
        return ok(!f.length, 'Parecen títulos, pero no tienen estilo de título: ' + lista(f.map(b => cita(b.texto))) + '. Quítales el formato (Ctrl+M) y aplica el estilo.');
      } },
      { id: 'color', texto: 'Has cambiado el color del estilo <b>Título 1</b>', f: m => ok(colorCambiado(m, 'heading 1'), 'Clic derecho sobre un Título 1 → Editar estilo… → Efectos tipográficos → Color de letra.') },
      { id: 'directo', texto: 'El texto no tiene cambios de fuente, tamaño o color hechos a mano', f: m => {
        const f = conTexto(m).filter(b => !pareceTitulo(b) && (b.directo.fuente || b.directo.tamano || b.directo.color));
        return ok(!f.length, 'Tienen formato directo: ' + lista(f.map(b => cita(b.texto))) + '. Selecciónalos y usa Formato → Limpiar formato directo (Ctrl+M).');
      } },
    ],
  },
  '05': {
    titulo: 'Sesión 5 · Numeración, portada y sumario', doc: 'historia',
    comprobaciones: [
      C.estilosHistoria,
      { id: 'numeracion', texto: 'Los títulos se numeran solos (1, 2… y 1.1, 1.2…)', f: m => {
        const t = parrafosDe(m).filter(b => b.nivel === 1 || b.nivel === 2);
        const sin = t.filter(b => !b.numerado);
        const n1 = t.some(b => b.nivel === 1 && b.numerado), n2 = t.some(b => b.nivel === 2 && b.numerado);
        return ok(t.length > 0 && !sin.length, !n1 && !n2 ? 'Herramientas → Numeración de títulos: elige el número «1, 2, 3…» para los niveles 1 y 2.' : !n2 ? 'Los Títulos 1 ya se numeran; falta el nivel 2 (en el mismo cuadro, nivel 2).' : 'Sin número: ' + lista(sin.map(b => cita(b.texto))) + '.');
      } },
      { id: 'portada', texto: 'La portada (título, subtítulo y tu nombre) está sola en la primera página', f: m => {
        const i = m.bloques.findIndex((b, k) => k > 0 && b.salto);
        const antes = i < 0 ? [] : m.bloques.slice(0, i).filter(b => b.tipo === 'p' && b.texto.trim());
        return ok(i > 0 && antes.length >= 3 && antes.length <= 6 && !antes.some(esTitulo),
          i < 0 ? 'No hay ningún salto de página. Ponte al final de la portada y pulsa Ctrl+Intro.'
          : antes.length < 3 ? 'En la portada faltan cosas: título, subtítulo y tu nombre (y el curso).' : 'El primer salto de página está demasiado abajo: la portada debe acabar después de tu nombre.');
      } },
      C.enter,
      { id: 'sumario', texto: 'Hay un <b>sumario automático</b>', f: m => {
        const falso = parrafosDe(m).find(b => /^(indice|sumario|tabla de contenidos?|contenido)$/.test(norm(b.texto)));
        return ok(!!sumarioDe(m), falso ? 'Has escrito el índice a mano. Bórralo e inserta uno automático: Insertar → Sumario e índice → Sumario, índice o bibliografía.' : 'Insertar → Sumario e índice → Sumario, índice o bibliografía.');
      } },
      { id: 'sumario_pagina', texto: 'El sumario está en su propia página', f: m => {
        const i = m.bloques.findIndex(b => b.tipo === 'sumario');
        if (i < 0) return ok(false, 'Primero inserta el sumario.');
        const sig = m.bloques.slice(i + 1).find(b => b.tipo !== 'p' || b.texto.trim() || b.objeto);
        return ok(m.bloques[i].salto && (!sig || sig.salto), !m.bloques[i].salto ? 'Pon un salto de página justo antes del sumario.' : 'Pon un salto de página justo después del sumario, antes de la Introducción.');
      } },
      C.sumarioActualizado,
    ],
  },
  '06': {
    titulo: 'Sesión 6 · Imágenes con leyenda', doc: 'historia',
    comprobaciones: [
      { id: 'imagenes', texto: 'Hay al menos <b>3 imágenes</b>', f: m => ok(m.imagenes.length >= 3, 'Hay ' + m.imagenes.length + '. Insertar → Imagen.') },
      { id: 'leyendas', texto: 'Cada imagen tiene una <b>leyenda</b> numerada (Ilustración 1, 2, 3…)', f: m => {
        const n = m.leyendas.filter(l => l.tipo === 'figura').length;
        return ok(m.imagenes.length > 0 && n >= m.imagenes.length, 'Hay ' + n + ' leyendas para ' + m.imagenes.length + ' imágenes. Clic derecho sobre la imagen → Insertar leyenda.');
      } },
      { id: 'creditos', texto: 'Cada leyenda dice de dónde es la foto (autor o licencia)', f: m => {
        const ls = m.leyendas.filter(l => l.tipo === 'figura');
        const mal = ls.filter(l => !/(cc[ -]?by|cc0|dominio p[uú]blico|licencia|autor|foto:|wikimedia|commons|©)/i.test(l.texto));
        return ok(ls.length > 0 && !mal.length, ls.length ? 'Sin crédito: ' + lista(mal.map(l => cita(l.texto))) + '. Añade, por ejemplo: «Foto: Autor, CC BY-SA 4.0».' : 'Primero pon las leyendas.');
      } },
      { id: 'alt', texto: 'Cada imagen tiene <b>texto alternativo</b> (para quien no puede verla)', f: m => {
        const sin = m.imagenes.filter(i => !i.alt);
        return ok(m.imagenes.length > 0 && !sin.length, sin.length + ' imágenes sin texto alternativo. Selecciona la imagen → Formato → Texto alternativo… (en Word: clic derecho → Ver texto alternativo).');
      } },
      { id: 'tamano', texto: 'Las imágenes caben en la página (no más anchas que el texto)', f: m => {
        const util = m.pagina.ancho - m.pagina.margenes.izq - m.pagina.margenes.der + 0.05;
        const anchas = m.imagenes.filter(i => i.ancho && i.ancho > util);
        return ok(m.imagenes.length > 0 && !anchas.length, anchas.length + ' imágenes se salen del margen. Hazlas más pequeñas arrastrando una esquina con Mayús pulsada.');
      } },
      { id: 'indice', texto: 'Hay un <b>índice de ilustraciones</b>', f: m => ok(m.bloques.some(b => b.tipo === 'indice' && b.clase === 'ilustraciones'), 'Insertar → Sumario e índice → Sumario, índice o bibliografía… → Tipo: Índice de figuras.') },
    ],
  },
  '07': {
    titulo: 'Sesión 7 · Una tabla resumen', doc: 'historia',
    comprobaciones: [
      { id: 'tabla', texto: 'Los datos con tabuladores ahora son una <b>tabla</b> de 4 columnas', f: m => {
        const t = tablasDe(m).find(x => x.parrafos.some(b => /cuneiforme/i.test(b.texto)));
        return ok(t && t.columnas >= 4, t ? 'La tabla tiene ' + t.columnas + ' columnas.' : 'Selecciona las 5 líneas → Tabla → Convertir → Texto en tabla → Tabulaciones.');
      } },
      { id: 'tabuladores', texto: 'No quedan columnas hechas con tabuladores', f: m => {
        const mal = conTexto(m).filter(b => (b.texto.match(/\t/g) || []).length >= 2);
        return ok(!mal.length, 'Todavía hay líneas con tabuladores: ' + lista(mal.map(b => cita(b.texto.replace(/\t/g, ' → ')))) + '.');
      } },
      { id: 'fila', texto: 'Has añadido la fila del <b>alfabeto latino</b>', f: m => {
        const t = tablasDe(m).find(x => x.parrafos.some(b => /latino/i.test(b.texto)));
        return ok(t && t.filas >= 6, 'Clic derecho en la última fila → Insertar → Filas debajo, y escribe los datos del alfabeto latino.');
      } },
      { id: 'encabezado', texto: 'La primera fila se repite como <b>encabezado</b> si la tabla cambia de página', f: m => {
        const t = tablasDe(m).find(x => x.parrafos.some(b => /cuneiforme/i.test(b.texto)));
        return ok(t && t.encabezado, 'Cursor en la tabla → Tabla → Repetir filas de cabecera en cada página (en Word: Propiedades de tabla → Fila → Repetir como fila de encabezado).');
      } },
      { id: 'sombreado', texto: 'La fila de encabezado tiene un <b>color de fondo</b>', f: m => {
        const t = tablasDe(m).find(x => x.parrafos.some(b => /cuneiforme/i.test(b.texto)));
        return ok(t && t.sombreado, 'Selecciona la primera fila → Tabla → Propiedades… → Fondo → Color.');
      } },
      { id: 'leyenda', texto: 'La tabla tiene una <b>leyenda</b> (Tabla 1)', f: m => ok(m.leyendas.some(l => l.tipo === 'tabla'), 'Clic derecho en la tabla → Insertar leyenda → Categoría: Tabla.') },
    ],
  },
  '08': {
    titulo: 'Sesión 8 · Cabecera, pie y notas', doc: 'historia',
    comprobaciones: [
      { id: 'cabecera', texto: 'Hay una <b>cabecera</b> con el título del trabajo', f: m => ok(norm(m.cabecera.texto).includes('escritura'), m.cabecera.texto ? 'La cabecera dice ' + cita(m.cabecera.texto) + ': escribe el título del trabajo.' : 'Insertar → Cabecera y pie → Cabecera → Estilo de página predeterminado (en Word: Insertar → Encabezado).') },
      { id: 'numero', texto: 'El pie tiene el <b>número de página</b> automático', f: m => ok(m.pie.numero, /\d/.test(m.pie.texto) ? 'Has escrito el número a mano: bórralo e inserta el campo (Insertar → Campo → Número de página).' : 'Activa el pie y luego Insertar → Campo → Número de página.') },
      { id: 'portada', texto: 'La portada <b>no</b> tiene cabecera ni número de página', f: m => ok(!m.portada.numero && !m.portada.cabecera, 'Formato → Portada… → Convertir páginas existentes en portadas (1). En Word: doble clic en el encabezado → Primera página diferente.') },
      { id: 'notas', texto: 'Hay al menos <b>2 notas al pie</b>', f: m => ok(m.notas >= 2, 'Hay ' + m.notas + '. Pon el cursor detrás de la palabra → Insertar → Nota al pie y final → Nota al pie.') },
      { id: 'mano', texto: 'No hay llamadas a notas escritas a mano, como (1) o *', f: m => {
        const b = conTexto(m).find(x => /\(\d\)|\w\*|\*\s*$|^\s*\(?\d\)\s/.test(x.texto));
        return ok(!b, 'En ' + (b ? cita(b.texto.trim()) : '') + ' hay una llamada escrita a mano. Bórrala y usa Insertar → Nota al pie y final → Nota al pie.');
      } },
      C.sumarioActualizado,
    ],
  },
  '09': {
    titulo: 'Sesión 9 · Revisión en pareja', doc: 'historia',
    comprobaciones: [
      { id: 'cambios', texto: 'Hay al menos <b>3 cambios registrados</b> (control de cambios)', f: m => ok(m.cambios.length >= 3, 'Hay ' + m.cambios.length + '. Editar → Control de cambios → Grabar (Ctrl+Mayús+C) antes de corregir. En Word: Revisar → Control de cambios.') },
      { id: 'comentarios', texto: 'Hay al menos <b>3 comentarios</b>', f: m => ok(m.comentarios.length >= 3, 'Hay ' + m.comentarios.length + '. Selecciona el texto → Insertar → Comentario (Ctrl+Alt+C).') },
      { id: 'nombre', texto: 'Los cambios y comentarios llevan <b>tu nombre</b>', f: m => {
        const autores = [...m.cambios, ...m.comentarios].map(x => x.autor.trim());
        const sin = autores.filter(a => !a || /^(desconocido|unknown|autor desconocido|usuario|user)$/i.test(a));
        return ok(autores.length > 0 && !sin.length, 'Hay ' + sin.length + ' sin nombre. Herramientas → Opciones… → LibreOffice → Datos de identidad: escribe tu nombre y vuelve a hacerlos.');
      } },
    ],
  },
  '10': {
    titulo: 'Sesión 10 · Fuentes, ortografía y versión final', doc: 'historia',
    comprobaciones: [
      { id: 'faltas', texto: 'Has corregido las <b>6 faltas</b> escondidas', f: m => {
        const t = textoTodo(m);
        const quedan = DOCS.historia.faltas.filter(([mal]) => new RegExp('(^|[^\\p{L}])' + mal + '($|[^\\p{L}])', 'iu').test(t));
        return ok(!quedan.length, 'Quedan ' + quedan.length + '. Pista: el corrector (F7) no las marca todas; lee con atención los apartados del alfabeto, de la imprenta y las conclusiones.');
      } },
      { id: 'bibliografia', texto: 'La bibliografía tiene al menos <b>3 fuentes</b>', f: m => {
        const s = seccion(m, 'Bibliografía');
        const ent = (s || []).filter(b => b.tipo === 'p' && b.texto.trim() && !/añade aqu/i.test(b.texto));
        return ok(ent.length >= 3, s ? 'Hay ' + ent.length + '.' : 'No encuentro el apartado «Bibliografía».');
      } },
      { id: 'formato', texto: 'Cada fuente sigue el modelo: Autor. (año). <i>Título</i>. Editorial o enlace', f: m => {
        const ent = (seccion(m, 'Bibliografía') || []).filter(b => b.tipo === 'p' && b.texto.trim() && !/añade aqu/i.test(b.texto));
        const mal = ent.filter(b => !/^[^()]+\.?\s*\((\d{4}|s\. ?f\.)\)\.\s*\S/.test(b.texto.trim()));
        return ok(ent.length > 0 && !mal.length, 'Revisa: ' + lista(mal.map(b => cita(b.texto.trim()))) + '. Detrás del autor va el año entre paréntesis: (2019) o (s. f.) si no tiene fecha.');
      } },
      { id: 'orden', texto: 'Las fuentes están en <b>orden alfabético</b>', f: m => {
        const ent = (seccion(m, 'Bibliografía') || []).filter(b => b.tipo === 'p' && b.texto.trim() && !/añade aqu/i.test(b.texto)).map(b => norm(b.texto));
        const ord = [...ent].sort((a, b) => a.localeCompare(b, 'es'));
        return ok(ent.length > 1 && ent.every((e, i) => e === ord[i]), 'Selecciónalas y usa Herramientas → Ordenar… (en Word: Inicio → Ordenar).');
      } },
      { id: 'francesa', texto: 'Las fuentes tienen <b>sangría francesa</b>', f: m => {
        const ent = (seccion(m, 'Bibliografía') || []).filter(b => b.tipo === 'p' && b.texto.trim() && !/añade aqu/i.test(b.texto));
        return ok(ent.length > 0 && ent.every(b => b.sangria1 <= -0.4 && b.sangriaIzq >= 0.4), 'Formato → Párrafo…: Antes del texto 1 cm y Primer renglón −1 cm (en Word: Párrafo → Especial → Francesa).');
      } },
      { id: 'citas', texto: 'Citas al menos <b>2 fuentes</b> dentro del texto, así: (Vallejo, 2019)', f: m => {
        const t = parrafosDe(m).filter(b => !b.nivel).map(b => b.texto).join('\n');
        const citas = t.match(/\([A-ZÁÉÍÓÚÑ][\p{L} .-]+,\s*(\d{4}|s\. ?f\.)\)/gu) || [];
        return ok(new Set(citas).size >= 2, 'Hay ' + new Set(citas).size + '. Escribe la cita al final de la frase, antes del punto: (Apellido, año).');
      } },
      { id: 'limpio', texto: 'No quedan cambios ni comentarios pendientes', f: m => ok(!m.cambios.length && !m.comentarios.length, 'Quedan ' + m.cambios.length + ' cambios y ' + m.comentarios.length + ' comentarios. Editar → Control de cambios → Gestionar… (acepta o rechaza cada uno) y Editar → Comentario → Eliminar todos los comentarios.') },
    ],
  },
  '11': {
    titulo: 'Sesión 11 · Diplomas para todos', doc: 'diploma',
    comprobaciones: [
      { id: 'todos', texto: 'Están los diplomas de las <b>24 personas</b>', f: m => {
        const t = norm(textoTodo(m));
        const faltan = DOCS.diploma.participantes.filter(([n, a]) => !t.includes(norm(n + ' ' + a)));
        return ok(!faltan.length, faltan.length === 24 ? 'No hay ningún nombre. ¿Has entregado el documento combinado (Guardar documento combinado)?' : 'Faltan ' + faltan.length + ': ' + lista(faltan.map(([n, a]) => n + ' ' + a)) + '.');
      } },
      { id: 'paginas', texto: 'Cada diploma está en <b>su propia página</b>', f: m => {
        const nombres = DOCS.diploma.participantes.map(([n, a]) => norm(n + ' ' + a));
        let pag = 0, mal = 0;
        const vistos = new Map();
        for (const b of parrafosDe(m)) {
          if (b.salto) pag++;
          const n = nombres.find(x => norm(b.texto).includes(x));
          if (n) { if ([...vistos.values()].includes(pag)) mal++; vistos.set(n, pag); }
        }
        return ok(vistos.size >= 2 && !mal, 'Hay ' + mal + ' nombres en la misma página que otro. Revisa que el diploma ocupe una página y que la combinación cree un documento con una página por persona.');
      } },
      { id: 'taller', texto: 'Cada persona tiene <b>su taller</b>', f: m => {
        const ps = parrafosDe(m);
        let mal = 0, vistos = 0;
        for (const [n, a, t] of DOCS.diploma.participantes) {
          const i = ps.findIndex(b => norm(b.texto).includes(norm(n + ' ' + a)));
          if (i < 0) continue;
          vistos++;
          const cerca = ps.slice(i, i + 5).map(b => norm(b.texto)).join(' ');
          if (!cerca.includes(norm(t))) mal++;
        }
        return ok(vistos > 0 && !mal, mal + ' diplomas tienen un taller que no es el suyo. Inserta el campo «Taller» de la base de datos en lugar de escribirlo.');
      } },
      { id: 'campos', texto: 'No queda ningún hueco sin rellenar («Nombre», «Taller»...)', f: m => {
        const t = textoTodo(m);
        return ok(!/«\s*(nombre|apellidos|curso|taller)\s*»|<\s*(nombre|apellidos|curso|taller)\s*>/i.test(t) && !m.camposCombinar, 'Todavía hay huecos o campos sin combinar. Entrega el documento combinado, no la plantilla.');
      } },
    ],
  },
};

function evaluar(m, idReto) {
  const r = RETOS[idReto];
  return r.comprobaciones.map(c => {
    let res;
    try { res = c.f(m); } catch (e) { res = { ok: false, pista: 'No he podido comprobarlo (' + e.message + ').' }; }
    return { id: c.id, texto: c.texto, ok: !!res.ok, pista: res.pista || '' };
  });
}

/* =====================================================================
   5. PANTALLA
   ===================================================================== */
const $ = id => document.getElementById(id);
const ICONO_DOC = '<svg class="ico" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 2h8l5 5v15H6z" fill="#fff" stroke="#E65100" stroke-width="2" stroke-linejoin="round"/><path d="M14 2v5h5" fill="none" stroke="#E65100" stroke-width="2" stroke-linejoin="round"/><path d="M9 12h7M9 15h7M9 18h5" stroke="#1E88E5" stroke-width="1.8" stroke-linecap="round"/></svg>';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let ultimo = null; // {modelo, nombre}

function rellenarRetos() {
  const sel = $('reto');
  sel.innerHTML = Object.entries(RETOS).map(([id, r]) => `<option value="${id}">${esc(r.titulo)}</option>`).join('');
  const h = location.hash.match(/reto=(\w+)/);
  if (h && RETOS[h[1]]) sel.value = h[1];
  sel.addEventListener('change', () => { history.replaceState(null, '', '#reto=' + sel.value); if (ultimo) mostrar(); });
}

function esquema(m) {
  const filas = [];
  let vacios = 0;
  const volcar = () => { if (vacios) { filas.push(`<div class="vacios"><span class="est">↵ × ${vacios}</span><span class="txt">${vacios === 1 ? 'párrafo vacío' : 'párrafos vacíos seguidos'}</span></div>`); vacios = 0; } };
  m.bloques.forEach((b, k) => {
    if (b.salto && k > 0) { volcar(); filas.push('<div class="salto">— salto de página —</div>'); }
    if (b.tipo === 'p' && !b.texto.trim() && !b.objeto) { vacios++; return; }
    volcar();
    if (b.tipo === 'sumario') { filas.push(`<div class="sumario"><span class="est">Sumario</span><span class="txt">automático, ${b.entradas.length} entradas</span></div>`); return; }
    if (b.tipo === 'indice') { filas.push(`<div class="sumario"><span class="est">Índice</span><span class="txt">${b.clase === 'ilustraciones' ? 'de ilustraciones' : b.clase === 'tablas' ? 'de tablas' : ''}, ${b.entradas.length} entradas</span></div>`); return; }
    if (b.tipo === 'tabla') { filas.push(`<div class="tabla"><span class="est">Tabla</span><span class="txt">${b.filas} filas × ${b.columnas} columnas${b.encabezado ? ', con encabezado' : ''}</span></div>`); return; }
    if (b.objeto && !b.texto.trim()) { filas.push(`<div class="imagen"><span class="est">Imagen</span><span class="txt"></span></div>`); return; }
    const falso = pareceTitulo(b);
    const cls = b.estilo === 'title' ? 'tt' : b.nivel === 1 ? 't1' : b.nivel === 2 ? 't2' : falso ? 'falso' : '';
    const etiqueta = falso ? 'Sin estilo ⚠' : b.lista ? (b.lista.tipo === 'vinetas' ? '• ' : '1. ') + 'Lista' + (b.lista.nivel > 1 ? ' ' + b.lista.nivel : '') : nombreEstilo(b.estilo);
    const sangria = b.lista ? ' style="padding-left:' + (b.lista.nivel - 1) * 16 + 'px"' : '';
    filas.push(`<div class="${cls}"><span class="est">${esc(etiqueta)}</span><span class="txt"${sangria}>${esc(b.texto.trim().replace(/\t/g, ' → '))}</span></div>`);
  });
  volcar();
  const extra = [];
  if (m.imagenes.length) extra.push(m.imagenes.length + ' imágenes');
  if (m.leyendas.length) extra.push(m.leyendas.length + ' leyendas');
  if (m.notas) extra.push(m.notas + ' notas al pie');
  if (m.comentarios.length) extra.push(m.comentarios.length + ' comentarios');
  if (m.cambios.length) extra.push(m.cambios.length + ' cambios registrados');
  const pag = `Página ${m.pagina.horizontal ? 'horizontal' : 'vertical'}, márgenes ${cm(m.pagina.margenes.izq)}${m.pagina.columnas > 1 ? ', ' + m.pagina.columnas + ' columnas' : ''}.` +
    (m.cabecera.texto ? ' Cabecera: ' + esc(cita(m.cabecera.texto)) + '.' : '') + (m.pie.numero ? ' Pie con número de página.' : '');
  return `<p class="resumen">${pag}${extra.length ? ' ' + extra.join(' · ') + '.' : ''}</p>` + filas.join('');
}

function mostrar() {
  const { modelo: m, nombre } = ultimo;
  const id = $('reto').value, r = RETOS[id];
  const res = evaluar(m, id);
  const bien = res.filter(x => x.ok).length;
  let aviso = '';
  const docProp = m.propiedades.ud07;
  if (docProp && r.doc && docProp !== r.doc) aviso = `<div class="aviso mal">Este documento no parece el del reto elegido. ¿Has abierto el archivo correcto o elegido el reto correcto arriba?</div>`;
  else if (!docProp && r.doc && r.doc !== 'diploma') aviso = `<div class="aviso">No encuentro la marca del archivo de partida. Si has empezado un documento nuevo, puede que algunas comprobaciones fallen: trabaja sobre el archivo descargado de los apuntes.</div>`;
  if (bien === res.length) aviso += `<div class="aviso ok">¡Todo correcto! ✔ Guarda el archivo y entrégalo en Aules.</div>`;
  $('resultado').innerHTML = `
    <div class="cabecera"><span class="archivo">${ICONO_DOC} ${esc(nombre)}</span><span class="cuenta ${bien === res.length ? 'todo' : ''}">${bien} de ${res.length} ✔</span></div>
    <div class="barra"><div style="width:${Math.round(100 * bien / res.length)}%"></div></div>
    <ul class="lista">${res.map(x => `<li class="${x.ok ? 'ok' : 'mal'}" data-id="${x.id}">${x.texto}<span class="pista">${esc(x.pista)}</span></li>`).join('')}</ul>
    ${aviso}
    <details class="esquema"><summary>Así ve el comprobador tu documento</summary><div class="esq">${esquema(m)}</div></details>`;
}

async function cargar(archivo) {
  $('resultado').innerHTML = '<div class="aviso">Leyendo…</div>';
  try {
    const modelo = await analizar(await archivo.arrayBuffer(), archivo.name);
    ultimo = { modelo, nombre: archivo.name };
    mostrar();
  } catch (e) {
    const msg = {
      doc: 'Es un .doc antiguo. Guárdalo como .docx o .odt y vuelve a intentarlo.',
      pdf: 'Es un PDF. El comprobador necesita el documento editable: .odt (Writer) o .docx (Word).',
      nozip: 'Este archivo no es un documento .odt ni .docx.',
      otro: 'Este archivo no es un documento de texto (¿es una hoja de cálculo o una presentación?).',
      formato: 'El archivo parece dañado o incompleto.',
    }[e.message] || 'No he podido leer el archivo (' + e.message + ').';
    $('resultado').innerHTML = `<div class="aviso mal">${esc(msg)}</div>`;
  }
}

// Para las pruebas automáticas y la versión del profesor
window.Comprobador = { analizar, evaluar, RETOS, DOCS, C, ayudas: { parrafosDe, conTexto, buscar, empieza, contiene, comprobarNiveles, maxVacios, seccion, tablasDe, sumarioDe, textoTodo, norm, clave, cita, lista, ok, pareceTitulo, esTitulo } };

// Pantalla del alumnado (solo si la página tiene sus elementos)
if (typeof document !== 'undefined' && document.getElementById('reto') && document.getElementById('archivo') && document.getElementById('suelta')) {
  rellenarRetos();
  $('archivo').addEventListener('change', e => { if (e.target.files[0]) cargar(e.target.files[0]); e.target.value = ''; });
  const zona = $('suelta');
  ['dragenter', 'dragover'].forEach(t => zona.addEventListener(t, e => { e.preventDefault(); zona.classList.add('encima'); }));
  ['dragleave', 'drop'].forEach(t => zona.addEventListener(t, e => { e.preventDefault(); zona.classList.remove('encima'); }));
  zona.addEventListener('drop', e => { const f = e.dataTransfer.files[0]; if (f) cargar(f); });
}

