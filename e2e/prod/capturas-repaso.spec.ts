// TEMPORAL (card #79): explorar el repaso de un combo guardado con el celular acostado; capturas en base64 en la salida. Se borra antes de mergear.
import { expect, test, type Page } from '@playwright/test'

async function dump(page: Page, name: string) {
  const data = (await page.screenshot({ type: 'jpeg', quality: 55 })).toString('base64')
  for (let i = 0; i < data.length; i += 8000) console.log(`@@B ${name} ${data.slice(i, i + 8000)}`)
}

test.use({ viewport: { width: 640, height: 360 }, isMobile: true, hasTouch: true })

test('capturas repaso acostado', async ({ page }) => {
  test.skip(test.info().project.name !== 'mobile', 'una vez')
  test.setTimeout(240_000)
  const step = async (name: string, run: () => Promise<void>) => {
    try {
      await run()
    } finally {
      await page.waitForTimeout(700)
      await dump(page, name)
      console.log(`@@PASO ${name}`)
    }
  }
  await page.goto('/#solo')
  await page.getByRole('button', { name: /^Jugar contra las handtraps/ }).click()
  await step('1-duelo', async () => {
    await expect(page.getByRole('button', { name: /^Fases: / })).toBeEnabled({ timeout: 90_000 })
  })
  await step('2-fases', async () => {
    await page.getByRole('button', { name: /^Fases: / }).tap()
    const main = page.getByText('Main 1', { exact: true }).first()
    console.log(`@@FASES ${await main.evaluate((node) => node.closest('button,[role]')?.outerHTML.slice(0, 300))}`)
    await main.tap()
  })
  await step('3-opciones', async () => {
    await page.waitForTimeout(3000)
    await page.locator('[data-mat-gear]').first().tap()
    const options = page.locator('[data-auto-panel]').filter({ hasText: 'Vista 3D' })
    await expect(options).toBeVisible()
    const save = options.getByRole('button', { name: /Guardar combo/ })
    await save.scrollIntoViewIfNeeded()
    console.log(`@@GUARDAR disabled=${await save.isDisabled()}`)
    await save.tap()
  })
  await step('4-guardar', async () => {
    const dialog = page.getByRole('dialog', { name: 'Guardar combo' })
    await expect(dialog).toBeVisible()
    await dialog.getByRole('button', { name: /^Guardar/ }).last().dispatchEvent('click')
  })
  await step('5-pasos', async () => {
    await page.getByRole('button', { name: 'Pasos y combos' }).first().tap()
    const panel = page.getByRole('dialog', { name: 'Pasos y combos' })
    await expect(panel).toBeVisible()
    await panel.getByText(/^Combos/).first().tap()
  })
  await step('6-cargar', async () => {
    console.log(`@@CARGAR ${(await page.getByRole('button').allInnerTexts()).filter((text) => /Cargar|Combo/.test(text)).join(' | ')}`)
    await page.getByRole('button', { name: /^Cargar/ }).first().tap()
  })
  await step('7-repaso', async () => {
    await page.waitForTimeout(2500)
  })
})
