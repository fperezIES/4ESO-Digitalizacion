/* El piso de Marta (UD04): geometría y modelo de señal Wi-Fi.
   Lo usan simulador-wifi.html (en el navegador) y img/src/plano.js (con Node, para dibujar plano-marta.svg).
   Unidades: metros. El piso mide 12 × 7,5 m (90 m²). x hacia la derecha, y hacia abajo. */
(function (raiz) {
  'use strict';
  const ANCHO = 12, ALTO = 7.5;

  // Materiales: atenuación en dB al atravesarlo [2,4 GHz, 5 GHz] (valores típicos y redondeados)
  const MATERIALES = {
    exterior: { n: 'Fachada (ladrillo y aislante)', db: [14, 20], color: '#37474F', g: 0.22 },
    carga:    { n: 'Muro de carga (ladrillo macizo)', db: [10, 15], color: '#5D4037', g: 0.2 },
    tabique:  { n: 'Tabique (ladrillo hueco)', db: [4, 6], color: '#8D6E63', g: 0.1 },
    azulejo:  { n: 'Tabique con azulejos', db: [6, 9], color: '#4DB6AC', g: 0.12 },
    puerta:   { n: 'Puerta de madera', db: [2, 3], color: '#BCAAA4', g: 0.06 },
    pilar:    { n: 'Pilar de hormigón armado', db: [16, 24], color: '#455A64' },
    espejo:   { n: 'Espejo (lleva una capa de metal)', db: [9, 12], color: '#90CAF9', g: 0.07 },
    nevera:   { n: 'Nevera (caja de metal)', db: [16, 20], color: '#B0BEC5' },
    horno:    { n: 'Horno y lavavajillas (metal)', db: [12, 16], color: '#90A4AE' },
    micro:    { n: 'Microondas', db: [8, 10], color: '#78909C' },
    acuario:  { n: 'Pecera (agua)', db: [8, 12], color: '#81D4FA' },
    banera:   { n: 'Bañera llena de agua y cerámica', db: [5, 8], color: '#B2EBF2' }
  };

  // Paredes: [x1, y1, x2, y2, material]. Las puertas son tramos de pared con material «puerta».
  const PAREDES = [
    // fachada
    [0, 0, 12, 0, 'exterior'], [12, 0, 12, 7.5, 'exterior'], [12, 7.5, 0, 7.5, 'exterior'], [0, 7.5, 0, 0, 'exterior'],
    // muro de carga entre los dormitorios y el pasillo (y = 3.5), con las puertas
    [0, 3.5, 1.2, 3.5, 'carga'], [1.2, 3.5, 2.0, 3.5, 'puerta'], [2.0, 3.5, 4.0, 3.5, 'carga'], [4.0, 3.5, 4.8, 3.5, 'puerta'],
    [4.8, 3.5, 6.4, 3.5, 'carga'], [6.4, 3.5, 7.2, 3.5, 'puerta'], [7.2, 3.5, 9.8, 3.5, 'carga'], [9.8, 3.5, 10.6, 3.5, 'puerta'],
    [10.6, 3.5, 12, 3.5, 'carga'],
    // tabiques entre dormitorios y baño (x = 3.5 y 5.5 baño; x = 8.5 entre dormitorios)
    [3.5, 0, 3.5, 3.5, 'azulejo'], [5.5, 0, 5.5, 3.5, 'azulejo'], [8.5, 0, 8.5, 3.5, 'tabique'],
    // recibidor (x < 2.5) / cocina (2.5–6) / salón (6–12), y pasillo (3.5–4.7)
    [2.5, 4.7, 2.5, 7.5, 'tabique'],
    [2.5, 4.7, 3.0, 4.7, 'tabique'], [3.0, 4.7, 3.8, 4.7, 'puerta'], [3.8, 4.7, 6.0, 4.7, 'tabique'],
    [6.0, 4.7, 6.0, 7.5, 'tabique'],
    [6.0, 4.7, 7.0, 4.7, 'tabique'], [7.0, 4.7, 8.6, 4.7, 'puerta']   // el salón se abre al pasillo
  ];
  // Objetos rectangulares: [x, y, ancho, alto, material, nombre]
  const OBJETOS = [
    [3.3, 3.3, 0.4, 0.4, 'pilar', 'Pilar'], [8.3, 3.3, 0.4, 0.4, 'pilar', 'Pilar'],
    [5.8, 4.5, 0.4, 0.4, 'pilar', 'Pilar'], [2.3, 7.1, 0.4, 0.4, 'pilar', 'Pilar'], [9.6, 7.1, 0.4, 0.4, 'pilar', 'Pilar'],
    [3.7, 0.15, 1.6, 0.7, 'banera', 'Bañera'],
    [2.6, 6.6, 0.7, 0.75, 'nevera', 'Nevera'], [4.0, 6.75, 1.3, 0.6, 'horno', 'Horno y lavavajillas'],
    [5.35, 6.75, 0.55, 0.45, 'micro', 'Microondas'],
    [6.15, 5.0, 1.0, 0.4, 'acuario', 'Pecera']
  ];
  const ESPEJOS = [[3.6, 2.6, 3.6, 3.3, 'espejo']];   // espejo del baño, en la pared del lavabo

  const HABITACIONES = [
    [1.75, 1.6, 'Dormitorio de Elena'], [4.5, 2.2, 'Baño'], [7.0, 1.6, 'Dormitorio de Marta'], [10.25, 1.6, 'Dormitorio de Leo'],
    [6.8, 4.1, 'Pasillo'], [1.25, 5.6, 'Recibidor'], [4.25, 5.6, 'Cocina'], [9.0, 6.1, 'Salón']
  ];
  const ROSETA = { x: 0.25, y: 4.2 };     // roseta óptica: aquí lo dejó el instalador
  const PUERTA_CALLE = [0, 6.2, 0, 7.1];

  // Aparatos: min = calidad mínima (0-4) para estar «bien»; vmin = Mb/s que necesita
  const APARATOS = [
    { id: 'elena', n: 'Portátil de Elena (videollamadas)', e: '💻', d: 'portatil', x: 0.5, y: 0.5, min: 3, vmin: 25 },
    { id: 'marta', n: 'Portátil de Marta', e: '💻', d: 'portatil', x: 7.8, y: 0.7, min: 3, vmin: 25 },
    { id: 'consola', n: 'Consola de Leo', e: '🎮', d: 'consola', x: 11.4, y: 0.6, min: 3, vmin: 50 },
    { id: 'tele', n: 'Tele del salón', e: '📺', d: 'tv', x: 11.6, y: 6.9, min: 3, vmin: 25 },
    { id: 'movil', n: 'Móvil en la cocina', e: '📱', d: 'movil', x: 4.6, y: 6.2, min: 3, vmin: 10 },
    { id: 'camara', n: 'Cámara de la entrada (IoT)', e: '📷', d: 'camara', x: 0.35, y: 7.1, min: 2, vmin: 3 }
  ];

  const BANDAS = {
    // Router Wi-Fi 5 de la operadora. En 2,4 GHz, las redes de los vecinos se comen parte de la velocidad.
    '24': { n: '2,4 GHz', pl0: 40, exp: 2.3, max: 100, vecinos: 0.6 },
    '5':  { n: '5 GHz', pl0: 46.5, exp: 2.5, max: 600, vecinos: 1 }
  };
  const TX = 20;               // potencia del router (dBm)
  const MICRO_ZONA = 3.2;      // m: el microondas encendido interfiere en 2,4 GHz hasta esta distancia
  const MICRO_DB = 22;         // interferencia (equivale a perder esta señal)

  function cruza(ax, ay, bx, by, cx, cy, dx, dy) {
    const d = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx);
    if (d === 0) return false;
    const t = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / d;
    const u = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / d;
    return t > 0 && t < 1 && u > 0 && u < 1;
  }
  function cruzaRect(ax, ay, bx, by, r) {
    const [x, y, w, h] = r;
    if (ax > x && ax < x + w && ay > y && ay < y + h) return true;
    if (bx > x && bx < x + w && by > y && by < y + h) return true;
    return cruza(ax, ay, bx, by, x, y, x + w, y) || cruza(ax, ay, bx, by, x + w, y, x + w, y + h) ||
           cruza(ax, ay, bx, by, x, y + h, x + w, y + h) || cruza(ax, ay, bx, by, x, y, x, y + h);
  }
  const iB = b => (b === '24' ? 0 : 1);

  // Señal (dBm) que llega a (x, y) desde un emisor en (ex, ey)
  function senal(ex, ey, x, y, banda, micro) {
    const b = BANDAS[banda];
    const d = Math.max(0.5, Math.hypot(ex - x, ey - y));
    let p = TX - b.pl0 - 10 * b.exp * Math.log10(d);
    for (const w of PAREDES.concat(ESPEJOS)) if (cruza(ex, ey, x, y, w[0], w[1], w[2], w[3])) p -= MATERIALES[w[4]].db[iB(banda)];
    for (const o of OBJETOS) if (cruzaRect(ex, ey, x, y, o)) p -= MATERIALES[o[4]].db[iB(banda)];
    if (micro && banda === '24') {
      const m = OBJETOS.find(o => o[4] === 'micro');
      const dm = Math.hypot(m[0] + m[2] / 2 - x, m[1] + m[3] / 2 - y);
      if (dm < MICRO_ZONA) p -= MICRO_DB * (1 - dm / MICRO_ZONA * 0.5);
    }
    return p;
  }
  // Calidad 0-4 a partir de los dBm
  function calidad(dbm) {
    if (dbm >= -55) return 4; if (dbm >= -67) return 3; if (dbm >= -74) return 2; if (dbm >= -82) return 1; return 0;
  }
  const NOMBRE_CAL = ['Sin señal', 'Muy débil', 'Débil', 'Buena', 'Excelente'];
  // Velocidad (Mb/s) del enlace según la señal
  function velocidad(dbm, banda) {
    const max = BANDAS[banda].max;
    if (dbm < -85) return 0;
    const f = Math.min(1, Math.max(0, (dbm + 85) / 38));   // -85 dBm → 0 %, -47 dBm → 100 %
    return Math.round(max * BANDAS[banda].vecinos * f * f);
  }

  /* Calcula cada aparato con el router y los extensores. extensores: [{x, y, tipo: 'mesh'|'rep'|'ap'}]
     Un nodo mesh recibe del router y reenvía al 70 %; un repetidor, al 50 %.
     Un punto de acceso ('ap') va unido al router por cable: emite como un segundo router, sin perder velocidad. */
  function evaluar(router, extensores, banda, micro) {
    const nodos = [{ x: router.x, y: router.y, tipo: 'router', vin: Infinity }];
    for (const e of extensores) {
      if (e.tipo === 'ap') { nodos.push({ x: e.x, y: e.y, tipo: 'ap', vin: Infinity }); continue; }
      const s = senal(router.x, router.y, e.x, e.y, banda, micro);
      nodos.push({ x: e.x, y: e.y, tipo: e.tipo, vin: velocidad(s, banda) * (e.tipo === 'mesh' ? 0.7 : 0.5), sin: s });
    }
    return APARATOS.map(a => {
      let mejor = null;
      for (const nd of nodos) {
        const s = senal(nd.x, nd.y, a.x, a.y, banda, micro);
        const v = Math.min(velocidad(s, banda), nd.vin);
        const cal = nd.tipo === 'router' || nd.tipo === 'ap' ? calidad(s) : Math.min(calidad(s), calidad(nd.sin) + 1);
        if (!mejor || v > mejor.v || (v === mejor.v && cal > mejor.cal)) mejor = { s, v, cal, nodo: nd.tipo };
      }
      const bien = mejor.cal >= a.min && mejor.v >= a.vmin;
      return Object.assign({}, a, mejor, { bien });
    });
  }

  const PISO = { ANCHO, ALTO, MATERIALES, PAREDES, OBJETOS, ESPEJOS, HABITACIONES, ROSETA, PUERTA_CALLE, APARATOS, BANDAS,
    senal, calidad, velocidad, evaluar, NOMBRE_CAL, MICRO_ZONA, cruza, cruzaRect };
  if (typeof module === 'object' && module.exports) module.exports = PISO; else raiz.PISO = PISO;
})(typeof self !== 'undefined' ? self : this);
