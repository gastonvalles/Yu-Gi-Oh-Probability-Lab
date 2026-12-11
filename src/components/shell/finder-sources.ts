import { banlistsOf, buildBanlistsHash, formatBanlistDate, type BanlistRegion } from '../../app/banlists'
import { buildExpansionsHash, type Expansion, type ExpansionCard } from '../../app/card-prices'
import { formatInteger, normalizeSearchText } from '../../app/utils'
import { LOCALES, t } from '../../i18n'
import type { ApiCardSearchResult } from '../../ygoprodeck'
import type { IconName } from '../ui/Icon'

/** A dónde lleva un resultado del buscador: una pantalla o herramienta del menú (con lo escrito, si la herramienta lo usa), una carta o un link directo (`#tournaments?deck=…`). */
export type FinderAction = { type: 'select'; key: string; detail?: string } | { type: 'card'; card: ApiCardSearchResult } | { type: 'hash'; hash: string }

/** Un resultado de lo que no es una pantalla: la carta, el deck, la expansión, la impresión o el replay que se escribió. */
export interface FinderResult {
  /** Único en toda la lista (`card:46986414`, `deck:123`…). */
  id: string
  group: string
  label: string
  hint: string
  icon: IconName
  /** La carta, si el resultado es una (la fila muestra su arte en vez del ícono). */
  card?: ApiCardSearchResult
  action: FinderAction
}

/** Lo mínimo que se escribe para empezar a buscar fuera del menú (dos letras, como el buscador de cartas). */
export const FINDER_MIN_LENGTH = 2

export const words = (query: string): string[] => normalizeSearchText(query).split(' ').filter(Boolean)

// Los decks de torneo y los replays están en `finder-decks.ts`: traen los datos de los torneos y se cargan aparte.

/** El prefijo de un código de impresión («LOB» de «LOB-EN001» o de «lob-»), o `null` si lo escrito no parece uno. */
export function setCodePrefix(query: string): string | null {
  return /^([a-z0-9]{2,6})-[a-z0-9]*$/i.exec(query.trim())?.[1]?.toLowerCase() ?? null
}

/** Las expansiones que nombran lo escrito (su nombre, su código o su año) o cuyo código es el prefijo de lo escrito, las más nuevas primero (la lista ya viene así). */
export function findExpansionResults(expansions: readonly Expansion[], query: string, limit = 4): FinderResult[] {
  const wanted = words(query)
  const prefix = setCodePrefix(query)

  if (normalizeSearchText(query).length < FINDER_MIN_LENGTH) {
    return []
  }

  return expansions
    .filter((expansion) => (prefix !== null ? expansion.code.toLowerCase() === prefix : wanted.every((word) => normalizeSearchText(`${expansion.name} ${expansion.code} ${expansion.date}`).includes(word))))
    .slice(0, limit)
    .map((expansion) => ({
      id: `set:${expansion.id}`,
      group: t('shell.find.group.sets'),
      label: expansion.name,
      hint: [expansion.code, expansion.date.slice(0, 4), t('shell.find.setCards', { count: expansion.count })].filter(Boolean).join(' · '),
      icon: 'package',
      action: { type: 'hash', hash: `#expansions?set=${expansion.id}` },
    }))
}

/** Las impresiones de una expansión cuyo código empieza como lo escrito («LOB-EN00» → LOB-EN001…), a una pantalla de ver su rareza y su precio. */
export function findPrintResults(expansion: Pick<Expansion, 'id'>, cards: readonly ExpansionCard[], query: string, limit = 4): FinderResult[] {
  const code = normalizeSearchText(query.replace(/\s+/g, ''))

  if (setCodePrefix(query) === null || code.length < FINDER_MIN_LENGTH) {
    return []
  }

  return cards
    .filter((card) => normalizeSearchText(card.code).startsWith(code))
    .slice(0, limit)
    .map((card) => ({
      id: `print:${card.productId}`,
      group: t('shell.find.group.sets'),
      label: card.name,
      hint: [card.code, card.rarity].filter(Boolean).join(' · '),
      icon: 'package',
      action: { type: 'hash', hash: buildExpansionsHash({ expansion: expansion.id, print: card.productId }) },
    }))
}

/** Los meses en los dos idiomas, sin tildes («enero», «january»…): se escribe en el que sea, sin importar el de la página. */
const monthNames = (() => {
  let names: string[][] | null = null

  return (): string[][] =>
    (names ??= Array.from({ length: 12 }, (_, month) =>
      LOCALES.map((tag) => normalizeSearchText(new Intl.DateTimeFormat(tag, { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2000, month, 1))))),
    ))
})()

/** El mes (1 a 12) de una palabra: su nombre o el comienzo de su nombre, desde tres letras («oct», «sept»). */
function monthOf(word: string): number | null {
  if (word.length < 3 || !/^[a-z]+$/.test(word)) {
    return null
  }

  const at = monthNames().findIndex((names) => names.some((name) => name.startsWith(word)))

  return at < 0 ? null : at + 1
}

/** Una fecha con números: «2024», «2024-01», «2024/01/15», «01/2024» o «15/01/2024». El año va de 2000 a 2099. */
function dateOf(word: string): { year: number; month: number | null } | null {
  const yearFirst = /^(\d{4})(?:[-/.](\d{1,2}))?(?:[-/.]\d{1,2})?$/.exec(word)
  const yearLast = /^(?:\d{1,2}[-/.])?(\d{1,2})[-/.](\d{4})$/.exec(word)
  const year = Number(yearFirst?.[1] ?? yearLast?.[2])
  const monthText = yearFirst ? yearFirst[2] : yearLast?.[1]
  const month = monthText ? Number(monthText) : null

  return year >= 2000 && year <= 2099 && (month === null || (month >= 1 && month <= 12)) ? { year, month } : null
}

/** Lo que pide una búsqueda de banlist:el año, el mes si lo dice y la región si la nombra. */
interface BanlistQuery {
  year: number
  month: number | null
  region: BanlistRegion | null
}

/**
 * Lee una fecha de banlist en lo escrito: «banlist 2024-01», «lista de prohibidas octubre 2023», «ocg 2019», «01/2024». Hace falta un año; el resto de las palabras tiene que ser una
 * fecha (el mes con número o con nombre, el día), la región o palabras de banlist (`shell.find.kw.banlists` y `shell.find.kw.banlistDate`): con cualquier otra cosa no es una banlist.
 */
export function parseBanlistQuery(query: string): BanlistQuery | null {
  const allowed = new Set(words(`${t('shell.find.kw.banlists')} ${t('shell.find.kw.banlistDate')} banlist banlists lflist`))
  let year: number | null = null
  let month: number | null = null
  let region: BanlistRegion | null = null

  for (const word of words(query)) {
    const numeric = dateOf(word)

    if (numeric) {
      year = numeric.year
      month = numeric.month ?? month
    } else if (word === 'tcg' || word === 'ocg') {
      region = word
    } else if (/^\d{1,2}$/.test(word) && Number(word) >= 1 && Number(word) <= 31) {
      // El día de «1 de abril de 2024»: la lista se elige por el mes.
    } else if (monthOf(word) !== null) {
      month = monthOf(word)
    } else if (!word.split('-').every((part) => allowed.has(part))) {
      return null
    }
  }

  return year === null ? null : { year, month, region }
}

/**
 * Las banlists de la fecha escrita (`parseBanlistQuery`), a un toque de abrirlas en Banlists. Con mes, la que entró en vigencia ese mes o, si ninguna, la que regía entonces;
 * con el año solo, las de ese año, las más nuevas primero. Sin región, las de las dos.
 */
export function findBanlistResults(query: string, limit = 4): FinderResult[] {
  const wanted = parseBanlistQuery(query)

  if (!wanted) {
    return []
  }

  const { year, month } = wanted
  const prefix = month === null ? String(year) : `${year}-${String(month).padStart(2, '0')}`
  const regions: BanlistRegion[] = wanted.region ? [wanted.region] : ['tcg', 'ocg']
  const found = regions.flatMap((region) => {
    const lists = banlistsOf(region)
    const exact = lists.filter((list) => list.date.startsWith(prefix))

    // Un mes sin lista nueva: la que regía ese mes (la más nueva que ya había entrado en vigencia al terminarlo).
    return exact.length > 0 || month === null ? exact : lists.filter((list) => list.date <= `${prefix}-31`).slice(0, 1)
  })

  return found
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, limit)
    .map((list) => {
      const count = list.forbidden.length + list.limited.length + list.semiLimited.length

      return {
        id: `banlist:${list.region}:${list.date}`,
        group: t('shell.find.group.banlists'),
        label: t('shell.find.banlist', { region: list.region.toUpperCase(), date: formatBanlistDate(list.date) }),
        hint: t('catalog.banlists.fullSummary', { count, n: formatInteger(count) }),
        icon: 'ban',
        action: { type: 'hash', hash: buildBanlistsHash(list) },
      }
    })
}

/** Una carta de la búsqueda por nombre (o por código de YGOPRODeck): al tocarla se abre su detalle. */
export function cardResult(card: ApiCardSearchResult): FinderResult {
  return {
    id: `card:${card.ygoprodeckId}`,
    group: t('shell.find.group.cards'),
    label: card.name,
    hint: [card.cardType, card.archetype].filter(Boolean).join(' · '),
    icon: 'search',
    card,
    action: { type: 'card', card },
  }
}
