// TEMPORAL (card #5): capturas del duelo automático con el celular acostado. Se borra antes de la PR.
import { writeFileSync } from 'node:fs'

import { expect, test, type BrowserContext, type Page } from '@playwright/test'

const VANILLAS: [number, string][] = [
  [43096270, 'Alexandrite Dragon'], [69247929, 'Gene-Warped Warwolf'], [11091375, 'Luster Dragon'], [15025844, 'Mystical Elf'], [91152256, 'Celtic Guardian'],
  [5053103, 'Battle Ox'], [13039848, 'Giant Soldier of Stone'], [97590747, 'La Jinn the Mystical Genie of the Lamp'], [14898066, 'Vorse Raider'], [11321183, 'Dark Blade'],
  [40374923, 'Mammoth Graveyard'], [69140098, 'Gemini Elf'], [1184620, 'Kojikocy'],
]
const card = (id: number, name: string, extra: Record<string, unknown>) => ({
  name,
  apiCard: { ygoprodeckId: id, description: null, archetype: null, ygoprodeckUrl: null, imageUrl: null, imageUrlSmall: null, banlist: { tcg: null, ocg: null, goat: null }, genesys: { points: null }, linkValue: null, ...extra },
  origin: 'engine', roles: ['starter'], needsReview: false,
})
const main = [
  ...VANILLAS.flatMap(([id, name], index) => Array.from({ length: index === VANILLAS.length - 1 ? 2 : 3 }, () => card(id, name, { cardType: 'Normal Monster', frameType: 'normal', race: 'Warrior', attribute: 'EARTH', level: 4, atk: '1500', def: '1000' }))),
  card(53129443, 'Dark Hole', { cardType: 'Spell Card', frameType: 'spell', race: 'Normal', attribute: null, level: null, atk: null, def: null }),
  card(44095762, 'Mirror Force', { cardType: 'Trap Card', frameType: 'trap', race: 'Normal', attribute: null, level: null, atk: null, def: null }),
]
const deck = JSON.stringify({ version: 16, handSize: 5, deckFormat: 'unlimited', patternsSeeded: false, disabledGenericRuleIds: [], systemRuleNames: {}, deckBuilder: { deckName: 'Deck QA', main, extra: [], side: [] }, patterns: [] })

async function prepare(context: BrowserContext, view: '2d' | '3d') {
  await context.route('https://db.ygoprodeck.com/**', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{"data":[]}' }))
  await context.route('https://images.ygoprodeck.com/**', (route) => route.abort())
  await context.route('**/api/card-image/**', (route) => route.abort())
  await context.addInitScript(({ deck, view }) => {
    if (localStorage.getItem('ygo-probability-lab:v2')) return
    localStorage.setItem('ygo-lab:locale', 'es')
    localStorage.setItem('ygo-lab:mascots', '[]')
    localStorage.setItem('ygo-lab:sounds', 'off')
    if (view === '2d') localStorage.setItem('ygo-lab:mat-view', 'top')
    localStorage.setItem('ygo-probability-lab:v2', deck)
  }, { deck, view })
}

async function startAuto(page: Page) {
  await page.goto('/#solo')
  await page.getByRole('button', { name: /^Jugar contra las handtraps/ }).click()
  await expect(page.getByLabel('Mesa de práctica')).toBeVisible({ timeout: 60_000 })
  await expect(page.getByRole('list', { name: 'Mano' }).getByRole('listitem').first()).toBeVisible({ timeout: 90_000 })
  await page.waitForTimeout(4_000)
}

const logs: string[] = []
test.beforeEach(async ({ page }) => {
  logs.length = 0
  page.on('console', (message) => { if (message.type() === 'error' || message.type() === 'warning') logs.push(`${message.type()}: ${message.text()}`) })
  page.on('pageerror', (error) => logs.push(`pageerror: ${String(error)}`))
})
test.afterEach(async ({ page }, info) => {
  writeFileSync(info.outputPath('consola.json'), JSON.stringify(logs.slice(0, 40)))
  await page.screenshot({ path: info.outputPath('9-final.jpg'), type: 'jpeg', quality: 55 }).catch(() => {})
})

for (const view of ['3d', '2d'] as const)
  test(`acostado ${view}`, async ({ page, context }, info) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(String(error)))
    await prepare(context, view)
    await startAuto(page)
    await page.screenshot({ path: info.outputPath(`1-mesa-${view}.jpg`), type: 'jpeg', quality: 55 })
    // Las cajas de las piezas, para revisar que no se pisen.
    const boxes = await page.evaluate(() => {
      const pick = (selector: string) => Array.from(document.querySelectorAll(selector)).map((node) => { const r = node.getBoundingClientRect(); return { selector, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } })
      return [...pick('[aria-label="Campo"]'), ...pick('[data-bar-side]'), ...pick('[data-mat-seat]'), ...pick('[data-drop="hand"]'), ...pick('[data-rival-drop="hand"]'), ...pick('[data-life-badge]'), ...pick('button')].filter((b) => b.w > 0)
    })
    writeFileSync(info.outputPath(`cajas-${view}.json`), JSON.stringify({ viewport: page.viewportSize(), boxes, errors }))
    if (view === '3d') {
      // Tocar una carta de tu mano (la ficha) y la captura.
      await page.getByRole('list', { name: 'Mano' }).getByRole('listitem').first().click({ force: true })
      await page.waitForTimeout(1_500)
      await page.screenshot({ path: info.outputPath('2-carta.jpg'), type: 'jpeg', quality: 55 })
      // Invocar: si pide la casilla, la tira de «elegir» va sobre tu mano.
      const summon = page.getByRole('menuitem', { name: 'Invocación Normal' }).or(page.getByText('Invocar', { exact: true })).first()
      if (await summon.isVisible().catch(() => false)) {
        await summon.click({ force: true })
        await page.waitForTimeout(1_500)
        await page.screenshot({ path: info.outputPath('2b-invocar.jpg'), type: 'jpeg', quality: 55 })
        await page.waitForTimeout(3_000)
        await page.screenshot({ path: info.outputPath('2c-invocada.jpg'), type: 'jpeg', quality: 55 })
      }
      await page.keyboard.press('Escape')
      await page.waitForTimeout(800)
      // El menú de fases.
      const phase = page.getByRole('button', { name: /fase|Phase/i }).first()
      if (await phase.isVisible().catch(() => false)) {
        await phase.click({ force: true })
        await page.waitForTimeout(1_000)
        await page.screenshot({ path: info.outputPath('3-fases.jpg'), type: 'jpeg', quality: 55 })
      }
    }
    expect(errors).toEqual([])
  })
