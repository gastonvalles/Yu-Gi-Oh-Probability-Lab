// Card #34: los puntos sueltos de la lista, en los cuatro celulares de la QA (Chromium y WebKit). Lo que sólo se ve en un celular de verdad (el teclado sobre la botonera,
// la barra de la PWA en Android) sigue por los reportes de Gastón.
// - La mesa manual (sin el duelo automático): arrastrar una carta de la mano a una zona la juega ahí, y mantener apretado un monstruo del campo lo cambia de posición (sin abrir su menú).
// - El replay de un duelo: el video se arma (WebCodecs con H.264) y, guardado en «Tus duelos», la mascota flotante no tapa ningún botón del reproductor.
// El gesto va con el puntero del mouse: Playwright no emula un dedo que se mantiene o se arrastra en WebKit, y la mesa lee eventos de puntero, sean del dedo o del mouse.
import { expect, test, type Locator, type Page } from '@playwright/test'
import { deckState } from '../support/duelo'

const press = (locator: Locator, isMobile: boolean) => (isMobile ? locator.tap() : locator.click())
/** Si aparece en un rato (`isVisible` no espera). */
const shows = (locator: Locator, timeout = 2500) =>
  locator
    .waitFor({ state: 'visible', timeout })
    .then(() => true)
    .catch(() => false)
const center = async (locator: Locator) => {
  const box = (await locator.boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

const line = (from: { x: number; y: number }, to: { x: number; y: number }, steps: number) =>
  Array.from({ length: steps }, (_, at) => ({ x: from.x + ((to.x - from.x) * (at + 1)) / steps, y: from.y + ((to.y - from.y) * (at + 1)) / steps }))

/** Hasta 10 s por paso: en WebKit un arrastre puede colgar la página, y así la prueba dice en qué paso (y no se queda hasta el tope de tiempo). */
const within = <T,>(what: string, work: Promise<T>) => Promise.race([work, new Promise<never>((_, reject) => setTimeout(() => reject(new Error(`${what}: más de 10 s`)), 10_000))])

/** Aprieta en el primer punto, pasa por los otros y suelta en el último, con el puntero del mouse. */
async function dragAlong(page: Page, points: readonly { x: number; y: number }[]) {
  const who = test.info().project.name
  try {
    await within('mover al origen', page.mouse.move(points[0].x, points[0].y))
    await within('apretar', page.mouse.down())
    for (const [at, point] of points.slice(1).entries()) await within(`paso ${at + 1} de ${points.length - 1}, en (${Math.round(point.x)}, ${Math.round(point.y)})`, page.mouse.move(point.x, point.y, { steps: 3 }))
    await within('soltar', page.mouse.up())
  } catch (error) {
    const alive = await within('la página responde', page.evaluate(() => document.readyState)).then(() => 'la página responde').catch((e: Error) => e.message)
    console.log(`[${who}] ${(error as Error).message}; ${alive}`)
    throw error
  }
}

/** La mesa manual de «Jugar solo», contra las handtraps, con su mano repartida. */
async function openMat(page: Page) {
  await page.goto('/#solo')
  await page.getByRole('button', { name: /^Jugar contra/ }).first().click()
  await expect(page.getByLabel('Mesa de práctica')).toBeVisible({ timeout: 90_000 })
  const hand = page.getByRole('list', { name: 'Mano' }).first()
  await expect(hand.getByRole('listitem').first()).toBeVisible()
  return hand
}

/** La zona de monstruo `n` de tu lado (la de más abajo: la del rival va arriba). */
async function myZone(page: Page, n: number) {
  const zones = page.getByRole('group', { name: `Zona de monstruo ${n}`, exact: true })
  const count = await zones.count()
  let best = zones.first()
  let bestY = -Infinity
  for (let at = 0; at < count; at++) {
    const box = await zones.nth(at).boundingBox()
    if (box && box.y > bestY) {
      bestY = box.y
      best = zones.nth(at)
    }
  }
  return best
}

test.describe('#34, puntos sueltos en los celulares', () => {
  test('la mesa manual: arrastrar una carta de la mano la juega en la zona, y mantener apretado el monstruo lo cambia de posición sin abrir su menú', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'los gestos de la mesa en un celular')
    test.setTimeout(180_000)
    // La mesa manual (el duelo automático sigue las reglas: un monstruo recién invocado no cambia de posición en ese turno).
    // Con el deck de normales de la QA del duelo: cualquier mano tiene un monstruo para invocar.
    await page.addInitScript(
      ({ deck }) => {
        if (localStorage.getItem('ygo-probability-lab:v2')) return
        localStorage.setItem('ygo-lab:locale', 'es')
        localStorage.setItem('ygo-lab:sounds', 'off')
        localStorage.setItem('ygo-lab:auto-duel', 'off')
        localStorage.setItem('ygo-probability-lab:v2', deck)
      },
      { deck: deckState('Deck QA') },
    )
    const hand = await openMat(page)

    // Un monstruo de la mano: el que en su menú tiene «Invocación Normal».
    const cards = hand.getByRole('listitem')
    let monster: Locator | null = null
    let name = ''
    for (let at = 0; at < (await cards.count()) && !monster; at++) {
      await press(cards.nth(at), isMobile)
      const summon = page.getByRole('menuitem', { name: 'Invocación Normal', exact: true })
      if (await shows(summon)) {
        monster = cards.nth(at)
        name = ((await monster.getAttribute('aria-label')) ?? (await monster.innerText())).split(',')[0].trim()
      }
      await page.keyboard.press('Escape')
      await expect(page.getByRole('menu')).toHaveCount(0)
    }
    test.skip(!monster, 'la mano no trajo ningún monstruo para invocar')

    await test.step('arrastrar la carta a la zona de monstruo 3', async () => {
      const zone = await myZone(page, 3)
      const from = await center(monster!)
      const to = await center(zone)
      // Derecho para arriba hasta salir de la mano y después a la zona: sin pasar por encima de las otras cartas (eso las reordena: lo prueba el test de abajo).
      const top = (await hand.boundingBox())!.y - 24
      await dragAlong(page, [from, ...line(from, { x: from.x, y: top }, 6), ...line({ x: from.x, y: top }, to, 6)])
      // Soltada en una zona libre puede preguntar cómo sale: se elige la Invocación Normal (o lo primero que ofrezca).
      const menu = page.getByRole('menu')
      if (await shows(menu.first())) {
        const summon = menu.getByRole('menuitem', { name: 'Invocación Normal', exact: true })
        await press((await summon.count()) ? summon : menu.getByRole('menuitem').first(), isMobile)
      }
      await expect(zone.getByRole('button', { name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`) }), `«${name}» quedó en la zona 3`).toBeVisible({ timeout: 10_000 })
    })

    await test.step('mantenerlo apretado lo cambia de posición, sin menú', async () => {
      const zone = await myZone(page, 3)
      // Que termine de entrar (la invocación tiene su animación) antes de apretarla.
      await page.waitForTimeout(2000)
      const card = zone.getByRole('button').first()
      const before = (await card.getAttribute('aria-label')) ?? ''
      const at = await center(card)
      await page.mouse.move(at.x, at.y)
      await page.mouse.down()
      await page.waitForTimeout(900)
      await page.mouse.up()
      await expect.poll(async () => (await zone.getByRole('button').first().getAttribute('aria-label')) ?? '', { message: `cambia de posición (antes: «${before}»)` }).not.toBe(before)
      await expect(page.getByRole('menu'), 'mantener no abre el menú').toHaveCount(0)
    })
  })

  test('la mesa manual: arrastrar la primera carta de la mano por encima de las otras la reordena', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'los gestos de la mesa en un celular')
    test.setTimeout(120_000)
    await page.addInitScript(
      ({ deck }) => {
        if (localStorage.getItem('ygo-probability-lab:v2')) return
        localStorage.setItem('ygo-lab:locale', 'es')
        localStorage.setItem('ygo-lab:sounds', 'off')
        localStorage.setItem('ygo-lab:auto-duel', 'off')
        localStorage.setItem('ygo-probability-lab:v2', deck)
      },
      { deck: deckState('Deck QA') },
    )
    // Diagnóstico (WebKit se cuelga acá): cada captura del puntero y cada evento del puntero de la mano, por la consola.
    if (test.info().project.name.startsWith('iphone')) {
      page.on('console', (message) => {
        if (message.text().startsWith('[sonda]')) console.log(`[${test.info().project.name}] ${message.text()}`)
      })
      if (test.info().retry > 0) await page.addInitScript(() => sessionStorage.setItem('sonda:diferir', '1'))
      await page.addInitScript(() => {
        let n = 0
        const label = (node: EventTarget | null) => (node instanceof HTMLElement ? `${node.getAttribute('aria-label') ?? node.tagName}#${node.parentElement ? [...node.parentElement.children].indexOf(node) : -1}` : String(node))
        const say = (text: string) => {
          n += 1
          if (n <= 120) console.log(`[sonda] ${n} ${Math.round(performance.now())} ${text}`)
        }
        // La hipótesis: pedir la captura adentro del aviso de que se perdió cuelga WebKit. Con `?diferir` en la URL, se la pide un instante después.
        const defer = location.hash.includes('diferir') || sessionStorage.getItem('sonda:diferir') === '1'
        let losing = false
        document.addEventListener('lostpointercapture', () => (losing = true), true)
        window.addEventListener('lostpointercapture', () => (losing = false))
        const set = Element.prototype.setPointerCapture
        Element.prototype.setPointerCapture = function (id: number) {
          say(`setPointerCapture ${label(this)}${losing ? ' (adentro de lostpointercapture)' : ''}`)
          if (losing && defer) {
            setTimeout(() => set.call(this, id), 0)
            return
          }
          return set.call(this, id)
        }
        for (const type of ['pointerdown', 'pointerup', 'pointercancel', 'gotpointercapture', 'lostpointercapture']) document.addEventListener(type, (event) => say(`${type} ${label(event.target)}`), true)
        let moves = 0
        document.addEventListener('pointermove', (event) => {
          moves += 1
          if (moves % 5 === 1) say(`pointermove ${moves} ${label(event.target)}`)
        }, true)
      })
    }
    const hand = await openMat(page)
    const cards = hand.getByRole('listitem')
    const names = async () => cards.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('aria-label') ?? ''))
    const before = await names()
    const from = await center(cards.first())
    const to = await center(cards.nth(2))
    await dragAlong(page, [from, ...line(from, to, 8)])
    await expect.poll(names, { message: 'la primera carta pasó al tercer lugar' }).not.toEqual(before)
    expect((await names()).indexOf(before[0]), 'la primera carta ya no es la primera').toBeGreaterThan(0)
  })

  test('el replay de un duelo: el video se arma y, guardado, la mascota no tapa los botones del reproductor', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'el reproductor en un celular')
    test.setTimeout(300_000)
    // En un celular la mascota no sale hasta que se la elige (`readActive`): se la saca, como quien la eligió en Mascotas.
    await page.addInitScript(() => {
      if (localStorage.getItem('ygo-lab:mascots') === null) localStorage.setItem('ygo-lab:mascots', '["cupsy"]')
    })
    await openMat(page)
    await expect(page.getByRole('button', { name: /^Fases: / })).toBeEnabled({ timeout: 90_000 })

    // Un duelo corto: rendirse enseguida.
    await page.locator('[data-mat-gear]').first().tap()
    const options = page.locator('[data-auto-panel]').filter({ hasText: 'Vista 3D' })
    const rendirse = options.getByRole('button', { name: 'Rendirse', exact: true })
    await rendirse.scrollIntoViewIfNeeded()
    await rendirse.tap()
    await page.getByRole('alertdialog', { name: '¿Rendirte en este duelo?' }).getByRole('button', { name: 'Rendirse', exact: true }).tap()
    const hero = page.getByTestId('result-hero')
    await expect(hero).toBeVisible({ timeout: 10_000 })
    await hero.getByRole('button', { name: 'Guardar replay', exact: true }).tap()

    const dialog = page.getByRole('dialog', { name: /Guardar replay|Video/ })
    await expect(dialog).toBeVisible()
    await test.step('el video se arma', async () => {
      const make = dialog.getByRole('button', { name: 'Descargar video', exact: true })
      await expect(make, 'el navegador puede armar el video (WebCodecs con H.264)').toBeEnabled()
      await make.tap()
      await expect(page.getByText(/^Video listo \(/), 'el video quedó listo').toBeVisible({ timeout: 180_000 })
      await expect(page.getByText(/No se pudo armar el video/)).toHaveCount(0)
      await page.getByRole('button', { name: 'Volver', exact: true }).first().tap()
    })

    await dialog.getByRole('button', { name: 'Guardar replay', exact: true }).tap()
    await expect(dialog).toBeHidden()

    await test.step('en «Tus duelos», la mascota no tapa los botones del reproductor', async () => {
      await page.goto('/#replays')
      await page.getByRole('button', { name: /^Ver el replay/ }).first().tap()
      const next = page.getByRole('button', { name: 'Siguiente', exact: true })
      await expect(next).toBeVisible({ timeout: 15_000 })
      const mascots = page.getByRole('button', { name: /^Saludar a / })
      await expect(mascots.first(), 'la mascota está afuera').toBeVisible()
      const count = await mascots.count()
      test.info().annotations.push({ type: 'mascotas', description: `${count} a la vista` })
      console.log(`[${test.info().project.name}] mascotas a la vista en el reproductor: ${count}`)
      const overlaps = await page.evaluate(() => {
        const rects = [...document.querySelectorAll<HTMLElement>('button[aria-label^="Saludar a "]')].map((node) => node.getBoundingClientRect())
        const viewer = document.querySelector('[role="region"][aria-label^="Replay"]') ?? document.body
        return [...viewer.querySelectorAll<HTMLElement>('button')]
          .filter((button) => !button.closest('[aria-hidden="true"]') && button.getBoundingClientRect().width > 0 && !button.getAttribute('aria-label')?.startsWith('Saludar a '))
          .filter((button) => {
            const box = button.getBoundingClientRect()
            return rects.some((m) => m.left < box.right - 2 && m.right > box.left + 2 && m.top < box.bottom - 2 && m.bottom > box.top + 2)
          })
          .map((button) => button.getAttribute('aria-label') || button.textContent?.trim() || '?')
      })
      expect(overlaps, 'botones del reproductor debajo de una mascota').toEqual([])
    })
  })
})
