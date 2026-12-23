// TEMPORAL (card #79): capturas del replay con el celular acostado, impresas en base64 en la salida (los artefactos no se pueden bajar desde la sesión). Se borra antes de mergear.
import { expect, test, type Page } from '@playwright/test'

const SIZES = [
  { width: 568, height: 320 },
  { width: 640, height: 360 },
]

async function dump(page: Page, name: string) {
  const data = (await page.screenshot({ type: 'jpeg', quality: 55 })).toString('base64')
  console.log(`@@CAPTURA ${name} ${data.length}`)
  for (let i = 0; i < data.length; i += 8000) console.log(`@@B ${name} ${data.slice(i, i + 8000)}`)
  console.log(`@@FIN ${name}`)
}

for (const size of SIZES) {
  test.describe(`capturas acostado ${size.width}x${size.height}`, () => {
    test.use({ viewport: size, isMobile: true, hasTouch: true })

    test(`capturas acostado del replay ${size.width}x${size.height}`, async ({ page }) => {
      test.skip(test.info().project.name !== 'mobile', 'una vez')
      test.setTimeout(240_000)
      await page.goto('/#solo')
      await page.getByRole('button', { name: /^Jugar contra las handtraps/ }).click()
      await expect(page.locator('[data-mat-gear]').first()).toBeVisible({ timeout: 90_000 })
      await page.waitForTimeout(4000)
      await dump(page, `duelo-${size.width}`)
      await page.locator('[data-mat-gear]').first().tap()
      const options = page.locator('[data-auto-panel]').filter({ hasText: 'Vista 3D' })
      await expect(options).toBeVisible()
      await page.waitForTimeout(800)
      await dump(page, `opciones-${size.width}`)
      const rendirse = options.getByRole('button', { name: 'Rendirse', exact: true })
      await rendirse.scrollIntoViewIfNeeded()
      await rendirse.tap()
      const confirm = page.getByRole('alertdialog', { name: '¿Rendirte en este duelo?' })
      await expect(confirm).toBeVisible()
      await page.waitForTimeout(800)
      await dump(page, `rendirse-${size.width}`)
      console.log(`@@CAJAS confirm ${size.width} ${JSON.stringify(await confirm.boundingBox())} ${JSON.stringify(await confirm.getByRole('button', { name: 'Rendirse', exact: true }).boundingBox())}`)
      await confirm.getByRole('button', { name: 'Rendirse', exact: true }).dispatchEvent('click')
      const hero = page.getByTestId('result-hero')
      await expect(hero).toBeVisible({ timeout: 10_000 })
      await page.waitForTimeout(1500)
      await hero.getByRole('button', { name: 'Ver el replay', exact: true }).tap()
      await expect(page.getByRole('button', { name: 'Volver al resultado' })).toBeVisible({ timeout: 15_000 })
      await page.waitForTimeout(2500)
      await dump(page, `replay-${size.width}`)
      const next = page.getByRole('button', { name: 'Siguiente' })
      for (let i = 0; i < 4 && (await next.isEnabled()); i++) await next.tap()
      await page.waitForTimeout(2000)
      await dump(page, `replay-paso4-${size.width}`)
      const boxes = await page.evaluate(() => {
        const r = (sel: string) => { const n = document.querySelector(sel); if (!n) return null; const b = n.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom)] }
        return { field: r('[data-field]'), w: innerWidth, h: innerHeight }
      })
      console.log(`@@CAJAS ${size.width} ${JSON.stringify(boxes)}`)
    })
  })
}
