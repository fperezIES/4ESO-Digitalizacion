// Activa los subtítulos de un vídeo de YouTube en el idioma indicado, por ejemplo:
//   <iframe data-subtitulos="es" src="https://www.youtube.com/embed/ID?enablejsapi=1&cc_load_policy=1&cc_lang_pref=es&hl=es" ...>
// Los parámetros de la URL ya bastan si el vídeo tiene subtítulos en ese idioma.
// Si no los tiene, este script pide la traducción automática de YouTube
// (la misma que «Subtítulos › Traducir automáticamente») al empezar el vídeo.
// Solo lo hace una vez: si el alumno cambia o quita los subtítulos, se respeta.
// Si YouTube cambia su API, el vídeo sigue funcionando con los subtítulos originales.
// Sirve en los apuntes (MkDocs, document$) y en páginas sueltas como las presentaciones.
(() => {
  let apiCargada = null;
  const cargaApi = () => apiCargada || (apiCargada = new Promise(resuelve => {
    if (window.YT && window.YT.Player) return resuelve();
    const anterior = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { if (anterior) anterior(); resuelve(); };
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    document.head.appendChild(s);
  }));

  const activa = (player, idioma) => {
    try {
      const pistas = player.getOption('captions', 'tracklist') || [];
      if (!pistas.length) return false;  // el módulo de subtítulos aún no está listo
      const propia = pistas.find(p => p.languageCode === idioma);
      if (propia) {
        player.setOption('captions', 'track', { languageCode: idioma });
      } else {
        const base = pistas.find(p => p.is_translateable) || pistas[0];
        player.setOption('captions', 'track', {
          languageCode: base.languageCode,
          translationLanguage: { languageCode: idioma },
        });
      }
      return true;
    } catch (e) { return false; }
  };

  const alCargar = f => {
    if (window.document$) document$.subscribe(f);
    else if (document.readyState !== 'loading') f();
    else document.addEventListener('DOMContentLoaded', f);
  };

  alCargar(() => {
    const iframes = document.querySelectorAll('iframe[data-subtitulos]');
    if (!iframes.length) return;
    cargaApi().then(() => iframes.forEach(iframe => {
      if (iframe._subtitulos) return;
      iframe._subtitulos = true;
      const idioma = iframe.dataset.subtitulos;
      let hecho = false;
      const intenta = player => { if (!hecho) hecho = activa(player, idioma); };
      new YT.Player(iframe, {
        events: {
          onApiChange: e => intenta(e.target),
          onStateChange: e => { if (e.data === YT.PlayerState.PLAYING) intenta(e.target); },
        },
      });
    }));
  });
})();
