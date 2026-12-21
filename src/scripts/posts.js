/* RRUM — módulo compartido de WordPress REST API
   Usado por el grid del índice (main.js), el archivo (archivo.js)
   y el lector por slug (noticia.js).
   Sin reintento automático: ante error/timeout/429 cada página
   muestra su estado de error amable (con reintento manual donde aplica). */

// WP vive en /blog/ desde la mudanza (mismo hosting): ese es el
// defecto y basta compilar sin .env ni variables. PUBLIC_WP_BASE
// queda solo como override excepcional si la API se mueve otra vez.
export const WP_BASE = (
  import.meta.env.PUBLIC_WP_BASE ?? "https://rrum.mx/blog"
).replace(/\/$/, "");

const TIMEOUT_MS = 9000;

function timeoutSignal() {
  if (typeof AbortSignal !== "undefined" && "timeout" in AbortSignal) {
    return AbortSignal.timeout(TIMEOUT_MS);
  }
  const controller = new AbortController();
  setTimeout(() => controller.abort(), TIMEOUT_MS);
  return controller.signal;
}

async function fetchWp(url, init = {}) {
  const { signal, ...rest } = init;
  const res = await fetch(url, {
    ...rest,
    signal: signal ?? timeoutSignal(),
  });
  if (!res.ok) {
    const err = new Error(`WP API respondió ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return res;
}

export async function fetchJson(url, init = {}) {
  const res = await fetchWp(url, init);
  return res.json();
}

export function stripHtml(html) {
  const d = document.createElement("div");
  d.innerHTML = html || "";
  return (d.textContent || "").trim();
}

export function truncate(text, max = 140) {
  return text.length > max ? text.slice(0, max - 1).trimEnd() + "…" : text;
}

export function fmtDate(iso) {
  try {
    return new Intl.DateTimeFormat("es-MX", {
      day: "long",
      month: "long",
      year: "numeric",
    })
      .format(new Date(iso))
      .replace(/^./, (c) => c.toUpperCase());
  } catch {
    return "";
  }
}

export function postsUrl({ page = 1, perPage = 6 } = {}) {
  return `${WP_BASE}/wp-json/wp/v2/posts?per_page=${perPage}&categories=2,7&_embed&page=${page}`;
}

export function postUrl(slug) {
  return `${WP_BASE}/wp-json/wp/v2/posts?slug=${encodeURIComponent(slug)}&_embed`;
}

export function internalPostUrl(slug) {
  return `/noticia/?slug=${encodeURIComponent(slug)}`;
}

/* Primera página / página N: además de los posts, lee la paginación
   de WP desde los headers X-WP-TotalPages / X-WP-Total. */
export async function fetchPostsPage({ page = 1, perPage = 6 } = {}) {
  const res = await fetchWp(postsUrl({ page, perPage }));
  const posts = await res.json();
  if (!Array.isArray(posts)) throw new Error("respuesta inesperada");
  const totalPages = parseInt(res.headers.get("X-WP-TotalPages") || "1", 10) || 1;
  const total = parseInt(res.headers.get("X-WP-Total") || String(posts.length), 10) || posts.length;
  return { posts, totalPages, total, page };
}

export async function fetchPostBySlug(slug) {
  const data = await fetchJson(postUrl(slug), { cache: "no-cache" });
  if (!Array.isArray(data)) throw new Error("respuesta inesperada");
  return data[0] ?? null;
}

export function buildPostCard(post, i = 0) {
  const media = post._embedded?.["wp:featuredmedia"]?.[0];
  const img = media?.source_url;
  const title = stripHtml(post.title?.rendered || "");
  const alt = media?.alt_text || title;
  const cat = post._embedded?.["wp:term"]?.[0]?.[0]?.name || "RRUM";
  const date = fmtDate(post.date);
  const excerpt = truncate(stripHtml(post.excerpt?.rendered || ""));
  const href = internalPostUrl(post.slug);

  const card = document.createElement("article");
  card.className =
    "group overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-linen transition hover:-translate-y-1.5 hover:shadow-xl";

  const mediaLink = document.createElement("a");
  mediaLink.className = "relative block overflow-hidden";
  mediaLink.href = href;
  mediaLink.setAttribute("aria-label", title);
  card.appendChild(mediaLink);

  if (img) {
    const im = document.createElement("img");
    im.src = img;
    im.alt = alt;
    im.loading = "lazy";
    im.className =
      "h-40 w-full object-cover transition duration-500 group-hover:scale-105";
    mediaLink.appendChild(im);
  } else {
    const ph = document.createElement("div");
    ph.className = `relative h-40 w-full cover-${(i % 6) + 1}`;
    mediaLink.appendChild(ph);
  }

  const pill = document.createElement("span");
  pill.className =
    "absolute left-4 top-4 rounded-full border border-white/15 bg-ink-0/75 px-3 py-1.5 font-head text-[11px] uppercase tracking-[.14em] text-cream";
  pill.textContent = cat;
  mediaLink.appendChild(pill);

  const body = document.createElement("a");
  body.className = "block px-6 pb-7 pt-5";
  body.href = href;

  const dateEl = document.createElement("p");
  dateEl.className = "m-0 font-head text-[13px] text-[#8b897f]";
  dateEl.textContent = date;

  const titleEl = document.createElement("h3");
  titleEl.className =
    "mt-2 font-head font-medium text-lg leading-snug text-ink-1 transition group-hover:text-orange-deep";
  titleEl.textContent = title;

  const excerptEl = document.createElement("p");
  excerptEl.className = "mt-3 text-[15px] leading-relaxed text-[#6b6a63]";
  excerptEl.textContent = excerpt || "—";

  body.append(dateEl, titleEl, excerptEl);
  card.appendChild(body);

  return card;
}

export function renderGrid(container, posts, { append = false, offset = 0 } = {}) {
  if (!container) return;
  if (!append) container.innerHTML = "";
  posts.forEach((p, i) => container.appendChild(buildPostCard(p, offset + i)));
}
