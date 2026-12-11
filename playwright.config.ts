import { defineConfig, devices } from "@playwright/test";

// Pruebas de pantalla (npm run test:e2e): abren la app en un navegador invisible,
// suben archivos, editan la tabla y descargan la planilla.
// Usan la IA de mentira (AI_FAKE=1): no gastan cuota ni mandan nada afuera.
const PORT = 3200;

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  workers: 2,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: "es-UY",
    timezoneId: "America/Montevideo",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "celular", use: { ...devices["Pixel 7"] } },
    { name: "escritorio", use: { ...devices["Desktop Chrome"] } },
  ],
  webServer: {
    command: `next dev --port ${PORT}`,
    url: `http://localhost:${PORT}/`,
    timeout: 180_000,
    reuseExistingServer: false,
    // Vacías a propósito: pisan las de .env.local (sin base no hay cupo diario que agotar).
    env: { AI_FAKE: "1", GEMINI_API_KEY: "", DATABASE_URL: "", QUOTA_SALT: "" },
  },
});
