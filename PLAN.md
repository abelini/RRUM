# RRUM — Plan maestro de implementación

> **Estado:** decisiones cerradas, pendiente de implementación.
> **Fecha:** 18 de diciembre de 2026.
> **Repo:** `abelini/RRUM` (este proyecto Astro es la raíz del repo).
> **Propósito de este documento:** dejar todo el contexto y las decisiones tomadas en un solo lugar, para poder retomar el proyecto desde cualquier otra computadora clonando el repo. Léelo completo antes de tocar código.

---

## 1. Resumen ejecutivo y decisiones cerradas

La Red de Radios Universitarias de México (RRUM) tiene una landing pública en Astro. Hoy WordPress ocupa el dominio principal (`rrum.mx`) y la landing vive en `beta.rrum.mx`. El objetivo final:

- **`rrum.mx` (apex) = landing en Cloudflare Pages.**
- **WordPress queda como backend editorial puro** (solo panel + API), expuesto en `rrum.mx/blog/` **sin mover su directorio dentro del hosting**.
- Las notas se leen **dentro del landing con su propio diseño**, jaladas de la API de WordPress en vivo. Publicar una nota nueva en WP la hace visible al instante, **sin rebuild ni redeploy**.

### Decisiones tomadas (no reabrir sin motivo explícito)

| # | Decisión | Elegido | Descartado | Motivo |
|---|----------|---------|------------|--------|
| 1 | Lectura de notas | Shell semi-estática en cliente: `/noticia/?slug=<slug>` que pide la nota a la API al abrirse | Páginas de artículo generadas en build (`getStaticPaths`) | Sin rebuild al publicar; funciona para notas actuales y futuras |
| 2 | Alcance de notas | **Todas** las actuales y futuras (categorías 2 «Noticias» y 7 «Comunicados») | Solo las 6 visibles en el grid | El shell lee por slug: cualquier nota sirve con su URL |
| 3 | Archivo de notas | Página interna `/noticias/` en cliente, paginada vía API, desde esta fase | Seguir enlazando a `rrum.mx` externo | Coherencia visual total dentro del landing |
| 4 | Plataforma del landing | **Cloudflare Pages** conectado al repo de GitHub | FTP (situación actual) / Workers standalone | Deploy automático por push, previews por rama, dominio propio, rollback. Workers standalone no aporta nada hoy; las Functions de Pages ya corren en el runtime de Workers |
| 5 | URL de WordPress | **`rrum.mx/blog/`** vía Pages Function (proxy que quita el prefijo `/blog`) | `blog.rrum.mx` (mudar WP a otro directorio/subdominio en el hosting) | **No se quiere mover la instalación de WP de su directorio actual.** `/blog/` no es requisito de marca: es la manera de separar sin reestructurar el hosting |
| 6 | Fuente de verdad del contenido | WordPress (panel `rrum.mx/blog/wp-admin`) | Migrar notas a archivos del repo | El equipo ya sabe usar el panel; la API hace el puente |

> **Criterio rector (pedido explícito):** simplicidad para quien administre el proyecto en el futuro. Nada de piezas mágicas permanentes más allá de lo documentado aquí: el único componente "extra" es el archivo de la Function de `/blog/` (§7), que debe quedar pequeño, comentado y probado.

---

## 2. Estado actual verificado (al 18-dic-2026)

### 2.1 El landing

- **Stack:** Astro 7 + Tailwind CSS 4 (CSS-first, tokens en `src/styles/global.css`). Sin servidor en producción: build estático a `dist/` (hoy se sube por FTP; se migrará a Pages, §6).
- **Página única** `src/pages/index.astro` con componentes en `src/components/`: `Header`, `Dial` (receptor FM ligado al scroll, vertical en desktop / pastilla en móvil), `Hero` (canvas de ondas reactivo al cursor), `Ticker`, `Concepto`, `Pilares` (contadores: 41 radios, +40 instituciones), `Modelo`, `Accion`, `Noticias` («Desde la red»), `Compromiso`, `Radios` (carrusel de logos), `Mesa`, `Alianzas`, `Join`, `Footer`.
- **Interacciones** centralizadas en `src/scripts/main.js` (IIFE): canvas de ondas, dial con scroll-spy y bloqueo de ancla, reveal + contadores, nav móvil, y noticias/ticker vía WP REST API con fallback elegante.
- **Datos estáticos:** `src/data/radios.js` y `src/data/mesa.js` (en WP serán CPT/galería a futuro, según comentarios del código).
- **Noticias hoy:** `main.js` hace `GET https://rrum.mx/wp-json/wp/v2/posts?per_page=6&categories=2,7&_embed` y pinta tarjetas cuyo enlace (`post.link`, `target="_blank"`) abre la nota **con el tema de WordPress** — este es exactamente el problema que resuelve la Fase 1.
- **Git:** repo en GitHub (`git@github.com:abelini/RRUM.git`), rama `main`, la raíz del repo **es** la carpeta del proyecto Astro. Últimos commits: ajustes móviles de Hero/Dial/Header (nov 2026). El `dist/` actual está commiteado (residuo del flujo por FTP; en Pages lo regenera el build).

### 2.2 WordPress y dominios hoy

- `rrum.mx` → WordPress (el DNS **ya vive en Cloudflare**: resuelve a IPs del rango Cloudflare; la zona no se muda, solo se reconfigura).
- `beta.rrum.mx` → landing (dist por FTP en el hosting).
- `www` y registros MX/TXT: inventariar en la Fase 0 antes de tocar DNS.

### 2.3 La API de WordPress (verificado en vivo)

`GET /wp-json/wp/v2/posts?categories=2,7&_embed` responde con todo lo necesario:

- `title.rendered`, `excerpt.rendered`, `content.rendered` (HTML de Gutenberg: `<p class="wp-block-paragraph">`, listas, `figure.wp-block-image` con `srcset`, e incluso `div.wp-block-file` con un `<object>` de PDF + enlace de descarga).
- `slug`, `date`, `link`, `categories` (IDs 2 y 7).
- Vía `_embed`: imagen destacada (`wp:featuredmedia`) y términos (`wp:term`, de donde sale el nombre de la categoría).

Casos reales comprobados, útiles como fixtures de prueba:

1. **`nueva-mesa-directiva-2026-2028`** (12-oct-2026): nota de solo texto con lista — ideal para probar tipografía de listas.
2. **`mesa-directiva-rrum-2025-2026`** (29-oct-2025): imagen destacada + PDF embebido con `<object>` — ideal para probar el degradado a enlace de descarga.

> ⚠️ Durante la revisión, peticiones repetidas desde el entorno del agente recibieron `429` de `rrum.mx`. El conteo total de notas y la tolerancia de la API se confirman localmente en la Fase 1: fetch espaciado, paginación correcta y reintento/backoff suave.

### 2.4 Inconsistencias conocidas a resolver antes del lanzamiento final

1. **41 vs. 27 radios:** el copy dice «41 radios afiliadas» (Hero, Pilares, meta description), pero `src/data/radios.js` trae **27 logos** y el carrusel usa `href="#"` sin destino (`src/components/Radios.astro`). Decidir: completar logos/enlaces reales o ajustar el copy. No bloquea las Fases 1–3, pero sí el lanzamiento en el apex.
2. **Mesa directiva desactualizada:** `src/data/mesa.js` refleja 2025–2026, pero WP ya publicó la Mesa 2026–2028 (nota del 12-oct-2026 citada arriba) con otros nombres/cargos. Verificar y actualizar al momento de la Fase 4.
3. **SEO/social básico:** `src/layouts/Layout.astro` no tiene Open Graph/Twitter/canonical. Mejora deseable en Fase 1 (barata), sin prometer meta por-nota (la shell es JS; §5.2).

---

## 3. Arquitectura final objetivo

```
                        ┌────────────────────────────────────────────┐
                        │  Cloudflare Pages (proyecto conectado a    │
  rrum.mx ─────────────►│  GitHub abelini/RRUM, rama main)           │
  www.rrum.mx ─301─►    │                                            │
  beta.rrum.mx ─► (solo  │  Landing Astro estático:                   │
   durante transición)  │  /  /noticia/  /noticias/  /img/...        │
                        │                                            │
                        │  Function /blog/* ──strip prefix──┐       │
                        └───────────────────────────────────┼───────┘
                                                            ▼
                        WordPress en su MISMO directorio del hosting
                        (origen: ver §7.2 — hostname origen wp-origin)
                        · Panel:  rrum.mx/blog/wp-admin
                        · API:    rrum.mx/blog/wp-json/wp/v2/posts
                        · Medios: rrum.mx/blog/wp-content/uploads/...
```

Flujos resultantes:

- **Lectura:** visita `rrum.mx/noticia/?slug=x` → la shell pide al instante `GET /blog/wp-json/wp/v2/posts?slug=x&_embed` (mismo origen, sin CORS) → render con diseño del landing.
- **Archivo:** `rrum.mx/noticias/` pide páginas de posts vía API y pinta las mismas tarjetas del landing.
- **Publicar:** editor entra a `rrum.mx/blog/wp-admin`, publica (categoría 2 o 7) → visible en el landing en el siguiente fetch. **Cero redeploy.**
- **Desarrollar:** `git push` a `main` → Pages compila (`npm run build` → `dist/`) y publica. Rollback = deploy anterior en el dashboard de Pages.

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
- Cuenta de Cloudflare dueña de la zona `rrum.mx` (ya existe; ahí se crea el proyecto de Pages si aún no existe).
- Panel del hosting de WordPress y credenciales de WP-Admin (para Fases 0 y 3).
- Backup completo de WP antes de cualquier cambio de URLs (§8, Fase 0).

Variables de entorno (ver `.env.example` a crear en Fase 1):

| Variable | Uso | Valor inicial |
|----------|-----|---------------|
| `PUBLIC_WP_BASE` | Base de la API que consume el cliente (`posts.js`) | `https://rrum.mx` en dev/beta; `https://rrum.mx/blog` tras el cutover (§8 Fase 3) |
| `WP_ORIGIN` | Solo en la Pages Function: origen real de WP | Definir en Fase 0/3 (§7.2). No es secreta, pero va como env var de Pages |

---

## 5. Fase 1 — Lector de notas + archivo interno (en el landing)

Objetivo: que cualquier nota se lea **dentro del landing**, y que el archivo completo viva en `/noticias/`, todo jalado de la API en vivo.

### 5.1 Módulo compartido nuevo: `src/scripts/posts.js`

Extraer de `src/scripts/main.js` la lógica WP que hoy está embebida, para usarla en tres lados (grid del índice, archivo, lector) sin duplicar:

- `WP_BASE = (import.meta.env.PUBLIC_WP_BASE ?? "https://rrum.mx").replace(/\/$/, "")`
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
  - Botón final de regreso y, si la API respondió, enlace discreto «Ver original en WordPress» (`post.link`) como fallback.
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

## 6. Fase 2 — Landing en Cloudflare Pages (beta primero, sin tocar el apex)

1. Dashboard de Cloudflare → Workers & Pages → **Connect to Git** → repo `abelini/RRUM`.
2. Configuración del proyecto:
   - Root directory: *(vacío — la raíz del repo es el proyecto Astro)*.
   - Build command: `npm run build`.
   - Build output directory: `dist`.
   - Branch de producción: `main`.
   - Variable `NODE_VERSION=22` (el proyecto exige Node ≥ 22.23.4) y/o archivo `.nvmrc` en el repo.
3. Validar en la URL `*.pages.dev` (incl. que el fetch a la API funcione cross-origin desde `pages.dev`; si WP lo bloqueara, la validación formal se hace con el dominio `beta` del paso 4, que es el entorno real).
4. Agregar **`beta.rrum.mx`** como custom domain del proyecto Pages (la zona ya está en la misma cuenta de Cloudflare; Pages crea el registro DNS). Sustituye al FTP actual **solo cuando** la Fase 1 esté verificada en `pages.dev`.
5. Archivos para Pages (reemplazan lógica de Apache):
   - `public/_headers`: caché inmutable para `/_astro/*`, cabeceras de seguridad básicas (CSP mínima compatible con Google Fonts/Font Awesome ya en uso, `X-Content-Type-Options`, `Referrer-Policy`).
   - `public/_redirects`: vacío o mínimo en esta fase; las reglas permanentes llegan en la Fase 4.
   - `.htaccess` deja de tener efecto en Pages: mantenerlo durante la transición como respaldo del FTP viejo y retirarlo al cerrar la Fase 4.
6. Variable `PUBLIC_WP_BASE=https://rrum.mx` en Pages (preview y producción) mientras WP siga en el apex.

**Salida de la fase:** landing con lector+archivo viviendo en `beta.rrum.mx` vía Pages, servida desde Git. Rollback trivial: volver el DNS de `beta` al hosting anterior.

---

## 7. Fase 3 — Exponer WordPress en `rrum.mx/blog/` **sin mover su directorio**

Pieza crítica del plan. WordPress **permanece en la misma carpeta del hosting**; solo cambia (a) su URL pública configurada y (b) que Cloudflare lo alcanza por un hostname de origen dedicado.

### 7.1 La Pages Function (`functions/blog/[[path]].js` + `public/_routes.json`)

- `_routes.json`: `{ "version": 1, "include": ["/blog/*"], "exclude": [] }` — la Function se invoca **solo** bajo `/blog/*`; el resto del sitio sigue siendo estático (requests ilimitados del plan gratuito de Pages).
- La Function, por request:
  1. Quita el prefijo `/blog` de la ruta y construye la URL destino: `` `${WP_ORIGIN}${pathSinBlog}${search}` ``.
  2. Reenvía método, headers (incl. `Cookie`) y cuerpo (`POST` de login/publicación debe funcionar tal cual; manejar `duplex` si el runtime lo exige).
  3. Agrega `X-Forwarded-Host`/`X-Forwarded-Proto: https` para que WP sepa su URL pública real.
  4. Devuelve la respuesta del origen **re-escribiendo el header `Location`** si apunta al hostname de origen: reemplazar el origen por `https://<host>/blog` para no filtrar el origen ni romper redirects.
  5. **Nunca cachea** `/blog/wp-admin/*`, `/blog/wp-login.php` ni respuestas con `Set-Cookie`. El resto (incl. API pública) puede cachearse con TTL corto en Cloudflare si se desea.
- El archivo debe ser chico, comentado y **documentado en el README** (§9): es la única pieza de infraestructura permanente, pensada para que la entienda cualquier sucesor.

### 7.2 Hostname de origen (requisito técnico, no negociable)

La Function **no puede** pedir `https://rrum.mx/...` como origen: tras el cutover, `rrum.mx` apuntará a Pages y la petición se autorreferenciaría (loop). Se necesita un hostname público y estable que resuelva al mismo hosting:

- Crear `wp-origin.rrum.mx` como registro **DNS-only (gris)** tipo `A` → IP actual del hosting (la que hoy tiene el registro apex en Cloudflare; documentarla en la Fase 0).
- En el panel del hosting, ese hostname debe servirse **desde el mismo directorio de WordPress** (alias/parking/subdominio cuyo docroot sea la carpeta actual de WP). **Esto no mueve archivos**: es solo un alias de vhost a la misma carpeta. Verificar antes del cutover que `https://wp-origin.rrum.mx/wp-json/wp/v2/posts` responda idéntico a la API actual.
- Si el hosting no permite aliasar la carpeta raíz a otro hostname, alternativas por orden: (a) el DNS dinámico/hostname temporal que ya provea el hosting (ej. su hostname de servidor), (b) Cloudflare Tunnel si el origen lo permite, (c) como último recurso, reabrir la decisión de mover WP (documentado en §11). **No implementar la Fase 3 hasta tener el origen probado.**
- Seguridad del origen: al ser DNS-only queda alcanzable directo. Mitigaciones mínimas: WP actualizado, contraseña fuerte + 2FA si hay plugin, plugin de seguridad/limitación de intentos, y valorar restringir por país desde el hosting si aplica. El acceso “oficial” siempre será vía `/blog/`.

### 7.3 Configuración de WordPress (solo URLs, cero movimiento de archivos)

1. Fijar `WP_HOME` y `WP_SITEURL` a `https://rrum.mx/blog` — preferible vía constantes en `wp-config.php` (`define('WP_HOME', ...)` / `define('WP_SITEURL', ...)`) para que sobrevivan a cualquier migración futura y no dependan de la tabla de opciones.
2. Reemplazar en contenidos las URLs absolutas viejas de medios: `https://rrum.mx/wp-content/` → `https://rrum.mx/blog/wp-content/` (Better Search Replace o WP-CLI, **con backup previo** y solo tablas necesarias: `wp_posts`, `wp_postmeta`, `wp_options`). Los archivos físicos no se mueven.
3. Permalinks: dejarlos como están (`/noticias/%postname%/` a nivel backend). El `link` que devuelve la API seguirá siendo `https://rrum.mx/blog/noticias/<slug>/`, que el lector del landing no usa como lectura principal (solo fallback). Las URLs **públicas viejas** (`rrum.mx/noticias/<slug>/`) se redirigen en el borde (§8, Fase 4), no en WP.
4. Probar a fondo **antes** del cutover del apex, sobre el dominio beta/`pages.dev` apuntando la Function al origen: login/logout, editor (guardar, medios, featured image), REST `GET/POST` con cookie, subida de archivos, pingbacks/comentarios si están activos, y que ningún redirect filtre `wp-origin`.

> Nota de orden: la Function puede probarse en el proyecto de Pages (dominio `*.pages.dev` y luego `beta.rrum.mx/blog/`) **antes** de cambiar Site URL, aceptando que durante las pruebas los links absolutos generados por WP aún apunten al apex actual. El cambio de Site URL y el flip del apex se hacen en la **misma ventana** de la Fase 4.

---

## 8. Fases 3–4 — Cutover al apex (ventana única, ~minutos)

Orden estricto, con backup de WP completo y snapshot DNS ya hechos (Fase 0):

1. `WP_ORIGIN` = hostname de origen probado (§7.2) en las env vars de Pages.
2. Aplicar Site URL `/blog` en WP (§7.3) y el reemplazo de URLs de medios.
3. En Pages: `PUBLIC_WP_BASE=https://rrum.mx/blog` (producción). Push si el cambio va en código; si es solo env var, redesplegar desde el dashboard.
4. Agregar dominio personalizado **`rrum.mx`** al proyecto de Pages (Cloudflare ajusta el DNS de la zona automáticamente) y regla **www → apex** (Redirect Rule/Transform en la zona).
5. Publicar `public/_redirects` definitivo:
   ```
   /noticias/:slug   /noticia/?slug=:slug   301
   /wp-admin/*       /blog/wp-admin/:splat  301
   /wp-login.php     /blog/wp-login.php     301
   /wp-json/*        /blog/wp-json/:splat   301
   ```
   (La primera línea preserva enlaces viejos de notas —Google, redes, correos— hacia el nuevo lector. Las demás llevan a los accesos legacy de WP a su nueva ruta.)
6. Verificar en vivo: home, `/noticias/`, una nota de cada fixture, login en `/blog/wp-admin`, API pública, imágenes de posts, y que el correo (registros MX/TXT intactos) sigue operando.
7. Retirar el FTP viejo: `beta.rrum.mx` redirige 301 al apex (o se elimina su registro tras un periodo de gracia con redirect). Retirar `.htaccess` del proyecto cuando no haya vuelta atrás.
8. **Rollback si algo falla:** revertir el registro apex en la zona a la IP de origen documentada, restaurar Site URL desde el backup de WP, y el landing sigue disponible en `beta`/FTP anterior.

---

## 9. Fase 5 — Documentación para sucesores (obligatoria)

El proyecto lo administrará otra persona. Cierre del plan con README operativo (actualizar `README.md` raíz):

- **Mapa de dominios** (§3) y **quién toca qué**: editores → panel WP en `/blog/wp-admin` (publicar en categorías 2/7); desarrolladores → GitHub `main` (Pages despliega solo).
- **La Function de `/blog/` explicada en 10 líneas**: qué hace, dónde vive, qué env var (`WP_ORIGIN`) usa, y el aviso de nunca cachear admin.
- **Runbook de publicación:** crear nota → categoría → imagen destacada → publicar → verificar en `rrum.mx/noticias/`. Nada de rebuilds.
- **Troubleshooting rápido:** nota no aparece (¿categoría 2/7? ¿está publicada? ¿slug correcto en la URL?), API caída (probar `https://rrum.mx/blog/wp-json/wp/v2/posts`), Function con errores (logs de Pages → Functions), rollback (deploy anterior en Pages / DNS según §8.8).
- **Backups:** WP completo (BD + uploads) con periodicidad definida y dónde se guardan; el repo ya es el respaldo del landing.
- **Inventario de accesos** (nombres, nunca secretos): GitHub, Cloudflare (zona + Pages), hosting, WP-Admin.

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
| Nuevo | `.env.example` (`PUBLIC_WP_BASE`, `WP_ORIGIN` documentadas) | 1 |
| Nuevo | `.nvmrc` (Node 22) | 2 |
| Nuevo | `public/_headers`, `public/_redirects` | 2 (definitivo en 4) |
| Nuevo | `functions/blog/[[path]].js` + `public/_routes.json` | 3 |
| Editar | `README.md` (operación para sucesores) | 5 |
| Retirar | `public/.htaccess` (cuando Pages sea el único canal) | 4 |

---

## 11. Riesgos, incógnitas y limitaciones aceptadas

- **Origen del proxy (§7.2)** es el riesgo #1: sin hostname de origen que sirva la carpeta actual de WP, la Fase 3 no arranca. Confirmar en Fase 0 con el panel del hosting.
- **Plugins de caché/seguridad en WP** (WP Rocket, Wordfence, etc.): pueden interferir con el proxy (cookies, 403 a IPs de Cloudflare, caché de `wp-admin`). Inventario en Fase 0; la Function nunca cachea admin, y cualquier regla del plugin debe probarse en §7.3.4.
- **Rate-limit de la API (429 observado):** paginación espaciada y tolerancia a errores en el cliente; si el hosting limita agresivo, valorar caché corta de respuestas `GET` públicas en el borde **solo para la API de posts** (nunca admin).
- **Sin JS no hay lectura** de notas (shell en cliente) y el preview al compartir un link directo será genérico (sin OG por nota). Aceptado conscientemente: es el precio de no hacer rebuild al publicar. Si algún día se quiere SEO/meta por nota, la ruta es render en el edge (SSR) — fuera de alcance aquí.
- **CORS en `*.pages.dev`:** el preview cross-origin contra `https://rrum.mx` puede requerir cabeceras CORS en WP; el entorno real (`beta.rrum.mx` y apex final same-origin `/blog`) no depende de ello.
- **Contenido desactualizado pre-lanzamiento:** radios (27 vs. 41) y mesa directiva (§2.4). Resolver antes de la Fase 4.
- **Lo descartado queda documentado** para no reabrir debates: build-time de artículos (§1 #1), lector hash dentro del índice, `blog.rrum.mx` mudando WP (§1 #5), Workers standalone/SSR (§6).

---

## 12. Criterios de aceptación final

- [ ] `rrum.mx` y `www` sirven el landing desde Pages; `beta.rrum.mx` ya no es necesario.
- [ ] Una nota nueva publicada en WP se lee en `rrum.mx/noticia/?slug=…` con el diseño del landing, sin redeploy, y aparece sola en `/noticias/`.
- [ ] Las URLs viejas `rrum.mx/noticias/<slug>/` redirigen 301 al nuevo lector.
- [ ] `rrum.mx/blog/wp-admin` permite login, editor, medios y publicación sin redirects rotos; la Function no cachea admin.
- [ ] `dist/` reproducible con `npm run build` desde un clon limpio (Node 22).
- [ ] README operativo entregado (§9) y accesos inventariados.
- [ ] Respaldos: WP completo guardado y restaurable; deploy anterior de Pages disponible para rollback.

---

## Apéndice — Mapa de URLs final

| URL pública | Qué sirve |
|-------------|-----------|
| `https://rrum.mx/` | Landing (Pages) |
| `https://rrum.mx/noticias/` | Archivo de notas (shell cliente, Pages) |
| `https://rrum.mx/noticia/?slug=<slug>` | Lectura de una nota (shell cliente, Pages + API) |
| `https://rrum.mx/noticias/<slug>/` | 301 → `/noticia/?slug=<slug>` (legacy) |
| `https://rrum.mx/blog/wp-admin/` | Panel de WordPress (Function → origen) |
| `https://rrum.mx/blog/wp-json/wp/v2/posts` | API pública (Function → origen) |
| `https://rrum.mx/blog/wp-content/uploads/…` | Medios de WP (Function → origen) |
| `https://wp-origin.rrum.mx/…` | Origen técnico de la Function (alias a la misma carpeta de WP; no enlazar públicamente) |
