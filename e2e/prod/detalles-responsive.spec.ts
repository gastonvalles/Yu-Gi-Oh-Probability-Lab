// Detalles de responsive (card #26): reglas medidas en pantallas chicas. Sólo lectura, como el resto del smoke.
// - La calculadora de vidas (`#life`) entra entera en el celular más chico que se cuida (320 × 568), con teclas de 44 px y sin scroll.
import { expect, test } from '@playwright/test'

test.describe('celular de 320 × 568', () => {
  test.use({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true })
  test('la calculadora de vidas entra entera, sin scroll, con teclas de 44 px', async ({ page }) => {
    // Un celular: con el de escritorio no tiene sentido; en los celulares de la QA, una vez basta (el de siempre, Chromium).
    test.skip(test.info().project.name !== 'mobile', 'una vez, en el celular de siempre')
    await page.goto('/#life')
    const keypad = page.getByRole('group', { name: 'Teclado' })
    await expect(keypad).toBeVisible()

    const room = await page.evaluate(() => {
      // Lo que scrollea: el documento o cualquier caja con scroll vertical que tenga más contenido que alto.
      const boxes = [document.scrollingElement!, ...document.querySelectorAll('*')].filter((node) => {
        const style = getComputedStyle(node)
        return (node === document.scrollingElement || /auto|scroll/.test(style.overflowY)) && node.scrollHeight > node.clientHeight + 1
      })
      return boxes.map((node) => `${node.tagName.toLowerCase()}${node.className && typeof node.className === 'string' ? `.${node.className.split(' ').slice(0, 3).join('.')}` : ''}: ${node.scrollHeight} > ${node.clientHeight}`)
    })
    expect(room, 'nada scrollea').toEqual([])

    const keys = await keypad.getByRole('button').evaluateAll((nodes) => nodes.map((node) => Math.round(node.getBoundingClientRect().height * 100) / 100))
    expect(Math.min(...keys), 'teclas de 44 px').toBeGreaterThanOrEqual(43.5)
    // El «=» también, y adentro de la pantalla.
    const equals = (await page.getByRole('button', { name: /^=|Aplicar|Igual/ }).first().boundingBox())!
    expect(equals.y + equals.height, 'el «=» entra en la pantalla').toBeLessThanOrEqual(568)
  })
})

// Card #79: con el celular acostado, el replay de un duelo usa el diseño B del duelo (`landscapeDuelLayout`): el campo entero al centro con casillas de 36 px o más, y los botones
// del replay a mano. De paso, la confirmación de «Rendirse» (un cartel de la mesa) tiene su alto: medía su lugar desde la barra de arriba, que acostado no está.
for (const size of [
  { width: 568, height: 320 },
  { width: 640, height: 360 },
]) {
  test.describe(`celular acostado ${size.width} × ${size.height}`, () => {
    test.use({ viewport: size, isMobile: true, hasTouch: true })

    test(`acostado ${size.width} × ${size.height}: «Rendirse» se confirma y el replay muestra el campo entero con sus botones a mano`, async ({ page }) => {
      test.skip(test.info().project.name !== 'mobile', 'una vez, en el celular de siempre')
      test.setTimeout(180_000)
      await page.goto('/#solo')
      await page.getByRole('button', { name: /^Jugar contra las handtraps/ }).click()
      await expect(page.locator('[data-mat-gear]').first()).toBeVisible({ timeout: 90_000 })
      await page.locator('[data-mat-gear]').first().tap()
      const options = page.locator('[data-auto-panel]').filter({ hasText: 'Vista 3D' })
      await expect(options).toBeVisible()
      const rendirse = options.getByRole('button', { name: 'Rendirse', exact: true })
      await rendirse.scrollIntoViewIfNeeded()
      await rendirse.tap()

      const confirm = page.getByRole('alertdialog', { name: '¿Rendirte en este duelo?' })
      const ok = confirm.getByRole('button', { name: 'Rendirse', exact: true })
      await expect.poll(async () => (await confirm.boundingBox())?.height ?? 0, { message: 'la confirmación tiene su alto (no queda aplastada)' }).toBeGreaterThan(150)
      const okBox = (await ok.boundingBox())!
      expect(okBox.y + okBox.height, '«Rendirse» entra en la pantalla').toBeLessThanOrEqual(size.height)
      await ok.tap()

      const hero = page.getByTestId('result-hero')
      await expect(hero).toBeVisible({ timeout: 10_000 })
      await hero.getByRole('button', { name: 'Ver el replay', exact: true }).tap()
      const viewer = page.getByRole('region', { name: /^Replay/ })
      await expect(page.getByRole('button', { name: 'Volver al resultado' })).toBeVisible({ timeout: 15_000 })

      // El campo: la grilla de siete pistas adentro de `[data-field]`; la casilla, la más chica de las cinco del medio (ancho) y de las filas (alto).
      const at = await viewer.evaluate((root) => {
        const grid = [...root.querySelectorAll('[data-field] *')].find((node) => getComputedStyle(node).display === 'grid' && getComputedStyle(node).gridTemplateColumns.split(' ').length >= 7)
        if (!grid) return { field: null, cell: 0 }
        const style = getComputedStyle(grid)
        const columns = style.gridTemplateColumns.split(' ').map(parseFloat).slice(1, 6)
        const rows = style.gridTemplateRows.split(' ').map(parseFloat)
        const box = grid.getBoundingClientRect()
        return { field: { top: box.top, bottom: box.bottom, left: box.left, right: box.right }, cell: Math.min(...columns, ...rows) }
      })
      expect(at.field, 'hay campo').not.toBeNull()
      expect(at.field!.top, 'el campo entra arriba').toBeGreaterThanOrEqual(0)
      expect(at.field!.bottom, 'el campo entra abajo').toBeLessThanOrEqual(size.height)
      expect(at.field!.left, 'el campo entra a la izquierda').toBeGreaterThanOrEqual(0)
      expect(at.field!.right, 'el campo entra a la derecha').toBeLessThanOrEqual(size.width)
      expect(at.cell, 'casillas de 36 px o más').toBeGreaterThanOrEqual(36)

      // Los botones del replay, enteros en la pantalla y de 44 px; la velocidad va en el menú.
      for (const name of ['Anterior', 'Siguiente']) {
        const box = (await page.getByRole('button', { name, exact: true }).boundingBox())!
        expect(box.y + box.height, `«${name}» entra en la pantalla`).toBeLessThanOrEqual(size.height)
        expect(Math.min(box.width, box.height), `«${name}» mide 44 px`).toBeGreaterThanOrEqual(43.5)
      }
      await page.getByRole('button', { name: 'Siguiente', exact: true }).tap()
      await expect(page.getByTestId('replay-step')).toContainText('Jugada 1')
    })
  })
}

// Card #79: repasar un combo guardado con el celular acostado usa también el diseño B: el campo entero y los botones del replay (abajo a la izquierda) en la pantalla.
test.describe('celular acostado 640 × 360, repaso de un combo', () => {
  test.use({ viewport: { width: 640, height: 360 }, isMobile: true, hasTouch: true })

  test('acostado 640 × 360: un combo guardado se repasa con el campo entero y los botones del replay a mano', async ({ page }) => {
    test.skip(test.info().project.name !== 'mobile', 'una vez, en el celular de siempre')
    test.setTimeout(180_000)
    await page.goto('/#solo')
    await page.getByRole('button', { name: /^Jugar contra las handtraps/ }).click()
    // Dos pasos (de Draw a Standby y a Main 1) para tener qué guardar.
    await expect(page.getByRole('button', { name: /^Fases: / })).toBeEnabled({ timeout: 90_000 })
    await page.getByRole('button', { name: /^Fases: / }).tap()
    await page.getByText('Main 1', { exact: true }).first().tap()
    await page.locator('[data-mat-gear]').first().tap()
    const options = page.locator('[data-auto-panel]').filter({ hasText: 'Vista 3D' })
    const save = options.getByRole('button', { name: /Guardar combo/ })
    await save.scrollIntoViewIfNeeded()
    await expect(save).toBeEnabled({ timeout: 15_000 })
    await save.tap()
    const dialog = page.getByRole('dialog', { name: 'Guardar combo' })
    await expect(dialog).toBeVisible()
    await dialog.getByRole('button', { name: /^Guardar/ }).last().dispatchEvent('click')
    await page.getByRole('button', { name: 'Pasos y combos' }).first().tap()
    const panel = page.getByRole('dialog', { name: 'Pasos y combos' })
    await expect(panel).toBeVisible()
    await panel.getByText(/^Combos/).first().tap()
    await page.getByRole('button', { name: /^Cargar/ }).first().tap()

    const next = page.getByRole('button', { name: 'Siguiente', exact: true })
    await expect(next).toBeVisible({ timeout: 15_000 })
    const field = (await page.getByLabel('Campo').first().boundingBox())!
    expect(field.y, 'el campo entra arriba').toBeGreaterThanOrEqual(0)
    expect(field.y + field.height, 'el campo entra abajo').toBeLessThanOrEqual(360)
    for (const name of ['Anterior', 'Siguiente']) {
      const box = (await page.getByRole('button', { name, exact: true }).boundingBox())!
      expect(box.y + box.height, `«${name}» entra en la pantalla`).toBeLessThanOrEqual(360)
      expect(box.x + box.width, `«${name}» va en la columna de la izquierda`).toBeLessThanOrEqual(field.x)
    }
    const timeline = (await page.locator('[data-replay-timeline]').boundingBox())!
    expect(timeline.x, 'la línea de tiempo va en la columna de la derecha').toBeGreaterThanOrEqual(field.x + field.width)
    expect(timeline.y + timeline.height, 'la línea de tiempo entra en la pantalla').toBeLessThanOrEqual(360)
  })
})
