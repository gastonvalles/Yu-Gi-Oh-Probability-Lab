import { useEffect, useState } from 'react'

import { Badge } from '../ui/Badge'
import { Callout } from '../ui/Callout'
import { Card } from '../ui/Card'
import { cx } from '../ui/cx'
import { EmptyState } from '../ui/EmptyState'
import { Heading } from '../ui/Heading'
import { Icon } from '../ui/Icon'
import { SectionHeader } from '../ui/SectionHeader'
import { Skeleton } from '../ui/Skeleton'
import { TONE, type Tone } from '../ui/tone'
import { supportText } from '../ui/typography'

/**
 * `/ti`: el monitor del departamento de TI en tiempo real: los agentes, la cola del gate y el último QA (sólo en `npm run dev`, `App.tsx`).
 * Sólo lectura: pide `/api/ti/state` cada segundo (`tools/ti/state.mjs` reduce `events.jsonl`). El tablero de cards es Trello, no esto.
 * Herramienta interna, en español y sin traducir.
 */

type Status = 'working' | 'idle' | 'done'
interface Agent {
  id: string
  type: string | null
  role: string | null
  card: string | null
  description: string | null
  status: Status
  tool: string | null
  target: string | null
  seconds: number | null
}
interface Run {
  t?: string
  status: string
  branch?: string
  sha?: string
  ms?: number
  failed?: string[]
}
interface TiState {
  agents: Agent[]
  jefe: Agent | null
  gate: { queue: string[]; running: { branch: string; step: string | null }[]; last: Run | null }
  qa: Run | null
}

// i18n-ignore: herramienta interna, sólo en desarrollo (todo el bloque de textos)
const COPY = {
  title: 'Departamento de TI', devTool: 'herramienta de desarrollo', // i18n-ignore: herramienta interna, sólo en desarrollo
  working: 'Trabajando', idle: 'Inactivos', done: 'Terminaron', gate: 'Cola del gate', gateEmpty: 'La cola está vacía.', queued: 'En cola', running: 'Corriendo', // i18n-ignore: herramienta interna, sólo en desarrollo
  lastGate: 'Último gate', qa: 'Último QA en producción', qaEmpty: 'Todavía no corrió.', failedTests: 'Fallaron', // i18n-ignore: herramienta interna, sólo en desarrollo
  team: 'Equipo', teamEmpty: 'Ningún agente mandó eventos todavía.', jefe: 'Jefe', noTool: 'Sin herramientas todavía', // i18n-ignore: herramienta interna, sólo en desarrollo
  emptyTitle: 'Todavía no hay actividad', // i18n-ignore: herramienta interna, sólo en desarrollo
  emptyBody: 'Los eventos llegan por los hooks (docs/departamento-ti.md); el tablero de cards está en Trello.', // i18n-ignore: herramienta interna, sólo en desarrollo
  offline: 'No se pudo leer /api/ti/state', offlineBody: 'Fijate que npm run dev siga corriendo; se reintenta solo cada segundo.', // i18n-ignore: herramienta interna, sólo en desarrollo
  status: { working: 'trabajando', idle: 'inactivo', done: 'terminó' } satisfies Record<Status, string>, // i18n-ignore: herramienta interna, sólo en desarrollo
  pass: 'pasó', fail: 'falló', // i18n-ignore: herramienta interna, sólo en desarrollo
  ago: (s: number | null) => (s === null ? '' : s < 60 ? `hace ${s} s` : s < 3600 ? `hace ${Math.floor(s / 60)} min` : `hace ${Math.floor(s / 3600)} h`), // i18n-ignore: herramienta interna, sólo en desarrollo
}

const STATUS_TONE: Record<Status, Tone> = { working: 'success', idle: 'warning', done: 'neutral' }

/** Pide la foto cada segundo, sin pedidos encimados. `failed` queda prendido hasta que una vuelta salga bien. */
function useTiState() {
  const [state, setState] = useState<TiState | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let alive = true
    let timer = 0
    const tick = async () => {
      try {
        const response = await fetch('/api/ti/state', { cache: 'no-store' })
        if (!response.ok) throw new Error(String(response.status))
        const next = (await response.json()) as TiState
        if (alive) {
          setState(next)
          setFailed(false)
        }
      } catch {
        if (alive) setFailed(true)
      }
      if (alive) timer = window.setTimeout(tick, 1000)
    }

    void tick()
    return () => {
      alive = false
      window.clearTimeout(timer)
    }
  }, [])

  return { state, failed }
}

export default function TiDashboard() {
  const { state, failed } = useTiState()

  useEffect(() => {
    const previous = document.title
    document.title = `TI · YGOUltraLab`
    return () => {
      document.title = previous
    }
  }, [])

  const empty = state && !state.agents.length && !state.jefe && !state.qa && !state.gate.last && !state.gate.running.length && !state.gate.queue.length

  return (
    <div className="min-h-dvh w-full min-w-0 bg-transparent text-foreground">
      <header className="sticky top-0 z-40 border-b border-border-subtle bg-background">
        <div className="mx-auto flex max-w-content flex-wrap items-center gap-x-4 gap-y-2 px-gutter py-3 min-[1101px]:px-6">
          <Icon name="columns" size={22} className="text-primary-soft" />
          <Heading level="page" as="h1">
            {COPY.title}
          </Heading>
          <Badge tone="warning" shape="tag">
            {COPY.devTool}
          </Badge>
        </div>
      </header>

      <main aria-busy={!state && !failed} className="mx-auto grid w-full min-w-0 max-w-content gap-8 px-gutter pb-16 pt-6 min-[1101px]:px-6">
        {failed ? (
          <Callout tone="danger" title={COPY.offline}>
            {COPY.offlineBody}
          </Callout>
        ) : null}
        {!state ? (
          failed ? null : (
            <div className="grid gap-4">
              <Skeleton radius="panel" className="h-32" />
              <Skeleton radius="panel" className="h-48" />
            </div>
          )
        ) : empty ? (
          <EmptyState icon="columns" title={COPY.emptyTitle}>
            {COPY.emptyBody}
          </EmptyState>
        ) : (
          <Board state={state} />
        )}
      </main>
    </div>
  )
}

function Board({ state }: { state: TiState }) {
  const team = [...(state.jefe ? [state.jefe] : []), ...state.agents]
  const count = (status: Status) => team.filter((agent) => agent.status === status).length

  return (
    <>
      <Card as="section" aria-label={COPY.team} className="grid gap-4">
        <dl className="m-0 grid grid-cols-3 gap-x-4 gap-y-3">
          <Stat label={COPY.working} value={count('working')} tone={count('working') ? 'success' : undefined} />
          <Stat label={COPY.idle} value={count('idle')} tone={count('idle') ? 'warning' : undefined} />
          <Stat label={COPY.done} value={count('done')} />
        </dl>
      </Card>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 min-[1101px]:grid-cols-2">
        <GatePanel gate={state.gate} />
        <Card as="section" className="grid content-start gap-3">
          <SectionHeader as="h2" icon="compass" title={COPY.qa} />
          {state.qa ? <RunLine run={state.qa} label={state.qa.sha?.slice(0, 7) ?? ''} /> : <p className={supportText}>{COPY.qaEmpty}</p>}
          {state.qa?.failed?.length ? (
            <p className="m-0 text-micro text-danger-soft [overflow-wrap:anywhere]">
              {COPY.failedTests}: {state.qa.failed.join(', ')}
            </p>
          ) : null}
        </Card>
      </div>

      <section className="grid gap-4" aria-labelledby="ti-team">
        <SectionHeader as="h2" icon="user" title={<span id="ti-team">{COPY.team}</span>} />
        {team.length ? (
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 min-[1101px]:grid-cols-4">
            {team.map((agent) => (
              <AgentCard key={agent.id} agent={agent} />
            ))}
          </div>
        ) : (
          <p className={supportText}>{COPY.teamEmpty}</p>
        )}
      </section>
    </>
  )
}

function Stat({ label, value, tone }: { label: string; value: number | string; tone?: Tone }) {
  return (
    <div className="grid gap-0.5">
      <dt className="text-micro text-muted">{label}</dt>
      <dd className={cx('m-0 text-title font-semibold tabular-nums', tone ? TONE[tone].text : 'text-foreground')}>{value}</dd>
    </div>
  )
}

function RunLine({ run, label }: { run: Run; label: string }) {
  const ok = run.status === 'pass'

  return (
    <div className="flex flex-wrap items-center gap-2 text-body">
      <Badge tone={ok ? 'success' : 'danger'} dot>
        {ok ? COPY.pass : COPY.fail}
      </Badge>
      <span className="min-w-0 font-mono text-micro text-muted [overflow-wrap:anywhere]">{label}</span>
      {run.ms ? <span className="text-micro tabular-nums text-muted">{Math.round(run.ms / 1000)} s</span> : null}
    </div>
  )
}

function GatePanel({ gate }: { gate: TiState['gate'] }) {
  const idle = !gate.running.length && !gate.queue.length

  return (
    <Card as="section" className="grid content-start gap-3">
      <SectionHeader as="h2" icon="lock" title={COPY.gate} />
      {idle ? <p className={supportText}>{COPY.gateEmpty}</p> : null}
      {gate.running.map((run) => (
        <div key={run.branch} className="flex flex-wrap items-center gap-2">
          <Badge tone="info" dot>
            {COPY.running}
          </Badge>
          <span className="font-mono text-micro text-foreground [overflow-wrap:anywhere]">{run.branch}</span>
          {run.step ? <span className="text-micro text-muted">{run.step}</span> : null}
        </div>
      ))}
      {gate.queue.length ? (
        <div className="grid gap-1">
          <Heading level="kicker">{COPY.queued}</Heading>
          <ol className="m-0 grid list-inside list-decimal gap-1 p-0 font-mono text-micro text-muted">
            {gate.queue.map((branch) => (
              <li key={branch} className="[overflow-wrap:anywhere]">
                {branch}
              </li>
            ))}
          </ol>
        </div>
      ) : null}
      {gate.last ? (
        <div className="grid gap-1 border-t border-border-subtle pt-3">
          <Heading level="kicker">{COPY.lastGate}</Heading>
          <RunLine run={gate.last} label={gate.last.branch ?? ''} />
        </div>
      ) : null}
    </Card>
  )
}

function AgentCard({ agent }: { agent: Agent }) {
  const isJefe = agent.id === 'jefe'

  return (
    <Card as="article" padding="sm" className={cx('grid content-start gap-2', agent.status === 'done' && 'opacity-70')}>
      <div className="flex items-start justify-between gap-2">
        <Heading level="card" className="[overflow-wrap:anywhere]">
          {isJefe ? COPY.jefe : (agent.role ?? agent.type ?? agent.id)}
        </Heading>
        <Badge tone={STATUS_TONE[agent.status]} dot={agent.status === 'working'} className="shrink-0">
          {COPY.status[agent.status]}
        </Badge>
      </div>
      {agent.card || agent.description ? (
        <p className="m-0 text-micro text-muted [overflow-wrap:anywhere]">
          {agent.card ? <span className="font-semibold text-info-soft">{agent.card}</span> : null} {agent.description?.replace(/^TI-\d+\s*[:·-]?\s*/, '')}
        </p>
      ) : null}
      <p className="m-0 font-mono text-micro text-soft [overflow-wrap:anywhere]">{agent.tool ? `${agent.tool} · ${agent.target ?? ''}` : COPY.noTool}</p>
      <p className="m-0 text-micro tabular-nums text-muted">{COPY.ago(agent.seconds)}</p>
    </Card>
  )
}
