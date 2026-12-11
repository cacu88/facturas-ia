# Facturas con IA (portfolio)

Subís facturas (PDF o foto), la IA extrae los datos, los revisás en una tabla con alertas y descargás una planilla CSV para Excel. Segunda pieza del portfolio freelance (la primera es bot-turnos).

- Explicá en español y simple. Código y mensajes de commit en inglés.
- Sin librerías innecesarias: la IA va con `fetch`. Pedí aprobación antes de instalar paquetes.
- La IA es un adaptador (`src/lib/extractor.ts`): el resto no sabe si es Gemini, Claude u otra. `AI_FAKE=1` usa la de mentira (`fake-extractor.ts`).
- Todo gratis: Vercel + Gemini nivel gratis. En el nivel gratis Google puede usar los datos: solo facturas de ejemplo. No se guardan archivos ni resultados.
- La lógica de las rutas vive en `src/lib/` con imports relativos `.ts` (se prueba con `node --test`); `src/app/api/*/route.ts` solo la conecta.
- Seguridad: lo extraído viene de un documento de cualquiera. En el CSV, texto que empieza con = + - @ va con ' adelante (`safeText`). El tipo de archivo se mira por los primeros bytes; máximo 4 MB.
- Producción y secretos: no leas los `.env*` (salvo `.env.example`); los comandos `prod:*` los corre el dueño.
- Pruebas: `npm test` (node:test).

## Etapas
1. ✅ Núcleo sin IA: schema (`invoice.ts`), chequeos (`checks.ts`: sumas, líneas, fecha, RUT/CUIT), CSV (`csv.ts`), control de archivo, `/api/extract` con IA de mentira.
2. Interfaz: subir, cola, tabla editable, alertas, descarga CSV. e2e con Playwright.
3. Gemini real + facturas de ejemplo + cupo diario (Turso).
4. Landing + README en inglés + LICENSE → GitHub + Vercel.
