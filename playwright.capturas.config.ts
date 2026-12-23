// TEMPORAL (card #5): capturas del duelo con el celular acostado contra un `vite preview` del build de la rama, en Actions. Se borra antes de la PR.
import { defineConfig, devices } from '@playwright/test'

const sizes = [
  { name: 'se-568x320-webkit', device: devices['iPhone SE landscape']!, viewport: { width: 568, height: 320 } },
  { name: 'iphone15-844x390-webkit', device: devices['iPhone 15 landscape']!, viewport: { width: 844, height: 390 } },
  { name: 'android-740x360-chromium', device: devices['Galaxy S9+ landscape']!, viewport: { width: 740, height: 360 } },
  { name: 'android-640x360-chromium', device: devices['Galaxy S9+ landscape']!, viewport: { width: 640, height: 360 } },
]

export default defineConfig({
  testDir: 'e2e/capturas',
  timeout: 240_000,
  expect: { timeout: 30_000 },
  workers: 2,
  reporter: [['list']],
  outputDir: 'test-results',
  use: { baseURL: process.env.BASE_URL || 'http://127.0.0.1:4173', locale: 'es-AR', trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: sizes.map(({ name, device, viewport }) => ({ name, use: { ...device, viewport, browserName: device.defaultBrowserType } })),
})
