# Facturas con IA (portfolio)

Subís facturas (PDF o foto), la IA extrae los datos, los revisás en una tabla con alertas y descargás una planilla CSV para Excel. Segunda pieza del portfolio freelance (la primera es bot-turnos).

- Explicá en español y simple. Código y mensajes de commit en inglés.
- Sin librerías innecesarias: la IA va con `fetch`. Pedí aprobación antes de instalar paquetes.
- La IA es un adaptador (`src/lib/extractor.ts`): el resto no sabe si es Gemini, Claude u otra. `AI_FAKE=1` usa la de mentira (`fake-extractor.ts`).
- Todo gratis: Vercel + Gemini nivel gratis. En el nivel gratis Google puede usar los datos: solo facturas de ejemplo. No se guardan archivos ni resultados.
- La lógica de las rutas vive en `src/lib/` con imports relativos `.ts` (se prueba con `node --test`); `src/app/api/*/route.ts` solo la conecta.
- Seguridad: lo extraído viene de un documento de cualquiera. En el CSV, texto que empieza con = + - @ va con ' adelante (`safeText`). El tipo de archivo se mira por los primeros bytes; máximo 4 MB.
- Producción y secretos: no leas los `.env*` (salvo `.env.example`); los comandos `prod:*` los corre el dueño.
- Pruebas: `npm test` (node:test) y `npm run test:e2e` (Playwright 1.65.1, misma versión que la penca para reusar el Chromium; IA de mentira, celular Pixel 7 + escritorio; `playwright.config.ts` vacía `DATABASE_URL`/`QUOTA_SALT` para que el cupo de `.env.local` no corte los tests). En los tests, `getByLabel` con `{ exact: true }` ("Total" también encuentra "Subtotal").
- Con cacheComponents: nada de `new Date()`/`today()` en el primer render (solo después de subir algo).

## Etapas
1. ✅ Núcleo sin IA: schema (`invoice.ts`), chequeos (`checks.ts`: sumas, líneas, fecha, RUT/CUIT), CSV (`csv.ts`), control de archivo, `/api/extract` con IA de mentira.
2. ✅ Interfaz (`src/app/_tool/`): zona de arrastre, cola de a 2 (máx. 10, manejada en eventos con refs, sin efectos), tarjeta editable por factura (las alertas se recalculan al editar), montos escritos como en Uruguay (`numbers.ts`), descarga de planilla y detalle en CSV desde el navegador.
3. ✅ Gemini real (`gemini.ts`: archivo en base64 + `responseSchema`, modelos de respaldo, todo en 50 s; el prompt trata el documento como dato y no sigue instrucciones escritas en la factura). Cupo diario (`usage.ts`: 20 por IP con hash+sal y 300 globales, en una transacción; la tabla se crea sola, sin migraciones; borra días de más de 7; si la IA no contesta —503/sin tiempo— se le devuelve el lugar a la IP con `refund`, pero no al global). `services.ts` arma todo según el entorno. Facturas de ejemplo inventadas en `public/samples/` (`npm run samples`) y botones "Probá con". `npm run extract:local` prueba Gemini real con las muestras (gasta cuota).
   Variables (`.env.local` en local, Vercel en producción): `AI_FAKE=1` (IA de mentira, sin cupo), `GEMINI_API_KEY`, `DATABASE_URL` (`file:local.db` en local; Turso en producción) + `DATABASE_AUTH_TOKEN`, `QUOTA_SALT` (texto al azar: `openssl rand -hex 32`).
4. Landing (`src/app/_landing/`, la herramienta queda arriba) + README en inglés + LICENSE (todos los derechos reservados, como bot-turnos) ✅ → publicada en https://facturas-ia-sage.vercel.app (repo público cacu88/facturas-ia; push a main = deploy). Verificado 2026-12-11: extracción real OK (3,8 s) y la IP no se puede falsear (X-Forwarded-For inventado → igual 429 en el pedido 21).
   Gemini: primero `gemini-3.5-flash-lite` con `thinkingLevel: "minimal"` (3–9 s); 3.8-flash de respaldo con "low" (con el pensamiento por defecto tardaba más de 35 s; "minimal" le da 400).
   Verificar en el deploy (pendiente de la revisión de la etapa 3): `curl -H 'X-Forwarded-For: 1.1.1.1'` repetido 21 veces → el 21 debe dar 429 (si no, la IP se puede falsear); comparar el tope global (300, hasta 2 llamadas a Gemini cada una) con el límite gratis real por día.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
