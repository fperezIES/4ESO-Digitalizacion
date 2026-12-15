/* Dibujos SVG de los aparatos de la red de casa (UD04). Sin imágenes externas: funcionan sin conexión en el aula.
   APARATOS.dibujo(clave)        → SVG de un aparato (roseta, router, tel, deco, consola, mesh, adsl, rtel, edificio,
                                    internet, cable, tv, wifi, portatil, movil, pc)
   APARATOS.cable(tipo)          → SVG de un cable (fibra, red, tel, wifi, '' = sin elegir)
   APARATOS.router(estados, nombres) → frontal del router con sus pilotos (v verde, r rojo, p parpadea, '' apagado)
   APARATOS.fuente(clave)        → el interior del dibujo (viewBox 0 0 100 70), para incrustarlo en otros SVG
   APARATOS.url(clave)           → el dibujo como data: URL, para pintarlo en un <canvas>
   También se carga con Node (require) desde img/src: los diagramas de la unidad usan los mismos dibujos. */
(function (raiz) {
  'use strict';
  const svg = (c, vb = '0 0 100 70') => `<svg class="ilu" viewBox="${vb}" aria-hidden="true" focusable="false">${c}</svg>`;
  const D = {
    edificio: `<path d="M30 0 V16 M42 0 V16 M58 0 V16 M70 0 V16" stroke="#F9A825" stroke-width="2.5"/>
      <rect x="20" y="14" width="60" height="50" rx="3" fill="#B0BEC5" stroke="#607D8B" stroke-width="2"/>
      <rect x="26" y="20" width="48" height="38" fill="#CFD8DC" stroke="#90A4AE"/>
      <g fill="#43A047"><rect x="31" y="27" width="6" height="7"/><rect x="40" y="27" width="6" height="7"/><rect x="49" y="27" width="6" height="7"/><rect x="58" y="27" width="6" height="7"/><rect x="31" y="40" width="6" height="7"/><rect x="40" y="40" width="6" height="7"/></g>
      <circle cx="70" cy="39" r="2" fill="#546E7A"/>`,
    roseta: `<path d="M50 0 V8" stroke="#F9A825" stroke-width="3"/>
      <rect x="24" y="6" width="52" height="54" rx="8" fill="#FAFAFA" stroke="#90A4AE" stroke-width="2"/>
      <rect x="30" y="12" width="40" height="28" rx="4" fill="#ECEFF1" stroke="#CFD8DC"/>
      <text x="50" y="30" font-size="8" text-anchor="middle" fill="#78909C" font-weight="700" font-family="Arial, sans-serif">FIBRA</text>
      <rect x="43" y="45" width="14" height="11" rx="1.5" fill="#43A047" stroke="#2E7D32"/>
      <path d="M50 56 V70" stroke="#F9A825" stroke-width="3"/>`,
    router: `<line x1="24" y1="34" x2="16" y2="4" stroke="#78909C" stroke-width="5" stroke-linecap="round"/>
      <line x1="76" y1="34" x2="84" y2="4" stroke="#78909C" stroke-width="5" stroke-linecap="round"/>
      <path d="M12 30 H88 L96 40 H4 Z" fill="#ECEFF1" stroke="#90A4AE" stroke-width="1.5" stroke-linejoin="round"/>
      <rect x="4" y="40" width="92" height="20" rx="3" fill="#FFFFFF" stroke="#90A4AE" stroke-width="1.5"/>
      <g fill="#43A047"><circle cx="16" cy="50" r="2.4"/><circle cx="27" cy="50" r="2.4"/><circle cx="38" cy="50" r="2.4"/><circle cx="49" cy="50" r="2.4"/><circle cx="60" cy="50" r="2.4"/></g>
      <circle cx="71" cy="50" r="2.4" fill="#CFD8DC"/><circle cx="82" cy="50" r="2.4" fill="#43A047"/>
      <rect x="12" y="60" width="10" height="4" fill="#B0BEC5"/><rect x="78" y="60" width="10" height="4" fill="#B0BEC5"/>`,
    tel: `<path d="M18 62 L28 32 H72 L82 62 Z" fill="#ECEFF1" stroke="#78909C" stroke-width="2" stroke-linejoin="round"/>
      <path d="M12 22 Q12 10 24 10 H76 Q88 10 88 22 V25 Q88 30 82 30 H70 L66 21 H34 L30 30 H18 Q12 30 12 25 Z" fill="#455A64"/>
      <g fill="#78909C"><rect x="38" y="37" width="6" height="4" rx="1"/><rect x="47" y="37" width="6" height="4" rx="1"/><rect x="56" y="37" width="6" height="4" rx="1"/>
      <rect x="37" y="44" width="6" height="4" rx="1"/><rect x="47" y="44" width="6" height="4" rx="1"/><rect x="57" y="44" width="6" height="4" rx="1"/>
      <rect x="36" y="51" width="6" height="4" rx="1"/><rect x="47" y="51" width="6" height="4" rx="1"/><rect x="58" y="51" width="6" height="4" rx="1"/></g>`,
    deco: `<rect x="8" y="30" width="84" height="24" rx="4" fill="#263238" stroke="#000" stroke-width="1.5"/>
      <rect x="54" y="36" width="30" height="12" rx="2" fill="#0B2116"/>
      <text x="69" y="45.5" font-size="9" fill="#69F0AE" text-anchor="middle" font-family="monospace" font-weight="700">20:30</text>
      <circle cx="17" cy="42" r="2.2" fill="#EF5350"/><rect x="24" y="40" width="20" height="3" rx="1.5" fill="#455A64"/>
      <rect x="14" y="54" width="10" height="3" fill="#455A64"/><rect x="76" y="54" width="10" height="3" fill="#455A64"/>`,
    consola: `<path d="M22 20 Q50 13 78 20 Q95 24 95 47 Q95 62 84 62 Q76 62 70 50 H30 Q24 62 16 62 Q5 62 5 47 Q5 24 22 20 Z" fill="#37474F" stroke="#263238" stroke-width="2"/>
      <rect x="15" y="31" width="17" height="5.5" rx="1" fill="#90A4AE"/><rect x="20.75" y="25.25" width="5.5" height="17" rx="1" fill="#90A4AE"/>
      <circle cx="74" cy="27" r="3.6" fill="#EF5350"/><circle cx="82" cy="34" r="3.6" fill="#42A5F5"/><circle cx="66" cy="34" r="3.6" fill="#FFCA28"/><circle cx="74" cy="41" r="3.6" fill="#66BB6A"/>
      <circle cx="39" cy="44" r="5.5" fill="#263238" stroke="#607D8B" stroke-width="1.5"/><circle cx="61" cy="44" r="5.5" fill="#263238" stroke="#607D8B" stroke-width="1.5"/>`,
    mesh: `<ellipse cx="50" cy="62" rx="24" ry="4.5" fill="#CFD8DC"/>
      <path d="M27 20 Q27 10 50 10 Q73 10 73 20 V56 Q73 62 50 62 Q27 62 27 56 Z" fill="#FFFFFF" stroke="#90A4AE" stroke-width="2"/>
      <ellipse cx="50" cy="19" rx="19" ry="5" fill="none" stroke="#42A5F5" stroke-width="3"/>
      <circle cx="50" cy="46" r="2.2" fill="#42A5F5"/>
      <path d="M80 18 Q86 26 80 34 M86 13 Q95 26 86 39" stroke="#7E57C2" stroke-width="2" fill="none" stroke-linecap="round"/>`,
    adsl: `<path d="M88 44 Q99 50 96 70" stroke="#A1887F" stroke-width="2.5" fill="none"/>
      <rect x="8" y="22" width="82" height="34" rx="5" fill="#455A64" stroke="#263238" stroke-width="2"/>
      <text x="16" y="36" font-size="9" fill="#CFD8DC" font-weight="700" font-family="Arial, sans-serif">ADSL</text>
      <g><circle cx="20" cy="46" r="2.2" fill="#FFB74D"/><circle cx="30" cy="46" r="2.2" fill="#81C784"/><circle cx="40" cy="46" r="2.2" fill="#81C784"/><circle cx="50" cy="46" r="2.2" fill="#607D8B"/></g>
      <rect x="62" y="30" width="20" height="5" rx="2" fill="#37474F"/>`,
    rtel: `<rect x="26" y="8" width="48" height="52" rx="4" fill="#EFE6D2" stroke="#A1887F" stroke-width="2"/>
      <rect x="32" y="14" width="36" height="40" rx="3" fill="none" stroke="#D7CCB4"/>
      <rect x="40" y="27" width="20" height="13" rx="2" fill="#5D4037"/><rect x="46" y="39" width="8" height="4" fill="#5D4037"/>
      <g stroke="#A1887F" stroke-width="1.2"><line x1="44" y1="28" x2="44" y2="32"/><line x1="48" y1="28" x2="48" y2="32"/><line x1="52" y1="28" x2="52" y2="32"/><line x1="56" y1="28" x2="56" y2="32"/></g>
      <circle cx="31" cy="13" r="1.8" fill="#A1887F"/><circle cx="69" cy="55" r="1.8" fill="#A1887F"/>`,
    internet: `<circle cx="42" cy="34" r="25" fill="#E3F2FD" stroke="#1E88E5" stroke-width="2.5"/>
      <ellipse cx="42" cy="34" rx="10" ry="25" fill="none" stroke="#1E88E5" stroke-width="2"/>
      <path d="M17 34 H67 M21 21 H63 M21 47 H63" stroke="#1E88E5" stroke-width="2" fill="none"/>
      <path d="M62 50 Q78 64 98 58" stroke="#F9A825" stroke-width="4" fill="none" stroke-linecap="round"/>`,
    cable: `<path d="M2 44 Q26 44 44 38" stroke="#1E88E5" stroke-width="8" fill="none" stroke-linecap="round"/>
      <path d="M42 29 H58 V47 H42 Z" fill="#1565C0"/>
      <rect x="58" y="26" width="30" height="24" rx="2" fill="#E3F2FD" stroke="#90A4AE" stroke-width="1.5"/>
      <g stroke="#FFB300" stroke-width="1.6"><line x1="62" y1="28" x2="62" y2="34"/><line x1="65.3" y1="28" x2="65.3" y2="34"/><line x1="68.6" y1="28" x2="68.6" y2="34"/><line x1="71.9" y1="28" x2="71.9" y2="34"/><line x1="75.2" y1="28" x2="75.2" y2="34"/><line x1="78.5" y1="28" x2="78.5" y2="34"/><line x1="81.8" y1="28" x2="81.8" y2="34"/><line x1="85" y1="28" x2="85" y2="34"/></g>
      <path d="M64 50 H82 L78 58 H68 Z" fill="#E3F2FD" stroke="#90A4AE" stroke-width="1.5"/>`,
    tv: `<rect x="10" y="6" width="80" height="48" rx="3" fill="#212121"/>
      <rect x="14" y="10" width="72" height="40" fill="#4FC3F7"/>
      <path d="M14 50 L36 28 L50 40 L62 30 L86 50 Z" fill="#2E7D32"/><circle cx="72" cy="20" r="5" fill="#FFF176"/>
      <rect x="44" y="54" width="12" height="5" fill="#424242"/><rect x="30" y="59" width="40" height="4" rx="2" fill="#424242"/>`,
    wifi: `<path d="M14 32 Q50 2 86 32" stroke="#7E57C2" stroke-width="6" fill="none" stroke-linecap="round"/>
      <path d="M26 43 Q50 22 74 43" stroke="#7E57C2" stroke-width="6" fill="none" stroke-linecap="round"/>
      <path d="M38 54 Q50 43 62 54" stroke="#7E57C2" stroke-width="6" fill="none" stroke-linecap="round"/>
      <circle cx="50" cy="63" r="5" fill="#7E57C2"/>`,
    portatil: `<rect x="20" y="10" width="60" height="40" rx="3" fill="#37474F"/><rect x="24" y="14" width="52" height="32" fill="#81D4FA"/>
      <path d="M10 52 H90 L96 61 H4 Z" fill="#B0BEC5" stroke="#78909C" stroke-width="1.5" stroke-linejoin="round"/><rect x="42" y="54" width="16" height="3" rx="1" fill="#90A4AE"/>`,
    movil: `<rect x="35" y="4" width="30" height="62" rx="5" fill="#263238"/><rect x="38" y="10" width="24" height="48" rx="1" fill="#81D4FA"/>
      <rect x="45" y="6" width="10" height="2" rx="1" fill="#455A64"/><circle cx="50" cy="62" r="1.8" fill="#90A4AE"/>`,
    pc: `<rect x="6" y="10" width="58" height="40" rx="3" fill="#37474F"/><rect x="10" y="14" width="50" height="32" fill="#81D4FA"/>
      <rect x="29" y="50" width="12" height="8" fill="#546E7A"/><rect x="21" y="58" width="28" height="4" rx="2" fill="#546E7A"/>
      <rect x="70" y="12" width="24" height="50" rx="3" fill="#455A64"/><circle cx="82" cy="20" r="2.6" fill="#66BB6A"/>
      <rect x="75" y="28" width="14" height="2.5" fill="#78909C"/><rect x="75" y="33" width="14" height="2.5" fill="#78909C"/>`,
    // ---- más equipos
    switch: `<rect x="6" y="26" width="88" height="24" rx="3" fill="#ECEFF1" stroke="#78909C" stroke-width="1.5"/>
      <g fill="#37474F"><rect x="12" y="36" width="11" height="9" rx="1"/><rect x="27" y="36" width="11" height="9" rx="1"/><rect x="42" y="36" width="11" height="9" rx="1"/><rect x="57" y="36" width="11" height="9" rx="1"/><rect x="72" y="36" width="11" height="9" rx="1"/></g>
      <g fill="#43A047"><circle cx="17.5" cy="31" r="1.6"/><circle cx="32.5" cy="31" r="1.6"/><circle cx="47.5" cy="31" r="1.6"/><circle cx="62.5" cy="31" r="1.6"/></g><circle cx="77.5" cy="31" r="1.6" fill="#B0BEC5"/>
      <rect x="10" y="50" width="10" height="3" fill="#B0BEC5"/><rect x="80" y="50" width="10" height="3" fill="#B0BEC5"/>`,
    repetidor: `<line x1="38" y1="12" x2="32" y2="0" stroke="#78909C" stroke-width="4" stroke-linecap="round"/><line x1="62" y1="12" x2="68" y2="0" stroke="#78909C" stroke-width="4" stroke-linecap="round"/>
      <rect x="30" y="10" width="40" height="52" rx="8" fill="#FFFFFF" stroke="#90A4AE" stroke-width="2"/>
      <g fill="#43A047"><circle cx="50" cy="22" r="2.3"/><circle cx="50" cy="31" r="2.3"/></g><circle cx="50" cy="40" r="2.3" fill="#FFB300"/>
      <path d="M42 52 h16" stroke="#CFD8DC" stroke-width="3" stroke-linecap="round"/>`,
    ap: `<path d="M50 50 V70" stroke="#1E88E5" stroke-width="5"/>
      <ellipse cx="50" cy="38" rx="38" ry="16" fill="#FFFFFF" stroke="#90A4AE" stroke-width="2"/>
      <ellipse cx="50" cy="35" rx="24" ry="9" fill="#F5F5F5" stroke="#E0E0E0"/>
      <circle cx="50" cy="35" r="3" fill="#42A5F5"/>
      <path d="M78 10 Q86 18 78 26 M85 4 Q96 18 85 32" stroke="#7E57C2" stroke-width="2" fill="none" stroke-linecap="round"/>`,
    camara: `<path d="M26 46 V60 H12" stroke="#90A4AE" stroke-width="4" fill="none" stroke-linecap="round"/>
      <rect x="14" y="24" width="56" height="24" rx="9" fill="#FAFAFA" stroke="#90A4AE" stroke-width="2"/>
      <path d="M18 24 Q42 16 74 22" stroke="#CFD8DC" stroke-width="4" fill="none" stroke-linecap="round"/>
      <circle cx="68" cy="36" r="10" fill="#263238"/><circle cx="68" cy="36" r="4.5" fill="#42A5F5"/><circle cx="66" cy="34" r="1.5" fill="#E3F2FD"/>
      <circle cx="24" cy="36" r="2" fill="#EF5350"/>`,
    servidor: `<rect x="26" y="3" width="48" height="64" rx="4" fill="#37474F"/>
      <g fill="#546E7A"><rect x="30" y="8" width="40" height="12" rx="1.5"/><rect x="30" y="23" width="40" height="12" rx="1.5"/><rect x="30" y="38" width="40" height="12" rx="1.5"/><rect x="30" y="53" width="40" height="10" rx="1.5"/></g>
      <g fill="#66BB6A"><circle cx="64" cy="14" r="1.8"/><circle cx="64" cy="29" r="1.8"/><circle cx="64" cy="44" r="1.8"/></g><circle cx="58" cy="14" r="1.8" fill="#42A5F5"/><circle cx="58" cy="44" r="1.8" fill="#42A5F5"/>
      <g stroke="#78909C" stroke-width="1.5"><line x1="34" y1="14" x2="50" y2="14"/><line x1="34" y1="29" x2="50" y2="29"/><line x1="34" y1="44" x2="50" y2="44"/></g>`,
    dns: `<rect x="22" y="6" width="56" height="58" rx="4" fill="#1E88E5"/>
      <rect x="28" y="10" width="46" height="50" rx="2" fill="#FFFFFF"/>
      <g fill="#90A4AE"><rect x="32" y="16" width="16" height="3" rx="1.5"/><rect x="32" y="25" width="20" height="3" rx="1.5"/><rect x="32" y="34" width="14" height="3" rx="1.5"/><rect x="32" y="43" width="18" height="3" rx="1.5"/><rect x="32" y="52" width="15" height="3" rx="1.5"/></g>
      <g fill="#1E88E5"><rect x="56" y="16" width="14" height="3" rx="1.5"/><rect x="56" y="25" width="14" height="3" rx="1.5"/><rect x="56" y="34" width="14" height="3" rx="1.5"/><rect x="56" y="43" width="14" height="3" rx="1.5"/><rect x="56" y="52" width="14" height="3" rx="1.5"/></g>
      <g fill="#FFB300"><rect x="78" y="12" width="5" height="9" rx="1"/></g><g fill="#66BB6A"><rect x="78" y="25" width="5" height="9" rx="1"/></g><g fill="#EF5350"><rect x="78" y="38" width="5" height="9" rx="1"/></g>`,
    central: `<path d="M66 14 V3" stroke="#78909C" stroke-width="2"/><path d="M58 6 Q66 13 74 6" fill="none" stroke="#78909C" stroke-width="2"/><circle cx="66" cy="3" r="2" fill="#EF5350"/>
      <rect x="18" y="14" width="64" height="52" fill="#CFD8DC" stroke="#78909C" stroke-width="2"/>
      <g fill="#81D4FA"><rect x="25" y="21" width="10" height="8"/><rect x="45" y="21" width="10" height="8"/><rect x="65" y="21" width="10" height="8"/><rect x="25" y="35" width="10" height="8"/><rect x="45" y="35" width="10" height="8"/><rect x="65" y="35" width="10" height="8"/></g>
      <rect x="43" y="50" width="14" height="16" fill="#607D8B"/>`,
    antena: `<path d="M50 10 L38 66 M50 10 L62 66 M41 52 H59 M44 38 H56 M47 24 H53 M41 52 L56 38 M44 38 L53 24" stroke="#546E7A" stroke-width="2.5" fill="none" stroke-linejoin="round"/>
      <rect x="39" y="8" width="5" height="16" rx="1" fill="#B0BEC5" stroke="#78909C"/><rect x="56" y="8" width="5" height="16" rx="1" fill="#B0BEC5" stroke="#78909C"/>
      <circle cx="50" cy="6" r="3" fill="#EF5350"/>
      <path d="M30 10 Q24 17 30 24 M23 6 Q14 17 23 28 M70 10 Q76 17 70 24 M77 6 Q86 17 77 28" stroke="#7E57C2" stroke-width="2" fill="none" stroke-linecap="round"/>`,
    satelite: `<g fill="#1565C0" stroke="#0D47A1" stroke-width="1"><rect x="2" y="27" width="30" height="16"/><rect x="68" y="27" width="30" height="16"/></g>
      <path d="M12 27 V43 M22 27 V43 M2 35 H32 M78 27 V43 M88 27 V43 M68 35 H98" stroke="#64B5F6" stroke-width="1"/>
      <path d="M32 35 H38 M62 35 H68" stroke="#78909C" stroke-width="2"/>
      <rect x="38" y="22" width="24" height="26" rx="2" fill="#FFB300" stroke="#F57F17" stroke-width="1.5"/>
      <path d="M44 48 L50 58 L56 48" fill="#B0BEC5" stroke="#78909C"/><circle cx="50" cy="60" r="2.5" fill="#78909C"/>`,
    parabola: `<path d="M14 66 V38 L40 18 L66 38 V66 Z" fill="#FFFFFF" stroke="#546E7A" stroke-width="2" stroke-linejoin="round"/>
      <rect x="34" y="48" width="12" height="18" fill="#A1887F"/>
      <path d="M58 30 L72 14" stroke="#78909C" stroke-width="2.5"/>
      <path d="M64 6 Q70 26 90 22 Z" fill="#ECEFF1" stroke="#546E7A" stroke-width="2" stroke-linejoin="round"/><path d="M77 14 L84 8" stroke="#546E7A" stroke-width="2"/>`,
    hacker: `<rect x="20" y="10" width="60" height="40" rx="3" fill="#37474F"/><rect x="24" y="14" width="52" height="32" fill="#102027"/>
      <g stroke="#69F0AE" stroke-width="2.2" stroke-linecap="round"><line x1="29" y1="20" x2="47" y2="20"/><line x1="29" y1="26" x2="60" y2="26"/><line x1="33" y1="32" x2="52" y2="32"/><line x1="29" y1="38" x2="41" y2="38"/></g>
      <path d="M10 52 H90 L96 61 H4 Z" fill="#B0BEC5" stroke="#78909C" stroke-width="1.5" stroke-linejoin="round"/><rect x="42" y="54" width="16" height="3" rx="1" fill="#90A4AE"/>`,
    // ---- símbolo de router de los esquemas de redes (estilo Cisco)
    router_red: `<path d="M10 24 V46 A40 14 0 0 0 90 46 V24 Z" fill="#1565C0"/>
      <ellipse cx="50" cy="46" rx="40" ry="14" fill="none" stroke="#0D47A1" stroke-width="1.5"/>
      <path d="M10 24 V46 M90 24 V46" stroke="#0D47A1" stroke-width="1.5"/>
      <ellipse cx="50" cy="24" rx="40" ry="14" fill="#42A5F5" stroke="#0D47A1" stroke-width="1.5"/>
      <g transform="translate(50 24) scale(1 0.42)"><line x1="4.9" y1="4.9" x2="15.6" y2="15.6" stroke="#fff" stroke-width="4.5"/><path d="M21.9 21.9 L11.3 19.8 L19.8 11.3 Z" fill="#fff"/><line x1="-4.9" y1="-4.9" x2="-15.6" y2="-15.6" stroke="#fff" stroke-width="4.5"/><path d="M-21.9 -21.9 L-11.3 -19.8 L-19.8 -11.3 Z" fill="#fff"/><line x1="-21.9" y1="21.9" x2="-11.3" y2="11.3" stroke="#fff" stroke-width="4.5"/><path d="M-4.9 4.9 L-7.1 15.6 L-15.6 7.1 Z" fill="#fff"/><line x1="21.9" y1="-21.9" x2="11.3" y2="-11.3" stroke="#fff" stroke-width="4.5"/><path d="M4.9 -4.9 L7.1 -15.6 L15.6 -7.1 Z" fill="#fff"/></g>`,
    // ---- historia de Internet (Rompe la red)
    sputnik: `<g fill="#FFF59D"><circle cx="12" cy="10" r="1.6"/><circle cx="84" cy="14" r="1.6"/><circle cx="20" cy="58" r="1.4"/><circle cx="64" cy="8" r="1.2"/></g>
      <path d="M50 38 L96 50 M48 42 L90 64 M44 45 L70 68 M52 33 L98 38" stroke="#90A4AE" stroke-width="2"/>
      <circle cx="38" cy="30" r="17" fill="#CFD8DC" stroke="#78909C" stroke-width="2"/><circle cx="32" cy="24" r="5" fill="#FFFFFF" opacity=".8"/>
      <path d="M22 30 Q38 38 54 30" stroke="#90A4AE" stroke-width="1.5" fill="none"/>`,
    pentagono: `<polygon points="50.0,4.0 80.4,26.1 68.8,61.9 31.2,61.9 19.6,26.1" fill="#B0BEC5" stroke="#546E7A" stroke-width="2"/>
      <polygon points="50.0,14.0 70.9,29.2 62.9,53.8 37.1,53.8 29.1,29.2" fill="#CFD8DC" stroke="#78909C" stroke-width="1.5"/>
      <polygon points="50.0,25.0 60.5,32.6 56.5,44.9 43.5,44.9 39.5,32.6" fill="#A5D6A7" stroke="#78909C" stroke-width="1.5"/>`,
    paquetes: `<rect x="4" y="22" width="34" height="24" rx="2" fill="#FFFFFF" stroke="#546E7A" stroke-width="2"/><path d="M4 22 L21 36 L38 22" fill="none" stroke="#546E7A" stroke-width="2"/>
      <path d="M42 34 H52" stroke="#E65100" stroke-width="3" stroke-linecap="round"/><path d="M49 29 L55 34 L49 39" fill="none" stroke="#E65100" stroke-width="3" stroke-linecap="round"/>
      <g font-family="Arial, sans-serif" font-size="10" font-weight="700" text-anchor="middle" fill="#fff">
      <rect x="60" y="8" width="18" height="15" rx="3" fill="#E65100"/><text x="69" y="19.5">1</text>
      <rect x="76" y="28" width="18" height="15" rx="3" fill="#1E88E5"/><text x="85" y="39.5">2</text>
      <rect x="62" y="48" width="18" height="15" rx="3" fill="#2E7D32"/><text x="71" y="59.5">3</text></g>`,
    arpanet: `<rect x="10" y="6" width="80" height="58" rx="3" fill="#FFFDE7" stroke="#BCAAA4" stroke-width="1.5" transform="rotate(-4 50 35)"/>
      <path d="M28 22 L70 18 L74 48 L26 50 Z M28 22 L74 48" fill="none" stroke="#5D4037" stroke-width="2"/>
      <g fill="#FFFFFF" stroke="#5D4037" stroke-width="2"><circle cx="28" cy="22" r="6"/><circle cx="70" cy="18" r="6"/><circle cx="74" cy="48" r="6"/><circle cx="26" cy="50" r="6"/></g>`,
    correo: `<rect x="12" y="12" width="64" height="44" rx="4" fill="#FFFFFF" stroke="#546E7A" stroke-width="2.5"/><path d="M12 14 L44 38 L76 14" fill="none" stroke="#546E7A" stroke-width="2.5"/>
      <circle cx="76" cy="52" r="15" fill="#E65100"/><text x="76" y="59" font-family="Arial, sans-serif" font-size="21" font-weight="700" text-anchor="middle" fill="#fff">@</text>`,
    web: `<rect x="8" y="6" width="84" height="58" rx="5" fill="#FFFFFF" stroke="#546E7A" stroke-width="2"/><path d="M8 18 H92" stroke="#546E7A" stroke-width="2"/>
      <g fill="#EF5350"><circle cx="15" cy="12" r="2.2"/></g><circle cx="22" cy="12" r="2.2" fill="#FFCA28"/><circle cx="29" cy="12" r="2.2" fill="#66BB6A"/>
      <rect x="36" y="9" width="50" height="6" rx="3" fill="#ECEFF1"/>
      <g fill="#CFD8DC"><rect x="16" y="26" width="50" height="4" rx="2"/><rect x="16" y="44" width="60" height="4" rx="2"/><rect x="16" y="53" width="40" height="4" rx="2"/></g>
      <path d="M16 37 H50" stroke="#1E88E5" stroke-width="3"/><path d="M16 40 H50" stroke="#1E88E5" stroke-width="1.2"/>
      <path d="M46 36 L46 54 L51 49 L55 57 L58 55 L54 47 L61 47 Z" fill="#263238" stroke="#fff" stroke-width="1.2"/>`,
    explosion: `<polygon points="50.0,5.0 55.4,22.1 71.2,13.8 62.9,29.6 80.0,35.0 62.9,40.4 71.2,56.2 55.4,47.9 50.0,65.0 44.6,47.9 28.8,56.2 37.1,40.4 20.0,35.0 37.1,29.6 28.8,13.8 44.6,22.1" fill="#FF7043" stroke="#C62828" stroke-width="2"/><polygon points="56.2,18.1 55.4,29.1 66.3,27.4 58.0,34.7 66.9,41.2 55.9,40.4 57.6,51.3 50.3,43.0 43.8,51.9 44.6,40.9 33.7,42.6 42.0,35.3 33.1,28.8 44.1,29.6 42.4,18.7 49.7,27.0" fill="#FFEB3B"/>`,
    // ---- materiales (los usan el simulador Wi-Fi y materiales-wifi.svg)
    m_puerta: `<rect x="32" y="4" width="36" height="62" rx="2" fill="#BCAAA4" stroke="#8D6E63" stroke-width="2"/>
      <rect x="37" y="10" width="26" height="22" rx="1" fill="none" stroke="#8D6E63" stroke-width="1.5"/><rect x="37" y="38" width="26" height="22" rx="1" fill="none" stroke="#8D6E63" stroke-width="1.5"/>
      <circle cx="62" cy="35" r="2.6" fill="#5D4037"/>`,
    m_tabique: `<rect x="12" y="16" width="76" height="40" rx="2" fill="#D7A27E" stroke="#8D6E63" stroke-width="2"/>
      <g fill="#8D6E63"><rect x="18" y="22" width="14" height="11" rx="1.5"/><rect x="36" y="22" width="14" height="11" rx="1.5"/><rect x="54" y="22" width="14" height="11" rx="1.5"/><rect x="72" y="22" width="10" height="11" rx="1.5"/>
      <rect x="18" y="39" width="14" height="11" rx="1.5"/><rect x="36" y="39" width="14" height="11" rx="1.5"/><rect x="54" y="39" width="14" height="11" rx="1.5"/><rect x="72" y="39" width="10" height="11" rx="1.5"/></g>`,
    m_azulejo: `<rect x="14" y="6" width="72" height="58" fill="#E0F2F1" stroke="#4DB6AC" stroke-width="2"/>
      <path d="M32 6 V64 M50 6 V64 M68 6 V64 M14 20.5 H86 M14 35 H86 M14 49.5 H86" stroke="#4DB6AC" stroke-width="1.5"/>
      <g fill="#80CBC4"><rect x="33" y="21.5" width="16" height="12.5"/><rect x="69" y="36" width="16" height="12.5"/><rect x="15" y="50.5" width="16" height="12.5"/></g>`,
    m_espejo: `<ellipse cx="50" cy="35" rx="26" ry="32" fill="#B0BEC5"/><ellipse cx="50" cy="35" rx="21" ry="27" fill="#E3F2FD"/>
      <path d="M38 22 L52 12 M38 34 L60 18 M44 46 L62 33" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round"/>`,
    m_carga: `<rect x="10" y="8" width="80" height="56" fill="#795548" stroke="#4E342E" stroke-width="2"/>
      <path d="M10 22 H90 M10 36 H90 M10 50 H90 M30 8 V22 M60 8 V22 M18 22 V36 M45 22 V36 M75 22 V36 M30 36 V50 M60 36 V50 M18 50 V64 M45 50 V64 M75 50 V64" stroke="#D7CCC8" stroke-width="2"/>`,
    m_exterior: `<rect x="10" y="8" width="56" height="56" fill="#A1887F" stroke="#4E342E" stroke-width="2"/>
      <path d="M10 22 H66 M10 36 H66 M10 50 H66 M30 8 V22 M54 8 V22 M20 22 V36 M44 22 V36 M30 36 V50 M54 36 V50 M20 50 V64 M44 50 V64" stroke="#D7CCC8" stroke-width="2"/>
      <rect x="66" y="8" width="14" height="56" fill="#FFF59D" stroke="#F9A825"/><rect x="80" y="8" width="10" height="56" fill="#ECEFF1" stroke="#90A4AE"/>`,
    m_pilar: `<rect x="30" y="4" width="40" height="64" fill="#9E9E9E" stroke="#616161" stroke-width="2"/>
      <g fill="#757575"><circle cx="40" cy="20" r="2"/><circle cx="58" cy="30" r="1.6"/><circle cx="45" cy="48" r="1.8"/><circle cx="60" cy="56" r="1.4"/></g>
      <path d="M36 4 V-2 M44 4 V-2 M56 4 V-2 M64 4 V-2" stroke="#BF360C" stroke-width="3"/>`,
    m_acuario: `<rect x="12" y="12" width="76" height="48" rx="3" fill="#B3E5FC" stroke="#0288D1" stroke-width="2"/><rect x="12" y="12" width="76" height="8" fill="#E1F5FE"/>
      <path d="M40 38 q8 -8 16 0 q-8 8 -16 0 z M56 38 l6 -5 v10 z" fill="#FF7043"/>
      <path d="M22 60 q3 -14 0 -22 M28 60 q-3 -10 2 -18 M76 60 q3 -12 -1 -20" stroke="#43A047" stroke-width="2.5" fill="none"/>
      <g fill="#E1F5FE"><circle cx="66" cy="30" r="2"/><circle cx="70" cy="24" r="1.4"/></g>`,
    m_banera: `<path d="M8 30 H92 V40 Q92 60 70 60 H30 Q8 60 8 40 Z" fill="#FFFFFF" stroke="#78909C" stroke-width="2"/>
      <path d="M12 36 H88" stroke="#4FC3F7" stroke-width="5"/><path d="M80 30 V14 Q80 8 74 8 H70" stroke="#90A4AE" stroke-width="3" fill="none"/>
      <path d="M22 60 v6 M78 60 v6" stroke="#78909C" stroke-width="4"/>`,
    m_nevera: `<rect x="28" y="2" width="44" height="66" rx="4" fill="#ECEFF1" stroke="#78909C" stroke-width="2"/>
      <line x1="28" y1="24" x2="72" y2="24" stroke="#78909C" stroke-width="2"/>
      <rect x="64" y="8" width="3" height="11" rx="1.5" fill="#78909C"/><rect x="64" y="30" width="3" height="18" rx="1.5" fill="#78909C"/>`,
    m_horno: `<rect x="16" y="6" width="68" height="60" rx="4" fill="#CFD8DC" stroke="#607D8B" stroke-width="2"/>
      <rect x="16" y="6" width="68" height="12" rx="4" fill="#90A4AE"/>
      <g fill="#37474F"><circle cx="28" cy="12" r="3"/><circle cx="40" cy="12" r="3"/><circle cx="72" cy="12" r="3"/></g>
      <rect x="24" y="26" width="52" height="32" rx="3" fill="#37474F"/><rect x="28" y="30" width="44" height="22" rx="2" fill="#FF8A65" opacity=".55"/>`,
    m_micro: `<rect x="8" y="12" width="84" height="48" rx="4" fill="#CFD8DC" stroke="#607D8B" stroke-width="2"/>
      <rect x="14" y="18" width="54" height="36" rx="3" fill="#37474F"/><rect x="18" y="22" width="46" height="28" rx="2" fill="#FFE082" opacity=".45"/>
      <rect x="74" y="18" width="12" height="8" rx="1" fill="#0B2116"/>
      <g fill="#607D8B"><circle cx="77" cy="33" r="2"/><circle cx="83" cy="33" r="2"/><circle cx="77" cy="40" r="2"/><circle cx="83" cy="40" r="2"/><circle cx="77" cy="47" r="2"/><circle cx="83" cy="47" r="2"/></g>`
  };

  // Conectores de los extremos de un cable horizontal (viewBox 0 0 110 24)
  const conector = (x, ancho, relleno, borde) => `<rect x="${x}" y="5" width="${ancho}" height="14" rx="2" fill="${relleno}" stroke="${borde}" stroke-width="1.2"/>`;
  const RJ = x => conector(x, 12, '#E3F2FD', '#90A4AE') + `<path d="M${x + 2} 8 H${x + 10}" stroke="#FFB300" stroke-width="2" stroke-dasharray="1 1"/>`;
  const CABLE = {
    fibra: `<line x1="10" y1="12" x2="100" y2="12" stroke="#F9A825" stroke-width="3"/>${conector(0, 11, '#43A047', '#2E7D32')}${conector(99, 11, '#43A047', '#2E7D32')}`,
    red: `<line x1="10" y1="12" x2="100" y2="12" stroke="#1E88E5" stroke-width="6" stroke-linecap="round"/>${RJ(0)}${RJ(98)}`,
    tel: `<line x1="9" y1="12" x2="101" y2="12" stroke="#8D6E63" stroke-width="3"/>${conector(0, 9, '#EFEBE9', '#A1887F')}${conector(101, 9, '#EFEBE9', '#A1887F')}`,
    wifi: [12, 30, 48, 66, 84].map(x => `<path d="M${x} 4 Q${x + 9} 12 ${x} 20" stroke="#7E57C2" stroke-width="2.5" fill="none" stroke-linecap="round"/>`).join('') +
      '<circle cx="5" cy="12" r="3.5" fill="#7E57C2"/><circle cx="105" cy="12" r="3.5" fill="#7E57C2"/>',
    '': '<line x1="4" y1="12" x2="106" y2="12" stroke="#B0BEC5" stroke-width="3" stroke-dasharray="6 5" stroke-linecap="round"/>'
  };

  // Frontal del router: un único SVG grande, con brillo en los pilotos encendidos
  function router(estados, nombres) {
    const COLOR = { v: '#43A047', p: '#43A047', r: '#E53935', '': '#CFD8DC' };
    const x0 = 75, paso = 70;
    const pilotos = nombres.map((n, i) => {
      const e = estados[i] || '', x = x0 + i * paso, c = COLOR[e];
      const brillo = e ? `<rect x="${x - 17}" y="98" width="34" height="20" rx="10" fill="${c}" opacity=".55" filter="url(#ledBrillo)"/>` : '';
      const lineas = n.replace(/^Wi-Fi /, 'Wi-Fi\n').split('\n')
        .map((t, k) => `<text x="${x}" y="${140 + k * 17}" font-size="15.5" text-anchor="middle" fill="#546E7A" font-weight="700">${t}</text>`).join('');
      return `<g class="${e === 'p' ? 'led-parpadea' : ''}">${brillo}<rect x="${x - 12}" y="102" width="24" height="11" rx="5.5" fill="${c}" stroke="${e ? 'none' : '#B0BEC5'}"/></g>${lineas}`;
    }).join('');
    return `<svg class="router-svg" viewBox="0 0 640 205" role="img" aria-label="Frontal del router con sus pilotos">
      <defs>
        <linearGradient id="routerTapa" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FAFAFA"/><stop offset="1" stop-color="#E0E4E7"/></linearGradient>
        <linearGradient id="routerFrente" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset="1" stop-color="#EEF1F3"/></linearGradient>
        <filter id="ledBrillo" x="-50%" y="-80%" width="200%" height="260%"><feGaussianBlur stdDeviation="4"/></filter>
      </defs>
      <style>.led-parpadea { animation: ledParpadea .8s steps(1) infinite; } @keyframes ledParpadea { 50% { opacity: .1; } }</style>
      <ellipse cx="320" cy="196" rx="300" ry="7" fill="#000" opacity=".18"/>
      <rect x="95" y="2" width="13" height="58" rx="6.5" fill="#ECEFF1" stroke="#B0BEC5" stroke-width="1.5" transform="rotate(-10 101 60)"/>
      <rect x="532" y="2" width="13" height="58" rx="6.5" fill="#ECEFF1" stroke="#B0BEC5" stroke-width="1.5" transform="rotate(10 538 60)"/>
      <path d="M60 42 H580 L620 84 H20 Z" fill="url(#routerTapa)" stroke="#B0BEC5" stroke-width="1.5" stroke-linejoin="round"/>
      <path d="M210 58 H430" stroke="#D5DBDF" stroke-width="3" stroke-dasharray="4 5"/>
      <text x="320" y="76" font-size="12" text-anchor="middle" fill="#9EAAB1" font-weight="700" letter-spacing="2">ROUTER FIBRA · ONT INTEGRADA</text>
      <rect x="20" y="84" width="600" height="100" rx="10" fill="url(#routerFrente)" stroke="#B0BEC5" stroke-width="1.5"/>
      ${pilotos}
      <rect x="50" y="184" width="40" height="7" rx="2" fill="#B0BEC5"/><rect x="550" y="184" width="40" height="7" rx="2" fill="#B0BEC5"/>
    </svg>`;
  }

  const APARATOS = {
    dibujo: k => D[k] ? svg(D[k]) : '',
    fuente: k => D[k] || '',
    url: k => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 70" width="200" height="140">${D[k] || ''}</svg>`),
    claves: () => Object.keys(D),
    cable: t => svg(CABLE[t] !== undefined ? CABLE[t] : CABLE[''], '0 0 110 24'),
    router
  };
  if (typeof module === 'object' && module.exports) module.exports = APARATOS; else raiz.APARATOS = APARATOS;
})(typeof self !== 'undefined' ? self : this);
