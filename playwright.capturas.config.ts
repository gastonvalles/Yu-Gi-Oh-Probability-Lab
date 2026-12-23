// TEMPORAL (card #76). Se borra antes de la PR.
import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e/capturas',
  timeout: 120_000,
  reporter: [['list']],
  use: { baseURL: process.env.BASE_URL || 'https://yu-gi-oh-probability-lab.vercel.app', locale: 'es-AR' },
  projects: [
    { name: 'iphone', use: { ...devices['iPhone 15'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
})
