/* RRUM — lector de nota por slug (/noticia/?slug=<slug>)
   La nota se pide en vivo a la API de WordPress al abrir la página:
   publicar en WP la hace visible sin rebuild. */
import DOMPurify from "dompurify";
import { fetchPostBySlug, stripHtml, fmtDate } from "./posts.js";

(function () {
  "use strict";

  const app = document.getElementById("notaApp");
  if (!app) return;

  const loadingEl = document.getElementById("notaLoading");
  const contentEl = document.getElementById("notaContent");
  const notFoundEl = document.getElementById("notaNotFound");
  const notFoundText = document.getElementById("notaNotFoundText");
  const errorEl = document.getElementById("notaError");
  const retryBtn = document.getElementById("notaRetry");

  const kickerEl = document.getElementById("notaKicker");
  const titleEl = document.getElementById("notaTitle");
  const excerptEl = document.getElementById("notaExcerpt");
  const coverFig = document.getElementById("notaCover");
  const coverImg = document.getElementById("notaCoverImg");
  const coverCaption = document.getElementById("notaCoverCaption");
  const bodyEl = document.getElementById("notaBody");
  const originalLink = document.getElementById("notaOriginal");

  function show(state) {
    loadingEl.hidden = state !== "loading";
    contentEl.hidden = state !== "content";
    notFoundEl.hidden = state !== "notfound";
    errorEl.hidden = state !== "error";
    app.setAttribute("aria-busy", String(state === "loading"));
  }

  function showNotFound(message) {
    if (notFoundText) notFoundText.textContent = message;
    document.title = "Nota no encontrada — RRUM";
    show("notfound");
  }

  function sanitizeBody(html) {
    const clean = DOMPurify.sanitize(html || "", {
      FORBID_TAGS: ["object", "embed", "script", "style", "form"],
      FORBID_ATTR: ["style"],
    });
    bodyEl.innerHTML = clean;

    // Enlaces externos: nueva pestaña + noopener. Internos: mismo tab.
    bodyEl.querySelectorAll("a[href]").forEach((a) => {
      const href = a.getAttribute("href") || "";
      if (/^(mailto:|tel:|#)/.test(href)) return;
      try {
        const url = new URL(href, location.href);
        if (url.origin !== location.origin) {
          a.setAttribute("target", "_blank");
          a.setAttribute("rel", "noopener");
        } else {
          a.removeAttribute("target");
        }
      } catch {
        /* href no parseable: se deja como lo saneó DOMPurify */
      }
    });

    // Imágenes del cuerpo: carga diferida (la destacada va eager arriba).
    bodyEl.querySelectorAll("img").forEach((img) => {
      img.loading = "lazy";
      img.decoding = "async";
    });

    // Tablas: contenedor con scroll horizontal para no romper en móvil.
    bodyEl.querySelectorAll("table").forEach((table) => {
      const wrap = document.createElement("div");
      wrap.className = "nota-table-wrap";
      table.parentElement?.insertBefore(wrap, table);
      wrap.appendChild(table);
    });
  }

  function renderPost(post) {
    const title = stripHtml(post.title?.rendered || "");
    const excerpt = stripHtml(post.excerpt?.rendered || "");
    const cat = post._embedded?.["wp:term"]?.[0]?.[0]?.name || "RRUM";
    const date = fmtDate(post.date);

    document.title = title ? `${title} — RRUM` : "RRUM";
    kickerEl.textContent = [cat, date].filter(Boolean).join(" · ");
    titleEl.textContent = title;

    if (excerpt) {
      excerptEl.textContent = excerpt;
      excerptEl.hidden = false;
    } else {
      excerptEl.hidden = true;
    }

    const media = post._embedded?.["wp:featuredmedia"]?.[0];
    if (media?.source_url) {
      coverImg.src = media.source_url;
      coverImg.alt = media.alt_text || title;
      coverFig.hidden = false;
      const caption = stripHtml(media.caption?.rendered || "");
      if (caption) {
        coverCaption.textContent = caption;
        coverCaption.hidden = false;
      } else {
        coverCaption.hidden = true;
      }
    } else {
      coverFig.hidden = true;
      coverImg.removeAttribute("src");
    }

    sanitizeBody(post.content?.rendered || "");

    if (post.link) {
      originalLink.href = post.link;
      originalLink.hidden = false;
    } else {
      originalLink.hidden = true;
    }

    show("content");
    titleEl.focus();
  }

  async function load() {
    show("loading");
    const slug = new URLSearchParams(location.search).get("slug") || "";
    if (!/^[a-z0-9-]+$/.test(slug)) {
      showNotFound("Falta indicar la nota. Vuelve a Desde la red y elige una desde ahí.");
      return;
    }
    try {
      const post = await fetchPostBySlug(slug);
      if (!post) {
        showNotFound("No encontramos esa nota. Puede que haya cambiado de frecuencia o ya no exista.");
        return;
      }
      renderPost(post);
    } catch (err) {
      console.warn("[RRUM] WP API no disponible:", err?.message || err);
      show("error");
    }
  }

  retryBtn?.addEventListener("click", load);
  load();
})();
