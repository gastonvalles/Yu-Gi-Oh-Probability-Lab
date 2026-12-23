// Detalles de responsive (card #26): reglas medidas en pantallas chicas. Sólo lectura, como el resto del smoke.
// - La calculadora de vidas (`#life`) entra entera en el celular más chico que se cuida (320 × 568), con teclas de 44 px y sin scroll.
import { expect, test } from '@playwright/test'

test.describe('celular de 320 × 568', () => {
  test.use({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true })
  // Un celular: con el de escritorio (y sus 1440 px de fábrica) no tiene sentido; en los celulares de la QA, una vez basta (Chromium).
  test.skip(({ browserName }, info) => info.project.name !== 'mobile' || browserName !== 'chromium', 'una vez, en Chromium')

  test('la calculadora de vidas entra entera, sin scroll, con teclas de 44 px', async ({ page }) => {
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
