# RRUM — Plan maestro de implementación

> **Estado:** Fase 1 implementada y commiteada (`e9d052f`, 21-dic-2026). Ruta revisada el 21-dic-2026 tras descubrir que landing y WordPress ya viven en **el mismo hosting** (nunca hubo un Worker/Pages): todo se queda en ese hosting — landing en la raíz del apex, WordPress movido físicamente a `/blog/`. Las fases originales de Cloudflare Pages y de la Function proxy quedan **eliminadas**; pendientes: Fase 0 (inventario del hosting, §2.2), nueva Fase 3 (mudanza de WP, §7) y Fase 4 (cutover, §8).
> **Fecha:** 18 de diciembre de 2026; revisado el 21 de diciembre de 2026.
> **Repo:** `abelini/RRUM` (este proyecto Astro es la raíz del repo).
> **Propósito de este documento:** dejar todo el contexto y las decisiones tomadas en un solo lugar, para poder retomar el proyecto desde cualquier otra computadora clonando el repo. Léelo completo antes de tocar código.

---

## 1. Resumen ejecutivo y decisiones cerradas

La Red de Radios Universitarias de México (RRUM) tiene una landing pública en Astro. Hoy WordPress ocupa el dominio principal (`rrum.mx`) y la landing vive en `beta.rrum.mx`. El objetivo final:

- **`rrum.mx` (apex) = landing** (HTML estático en la raíz del docroot del hosting).
- **WordPress queda como backend editorial puro** (solo panel + API), en `rrum.mx/blog/` como **subcarpeta física del mismo hosting** — sin proxy, sin subdominio.
- Las notas se leen **dentro del landing con su propio diseño**, jaladas de la API de WordPress en vivo. Publicar una nota nueva en WP la hace visible al instante, **sin rebuild ni redeploy**.

### Decisiones tomadas (no reabrir sin motivo explícito)

| # | Decisión | Elegido | Descartado | Motivo |
|---|----------|---------|------------|--------|
| 1 | Lectura de notas | Shell semi-estática en cliente: `/noticia/?slug=<slug>` que pide la nota a la API al abrirse | Páginas de artículo generadas en build (`getStaticPaths`) | Sin rebuild al publicar; funciona para notas actuales y futuras |
| 2 | Alcance de notas | **Todas** las actuales y futuras (categorías 2 «Noticias» y 7 «Comunicados») | Solo las 6 visibles en el grid | El shell lee por slug: cualquier nota sirve con su URL |
| 3 | Archivo de notas | Página interna `/noticias/` en cliente, paginada vía API, desde esta fase | Seguir enlazando a `rrum.mx` externo | Coherencia visual total dentro del landing |
| 4 | Plataforma del landing | **El mismo hosting (FTP)**, sin cambio de plataforma | Cloudflare Pages / Workers standalone (descartado el 21-dic-2026) | Descubrimiento del 21-dic: `beta` ya vive en el mismo hosting que WP. Pages daba deploy automático/previews, pero obligaba a una Function proxy permanente (§6); se sacrifica por simplicidad |
| 5 | URL de WordPress | **`rrum.mx/blog/` como subcarpeta física** (WP movido dentro del hosting) | `blog.rrum.mx` y proxy vía Function (descartados) | Mover la carpeta dentro de la misma cuenta (con backup) es viable y deja panel/API directos, sin intermediario; la ruta `/blog/` mantiene la API same-origin |
| 6 | Fuente de verdad del contenido | WordPress (panel `rrum.mx/blog/wp-admin`) | Migrar notas a archivos del repo | El equipo ya sabe usar el panel; la API hace el puente |

> **Criterio rector (pedido explícito):** simplicidad para quien administre el proyecto en el futuro. Nada de piezas mágicas permanentes ni plataformas nuevas: landing estática por FTP + WordPress en `/blog/`, todo en el hosting que ya se conoce.

---

## 2. Estado actual verificado (al 18-dic-2026)

### 2.1 El landing

- **Stack:** Astro 7 + Tailwind CSS 4 (CSS-first, tokens en `src/styles/global.css`). Sin servidor en producción: build estático a `dist/` que se sube por FTP (docroot de `beta` hoy; raíz del apex tras el cutover, §8).
- **Páginas:** `src/pages/index.astro`, `src/pages/noticia.astro` (lector por slug) y `src/pages/noticias.astro` (archivo), con componentes en `src/components/`: `Header`, `Dial` (receptor FM ligado al scroll, vertical en desktop / pastilla en móvil; solo en el índice), `Hero` (canvas de ondas reactivo al cursor), `Ticker`, `Concepto`, `Pilares` (contadores: 41 radios, +40 instituciones), `Modelo`, `Accion`, `Noticias` («Desde la red»), `Compromiso`, `Radios` (carrusel de logos), `Mesa`, `Alianzas`, `Join`, `Footer`.
- **Interacciones** centralizadas en `src/scripts/main.js` (IIFE): canvas de ondas, dial con scroll-spy y bloqueo de ancla, reveal + contadores, nav móvil, y noticias/ticker vía WP REST API con fallback elegante.
- **Datos estáticos:** `src/data/radios.js` y `src/data/mesa.js` (en WP serán CPT/galería a futuro, según comentarios del código).
- **Noticias (Fase 1 ✅):** `src/scripts/posts.js` (módulo compartido) consume `GET /wp-json/wp/v2/posts?per_page=…&categories=2,7&_embed` y pinta tarjetas con enlace interno `/noticia/?slug=<slug>` en el mismo tab. El lector y el archivo viven dentro del landing (§5); ya no se enlaza a la nota con el tema de WordPress.
- **Git:** repo en GitHub (`git@github.com:abelini/RRUM.git`), rama `main`, la raíz del repo **es** la carpeta del proyecto Astro. El `dist/` va commiteado junto al código (es lo que se sube por FTP al hosting; no hay CI que lo regenere).

### 2.2 WordPress y dominios hoy

- `rrum.mx` → WordPress instalado en el **docroot raíz del hosting**. El DNS vive en Cloudflare **con proxy** (apex, `beta` y `www` resuelven a IPs de Cloudflare — 172.67.139.33 / 104.21.87.10, verificado el 21-dic-2026 — y el origen no es deducible desde fuera).
- `beta.rrum.mx` → landing (`dist/` por FTP) en el **mismo hosting**: confirmado por el usuario el 21-dic-2026, **nunca hubo un Worker/Pages** sirviendo el proyecto (la suposición contraria originó las fases originales de Pages/proxy, eliminadas en §6–§7). Los docroots exactos de apex y beta quedan **pendientes de confirmar en el panel** (Fase 0 abajo).
- `www` y los registros MX/TXT **no se tocan**; la zona de Cloudflare se usa solo para DNS y el redirect `www` → apex del cutover (§8).
- Destino de la ruta revisada: la raíz del docroot del apex queda para la landing y WordPress se mueve a la subcarpeta `blog/` de ese mismo docroot (§7–§8), sin subdominio nuevo.

#### Fase 0 — inventario del hosting (pendiente, requiere acceso al panel)

- [x] DNS público verificado el 21-dic-2026: apex, `beta` y `www` resuelven tras el proxy de Cloudflare (`Server: cloudflare`); IPs de origen no visibles.
- [ ] Docroots exactos de `rrum.mx` y de `beta.rrum.mx`; en particular, si el docroot de beta es una **carpeta dentro del docroot raíz** del apex (quedaría accesible como `rrum.mx/<carpeta>/` tras el cutover).
- [ ] Contenido de la raíz del apex **que no es WordPress** (lista completa antes de mover nada ni de subir la landing).
- [ ] Método de mudanza disponible (panel: mover carpetas, o FTP) y owner/permisos con los que queda la carpeta movida.
- [ ] Versión de PHP y plugins activos en WP (caché, seguridad, redirecciones, backups).
- [ ] Snapshot exportado de la zona DNS completa (A/AAAA de apex/`www`/`beta`, MX, TXT) antes de tocar nada.
- [ ] Backup completo de WP (BD + archivos) guardado fuera del hosting y copia de prueba restaurable.
- [ ] `.htaccess` actual de la raíz respaldado tal cual (bloque WP incluido) antes de sustituirlo.

### 2.3 La API de WordPress (verificado en vivo)

`GET /wp-json/wp/v2/posts?categories=2,7&_embed` responde con todo lo necesario:

- `title.rendered`, `excerpt.rendered`, `content.rendered` (HTML de Gutenberg: `<p class="wp-block-paragraph">`, listas, `figure.wp-block-image` con `srcset`, e incluso `div.wp-block-file` con un `<object>` de PDF + enlace de descarga).
- `slug`, `date`, `link`, `categories` (IDs 2 y 7).
- Vía `_embed`: imagen destacada (`wp:featuredmedia`) y términos (`wp:term`, de donde sale el nombre de la categoría).

Casos reales comprobados, útiles como fixtures de prueba:

1. **`nueva-mesa-directiva-2026-2028`** (12-oct-2026): nota de solo texto con lista — ideal para probar tipografía de listas.
2. **`mesa-directiva-rrum-2025-2026`** (29-oct-2025): imagen destacada + PDF embebido con `<object>` — ideal para probar el degradado a enlace de descarga.

> ⚠️ Durante la revisión se recibieron `429` de `rrum.mx` ante peticiones repetidas. Confirmado en la Fase 1 (21-dic-2026): **37 notas** en categorías 2/7, `X-WP-TotalPages` correcto (4 páginas a 12/página) y paginación sin duplicados. Decisión de Fase 1: **sin reintento automático** — el lector y el archivo muestran su estado de error con botón de reintento manual.

### 2.4 Inconsistencias conocidas a resolver antes del lanzamiento final

1. **41 vs. 27 radios:** el copy dice «41 radios afiliadas» (Hero, Pilares, meta description), pero `src/data/radios.js` trae **27 logos** y el carrusel usa `href="#"` sin destino (`src/components/Radios.astro`). Decidir: completar logos/enlaces reales o ajustar el copy. No bloquea las Fases 1–3, pero sí el lanzamiento en el apex.
2. **Mesa directiva:** ✅ resuelta — `src/data/mesa.js` ya refleja el periodo 2026–2028 (actualizada junto con la Fase 1, commit `e9d052f`).
3. **SEO/social básico:** ✅ resuelto en la Fase 1 — OG/Twitter/canonical genéricos por página en `Layout.astro` (+ `site:` en `astro.config.mjs`). Sin meta por-nota (la shell es JS; §5.2).

---

## 3. Arquitectura final objetivo

```
                    Mismo hosting (una sola cuenta/servidor)
 rrum.mx ─────────► ┌──────────────────────────────────────────────┐
 www.rrum.mx ─301─► │ Docroot raíz del apex = Landing Astro        │
 beta.rrum.mx ────► │   / · /noticia/ · /noticias/ · /img/...      │
 (espejo hasta      ├──────────────────────────────────────────────┤
  fin de gracia)    │ blog/ = WordPress (movido físicamente)       │
                    │   · Panel:  rrum.mx/blog/wp-admin            │
                    │   · API:    rrum.mx/blog/wp-json/wp/v2/posts │
                    │   · Medios: rrum.mx/blog/wp-content/uploads/…│
                    └──────────────────────────────────────────────┘
 Zona DNS en Cloudflare (solo DNS + redirect www→apex). Sin Pages ni Function.
```

Flujos resultantes:

- **Lectura:** visita `rrum.mx/noticia/?slug=x` → la shell pide al instante `GET /blog/wp-json/wp/v2/posts?slug=x&_embed` (mismo origen, sin CORS) → render con diseño del landing.
- **Archivo:** `rrum.mx/noticias/` pide páginas de posts vía API y pinta las mismas tarjetas del landing.
- **Publicar:** editor entra a `rrum.mx/blog/wp-admin`, publica (categoría 2 o 7) → visible en el landing en el siguiente fetch. **Cero redeploy.**
- **Desarrollar/publicar la landing:** `npm run build` en local → subir `dist/` por FTP al docroot (`beta` para pruebas; raíz del apex en producción). Rollback = resubir el `dist/` de un commit anterior (el `dist/` va commiteado en el repo).

---

## 4. Cómo retomar en otra computadora

```bash
git clone git@github.com:abelini/RRUM.git
cd RRUM
# Requisitos: Node >= 22.23.4 (lo declara package.json "engines")
npm install
npx astro dev --background     # según AGENTS.md: dev server en background
npx astro dev status           # estado del server
npx astro dev logs             # logs
npx astro dev stop             # detenerlo
npm run build                  # genera dist/
npm run preview                # sirve dist/ en localhost:4321
```

Accesos que **no** van en el repo (gestionar aparte, nunca commitear secretos):

- Cuenta de GitHub con push a `abelini/RRUM`.
- Cuenta de Cloudflare dueña de la zona `rrum.mx` (ya existe; solo DNS y el redirect `www` → apex — **sin proyecto de Pages**).
- Panel del hosting de WordPress y credenciales de WP-Admin (para Fases 0 y 3).
- Backup completo de WP antes de cualquier cambio de URLs (§8, Fase 0).

Variables de entorno (ver `.env.example`, creado en la Fase 1):

| Variable | Uso | Valor inicial |
|----------|-----|---------------|
| `PUBLIC_WP_BASE` (opcional) | Override de la base de la API que consume el cliente (`posts.js`) | **Sin definir**: el defecto en el código es `https://rrum.mx/blog` (WP vive ahí desde la mudanza). No hace falta ningún `.env` para compilar; la variable solo se usaría si la API se moviera otra vez |

> `WP_ORIGIN` ya no existe: sin Function ni proxy no se necesita hostname de origen (§6–§7).

---

## 5. Fase 1 — Lector de notas + archivo interno (en el landing)

Objetivo: que cualquier nota se lea **dentro del landing**, y que el archivo completo viva en `/noticias/`, todo jalado de la API en vivo.

> ✅ **Implementada el 21-dic-2026** (commit `e9d052f`), verificada según §5.6 en dev con navegador real (ambos fixtures, sin slug, slug inválido e inexistente, paginación 37 notas, móvil 360px). Sin reintento automático ante errores de la API (decisión explícita): el lector y el archivo ofrecen reintento manual en sus estados de error.

### 5.1 Módulo compartido nuevo: `src/scripts/posts.js`

Extraer de `src/scripts/main.js` la lógica WP que hoy está embebida, para usarla en tres lados (grid del índice, archivo, lector) sin duplicar:

- `WP_BASE = (import.meta.env.PUBLIC_WP_BASE ?? "https://rrum.mx/blog").replace(/\/$/, "")` — el defecto ya es `/blog` (WP se mudó ahí); sin `.env` compila bien
- `fetchJson(url)` con `AbortSignal.timeout(9000)` (mismo patrón actual).
- Utilidades existentes: `stripHtml`, `truncate`, `fmtDate` (formato `es-MX`, día/mes/año, capitalizado).
- `postsUrl({page, perPage})` → `` `${WP_BASE}/wp-json/wp/v2/posts?per_page=${perPage}&categories=2,7&_embed&page=${page}` ``.
- `postUrl(slug)` → `` `${WP_BASE}/wp-json/wp/v2/posts?slug=${encodeURIComponent(slug)}&_embed` ``.
- `buildPostCard(post, i)` → el mismo `<article>` actual (imagen o `.cover-N`, pill de categoría, fecha, título, extracto), **con el enlace cambiado**: mismo tab, sin `target="_blank"`, apuntando a `/noticia/?slug=${post.slug}`.
- `renderGrid(container, posts)` y lectura de paginación vía header `X-WP-TotalPages` para el archivo.

Actualizar `src/scripts/main.js` para importar de `posts.js` (grid + ticker sin cambio visual; el ticker solo muestra títulos).

### 5.2 Shell de lectura: `src/pages/noticia.astro` → `/noticia/`

Página Astro que **no contiene ninguna nota**. Estructura:

- Reusa `Layout`, `Header` y `Footer`. **Sin `Dial`** (en lectura estorba, sobre todo la pastilla móvil).
- Fondo crema (`bg-cream-2`, como la sección de noticias) y columna de lectura centrada (~760–820px), con:
  - Botón «← Volver a Desde la red» → `/#desde-la-red`.
  - Contenedor `#notaApp` con estados: skeleton (pulso como el grid actual, `aria-busy`), nota, no-encontrada y error.
  - Al montar con éxito: kicker categoría + fecha, H1 (Space Grotesk), bajada = extracto si existe, imagen destacada `rounded-2xl ring-linen` con su `alt`, cuerpo `#notaBody` con `content.rendered`.
  - Botón final de regreso. (El antiguo enlace «Ver original en WordPress» se retiró por decisión del 21-dic-2026: la lectura es solo dentro del landing.)
- `src/scripts/noticia.js`:
  - Lee `slug` de `URLSearchParams`; si falta o no calza `^[a-z0-9-]+$` → estado «falta indicar la nota».
  - Pide `postUrl(slug)` con `cache: "no-cache"` (una nota recién publicada se ve al instante). Array vacío → 404 amable. Error de red/timeout → estado error con reintento.
  - Actualiza `document.title` a `<título> — RRUM`, mueve el foco al H1 (`tabindex="-1"`) y anuncia con `aria-live` (la shell no tendrá meta por-nota: al compartir el link directo el preview será genérico; limitación aceptada en §11).
  - Título/extracto siempre con `textContent` (nunca `innerHTML`).
  - Cuerpo: saneado con **DOMPurify** (dependencia nueva en `package.json`): permitir tags/clases Gutenberg habituales, quitar `<script>`, `<object>`, `<embed>`, handlers `on*` y `javascript:`; enlaces externos con `rel="noopener"` y `target="_blank"` solo si son externos al sitio. El `<object>` de PDF de la nota-fixture 2 debe degradar al enlace de descarga que ya trae el bloque `wp-block-file`.
- `Layout.astro` acepta elegir script por página (`main.js` solo en el índice; `noticia.js`/`archivo.js` en las shells) para no cargar canvas/dial/noticias donde no aplican. Alternativa aceptable: un solo `main.js` con detección por página — preferir la prop explícita por claridad.

### 5.3 Estilos del cuerpo: clase `.nota-body` en `src/styles/global.css`

Hoy no existe tipografía de artículo. Crear bloque `.nota-body` con los tokens del tema (Inter cuerpo, Space Grotesk títulos, naranja `#ff5a1f` / `#c93a00` enlaces, `linen`/`cream` superficies):

- `p`: 17–18px, `line-height: 1.75`, color tinta suave.
- `h2–h4`: Space Grotesk, saltos superiores generosos.
- `ul/ol`: marcadores naranja (viñeta `◆` como en `.check-list`).
- `blockquote`: borde izquierdo naranja, fondo crema.
- `figure/img`: `max-width:100%`, radio 1rem, `ring` linen; aprovechar el `srcset` de WP tal cual. `figcaption`: pequeña, gris.
- `table`: envuelta en contenedor con `overflow-x:auto`.
- `iframe, embed, video, object`: ancho completo; iframes con ratio 16/9.
- `.wp-block-file__button` y botones de WP: pill naranja estilo `Header`.
- Enlaces **dentro** del contenido: naranja profundo, subrayado con offset, sin el `a { text-decoration: none }` global del landing (anular dentro de `.nota-body`).

### 5.4 Archivo interno: `src/pages/noticias.astro` → `/noticias/`

- `src/scripts/archivo.js`: pide páginas con `postsUrl()` respetando `X-WP-TotalPages`; primer paint con **12 tarjetas**, botón «Cargar más» que agrega la siguiente página (evita traer todo de golpe y tolera mejor límites de la API).
- Header de sección con el mismo lenguaje visual de «Desde la red» + contador de notas cargadas; grid `md:2 / lg:3` reutilizando skeletons de `Noticias.astro` y el mismo estado de error amable.
- En `src/components/Noticias.astro`: botón «Ver todas las noticias» cambia `href="https://rrum.mx"` `target="_blank"` → `/noticias/` mismo tab.
- Filtro por categoría (Noticias/Comunicados) queda como mejora opcional posterior; no es requisito de esta fase.

### 5.5 Compatibilidad de navegación

- `src/components/Header.astro`: los links del nav (`#resonancia`, `#desde-la-red`, …), el logo (`#top`) y el CTA (`#unete`) pasan a `/#<id>`. Desde las shells aterrizan en el landing; en el landing funcionan igual. El `scroll-padding-top` global ya contempla el header fijo.
- El link «Noticias» del Header se mantiene apuntando a la sección `#desde-la-red` del landing (no al archivo) para no cambiar la UX actual.

### 5.6 Verificación de la Fase 1

- `npm run build` sin errores; probar con `astro dev --background` y con `npm run preview`.
- Fixtures reales: nota de texto/listas (`nueva-mesa-directiva-2026-2028`), nota con imagen + PDF (`mesa-directiva-rrum-2025-2026`), una nota larga con encabezados/tablas si existe.
- Casos borde: sin `slug`, slug inexistente, slug con caracteres inválidos, API caída (bloquear red en devtools), WP devolviendo 429 (reintento/backoff).
- Archivo: paginación completa hasta agotar `X-WP-TotalPages`, botón «Cargar más» sin duplicados, contadores que suman.
- Móvil (360px) y desktop, navegación por teclado, `prefers-reduced-motion`, y lectura **sin JS** degrada al mensaje de error (aceptado en esta fase).

---

## 6. Fase 2 — ELIMINADA: sin Cloudflare Pages (decisión del 21-dic-2026)

El descubrimiento del 21-dic-2026 (la landing de `beta` ya vive en el mismo hosting que WordPress; nunca hubo un Worker) elimina la motivación de esta fase. **No se conecta el repo a Cloudflare Pages**: el deploy se queda en `npm run build` + subida FTP del `dist/` al docroot correspondiente, como hasta ahora y como el equipo ya conoce.

Lo que se pierde frente a Pages (asumido conscientemente): deploy automático por push, previews por rama y rollback en un clic. El rollback sigue siendo viable porque el `dist/` va commiteado: se resube el `dist/` del commit anterior.

En consecuencia **no** se crean `public/_headers`, `public/_redirects`, `public/_routes.json`, `functions/blog/*` ni `.nvmrc` (Node 22 se garantiza en la máquina de build; `package.json` ya declara `engines`). La base de la API va **por defecto en el código** (`https://rrum.mx/blog` en `posts.js`, §4): no hace falta ningún `.env` ni variable de entorno para compilar, ni en dev ni en producción.

**Salida de la fase:** ninguna acción. Manda el criterio rector (§1): cero piezas permanentes nuevas.

---

## 7. Fase 3 — Mover WordPress a `rrum.mx/blog/` (mismo hosting, sin proxy)

Pieza crítica de la ruta revisada. WordPress se mueve **físicamente** a la subcarpeta `blog/` del docroot del apex, dentro de la misma cuenta de hosting. Sin Function, sin `_routes.json`, sin hostname de origen: WP responde directo en su URL pública real y la raíz del docroot queda libre para la landing (§8).

### 7.1 Preparación (la Fase 0 de §2.2; sin esto no se toca nada)

1. Backup completo (BD + archivos) guardado fuera del hosting y copia de restauración probada.
2. Inventario de la raíz del apex: qué **no** es WordPress (no se mueve ni se borra sin decisión explícita) y dónde vive exactamente el docroot de `beta`.
3. Confirmar cómo se mueve una carpeta en este hosting (panel o FTP) y con qué owner/permisos queda — en hosting compartido, un owner distinto en la carpeta movida es la causa típica de errores 500 en `wp-admin`.
4. Lista de plugins activos y versión de PHP.

### 7.2 Mudanza

1. Crear `blog/` en el docroot del apex y mover dentro **toda** la instalación de WP (`wp-admin/`, `wp-includes/`, `wp-content/` con sus `uploads`, `wp-config.php`, el `.htaccess` de permalinks, etc.), conservando permisos.
2. Fijar `WP_HOME` y `WP_SITEURL` a `https://rrum.mx/blog` vía constantes en `wp-config.php` (`define('WP_HOME', ...)` / `define('WP_SITEURL', ...)`) para que sobrevivan a cualquier migración futura y no dependan de la tabla de opciones.
3. Reemplazar en contenidos las URLs absolutas viejas de medios: `https://rrum.mx/wp-content/` → `https://rrum.mx/blog/wp-content/` (Better Search Replace o WP-CLI, **con backup previo** y solo tablas necesarias: `wp_posts`, `wp_postmeta`, `wp_options`).
4. Permalinks: dejarlos como están a nivel backend; el `.htaccess` de WP viaja dentro de `blog/` y el `link` que devuelva la API será `https://rrum.mx/blog/noticias/<slug>/`, que el lector del landing no usa como lectura principal (solo fallback). Las URLs públicas viejas `rrum.mx/noticias/<slug>/` se redirigen en la raíz (§8), no en WP.

### 7.3 Verificación en la ventana (antes de subir la landing)

Con WP ya en `/blog/` y antes de publicar la landing en la raíz (§8, misma ventana):

1. `https://rrum.mx/blog/` responde el sitio WP (temporalmente, aún sin landing en el apex).
2. Login/logout en `/blog/wp-admin`; editor completo (guardar, medios, imagen destacada, subida de archivos).
3. REST pública y autenticada (`GET/POST` con cookie); comentarios/pingbacks si están activos.
4. Sin restos de `https://rrum.mx/wp-content/` en contenidos ni en el HTML público; las imágenes de posts cargan desde `/blog/wp-content/uploads/…`.

> Nota de orden: los builds anteriores a la mudanza apuntaban a la API en la raíz y quedan rotos en cuanto WP se muda (estados de error amable). Por eso §8 redespliega `beta` y el apex con el nuevo `dist/` en la misma ventana de la mudanza.

---

## 8. Fase 4 — Cutover al apex en el mismo hosting (ventana única, ~minutos)

Orden estricto, con el backup verificado y el snapshot DNS ya hechos (Fase 0, §2.2). Preparación previa a la ventana: el `dist/` de producción **ya compilado** con un simple `npm run build` (la base `/blog` va por defecto en `posts.js`; sin `.env` ni variables de entorno).

1. Ejecutar la mudanza de WP a `blog/` (§7.2) y verificar §7.3 (panel, API, medios).
2. Subir el `dist/` precompilado a la **raíz del docroot del apex**, sin borrar nada de lo inventariado en §7.1 como ajeno a WP y que no sea la landing.
3. Dejar en la raíz el `.htaccess` de la landing (actualizar `public/.htaccess`): `DirectoryIndex index.html`, caché de assets y redirects legacy 301:
   ```
   /noticias/:slug   → /noticia/?slug=:slug
   /wp-admin/*       → /blog/wp-admin/:splat
   /wp-login.php     → /blog/wp-login.php
   /wp-json/*        → /blog/wp-json/:splat
   ```
   (La primera regla preserva enlaces viejos de notas —Google, redes, correos— hacia el nuevo lector. Las demás llevan los accesos legacy de WP a su nueva ruta. El `.htaccess` con las reglas de permalinks de WP queda dentro de `blog/`, no en la raíz.)
4. Redirect **www → apex** (regla en la zona de Cloudflare ya existente; el DNS no se muda).
5. Redesplegar el **mismo `dist/`** en el docroot de `beta` (su build viejo apunta a la API en la raíz, que ya no existe) y verificar que `beta` sirve idéntico al apex, solo que llamando a la API en `/blog`.
6. Verificar en vivo: home, `/noticias/`, una nota de cada fixture (§2.3), login en `/blog/wp-admin`, API pública, imágenes de posts, redirects legacy y que el correo (MX/TXT intactos) sigue operando.
7. Periodo de gracia de `beta.rrum.mx` como espejo de la landing; después, redirect 301 de beta al apex (o eliminar su registro/docroot si resultara ser una carpeta dentro de la raíz, según lo inventariado en la Fase 0).

**Rollback si algo falla:** restaurar el backup de WP en la raíz del docroot (devolver la instalación desde `blog/` o desde la copia, restaurar `WP_HOME`/`WP_SITEURL` y la BD respaldada), retirar los archivos de la landing de la raíz y restaurar el `.htaccess` original respaldado en la Fase 0. El build anterior de `beta` (que apunta a la API en la raíz) vuelve a funcionar sin tocar DNS.

---

## 9. Fase 5 — Documentación para sucesores (obligatoria)

El proyecto lo administrará otra persona. Cierre del plan con README operativo (actualizar `README.md` raíz):

- **Mapa de dominios y hosting** (§3) y **quién toca qué**: editores → panel WP en `rrum.mx/blog/wp-admin` (publicar en categorías 2/7); desarrolladores → GitHub `main`, build local (`npm run build`) y subida FTP del `dist/` al docroot correspondiente.
- **Mapa del hosting en 5 líneas**: raíz del apex = landing (`dist/` + `.htaccess` de redirects); `blog/` = WordPress completo; `beta` = espejo de la landing hasta el fin de la gracia. Qué no se borra nunca de la raíz sin leer la Fase 0 (§2.2).
- **Runbook de publicación:** crear nota → categoría → imagen destacada → publicar → verificar en `rrum.mx/noticias/`. Nada de rebuilds.
- **Deploy de la landing:** `npm run build` (sin `.env`: la base `/blog` va por defecto en el código) → subir `dist/` por FTP → verificar home y una nota.
- **Troubleshooting rápido:** nota no aparece (¿categoría 2/7? ¿está publicada? ¿slug correcto?), API caída (probar `https://rrum.mx/blog/wp-json/wp/v2/posts`), errores 500 tras tocar archivos (permisos/owner de la carpeta, §7.1), rollback (§8).
- **Backups:** WP completo (BD + uploads) con periodicidad definida y dónde se guardan; el repo ya es el respaldo de la landing (el `dist/` de cualquier commit permite regresarla).
- **Inventario de accesos** (nombres, nunca secretos): GitHub, Cloudflare (solo la zona DNS), hosting (panel/FTP), WP-Admin.

---

## 10. Inventario de archivos a crear/modificar

| Acción | Archivo | Fase |
|--------|---------|------|
| Nuevo | `src/scripts/posts.js` (módulo API compartido) | 1 |
| Nuevo | `src/scripts/noticia.js` (lector por slug) | 1 |
| Nuevo | `src/scripts/archivo.js` (listado paginado) | 1 |
| Nuevo | `src/pages/noticia.astro` (shell lectura) | 1 |
| Nuevo | `src/pages/noticias.astro` (shell archivo) | 1 |
| Editar | `src/scripts/main.js` (usa `posts.js`; links internos) | 1 |
| Editar | `src/components/Noticias.astro` («Ver todas» → `/noticias/`) | 1 |
| Editar | `src/components/Header.astro` (links `/#<id>`) | 1 |
| Editar | `src/layouts/Layout.astro` (script por página; OG si se hace) | 1 |
| Editar | `src/styles/global.css` (`.nota-body`, ajustes) | 1 |
| Editar | `package.json` + lock (`dompurify`) | 1 |
| Editar | `.env.example` (solo `PUBLIC_WP_BASE`; `WP_ORIGIN` eliminada con la Function) | 1 ✅ |
| Editar | `public/.htaccess` (raíz landing: `DirectoryIndex` + caché + redirects legacy 301; sin bloque WP) | 4 |
| Mover (hosting) | Instalación de WP → subcarpeta `blog/` del docroot apex + `WP_HOME`/`WP_SITEURL` en `wp-config.php` | 3 |
| Editar (BD de WP) | URLs de medios: `rrum.mx/wp-content/` → `rrum.mx/blog/wp-content/` (`wp_posts`, `wp_postmeta`, `wp_options`) | 3 |
| Editar | `README.md` (operación para sucesores, sin Function) | 5 |
| — | Sin Pages: **no** se crean `_headers`, `_redirects`, `_routes.json`, `functions/blog/*` ni `.nvmrc` | — |

---

## 11. Riesgos, incógnitas y limitaciones aceptadas

- **Mudanza física de WP (§7):** permisos/owner incorrectos en la carpeta movida (errores 500 típicos en hosting compartido) y rutas absolutas hardcodeadas en plugins/tema. Mitigación: inventario de la Fase 0 (§2.2), backup probado y verificación §7.3 en la misma ventana; rollback en §8.
- **Inventario incompleto de la raíz:** si en el docroot raíz del apex vive algo que no es WP (o el docroot de `beta` es una carpeta dentro de él), una subida descuidada lo pisa o lo deja expuesto como `rrum.mx/<carpeta>/`. La Fase 0 es obligatoria antes del cutover.
- **Rate-limit de la API (429 observado):** paginación espaciada y tolerancia a errores en el cliente, sin reintento automático (decisión de Fase 1); el lector y el archivo ofrecen reintento manual. Confirmado en Fase 1: 37 notas en categorías 2/7 y `X-WP-TotalPages` correcto.
- **Sin JS no hay lectura** de notas (shell en cliente) y el preview al compartir un link directo es genérico (sin OG por nota; los OG/Twitter/canonical del `Layout` son genéricos por página). Aceptado: es el precio de no hacer rebuild al publicar.
- **CORS:** en producción la API es same-origin (`/blog`), sin CORS de por medio. En `beta` la llamada es cross-origin a `rrum.mx/blog` — ya probada en la Fase 1 contra la raíz (la API responde con cabeceras CORS y expone `X-WP-Total*`) — y se re-verifica en §8.5.
- **Contenido desactualizado pre-lanzamiento:** radios (27 logos frente al copy de 41, §2.4.1). La mesa directiva del landing ya se actualizó a 2026–2028 en la Fase 1.
- **Lo descartado queda documentado** para no reabrir debates: Cloudflare Pages + Function proxy + hostname `wp-origin` (§§6–7 originales, descartados el 21-dic-2026 al descubrir que todo vive en el mismo hosting), `blog.rrum.mx` como subdominio (se eligió la subcarpeta `/blog/` same-origin), build-time de artículos (§1 #1), lector hash dentro del índice, Workers standalone/SSR.

---

## 12. Criterios de aceptación final

- [ ] `rrum.mx` y `www` sirven la landing desde la raíz del mismo hosting; `beta.rrum.mx` ya no es necesario (redirect tras la gracia).
- [ ] Una nota nueva publicada en WP se lee en `rrum.mx/noticia/?slug=…` con el diseño del landing, sin redeploy, y aparece sola en `/noticias/`.
- [ ] Las URLs viejas `rrum.mx/noticias/<slug>/` redirigen 301 al nuevo lector.
- [ ] `rrum.mx/blog/wp-admin` permite login, editor, medios y publicación sin redirects rotos, con WordPress respondiendo directo (sin proxy de por medio).
- [ ] `dist/` reproducible con `npm run build` desde un clon limpio (Node 22), sin ningún `.env` (la base de la API `/blog` va por defecto en `posts.js`).
- [ ] README operativo entregado (§9) y accesos inventariados.
- [ ] Respaldos: WP completo guardado y restaurable; el `dist/` de commits anteriores en el repo disponible para rollback de la landing.

---

## Apéndice — Mapa de URLs final

| URL pública | Qué sirve |
|-------------|-----------|
| `https://rrum.mx/` | Landing (raíz del docroot, mismo hosting) |
| `https://rrum.mx/noticias/` | Archivo de notas (shell cliente) |
| `https://rrum.mx/noticia/?slug=<slug>` | Lectura de una nota (shell cliente + API) |
| `https://rrum.mx/noticias/<slug>/` | 301 → `/noticia/?slug=<slug>` (legacy, `.htaccess` raíz) |
| `https://rrum.mx/blog/wp-admin/` | Panel de WordPress (carpeta `blog/` del docroot) |
| `https://rrum.mx/blog/wp-json/wp/v2/posts` | API pública (directa, sin proxy) |
| `https://rrum.mx/blog/wp-content/uploads/…` | Medios de WP |
| `https://beta.rrum.mx/` | Espejo de la landing en el mismo hosting; tras la gracia, 301 al apex |
