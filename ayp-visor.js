/* Visor de AYP: abre pósteres, fotos y videos de YouTube dentro de la página, sin salir del sitio.
   Funciona solo con cualquier enlace a una imagen (.jpg, .png, .webp) o a un video de YouTube.
   El menú del sitio queda visible. Se cierra con "Volver a la página", con Esc, tocando el fondo o con el botón Atrás. */
(function () {
  var en = (document.documentElement.lang || 'es').toLowerCase().indexOf('en') === 0;
  var T = en
    ? { back: 'Back to the page', prev: 'Previous', next: 'Next', zoom: 'Zoom in', fit: 'Fit to screen', of: ' of ', yt: 'Watch on YouTube', label: 'Viewer', video: 'Video' }
    : { back: 'Volver a la página', prev: 'Anterior', next: 'Siguiente', zoom: 'Ampliar', fit: 'Ajustar a la pantalla', of: ' de ', yt: 'Ver en YouTube', label: 'Visor', video: 'Video' };

  function videoId(url) {
    var m = /^https?:\/\/(?:youtu\.be\/|(?:www\.|m\.)?youtube\.com\/(?:live\/|shorts\/|embed\/|watch\?(?:.*&)?v=))([\w-]{11})/.exec(url);
    return m && m[1];
  }
  function isImage(a) { return a.origin === location.origin && /\.(jpe?g|png|webp|gif)$/i.test(a.pathname); }

  var css = '.visor{position:fixed;left:0;right:0;bottom:0;z-index:250;display:flex;flex-direction:column;background:#14213D;color:#fff;font:inherit}' +
    '.visor[hidden]{display:none}' +
    '.visor-stage{flex:1 1 auto;min-height:0;overflow:auto;overscroll-behavior:contain;display:flex;padding:16px}' +
    '.visor-stage img{display:block;margin:auto;max-width:100%;max-height:100%;width:auto;height:auto;object-fit:contain;border-radius:8px;cursor:zoom-in}' +
    '.visor-stage.big img{max-width:none;max-height:none;width:max(1200px,100%);flex:none;cursor:zoom-out}' +
    '.visor-stage iframe{margin:auto;border:0;width:min(100%,calc((100vh - 220px)*16/9));aspect-ratio:16/9;background:#000;border-radius:8px}' +
    '.visor-bar{flex:none;display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:center;padding:12px 16px calc(12px + env(safe-area-inset-bottom));border-top:1px solid rgba(255,255,255,.2)}' +
    '.visor-bar button,.visor-bar a{font:inherit;font-size:15px;font-weight:700;line-height:1.2;min-height:44px;padding:0 18px;display:inline-flex;align-items:center;border-radius:999px;border:1.5px solid rgba(255,255,255,.55);background:transparent;color:#fff;cursor:pointer;text-decoration:none}' +
    '.visor-bar button:hover,.visor-bar a:hover{border-color:#03C2FF}' +
    '.visor-bar .visor-back{background:#03C2FF;border-color:#03C2FF;color:#14213D}' +
    '.visor-bar [hidden]{display:none}' +
    '.visor-count{font-size:15px;padding:0 4px}' +
    '.visor :focus-visible{outline:3px solid #FCCE22;outline-offset:2px}' +
    '@media (max-width:600px){.visor-stage{padding:8px}.visor-bar{gap:8px;padding:10px 10px calc(10px + env(safe-area-inset-bottom))}.visor-bar button,.visor-bar a{padding:0 14px;font-size:14px}.visor-bar .visor-back{order:-1;flex:1 0 100%;justify-content:center}}';

  var box, stage, bPrev, bNext, bZoom, count, yt, bBack, items = [], pos = 0, opener = null, open = false;

  function btn(cls, text, fn) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = cls; b.textContent = text; b.addEventListener('click', fn);
    return b;
  }
  function build() {
    var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
    box = document.createElement('div');
    box.className = 'visor'; box.hidden = true; box.tabIndex = -1;
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', T.label);
    stage = document.createElement('div'); stage.className = 'visor-stage';
    var bar = document.createElement('div'); bar.className = 'visor-bar';
    bBack = btn('visor-back', T.back, close);
    bPrev = btn('visor-prev', '‹ ' + T.prev, function () { show(pos - 1); });
    bNext = btn('visor-next', T.next + ' ›', function () { show(pos + 1); });
    bZoom = btn('visor-zoom', T.zoom, zoom);
    count = document.createElement('span'); count.className = 'visor-count'; count.setAttribute('aria-live', 'polite');
    yt = document.createElement('a'); yt.target = '_blank'; yt.rel = 'noopener'; yt.textContent = T.yt;
    [bBack, bPrev, count, bNext, bZoom, yt].forEach(function (n) { bar.appendChild(n); });
    box.appendChild(stage); box.appendChild(bar); document.body.appendChild(box);
    stage.addEventListener('click', function (e) { if (e.target === stage) close(); else if (e.target.tagName === 'IMG') zoom(); });
  }
  function zoom() {
    var big = stage.classList.toggle('big');
    bZoom.textContent = big ? T.fit : T.zoom;
    if (big) stage.scrollLeft = (stage.scrollWidth - stage.clientWidth) / 2;
  }
  function describe(a) {
    var i = a.querySelector('img');
    return (a.getAttribute('data-alt') || (i && i.alt) || a.textContent || '').replace(/\s*\((abrir en grande|open full size)\)\s*$/, '').trim();
  }
  /* Todas las imágenes de la página forman una sola serie, sin repetir */
  function gallery() {
    var seen = {}, list = [];
    document.querySelectorAll('a[href]').forEach(function (a) {
      if (!isImage(a)) return;
      var d = describe(a), old = seen[a.href];
      if (old) { if (d.length > old.alt.length) old.alt = d; return; }
      list.push(seen[a.href] = { src: a.href, alt: d });
    });
    return list;
  }
  function show(k) {
    pos = (k + items.length) % items.length;
    var it = items[pos], many = items.length > 1, el;
    stage.textContent = ''; stage.classList.remove('big'); bZoom.textContent = T.zoom;
    if (it.video) {
      el = document.createElement('iframe');
      el.title = it.alt || T.video;
      el.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; el.allowFullscreen = true;
      el.referrerPolicy = 'strict-origin-when-cross-origin';
      el.src = 'https://www.youtube-nocookie.com/embed/' + it.video + '?autoplay=1&rel=0&playsinline=1';
      yt.href = it.src;
    } else {
      el = document.createElement('img'); el.src = it.src; el.alt = it.alt;
    }
    stage.appendChild(el);
    yt.hidden = !it.video; bZoom.hidden = !!it.video;
    bPrev.hidden = bNext.hidden = count.hidden = !many;
    count.textContent = (pos + 1) + T.of + items.length;
  }
  function place() {
    var h = document.querySelector('header.nav');
    box.style.top = Math.max(0, h ? h.getBoundingClientRect().bottom : 0) + 'px';
  }
  function start(list, k, from) {
    if (!box) build();
    items = list; opener = from; open = true;
    var gap = window.innerWidth - document.documentElement.clientWidth;
    document.documentElement.style.overflow = 'hidden';
    if (gap > 0) document.body.style.paddingRight = gap + 'px';
    box.hidden = false; place(); show(k); bBack.focus({ preventScroll: true });
    history.pushState({ visor: 1 }, '');
  }
  function hide() {
    if (!open) return;
    open = false; box.hidden = true; stage.textContent = '';
    document.documentElement.style.overflow = ''; document.body.style.paddingRight = '';
    if (opener) opener.focus({ preventScroll: true });
  }
  function close() { if (open && history.state && history.state.visor) history.back(); else hide(); }

  window.addEventListener('popstate', hide);
  window.addEventListener('pageshow', function (e) { if (e.persisted) hide(); });
  window.addEventListener('resize', function () { if (open) place(); });
  document.addEventListener('keydown', function (e) {
    if (!open) return;
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowLeft' && items.length > 1) show(pos - 1);
    else if (e.key === 'ArrowRight' && items.length > 1) show(pos + 1);
    else if (e.key === 'Tab') {
      /* Tab recorre el visor y el menú del sitio; lo que queda tapado no recibe el foco */
      var f = [].filter.call(document.querySelectorAll('header.nav a, header.nav button, header.nav summary, .visor button, .visor a, .visor iframe'), function (n) { return n.getClientRects().length; });
      var i = f.indexOf(document.activeElement);
      e.preventDefault();
      f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
    }
  });
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a || e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    if (box && box.contains(a)) return;
    var v = videoId(a.href);
    if (v) { e.preventDefault(); start([{ video: v, src: a.href, alt: describe(a) }], 0, a); return; }
    if (isImage(a)) {
      e.preventDefault();
      var g = gallery(), k = 0;
      g.forEach(function (it, n) { if (it.src === a.href) k = n; });
      start(g, k, a); return;
    }
    if (open && a.hash && a.pathname === location.pathname) { opener = null; hide(); }
  });
})();
