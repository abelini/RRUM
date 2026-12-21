/* ═══════════════════════════════════════════════════════════════
   RRUM — Interacciones «Estación RRUM» (solo el índice)
   1. Canvas de ondas (interferencia reactiva al cursor)
   2. Ecualizador del hero (barras según ancho del contenedor)
   3. Dial de sintonía ligado al scroll
   4. Reveal + contadores
   Nav móvil: ver nav.js (Layout lo carga en todas las páginas)
   Noticias + ticker: ver posts.js (módulo compartido con archivo/lector)
   ═══════════════════════════════════════════════════════════════ */
import { fetchPostsPage, renderGrid, stripHtml } from "./posts.js";

(function () {
  "use strict";

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ────────────────────────────────────────────────────────────
     1 · CANVAS DE ONDAS
     ──────────────────────────────────────────────────────────── */
  function initWaveCanvas(canvas, opts) {
    if (!canvas || reduceMotion) return;
    const ctx = canvas.getContext("2d");
    let raf = null;
    const cfg = Object.assign(
      {
        waves: 3,
        amp: 46,
        baseY: 0.62,
        speed: 0.014,
        // mezcla naranja + teal: la «interferencia constructiva» de la RRUM
        colors: ["rgba(255,90,31,.55)", "rgba(47,209,194,.38)", "rgba(245,244,242,.10)"],
      },
      opts
    );
    const mouse = { x: -9999, y: -9999 };
    let t = 0;

    function resize() {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(rect.width * dpr);
      canvas.height = Math.floor(rect.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function draw() {
      const W = canvas.getBoundingClientRect().width;
      const H = canvas.getBoundingClientRect().height;
      ctx.clearRect(0, 0, W, H);
      t += cfg.speed;

      for (let i = 0; i < cfg.waves; i++) {
        ctx.beginPath();
        const phase = t * (1 + i * 0.28) + i * 2.1;
        const localAmp = cfg.amp * (1 - i * 0.22);
        const my0 = cfg.baseY * H;
        let boost = 0;
        if (mouse.x > -9000) {
          const d = Math.hypot(mouse.x - W / 2, Math.abs(mouse.y - my0));
          boost = Math.max(0, 1 - d / (H * 0.5)) * localAmp * 0.5 * (Math.sign(mouse.y - my0) || 1) * -1;
        }
        for (let x = 0; x <= W; x += 6) {
          const y =
            my0 +
            Math.sin(x * 0.012 + phase) * localAmp +
            Math.sin(x * 0.03 - phase * 1.6) * localAmp * 0.35 +
            Math.sin((x - mouse.x) * 0.045 + phase) * boost;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = cfg.colors[i];
        ctx.lineWidth = i === 0 ? 2.2 : 1.4;
        ctx.stroke();
      }
      raf = requestAnimationFrame(draw);
    }

    const section = canvas.parentElement;
    section.addEventListener("mousemove", (e) => {
      const r = canvas.getBoundingClientRect();
      mouse.x = e.clientX - r.left;
      mouse.y = e.clientY - r.top;
    });
    section.addEventListener("mouseleave", () => { mouse.x = -9999; });
    window.addEventListener("resize", resize, { passive: true });
    resize();

    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) { if (!raf) draw(); }
        else if (raf) { cancelAnimationFrame(raf); raf = null; }
      });
    }, { threshold: 0.05 });
    io.observe(canvas);
  }

  const heroCanvas = document.getElementById("heroCanvas");
  if (heroCanvas) initWaveCanvas(heroCanvas, { baseY: 0.58, amp: 52 });

  const joinCanvas = document.getElementById("joinCanvas");
  if (joinCanvas) {
    initWaveCanvas(joinCanvas, {
      baseY: 0.4, amp: 36, waves: 2,
      colors: ["rgba(47,209,194,.45)", "rgba(245,244,242,.08)"],
    });
  }

  /* ────────────────────────────────────────────────────────────
     2 · DIAL DE SINTONÍA — dos variantes
     · vertical (desktop .dial-v): needle viaja top→bottom (87.9→108.0)
     · horizontal (móvil .dial): needle viaja izq→der
     Ambas se actualizan; solo se mueve la aguja cuya pista está visible.
     ──────────────────────────────────────────────────────────── */
  const FMIN = 87.9, FMAX = 108.0;

  const dialVScale = document.getElementById("dialVScale");
  if (dialVScale) {
    // iterar en décimas exactas para que enteros y medios (x.5) sí coincidan
    for (let f10 = 879; f10 <= 1080; f10++) {
      const f = f10 / 10;
      const top = ((f - FMIN) / (FMAX - FMIN)) * 100;
      const tick = document.createElement("span");
      const isInt = f10 % 10 === 0;
      if (isInt) tick.className = "major";
      else if (f10 % 5 === 0) tick.className = "half";
      tick.style.top = top + "%";
      dialVScale.appendChild(tick);
      // números cada 4 MHz (88, 92, 96, 100, 104, 108)
      if (isInt && Math.round(f) % 4 === 0) {
        const lbl = document.createElement("b");
        lbl.textContent = Math.round(f);
        lbl.style.top = top + "%";
        dialVScale.appendChild(lbl);
      }
    }
  }

  const dialScale = document.getElementById("dialScale");
  if (dialScale) {
    // marcas cada 0.5 MHz (mayores en enteros) — densidad correcta en pista corta
    for (let f10 = 879; f10 <= 1080; f10 += 5) {
      const tick = document.createElement("span");
      if (f10 % 10 === 0) tick.className = "major";
      tick.style.left = ((f10 / 10 - FMIN) / (FMAX - FMIN)) * 100 + "%";
      dialScale.appendChild(tick);
    }
  }

  const freqEls = document.querySelectorAll("[data-dial-freq]");
  const nameEls = document.querySelectorAll("[data-dial-name]");
  const needleH = document.getElementById("dialNeedle");
  const trackH = needleH?.parentElement;
  const needleV = document.getElementById("dialNeedleV");
  const trackV = document.getElementById("dialVTrack");

  function visible(el) {
    return el && getComputedStyle(el).display !== "none" && el.getClientRects().length > 0;
  }

  let lastFreq = 87.9, lastName = "Inicio";

  function tune(freq, name) {
    lastFreq = freq; lastName = name;
    freqEls.forEach((el) => { el.textContent = freq.toFixed(1); el.classList.add("tuned"); });
    nameEls.forEach((el) => { el.textContent = name; });
    const pct = (freq - FMIN) / (FMAX - FMIN);

    // regleta vertical (desktop)
    if (needleV && visible(needleV.closest(".dial-v"))) {
      needleV.style.transform = `translateY(${(pct * (trackV.clientHeight - 2)).toFixed(1)}px)`;
    }
    // pastilla horizontal (móvil)
    if (needleH && visible(trackH)) {
      needleH.style.transform = `translateX(${(pct * (trackH.clientWidth - 2)).toFixed(1) - 1}px)`;
    }
  }

  const sections = Array.from(document.querySelectorAll("section[data-freq]"));

  // Bloqueo de ancla: tras hacer clic en un enlace del nav, el spy queda
  // «congelado» en la frecuencia destino hasta que el scroll termina
  // (evita que secciones cortas como Radios cedan el paso al spy).
  let anchorLockTimer = null;

  // Determinista: sintoniza SIEMPRE la sección que cruza el centro del
  // viewport, independiente del orden en que llegue cada evento.
  function tuneCurrent() {
    if (anchorLockTimer) return;
    const center = window.innerHeight * 0.5;
    for (const s of sections) {
      const r = s.getBoundingClientRect();
      if (r.top <= center && r.bottom >= center) {
        tune(parseFloat(s.dataset.freq), s.dataset.name || "");
        return;
      }
    }
  }

  // Anclas de navegación: sintoniza de inmediato la sección destino
  // (el scroll animado ya no puede dejar la aguja «desfasada»)
  // El Header usa `/#<id>` para funcionar también desde /noticia/ y /noticias/.
  document.querySelectorAll('a[href^="#"], a[href^="/#"]').forEach((a) => {
    a.addEventListener("click", () => {
      const href = a.getAttribute("href") || "";
      const target = document.getElementById(decodeURIComponent(href.slice(href.indexOf("#") + 1)));
      if (!target?.dataset.freq) return;
      tune(parseFloat(target.dataset.freq), target.dataset.name || "");
      clearTimeout(anchorLockTimer);
      anchorLockTimer = setTimeout(() => {
        anchorLockTimer = null;
        tuneCurrent();
      }, 1500);
    });
  });

  // El navegador avisa cuando el scroll (animado por el ancla) terminó:
  // se libera el bloqueo y el spy retoma el control.
  window.addEventListener("scrollend", () => {
    clearTimeout(anchorLockTimer);
    anchorLockTimer = null;
  });

  let spyRaf = null;
  if (sections.length) {
    const spy = new IntersectionObserver(() => {
      if (spyRaf) return;
      spyRaf = requestAnimationFrame(() => {
        spyRaf = null;
        tuneCurrent();
      });
    });
    sections.forEach((s) => spy.observe(s));
    tuneCurrent();
  }
  tune(87.9, "Inicio");
  // re-tune tras resize (la pista vertical cambia de altura)
  let dialResize;
  window.addEventListener("resize", () => {
    clearTimeout(dialResize);
    dialResize = setTimeout(() => tune(lastFreq, lastName), 180);
  }, { passive: true });

  /* ────────────────────────────────────────────────────────────
     4 · REVEAL + CONTADORES
     ──────────────────────────────────────────────────────────── */
  const reveals = document.querySelectorAll(".reveal");
  if (!reduceMotion && "IntersectionObserver" in window) {
    const ro = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) { en.target.classList.add("in"); ro.unobserve(en.target); }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
    reveals.forEach((el) => ro.observe(el));
  } else {
    reveals.forEach((el) => el.classList.add("in"));
  }

  const counters = document.querySelectorAll("[data-count]");
  if (counters.length) {
    const co = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        co.unobserve(en.target);
        const el = en.target;
        const target = parseFloat(el.dataset.count);
        const prefix = el.dataset.prefix || "";
        const suffix = el.dataset.suffix || "";
        if (reduceMotion) { el.textContent = prefix + target + suffix; return; }
        const dur = 1600, t0 = performance.now();
        (function tick(now) {
          const p = Math.min((now - t0) / dur, 1);
          const eased = 1 - Math.pow(1 - p, 3);
          el.textContent = prefix + Math.round(target * eased) + suffix;
          if (p < 1) requestAnimationFrame(tick);
        })(t0);
      });
    }, { threshold: 0.5 });
    counters.forEach((c) => co.observe(c));
  }
  /* ------------------------------------------------------------
     5 · NOTICIAS + TICKER — WP REST API (via posts.js)
     Fetch directo, sin cache. Si el WP falla: mensaje discreto en
     el grid y el ticker conserva sus items estaticos.
     ------------------------------------------------------------ */
  const grid = document.getElementById("postsGrid");
  const postsError = document.getElementById("postsError");
  const tickerLive = document.getElementById("tickerLive");
  const tickerStatic = document.getElementById("tickerStatic");

  function renderPosts(posts) {
    renderGrid(grid, posts);
    if (tickerLive && posts.length) {
      const items = posts.slice(0, 6).map((p) => stripHtml(p.title?.rendered || ""));
      tickerLive.innerHTML = "";
      [...items, ...items].forEach((t) => {
        const span = document.createElement("span");
        span.textContent = t;
        const dot = document.createElement("i");
        dot.className = "text-[9px] opacity-65";
        dot.textContent = "\u25c6";
        tickerLive.append(span, dot);
      });
      tickerLive.style.display = "contents";
      if (tickerStatic) tickerStatic.style.display = "none";
    }
  }

  function showPostsError() {
    if (grid) grid.innerHTML = "";
    if (postsError) postsError.hidden = false;
  }

  if (grid) {
    fetchPostsPage({ page: 1, perPage: 6 })
      .then(({ posts }) => renderPosts(posts))
      .catch((err) => {
        console.warn("[RRUM] WP API no disponible:", err?.message || err);
        showPostsError();
      });
  }
})();
