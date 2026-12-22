// Smoke de solo lectura contra el sitio PUBLICADO (`npm run test:prod`), después de cada deploy. Sin servidores propios: el e2e local del duelo
// (relay y Vite en esta máquina) es `playwright.config.ts` y no corre esto (`testIgnore`).
//   BASE_URL    otro sitio (por defecto producción); también un preview de Vercel.
//   EXPECT_SHA  antes de probar espera (hasta 10 min) a que `/build.json` sirva ese commit (`e2e/prod/esperar-build.ts`).
//   TI_DIR      carpeta del tablero donde el reporter anota la línea `qa` (`.claude/ti/contrato-eventos.md`).
import { defineConfig, devices } from '@playwright/test'

const SUFFIX = 'YGOUltraLab-QA'
// `npm run test:prod:celular` (el workflow «QA en celulares») suma más celulares al de siempre: un iPhone en WebKit, el motor de Safari (Playwright no
// corre Safari; WebKit es lo más cercano y necesita su navegador instalado), un iPhone SE y un Android de 360 px. Existen sólo si se piden por
// `--project` (o con `E2E_CELULAR=1`): el smoke de cada día sigue con Chromium solo.
const PHONES = ['iphone', 'iphone-se', 'android-chico']
const CELULAR = process.env.E2E_CELULAR === '1' || process.argv.some((arg, i) => PHONES.includes(arg.replace(/^--project=/, '')) && (arg.startsWith('--project=') || process.argv[i - 1] === '--project'))
// Los workers no reciben los argumentos: heredan el entorno, así también ven los celulares.
if (CELULAR) process.env.E2E_CELULAR = '1'
const phone = (name: string, device: (typeof devices)[string], viewport?: { width: number; height: number }) => ({
  name,
  // `browserName` explícito: el de arriba (`chromium`) le gana a `defaultBrowserType`.
  use: { ...device, browserName: device.defaultBrowserType, userAgent: `${device.userAgent} ${SUFFIX}`, ...(viewport ? { viewport } : {}) },
})

export default defineConfig({
  testDir: 'e2e/prod',
  // La sala privada de la noche (`@noche`) y el aviso de cadena con dos jugadores (`@cadena`) escriben en el relay: nunca en el smoke de después de un deploy. `npm run test:prod:noche`
  // y `npm run test:prod:cadena` piden su `--grep`; el `grepInvert` de la config no se anula desde la línea de comandos, así que se saca cuando se pide un grep.
  grepInvert: process.argv.some((arg) => arg === '--grep' || arg === '-g' || arg.startsWith('--grep=')) ? undefined : /@noche|@cadena/,
  globalSetup: './e2e/prod/esperar-build.ts',
  // Una repetición y nada más; dos navegadores a la vez.
  retries: 1,
  workers: 2,
  fullyParallel: true,
  timeout: 60_000,
  expect: { timeout: 20_000 },
  reporter: [['list'], ['./e2e/prod/qa-reporter.ts']],
  outputDir: 'test-results',
  use: {
    baseURL: process.env.BASE_URL || 'https://yu-gi-oh-probability-lab.vercel.app',
    browserName: 'chromium',
    // El service worker (modo sin conexión) no entra en el smoke: `sin-conexion.spec.ts` es el único que lo deja entrar. Los contextos armados a mano con newContext no heredan esto: cada uno lo repite.
    serviceWorkers: 'block',
    locale: 'es-AR',
    actionTimeout: 15_000,
    // Con otro Chromium que el que pide esta versión (en la nube: `E2E_CHROMIUM=/opt/pw-browsers/chromium`).
    ...(process.env.E2E_CHROMIUM ? { launchOptions: { executablePath: process.env.E2E_CHROMIUM } } : {}),
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'mobile',
      use: { userAgent: `${devices['Pixel 7'].userAgent} ${SUFFIX}`, viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
    },
    ...(CELULAR
      ? [
          phone('iphone', devices['iPhone 15']),
          phone('iphone-se', devices['iPhone SE (3rd gen)']),
          phone('android-chico', devices['Galaxy S9+'], { width: 360, height: 740 }),
        ]
      : []),
    {
      name: 'desktop',
      use: { userAgent: `${devices['Desktop Chrome'].userAgent} ${SUFFIX}`, viewport: { width: 1440, height: 900 } },
    },
  ],
})
