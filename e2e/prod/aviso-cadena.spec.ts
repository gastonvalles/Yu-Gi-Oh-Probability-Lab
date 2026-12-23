// El aviso de cadena del duelo MANUAL con dos jugadores de verdad (`npm run test:prod:cadena`, sólo a mano: el workflow «QA del aviso de cadena»). Escribe en el relay
// publicado: una sola sala PRIVADA (fuera de la lista pública) con dos navegadores propios, Ana y Beto, sin reintentos, y al final los dos salen. Nunca se toca una sala ajena
// ni entra nadie de afuera: el segundo jugador es otro contexto de esta misma prueba.
//
// Ana va primero y coloca una Trampa; en su turno Beto activa una Mágica boca arriba; a Ana le aparece «Beto activó …. Podés responder con …» (`useChainHint`, DuelScreen.tsx).
// Los decks se arman para que cualquier mano sirva: Ana con Trampas, Beto con Mágicas, y normales de relleno. Los datos de las cartas salen de YGOPRODeck de verdad (el
// aviso pide la carta que se activó por su código).
import { expect, test, type Browser, type Page, type TestInfo } from '@playwright/test'

type Row = [number, string]

const NORMALS: Row[] = [
  [43096270, 'Alexandrite Dragon'],
  [11091375, 'Luster Dragon'],
  [91152256, 'Celtic Guardian'],
  [5053103, 'Battle Ox'],
  [13039848, 'Giant Soldier of Stone'],
  [14898066, 'Vorse Raider'],
  [69140098, 'Gemini Elf'],
  [1184620, 'Kojikocy'],
]
const TRAPS: Row[] = [
  [44095762, 'Mirror Force'],
  [4206964, 'Trap Hole'],
  [62279055, 'Magic Cylinder'],
  [56120475, 'Sakuretsu Armor'],
  [53582587, 'Torrential Tribute'],
  [29401950, 'Bottomless Trap Hole'],
  [41420027, 'Solemn Judgment'],
  [97077563, 'Call of the Haunted'],
]
const SPELLS: Row[] = [
  [53129443, 'Dark Hole'],
  [55144522, 'Pot of Greed'],
  [12580477, 'Raigeki'],
  [83764718, 'Monster Reborn'],
  [19613556, 'Heavy Storm'],
  [5318639, 'Mystical Space Typhoon'],
  [4031928, 'Change of Heart'],
  [72302403, 'Swords of Revealing Light'],
]

const card = (id: number, name: string, extra: Record<string, unknown>) => ({
  name,
  apiCard: { ygoprodeckId: id, description: null, archetype: null, ygoprodeckUrl: null, imageUrl: null, imageUrlSmall: null, banlist: { tcg: null, ocg: null, goat: null }, genesys: { points: null }, linkValue: null, ...extra },
  origin: 'engine',
  roles: [],
  needsReview: false,
})
const three = (rows: Row[], extra: Record<string, unknown>) => rows.flatMap(([id, name]) => Array.from({ length: 3 }, () => card(id, name, extra)))
const NORMAL = { cardType: 'Normal Monster', frameType: 'normal', race: 'Warrior', attribute: 'EARTH', level: 4, atk: '1500', def: '1000' }
const TRAP = { cardType: 'Trap Card', frameType: 'trap', race: 'Normal', attribute: null, level: null, atk: null, def: null }
const SPELL = { cardType: 'Spell Card', frameType: 'spell', race: 'Normal', attribute: null, level: null, atk: null, def: null }

// 16 normales + 24 Trampas (Ana) o 24 Mágicas (Beto): 40 justas. Una mano sin Trampa o sin Mágica sale menos de una vez cada cien.
const fillers = NORMALS.flatMap(([id, name]) => Array.from({ length: 2 }, () => card(id, name, NORMAL)))
const deckState = (deckName: string, main: unknown[]) =>
  JSON.stringify({ version: 16, handSize: 5, deckFormat: 'unlimited', patternsSeeded: true, patternsSeedVersion: 1, disabledGenericRuleIds: [], systemRuleNames: {}, deckBuilder: { deckName, main, extra: [], side: [] }, patterns: [] })

const TRAP_NAMES = new Set(TRAPS.map(([, name]) => name))
const SPELL_NAMES = new Set(SPELLS.map(([, name]) => name))

test.describe.configure({ retries: 0 })

test('@cadena con dos jugadores, el que tiene una Trampa colocada ve el aviso cuando el rival activa una Mágica', async ({ browser, baseURL }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'una sola sala por corrida: sólo en el escritorio')
  test.setTimeout(180_000)

  const ana = await player(browser, baseURL, testInfo, 'Ana', [...fillers, ...three(TRAPS, TRAP)])
  const beto = await player(browser, baseURL, testInfo, 'Beto', [...fillers, ...three(SPELLS, SPELL)])
  let opened = false

  try {
    await test.step('Ana abre una sala privada manual y Beto entra por el enlace', async () => {
      await ana.goto('/#duel')
      await ana.getByRole('textbox', { name: 'Tu nombre' }).fill('Ana')
      await ana.getByRole('textbox', { name: 'Tu nombre' }).press('Enter')
      await ana.getByRole('button', { name: /^Reglas del duelo/ }).click()
      const rules = ana.getByRole('dialog', { name: 'Reglas del duelo' })
      await rules.getByRole('radio', { name: 'Manual' }).click()
      // Sin límite: los decks llevan tres copias de cartas prohibidas o limitadas en TCG (Pot of Greed, Raigeki…) y con el formato de entrada «Estoy listo» no se podría tocar.
      await rules.getByRole('combobox', { name: 'Formato' }).selectOption('unlimited')
      await rules.getByRole('button', { name: 'Guardar reglas' }).click()
      await expect(rules).toBeHidden()
      await ana.getByRole('button', { name: /^Retar a un amigo/ }).click()
      opened = true
      await expect(ana).toHaveURL(/#duel\?room=[A-Za-z0-9]{8}$/)
      const link = ana.url()

      await beto.goto(link)
      await expect(beto.getByText('Ana te invitó a un duelo')).toBeVisible()
      await beto.getByRole('textbox', { name: 'Tu nombre' }).fill('Beto')
      await beto.getByRole('textbox', { name: 'Tu nombre' }).press('Enter')
      await expect(ana.getByRole('region', { name: '¿Quién empieza?' }).getByText('Beto')).toBeVisible()
    })

    await test.step('Los dos están listos y Ana va primero', async () => {
      await ana.getByRole('button', { name: 'Estoy listo', exact: true }).click()
      await beto.getByRole('button', { name: 'Estoy listo', exact: true }).click()
      // Card #26: con los dos listos, la sala entra entera en el celular más chico (320 × 568), sin scroll. Se mira en la pantalla de Ana y vuelve al escritorio.
      await expect(ana.getByRole('button', { name: 'Piedra, papel o tijera', exact: true })).toBeVisible()
      await ana.setViewportSize({ width: 320, height: 568 })
      await expect.poll(() => scrollers(ana), { message: 'la sala con los dos listos, a 320 × 568, no scrollea' }).toEqual([])
      await ana.setViewportSize({ width: 1440, height: 900 })
      await ana.getByRole('button', { name: 'Piedra, papel o tijera', exact: true }).click()
      await ana.getByRole('button', { name: 'Piedra', exact: true }).click()
      await beto.getByRole('button', { name: 'Tijera', exact: true }).click()
      await ana.getByRole('button', { name: 'Ir primero', exact: true }).click()
      await expect(hand(ana)).toHaveCount(5)
      await expect(hand(beto)).toHaveCount(5)
    })

    await test.step('Turno 1: Ana coloca una Trampa y pasa el turno', async () => {
      await phase(ana, beto, 'Main Phase 1')
      await playFromHand(ana, TRAP_NAMES, 'Colocar')
      await expect(field(beto, 'rival')).toHaveCount(1)
      await phase(ana, beto, 'End Phase')
      await ana.getByRole('button', { name: 'Pasar turno', exact: true }).click()
      await beto.getByRole('button', { name: 'Dejar pasar' }).click()
      await expect(beto.getByText(/^Tu turno · 2/)).toBeVisible()
    })

    await test.step('Turno 2: Beto activa una Mágica y Ana ve el aviso de cadena', async () => {
      await phase(beto, ana, 'Main Phase 1')
      const spell = await playFromHand(beto, SPELL_NAMES, 'Activar')
      const hint = ana.getByText(new RegExp(`^Beto activó ${escapeRe(spell)}\\. Podés responder con .+\\.$`))
      await expect(hint).toBeVisible()
      await ana.screenshot({ path: testInfo.outputPath('aviso-cadena.png') })
      await testInfo.attach('aviso-cadena', { path: testInfo.outputPath('aviso-cadena.png'), contentType: 'image/png' })
    })
  } finally {
    // Los dos salen del duelo (Ana abandona; la sala privada no queda en ninguna lista) y se cierran los navegadores.
    if (opened) await leave(ana).catch(() => {})
    await ana.context().close()
    await beto.context().close()
  }
})

async function player(browser: Browser, baseURL: string | undefined, testInfo: TestInfo, name: string, main: unknown[]): Promise<Page> {
  const { userAgent, viewport } = testInfo.project.use
  const context = await browser.newContext({ baseURL, locale: 'es-AR', userAgent, viewport, serviceWorkers: 'block' })
  await context.addInitScript(
    ({ deck }) => {
      if (localStorage.getItem('ygo-probability-lab:v2')) return
      localStorage.setItem('ygo-lab:locale', 'es')
      localStorage.setItem('ygo-lab:mascots', '[]')
      localStorage.setItem('ygo-lab:sounds', 'off')
      localStorage.setItem('ygo-probability-lab:v2', deck)
    },
    { deck: deckState(`Deck de ${name}`, main) },
  )
  return context.newPage()
}

const hand = (page: Page) => page.getByRole('list', { name: 'Mano', exact: true }).getByRole('listitem')
const phaseChip = (page: Page) => page.getByRole('button', { name: /^Fases:/ })
const field = (page: Page, side: 'mine' | 'rival') =>
  side === 'mine' ? page.locator('[role=group][aria-label^="Zona"] [data-card-id]') : page.locator('[role=group][aria-label^="Rival, Zona"] [data-rival-card-id]')
const escapeRe = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Pasar de fase le pregunta al rival si va a hacer algo: el rival lo deja pasar. */
async function phase(page: Page, rival: Page, name: string) {
  await phaseChip(page).click()
  await page.getByRole('menuitem', { name: new RegExp(`^(Ir a |Fase actual: )?${name}`) }).click()
  await rival.getByRole('button', { name: 'Dejar pasar' }).click()
  await expect(phaseChip(page)).toHaveAccessibleName(`Fases: ${name}`)
}

/** Juega a la zona de magia y trampa la primera carta de la mano que está en `names`, con `action`, y devuelve cuál era. */
async function playFromHand(page: Page, names: ReadonlySet<string>, action: string): Promise<string> {
  const labels = await hand(page).evaluateAll((items) => items.map((item) => item.getAttribute('aria-label') ?? ''))
  const index = labels.findIndex((label) => names.has(label))
  expect(index, `una carta de ${[...names].join(', ')} en la mano (${labels.join(', ')})`).toBeGreaterThanOrEqual(0)
  await hand(page).nth(index).click()
  await page.getByRole('menuitem', { name: action, exact: true }).click()
  await page.getByRole('button', { name: /^Zona de magia y trampa \d: elegir$/ }).first().click()
  return labels[index]!
}

/** Sale del duelo por la X y, si pregunta, abandona. */
async function leave(page: Page) {
  await page.getByRole('button', { name: 'Salir del duelo', exact: true }).last().click()
  const confirm = page.getByRole('alertdialog').getByRole('button', { name: /^(Abandonar y perder|Salir|Cerrar la sala)$/ })
  if (await confirm.isVisible({ timeout: 5_000 }).catch(() => false)) await confirm.click()
}

/** Lo que scrollea en la página: el documento o cualquier caja con scroll vertical que tenga más contenido que alto (con su tamaño, para saber cuánto sobra). */
function scrollers(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    [document.scrollingElement!, ...document.querySelectorAll('*')]
      .filter((node) => (node === document.scrollingElement || /auto|scroll/.test(getComputedStyle(node).overflowY)) && node.scrollHeight > node.clientHeight + 1)
      .map((node) => `${node.tagName.toLowerCase()}${typeof node.className === 'string' && node.className ? `.${node.className.split(' ').slice(0, 3).join('.')}` : ''}: ${node.scrollHeight} > ${node.clientHeight}`),
  )
}
