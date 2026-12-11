# Facturas con IA (portfolio)

Subís facturas (PDF o foto), la IA extrae los datos, los revisás en una tabla con alertas y descargás una planilla CSV para Excel. Segunda pieza del portfolio freelance (la primera es bot-turnos).

- Explicá en español y simple. Código y mensajes de commit en inglés.
- Sin librerías innecesarias: la IA va con `fetch`. Pedí aprobación antes de instalar paquetes.
- La IA es un adaptador (`src/lib/extractor.ts`): el resto no sabe si es Gemini, Claude u otra. `AI_FAKE=1` usa la de mentira (`fake-extractor.ts`).
- Todo gratis: Vercel + Gemini nivel gratis. En el nivel gratis Google puede usar los datos: solo facturas de ejemplo. No se guardan archivos ni resultados.
- La lógica de las rutas vive en `src/lib/` con imports relativos `.ts` (se prueba con `node --test`); `src/app/api/*/route.ts` solo la conecta.
- Seguridad: lo extraído viene de un documento de cualquiera. En el CSV, texto que empieza con = + - @ va con ' adelante (`safeText`). El tipo de archivo se mira por los primeros bytes; máximo 4 MB.
- Producción y secretos: no leas los `.env*` (salvo `.env.example`); los comandos `prod:*` los corre el dueño.
- Pruebas: `npm test` (node:test) y `npm run test:e2e` (Playwright 1.65.1, misma versión que la penca para reusar el Chromium; IA de mentira, celular Pixel 7 + escritorio). En los tests, `getByLabel` con `{ exact: true }` ("Total" también encuentra "Subtotal").
- Con cacheComponents: nada de `new Date()`/`today()` en el primer render (solo después de subir algo).

## Etapas
1. ✅ Núcleo sin IA: schema (`invoice.ts`), chequeos (`checks.ts`: sumas, líneas, fecha, RUT/CUIT), CSV (`csv.ts`), control de archivo, `/api/extract` con IA de mentira.
2. ✅ Interfaz (`src/app/_tool/`): zona de arrastre, cola de a 2 (máx. 10, manejada en eventos con refs, sin efectos), tarjeta editable por factura (las alertas se recalculan al editar), montos escritos como en Uruguay (`numbers.ts`), descarga de planilla y detalle en CSV desde el navegador.
3. Gemini real + facturas de ejemplo + cupo diario (Turso).
4. Landing + README en inglés + LICENSE → GitHub + Vercel.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
