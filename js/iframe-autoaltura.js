// Ajusta la altura de los iframes marcados con data-autoaltura a la de su contenido,
// para que el interactivo no tenga barra de desplazamiento propia (crezca lo que crezca
// al usarlo o al estrechar la pantalla). Solo funciona con páginas del mismo sitio.
// La altura del atributo style queda como valor inicial y como respaldo si falla.
document$.subscribe(() => {
  document.querySelectorAll('iframe[data-autoaltura]').forEach(iframe => {
    const ajusta = () => {
      try {
        const doc = iframe.contentDocument;
        if (!doc || !doc.body) return;
        // Se mide dónde acaba el <body> (más su margen), no el scrollHeight del documento,
        // que nunca baja de la altura del propio iframe y no dejaría que encogiera.
        const mide = () => {
          const b = doc.body, m = parseFloat(doc.defaultView.getComputedStyle(b).marginBottom) || 0;
          iframe.style.height = Math.ceil(b.getBoundingClientRect().bottom + m) + 'px';
        };
        doc.documentElement.style.overflowY = 'hidden';  // evita una barra por un píxel de redondeo
        mide();
        if (!iframe._observador) {
          iframe._observador = new ResizeObserver(mide);
          iframe._observador.observe(doc.body);
        }
      } catch (e) { /* otro dominio: se queda con la altura fija */ }
    };
    iframe.addEventListener('load', () => { iframe._observador = null; ajusta(); });
    ajusta();
  });
});
