/* RRUM — archivo de notas (/noticias/)
   Pagina la API de WordPress de 12 en 12 (X-WP-TotalPages):
   botón «Cargar más» agrega sin recargar ni duplicar. */
import { fetchPostsPage, renderGrid } from "./posts.js";

(function () {
  "use strict";

  const grid = document.getElementById("archivoGrid");
  if (!grid) return;

  const errorEl = document.getElementById("archivoError");
  const retryBtn = document.getElementById("archivoRetry");
  const loadMoreBtn = document.getElementById("archivoLoadMore");
  const countEl = document.getElementById("archivoCount");
  const emptyEl = document.getElementById("archivoEmpty");

  const PER_PAGE = 12;
  let page = 0;
  let totalPages = 1;
  let loaded = 0;
  let loading = false;

  function updateUi() {
    if (countEl) {
      countEl.textContent =
        loaded === 1 ? "1 nota cargada" : `${loaded} notas cargadas`;
    }
    if (loadMoreBtn) {
      const hasMore = page < totalPages;
      loadMoreBtn.hidden = !hasMore;
      loadMoreBtn.disabled = loading;
      loadMoreBtn.textContent = loading ? "Cargando…" : "Cargar más";
    }
    if (emptyEl) emptyEl.hidden = !(page > 0 && loaded === 0);
  }

  async function loadNext() {
    if (loading || page >= totalPages) return;
    loading = true;
    if (errorEl) errorEl.hidden = true;
    updateUi();
    try {
      const nextPage = page + 1;
      const { posts, totalPages: tp } = await fetchPostsPage({
        page: nextPage,
        perPage: PER_PAGE,
      });
      totalPages = tp;
      page = nextPage;
      renderGrid(grid, posts, { append: loaded > 0, offset: loaded });
      loaded += posts.length;
    } catch (err) {
      console.warn("[RRUM] WP API no disponible:", err?.message || err);
      if (loaded === 0) grid.innerHTML = "";
      if (errorEl) errorEl.hidden = false;
      // Si falla la primera página, el grid queda vacío y se ofrece reintentar.
    } finally {
      loading = false;
      updateUi();
    }
  }

  loadMoreBtn?.addEventListener("click", loadNext);
  retryBtn?.addEventListener("click", () => {
    if (errorEl) errorEl.hidden = true;
    loadNext();
  });

  updateUi();
  loadNext();
})();
