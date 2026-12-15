/* Utilidades comunes de los interactivos de la UD04: certificado con código verificable, avisos y estilos.
   El código depende del nombre, la actividad, el resultado, la fecha y la hora. El profesorado lo comprueba con
   profesorado/aules/UD04/verificar-certificados.html (no se publica), que usa la misma función. */
(function () {
  'use strict';
  const CSS = `
  .cert-form { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; margin-top: 8px; }
  .cert-form input { flex: 1 1 220px; font: inherit; font-size: 15px; padding: 8px 10px; border: 2px solid #FFB300; border-radius: 10px; }
  .cert { margin-top: 10px; border: 3px double #E65100; border-radius: 14px; background: #FFF3E0; padding: 12px 16px; text-align: center; }
  .cert-tit { font-size: 13px; letter-spacing: .08em; text-transform: uppercase; color: #E65100; font-weight: 700; }
  .cert-nom { font-size: 22px; font-weight: 700; margin: 6px 0 2px; word-break: break-word; }
  .cert-act { font-size: 15px; }
  .cert-pts { font-size: 18px; font-weight: 700; color: #2E7D32; margin: 4px 0; }
  .cert-pie { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 6px; font-size: 13.5px; color: #546E7A; margin-top: 8px; }
  .cert-cod { font-family: "Roboto Mono", Consolas, monospace; font-weight: 700; color: #263238; font-size: 15px; }
  .cert-nota { font-size: 13px; color: #546E7A; margin-top: 6px; }
  .aviso-ud4 { position: fixed; left: 50%; bottom: 18px; transform: translateX(-50%); background: #263238; color: #fff; padding: 9px 16px;
    border-radius: 10px; font-size: 14.5px; max-width: 92%; opacity: 0; transition: opacity .25s; pointer-events: none; z-index: 50; }
  .aviso-ud4.ver { opacity: 1; }`;
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);

  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const normalizar = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  function codigo(texto) {
    let h = 0x811c9dc5;
    for (const c of 'UD04·4ESO·IESSV|' + texto) { h ^= c.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
    const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let s = '';
    for (let i = 0; i < 6; i++) { s += abc[h % 32]; h = (Math.floor(h / 32) ^ Math.imul(h, 7)) >>> 0; }
    return s.slice(0, 3) + '-' + s.slice(3);
  }
  let tAviso = null;
  function aviso(txt) {
    let a = document.querySelector('.aviso-ud4');
    if (!a) { a = document.createElement('div'); a.className = 'aviso-ud4'; a.setAttribute('role', 'status'); document.body.appendChild(a); }
    a.textContent = txt; a.classList.add('ver'); clearTimeout(tAviso); tAviso = setTimeout(() => a.classList.remove('ver'), 2600);
  }
  function certificado(caja, actividad, resultado) {
    caja.innerHTML = `<div class="cert-form"><input class="cert-nombre" maxlength="60" placeholder="Escribe tu nombre y apellidos" autocomplete="name">
      <button class="cert-btn" type="button">🎓 Obtener certificado</button></div>`;
    const inp = caja.querySelector('.cert-nombre');
    const crear = () => {
      const nombre = inp.value.trim().replace(/\s+/g, ' ');
      if (nombre.split(' ').length < 2) { aviso('Escribe tu nombre y al menos un apellido.'); inp.focus(); return; }
      const d = new Date(), dos = n => String(n).padStart(2, '0');
      const fecha = `${dos(d.getDate())}/${dos(d.getMonth() + 1)}/${d.getFullYear()}`, hora = `${dos(d.getHours())}:${dos(d.getMinutes())}`;
      const cod = codigo([normalizar(nombre), normalizar(actividad), normalizar(resultado), fecha, hora].join('|'));
      caja.innerHTML = `<div class="cert"><div class="cert-tit">Certificado · UD04 Digitalización</div>
        <div class="cert-nom">${esc(nombre)}</div><div class="cert-act">ha completado <b>${esc(actividad)}</b></div>
        <div class="cert-pts">${esc(resultado)}</div>
        <div class="cert-pie"><span>📅 ${fecha} · ${hora}</span><span>Código: <span class="cert-cod">${cod}</span></span></div></div>
        <div class="cert-nota">📸 Haz una captura de pantalla de este certificado y entrégala en Aules.</div>`;
    };
    caja.querySelector('.cert-btn').onclick = crear;
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') crear(); });
  }
  // Progreso guardado en el navegador (si se puede)
  const guardar = (k, v) => { try { localStorage.setItem('ud04-' + k, JSON.stringify(v)); } catch (e) { /* sin almacenamiento */ } };
  const leer = (k, def) => { try { const v = localStorage.getItem('ud04-' + k); return v ? JSON.parse(v) : def; } catch (e) { return def; } };
  window.UD4 = { esc, normalizar, codigo, aviso, certificado, guardar, leer };
})();
