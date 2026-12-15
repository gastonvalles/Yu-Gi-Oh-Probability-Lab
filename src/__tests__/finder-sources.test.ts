import { afterEach, describe, expect, it } from 'vitest'

import type { Expansion, ExpansionCard } from '../app/card-prices'
import { META_DECKS } from '../app/meta'
import { getReplayEntries } from '../app/replays'
import { findDeckResults, findReplayResults } from '../components/shell/finder-decks'
import { buildBanlistsHash, readBanlistsHash } from '../app/banlists'
import { applyLocale, loadLocale } from '../i18n'
import { cardResult, findBanlistResults, findExpansionResults, findPrintResults, parseBanlistQuery, setCodePrefix } from '../components/shell/finder-sources'

const EXPANSIONS: Expansion[] = [
  { id: 1, name: 'Legend of Blue Eyes White Dragon', date: '2002-03-08', count: 126, code: 'LOB' },
  { id: 2, name: 'Metal Raiders', date: '2002-06-26', count: 100, code: 'MRD' },
  { id: 3, name: 'Legend of Blue Eyes White Dragon (25th Anniversary Edition)', date: '2023-01-01', count: 126, code: 'LOB' },
]

const card = (code: string, rarity: string, productId: number): ExpansionCard => ({ cardId: 1, name: 'Blue-Eyes White Dragon', code, rarity, edition: '1st Edition', market: 1, url: '', productId, variant: '' })

describe('el superbuscador: de dónde saca los resultados', () => {
  afterEach(() => applyLocale('es'))

  it('un deck de torneo se encuentra por quien lo jugó y lleva a su link directo', () => {
    const deck = META_DECKS.decks.find((candidate) => candidate.player) ?? META_DECKS.decks[0]!
    const found = findDeckResults(deck.player ?? deck.name, 100)

    expect(found.map((result) => result.id)).toContain(`deck:${deck.id}`)
    expect(found.find((result) => result.id === `deck:${deck.id}`)?.action).toEqual({ type: 'hash', hash: `#tournaments?deck=${deck.id}` })
    // Sin letras suficientes no hay nada que buscar.
    expect(findDeckResults('a')).toEqual([])
  })

  it('un replay se encuentra por sus jugadores y lleva a su video', () => {
    const entry = getReplayEntries()[0]

    if (!entry) {
      return
    }

    const found = findReplayResults(entry.players[0].name, 500)

    expect(found.map((result) => result.id)).toContain(`replay:${entry.video.id}`)
    expect(found[0]?.action).toMatchObject({ type: 'hash' })
  })

  it('un código es el prefijo y el guion; un nombre, no', () => {
    expect(setCodePrefix('LOB-EN001')).toBe('lob')
    expect(setCodePrefix(' sdbe-')).toBe('sdbe')
    expect(setCodePrefix('blue-eyes white')).toBeNull()
    expect(setCodePrefix('lob')).toBeNull()
  })

  it('una expansión se encuentra por nombre, año o código; con un código, sólo las de ese código', () => {
    expect(findExpansionResults(EXPANSIONS, 'metal').map((result) => result.label)).toEqual(['Metal Raiders'])
    expect(findExpansionResults(EXPANSIONS, '2023').map((result) => result.id)).toEqual(['set:3'])
    expect(findExpansionResults(EXPANSIONS, 'LOB-EN001').map((result) => result.id)).toEqual(['set:1', 'set:3'])
    expect(findExpansionResults(EXPANSIONS, 'metal')[0]?.action).toEqual({ type: 'hash', hash: '#expansions?set=2' })
  })

  it('una impresión se encuentra por el principio de su código y lleva a esa carta en su expansión', () => {
    const prints = [card('LOB-EN001', 'Ultra Rare', 11), card('LOB-EN002', 'Common', 12), card('LOB-EN010', 'Rare', 13)]
    const found = findPrintResults({ id: 1 }, prints, 'lob-en00')

    expect(found.map((result) => result.hint)).toEqual(['LOB-EN001 · Ultra Rare', 'LOB-EN002 · Common'])
    expect(found[0]?.action).toEqual({ type: 'hash', hash: '#expansions?set=1&print=11' })
    // Lo que no es un código no busca impresiones.
    expect(findPrintResults({ id: 1 }, prints, 'blue eyes')).toEqual([])
  })

  it('una carta se lista con su tipo y su arquetipo, y se abre en su detalle', () => {
    const dark = { ygoprodeckId: 46986414, name: 'Dark Magician', cardType: 'Normal Monster', archetype: 'Dark Magician' } as never

    expect(cardResult(dark)).toMatchObject({ id: 'card:46986414', label: 'Dark Magician', hint: 'Normal Monster · Dark Magician', action: { type: 'card' } })
  })

  it('una fecha de banlist lleva a esa lista en Banlists, escrita con números o con el nombre del mes, en los dos idiomas', () => {
    const ids = (query: string) => findBanlistResults(query).map((result) => result.id)

    expect(ids('banlist 2024-01')).toEqual(['banlist:tcg:2024-01-01', 'banlist:ocg:2024-01-01'])
    expect(ids('lista de prohibidas octubre 2023')).toEqual(['banlist:ocg:2023-10-01', 'banlist:tcg:2023-09-25'])
    // El mes en inglés también vale con la página en español.
    expect(ids('banlist tcg september 2023')).toEqual(['banlist:tcg:2023-09-25'])
    expect(ids('ocg 01/2024')).toEqual(['banlist:ocg:2024-01-01'])
    // El año solo: las de ese año, las más nuevas primero (hasta cuatro).
    expect(ids('banlist tcg 2024')).toEqual(['banlist:tcg:2024-12-09', 'banlist:tcg:2024-09-02', 'banlist:tcg:2024-04-15', 'banlist:tcg:2024-01-01'])

    const [first] = findBanlistResults('banlist tcg 2024-01')

    expect(first).toMatchObject({ group: 'Banlists', label: 'Banlist TCG · 1 de enero de 2024', icon: 'ban', action: { type: 'hash', hash: '#banlists?region=tcg&date=2024-01-01' } })
    expect(first?.hint).toMatch(/^\d+ cartas en la lista$/)
  })

  it('en inglés, con las palabras de la página en inglés', async () => {
    await loadLocale('en')
    applyLocale('en')

    expect(findBanlistResults('TCG forbidden list of October 2023').map((result) => result.id)).toEqual(['banlist:tcg:2023-09-25'])
    expect(findBanlistResults('tcg 2024-01')[0]?.label).toBe('Banlist TCG · January 1, 2024')
  })

  it('sin un año, o con palabras que no son de una banlist, no hay banlist', () => {
    expect(parseBanlistQuery('banlist')).toBeNull()
    expect(parseBanlistQuery('octubre')).toBeNull()
    expect(parseBanlistQuery('tin 2024')).toBeNull()
    expect(parseBanlistQuery('LOB-EN001')).toBeNull()
    expect(parseBanlistQuery('banlist 2024-13')).toBeNull()
    expect(parseBanlistQuery('1 de abril de 2024')).toEqual({ year: 2024, month: 4, region: null })
  })

  it('el link de una banlist se lee de vuelta sólo si la lista existe', () => {
    expect(readBanlistsHash(buildBanlistsHash({ region: 'ocg', date: '2024-01-01' }))).toEqual({ region: 'ocg', date: '2024-01-01' })
    expect(readBanlistsHash('#banlists?region=tcg&date=1999-01-01')).toBeNull()
    expect(readBanlistsHash('#banlists?region=goat&date=2024-01-01')).toBeNull()
    expect(readBanlistsHash('#expansions?set=1')).toBeNull()
  })
})
