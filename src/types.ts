type CardSource = 'manual' | 'ygoprodeck'
export type DeckFormat = 'unlimited' | 'tcg' | 'ocg' | 'goat' | 'edison' | 'genesys'
export type BanlistStatus = 'forbidden' | 'limited' | 'semi-limited' | 'unlimited'
export type CardOrigin = 'engine' | 'non_engine'
export type CardRole =
  | 'starter'
  | 'extender'
  | 'enabler'
  | 'searcher'
  | 'draw'
  | 'payoff'
  | 'recovery'
  | 'handtrap'
  | 'disruption'
  | 'boardbreaker'
  | 'floodgate'
  | 'brick'
  | 'garnet'
export type GroupKey =
  | { type: 'origin'; value: CardOrigin }
  | { type: 'role'; value: CardRole }
export type CardGroupKey = GroupKey
export type CardAttribute = 'DARK' | 'DIVINE' | 'EARTH' | 'FIRE' | 'LIGHT' | 'WATER' | 'WIND'
export type PatternKind = 'opening' | 'problem'
/** Por qué brilla una carta de la mesa: una salida o un problema de la mano (Lab) o, en un duelo, que podés hacer algo con ella (`can`), que su efecto se puede activar desde tu mano (`ready`), que se activa o se resuelve (`act`), o que es el tuyo que ataca mientras elegís a quién (`aim`): `app/card-glow.ts`. */
export type GlowKind = PatternKind | 'can' | 'ready' | 'act' | 'aim'
export type PatternLogic = 'all' | 'any'
export type ReusePolicy = 'allow' | 'forbid'
export type TurnContext = 'first' | 'second' | 'either'
export type TurnView = 'first' | 'second' | 'average'
export type PatternMatchMode = 'all' | 'any' | 'at-least'
export type HandPatternCategory = PatternKind
export type RequirementKind = 'include' | 'exclude'
export type RequirementSource = 'cards' | 'group' | 'attribute' | 'level' | 'type' | 'atk' | 'def'
export type CardType = 'monster' | 'spell' | 'trap'
export type Matcher =
  | { type: 'origin'; value: CardOrigin }
  | { type: 'role'; value: CardRole }
  | { type: 'card'; value: string }
  | { type: 'card_pool'; value: string[] }
  | { type: 'card_type'; value: CardType }
  | { type: 'attribute'; value: CardAttribute }
  | { type: 'level'; value: number }
  | { type: 'monster_type'; value: string }
  | { type: 'archetype'; value: string }
  | { type: 'atk'; value: number }
  | { type: 'def'; value: number }

export interface CardBanlistInfo {
  tcg: BanlistStatus | null
  ocg: BanlistStatus | null
  goat: BanlistStatus | null
}

export interface CardGenesysInfo {
  points: number | null
}

export interface ApiCardReference {
  ygoprodeckId: number
  cardType: string
  frameType: string
  description: string | null
  race: string | null
  attribute: string | null
  level: number | null
  linkValue: number | null
  /** La escala de Péndulo (0–13); sólo los monstruos de Péndulo la traen. */
  scale?: number | null
  /** Año de la primera salida (TCG u OCG) y formatos en los que está (`POOL_BITS`): los trae el catálogo, que se pide con `misc=yes`; no las cartas sueltas de una búsqueda. */
  year?: number | null
  pools?: number
  atk: string | null
  def: string | null
  archetype: string | null
  ygoprodeckUrl: string | null
  imageUrl: string | null
  imageUrlSmall: string | null
  banlist: CardBanlistInfo
  genesys: CardGenesysInfo
}

export interface CardEntry {
  id: string
  name: string
  copies: number
  source: CardSource
  apiCard: ApiCardReference | null
  origin: CardOrigin | null
  roles: CardRole[]
  needsReview: boolean
}

export interface PatternCondition {
  id: string
  matcher: Matcher | null
  quantity: number
  kind: RequirementKind
  distinct: boolean
}

interface Pattern {
  id: string
  name: string
  kind: PatternKind
  turnContext: TurnContext
  logic: PatternLogic
  minimumConditionMatches: number
  reusePolicy: ReusePolicy
  needsReview: boolean
  /** Id del catálogo si esta regla es la versión editada por el usuario de una genérica. */
  systemRuleId?: string | null
  /** Yendo 2º, la regla se evalúa con la mano inicial (sin la carta robada): p. ej. interacción del turno rival. */
  ignoresDraw?: boolean
  /** Salida que "rescata" las cartas que usa: dejan de contar en los problemas (p. ej. un Garnet que sirve en este combo). */
  rescuesCards?: boolean
  /** Sólo `false` apaga una regla propia: no entra en ninguna cuenta (las del sistema se apagan por id, en `disabledGenericRuleIds`). Ausente = prendida. */
  enabled?: boolean
  conditions: PatternCondition[]
}

export type PatternRequirement = PatternCondition
export type HandPattern = Pattern

export interface CalculatorState {
  deckSize: number
  handSize: number
  cards: CardEntry[]
  patterns: HandPattern[]
  /** Cuántas de las últimas cartas de la mano son robadas (0 o 1): las reglas que ignoran el robo no las ven. */
  drawnCards?: number
}

export interface ValidationIssue {
  level: 'error' | 'warning'
  message: string
}

export interface PatternProbability {
  patternId: string
  name: string
  kind: PatternKind
  requirementLabel: string
  probability: number
  matchingHands: number
  possible: boolean
}

export type HandSegment = 'clean' | 'withProblem' | 'noOpening'

/** Por grupo de manos, cuántas manos cumplen cada regla (mismo orden que patternResults). */
export type HandSegmentCounts = Record<HandSegment, number[]>

export interface CalculationSummary {
  totalProbability: number
  goodHands: number
  badProbability: number
  badHands: number
  neutralProbability: number
  neutralHands: number
  overlapProbability: number
  overlapHands: number
  totalHands: number
  patternResults: PatternProbability[]
  segmentPatternHands: HandSegmentCounts
  relevantCardCount: number
  otherCopies: number
}

export interface CalculationOutput {
  issues: ValidationIssue[]
  blockingIssues: ValidationIssue[]
  summary: CalculationSummary | null
}
