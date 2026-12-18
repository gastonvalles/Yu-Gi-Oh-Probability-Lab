import { EASE_GOLPE, EASE_GRAVEDAD_CAIDA, EASE_GRAVEDAD_SUBIDA, EASE_IN_OUT, EASE_OUT, EASE_OUT_BACK, EASE_OUT_MIRROR, EASE_RESPIRAR, EASE_SNAP, UI_ANIMATION_MS } from './motion'

/**
 * Las animaciones con nombre (2026-12-11, Motion 5/5): lo que antes eran los `@keyframes` y las `--animate-*` de `index.css` y `foil.css`, ahora cuadros que corre `motion`
 * (`app/named-motion.ts`). Un elemento lleva la clase `anim-<nombre>` (con las variantes de Tailwind adelante: `motion-safe:`, `fx-lite:`, `after:`…) y el motor la corre.
 * Los cuadros son los de CSS: cada tramo lleva su curva (`easing` del cuadro o, si no tiene, la de la animación, como `animation-timing-function`). Un cuadro que falta al
 * principio o al final sale de lo que se ve. `fill` es el de CSS; `reduced`, lo que corre con movimiento reducido en su lugar (las que entran y salen: un fundido corto).
 */

export interface Named {
  frames: Keyframe[]
  /** Duración de cada vuelta (ms). */
  ms: number
  /** La curva de cada tramo (`'entrada'`: la de entrar, `--ease-entrada`, que con «Efectos: Livianos» no se pasa). */
  easing: string
  delay?: number
  iterations?: number
  fill?: 'forwards' | 'backwards' | 'both'
  /** Ida y vuelta (`alternate`). */
  alternate?: boolean
  reduced?: Named
}

const shimmer: Keyframe[] = [{ offset: 0, transform: 'translateX(-100%)' }, { offset: 1, transform: 'translateX(100%)' }]
const shine: Keyframe[] = [{ offset: 0, translate: '-130% 0' }, { offset: 0.6, translate: '-130% 0' }, { offset: 1, translate: '430% 0' }]
const pulse: Keyframe[] = [{ offset: 0.5, opacity: '0.5' }]
const toastIn: Keyframe[] = [{ offset: 0, opacity: '0', transform: 'translateY(1.5rem)' }, { offset: 0.3, opacity: '1' }]
const navScrim: Keyframe[] = [{ offset: 0, opacity: '0' }, { offset: 1, opacity: '1' }]
/** `nav-scrim` al revés (`reverse` de CSS): los cuadros dados vuelta y la curva espejada. */
const navScrimOut: Keyframe[] = [{ offset: 0, opacity: '1' }, { offset: 1, opacity: '0' }]
const toastOut: Keyframe[] = [{ offset: 1, opacity: '0', transform: 'translateY(1.5rem)' }]
const fabPulse: Keyframe[] = [{ offset: 0, opacity: '0.35', transform: 'scale(1)' }, { offset: 1, opacity: '0', transform: 'scale(1.4)' }]
const mascotDrop: Keyframe[] = [{ offset: 0, transform: 'translateY(-10px) scale(1.06, 0.94)' }, { offset: 0.45, transform: 'translateY(3px) scale(0.94, 1.06)' }, { offset: 0.75, transform: 'translateY(-2px) scale(1.02, 0.98)' }, { offset: 1, transform: 'none' }]
const marchingAnts: Keyframe[] = [{ offset: 1, backgroundPosition: '9px 0, -9px 100%, 0 -9px, 100% 9px' }]
const cardArmed: Keyframe[] = [{ offset: 0.5, transform: 'scale(1.06)' }]
const stepIn: Keyframe[] = [{ offset: 0, opacity: '0' }, { offset: 1, opacity: '1' }]
const pop: Keyframe[] = [{ offset: 0, opacity: '0', transform: 'scale(0.7)' }, { offset: 1, opacity: '1', transform: 'scale(1)' }]
const linger: Keyframe[] = [{ offset: 0, opacity: '0', transform: 'translateY(0) scale(0.7)', easing: EASE_SNAP }, { offset: 0.1, opacity: '1', transform: 'translateY(0) scale(1)' }, { offset: 0.85, opacity: '1', transform: 'translateY(0) scale(1)', easing: EASE_OUT }, { offset: 1, opacity: '0', transform: 'translateY(-4px) scale(1)' }]
const cardIn: Keyframe[] = [{ offset: 0, opacity: '0', transform: 'translateY(6px) scale(0.9)' }]
const flipHint: Keyframe[] = [{ offset: 0, opacity: '0', transform: 'translateY(6px)' }, { offset: 0.1, opacity: '1', transform: 'none' }, { offset: 0.8, opacity: '1', transform: 'none' }, { offset: 1, opacity: '0', transform: 'none' }]
const tossHop: Keyframe[] = [{ offset: 0, transform: 'translateY(0)', easing: EASE_GRAVEDAD_SUBIDA }, { offset: 0.45, transform: 'translateY(-4rem)', easing: EASE_GRAVEDAD_CAIDA }, { offset: 0.72, transform: 'translateY(0)', easing: EASE_GRAVEDAD_SUBIDA }, { offset: 0.86, transform: 'translateY(-0.9rem)', easing: EASE_GRAVEDAD_CAIDA }, { offset: 1, transform: 'translateY(0)' }]
const tossShadow: Keyframe[] = [{ offset: 0, transform: 'scale(1)', opacity: '0.55', easing: EASE_GRAVEDAD_SUBIDA }, { offset: 0.45, transform: 'scale(0.5)', opacity: '0.2', easing: EASE_GRAVEDAD_CAIDA }, { offset: 0.72, transform: 'scale(1)', opacity: '0.55', easing: EASE_GRAVEDAD_SUBIDA }, { offset: 0.86, transform: 'scale(0.85)', opacity: '0.4', easing: EASE_GRAVEDAD_CAIDA }, { offset: 1, transform: 'scale(1)', opacity: '0.55' }]
const coinSpin: Keyframe[] = [{ offset: 0, transform: 'rotateY(0deg)' }, { offset: 1, transform: 'rotateY(var(--coin-turns))' }]
const rpsReveal: Keyframe[] = [{ offset: 0, opacity: '0', transform: 'translateY(0) scale(0.5)' }, { offset: 0.12, opacity: '1', transform: 'translateY(0) scale(1)' }, { offset: 0.24, transform: 'translateY(-14px) rotate(-8deg)' }, { offset: 0.36, transform: 'translateY(0) rotate(0deg)' }, { offset: 0.48, transform: 'translateY(-14px) rotate(8deg)' }, { offset: 0.6, transform: 'translateY(0) rotate(0deg)' }, { offset: 0.72, transform: 'translateY(-14px) rotate(-8deg)' }, { offset: 0.86, transform: 'translateY(0) rotate(0deg) scale(1.18)' }, { offset: 1, transform: 'translateY(0) rotate(0deg) scale(1)' }]
const dieSpin: Keyframe[] = [{ offset: 0, transform: 'rotateX(0deg) rotateY(0deg)' }, { offset: 1, transform: 'rotateX(var(--die-x)) rotateY(var(--die-y))' }]
const tossBounce: Keyframe[] = [{ offset: 0, transform: 'translateY(0)', easing: EASE_GRAVEDAD_SUBIDA }, { offset: 0.2, transform: 'translateY(-4rem)', easing: EASE_GRAVEDAD_CAIDA }, { offset: 0.35, transform: 'translateY(0)', easing: EASE_GRAVEDAD_SUBIDA }, { offset: 0.45, transform: 'translateY(-1.04rem)', easing: EASE_GRAVEDAD_CAIDA }, { offset: 0.52, transform: 'translateY(0)', easing: EASE_GRAVEDAD_SUBIDA }, { offset: 0.61, transform: 'translateY(-0.68rem)', easing: EASE_GRAVEDAD_CAIDA }, { offset: 0.66, transform: 'translateY(0)', easing: EASE_GRAVEDAD_SUBIDA }, { offset: 0.75, transform: 'translateY(-0.28rem)', easing: EASE_GRAVEDAD_CAIDA }, { offset: 0.85, transform: 'translateY(0)' }, { offset: 1, transform: 'translateY(0)' }]
const tossBounceShadow: Keyframe[] = [{ offset: 0, transform: 'scale(1)', opacity: '0.55', easing: EASE_GRAVEDAD_SUBIDA }, { offset: 0.2, transform: 'scale(0.5)', opacity: '0.2', easing: EASE_GRAVEDAD_CAIDA }, { offset: 0.35, transform: 'scale(1)', opacity: '0.55', easing: EASE_GRAVEDAD_SUBIDA }, { offset: 0.45, transform: 'scale(0.87)', opacity: '0.46', easing: EASE_GRAVEDAD_CAIDA }, { offset: 0.52, transform: 'scale(1)', opacity: '0.55', easing: EASE_GRAVEDAD_SUBIDA }, { offset: 0.61, transform: 'scale(0.92)', opacity: '0.49', easing: EASE_GRAVEDAD_CAIDA }, { offset: 0.66, transform: 'scale(1)', opacity: '0.55', easing: EASE_GRAVEDAD_SUBIDA }, { offset: 0.75, transform: 'scale(0.97)', opacity: '0.53', easing: EASE_GRAVEDAD_CAIDA }, { offset: 0.85, transform: 'scale(1)', opacity: '0.55' }, { offset: 1, transform: 'scale(1)', opacity: '0.55' }]
const feelRing: Keyframe[] = [{ offset: 0, scale: '0.5', opacity: '0.95' }, { offset: 1, scale: '1.8', opacity: '0' }]
const feelFlash: Keyframe[] = [{ offset: 0, scale: '0.6', opacity: '0' }, { offset: 0.25, opacity: '1' }, { offset: 1, scale: '1.5', opacity: '0' }]
const resultSlam: Keyframe[] = [{ offset: 0, scale: '3', opacity: '0' }, { offset: 0.47, scale: '0.9', opacity: '1' }, { offset: 1, scale: '1', opacity: '1' }]
/** El final con «Efectos: Livianos»: la palabra crece de 1,5 a 1 apareciendo; el porqué y los botones suben medio rem apareciendo (antes, transiciones de CSS con `starting:`). */
const resultGrow: Keyframe[] = [{ offset: 0, scale: '1.5', opacity: '0' }, { offset: 1, scale: '1', opacity: '1' }]
const resultRise: Keyframe[] = [{ offset: 0, translate: '0 0.5rem', opacity: '0' }, { offset: 1, translate: '0 0', opacity: '1' }]
const letterSlide: Keyframe[] = [{ offset: 0, translate: '-0.5em 0', opacity: '0' }, { offset: 1, translate: '0 0', opacity: '1' }]
const ruleIn: Keyframe[] = [{ offset: 0, opacity: '0', transform: 'translateY(14px) scale(0.8)' }, { offset: 1, opacity: '1', transform: 'translateY(0) scale(1)' }]
const reactionPress: Keyframe[] = [{ offset: 0, transform: 'scale(1)' }, { offset: 0.4, transform: 'scale(1.28) rotate(-8deg)' }, { offset: 1, transform: 'scale(1)' }]
const reactionRise: Keyframe[] = [{ offset: 0, opacity: '1', transform: 'translate(-50%, 0) scale(1)' }, { offset: 1, opacity: '0', transform: 'translate(-50%, -4.5rem) scale(1.8)' }]
const turnBlink: Keyframe[] = [{ offset: 0, opacity: '1' }, { offset: 0.5, opacity: '0.2' }, { offset: 1, opacity: '1' }]
const messageIn: Keyframe[] = [{ offset: 0, opacity: '0', transform: 'translateY(10px) scale(0.94)' }, { offset: 1, opacity: '1', transform: 'none' }]
const sheetIn: Keyframe[] = [{ offset: 0, opacity: '0', transform: 'translateY(1.5rem)' }, { offset: 0.3, opacity: '1' }, { offset: 1, opacity: '1', transform: 'translateY(0)' }]
const cardGlow: Keyframe[] = [{ offset: 0, filter: 'brightness(1.35)' }, { offset: 0.35, filter: 'brightness(1.35)' }, { offset: 1, filter: 'brightness(1)' }]
const cardActivateCenter: Keyframe[] = [{ offset: 0, opacity: 'var(--stage-entered, 0)', transform: 'scale(calc(0.55 + 0.45 * var(--stage-entered, 0)))' }, { offset: 0.22, opacity: '1', transform: 'scale(1)' }, { offset: 0.72, opacity: '1', transform: 'scale(1)' }, { offset: 1, opacity: '0', transform: 'scale(1.1)' }]
const cardActivateLinger: Keyframe[] = [{ offset: 0, opacity: 'var(--stage-entered, 0)', transform: 'scale(calc(0.55 + 0.45 * var(--stage-entered, 0)))' }, { offset: 0.08, opacity: '1', transform: 'scale(1)' }, { offset: 0.88, opacity: '1', transform: 'scale(1)' }, { offset: 1, opacity: '0', transform: 'scale(1.04)' }]
const pileDraw: Keyframe[] = [{ offset: 0, transform: 'translate(0, 0) rotate(0deg)' }, { offset: 0.4, transform: 'translate(-8px, -12px) rotate(-8deg)' }, { offset: 1, transform: 'translate(0, 0) rotate(0deg)' }]
const holdPress: Keyframe[] = [{ offset: 1, scale: '0.93' }]
const fxFrameIn: Keyframe[] = [{ offset: 0, opacity: '0' }]
/** La luz de la carta que resuelve su eslabón (#70): aparece y crece de 0,96 a 1 (`scale`, que se suma al giro de la carta acostada). */
const chainSolveIn: Keyframe[] = [{ offset: 0, opacity: '0', scale: '0.96' }, { offset: 1, opacity: '1', scale: '1' }]
const chipDrop: Keyframe[] = [{ offset: 0, opacity: '0', transform: 'translateY(-10px) scale(0.6)' }, { offset: 0.55, opacity: '1', transform: 'translateY(1px) scale(1.1)' }]
const chipRise: Keyframe[] = [{ offset: 0, opacity: '0', transform: 'translateY(10px) scale(0.6)' }, { offset: 0.55, opacity: '1', transform: 'translateY(-1px) scale(1.1)' }]
const fxOrbit: Keyframe[] = [{ offset: 1, rotate: '360deg' }]
const fxShine: Keyframe[] = [{ offset: 0, transform: 'translateX(-140%) skewX(-20deg)' }, { offset: 1, transform: 'translateX(140%) skewX(-20deg)' }]
const fxLock: Keyframe[] = [{ offset: 0, opacity: '0', transform: 'scale(2.3) rotate(-80deg)' }, { offset: 0.55, opacity: '1', transform: 'scale(0.92) rotate(8deg)' }, { offset: 1, opacity: '1', transform: 'scale(1) rotate(0deg)' }]
const fxPing: Keyframe[] = [{ offset: 0, opacity: '0.95', transform: 'scale(0.5)' }, { offset: 1, opacity: '0', transform: 'scale(2.4)' }]
const fxSpin: Keyframe[] = [{ offset: 1, transform: 'rotate(360deg)' }]
const fxFlash: Keyframe[] = [{ offset: 0, opacity: '0', transform: 'scale(0.5)' }, { offset: 0.28, opacity: '1', transform: 'scale(1.05)' }, { offset: 1, opacity: '0', transform: 'scale(1.5)' }]
const fxShock: Keyframe[] = [{ offset: 0, opacity: '1', transform: 'scale(0.85)' }, { offset: 1, opacity: '0', transform: 'scale(2.2)' }]
const fxSpark: Keyframe[] = [{ offset: 0, opacity: '1', transform: 'translate(0, 0) scale(1) rotate(45deg)' }, { offset: 1, opacity: '0', transform: 'translate(var(--dx), var(--dy)) scale(0.2) rotate(225deg)' }]
const fxBeam: Keyframe[] = [{ offset: 0, opacity: '1', transform: 'scaleX(0)' }, { offset: 0.35, opacity: '1', transform: 'scaleX(1)' }, { offset: 1, opacity: '0', transform: 'scaleX(1) scaleY(0.25)' }]
const fxBlade: Keyframe[] = [{ offset: 0, opacity: '0', transform: 'translateX(0) scale(0.7)' }, { offset: 0.06, opacity: '1', transform: 'translateX(0) scale(1)', easing: EASE_IN_OUT }, { offset: 0.33, opacity: '1', transform: 'translateX(var(--len)) scale(1.1)' }, { offset: 1, opacity: '0', transform: 'translateX(var(--len)) scale(1.9)' }]
const chevrons: Keyframe[] = [{ offset: 1, translate: '30px 0' }]
const fxStage: Keyframe[] = [{ offset: 0, opacity: '0', transform: 'scale(0.4)' }, { offset: 0.25, opacity: '1' }, { offset: 1, opacity: '0', transform: 'scale(2)' }]
const fxFlipIn: Keyframe[] = [{ offset: 0, transform: 'rotateY(180deg)' }, { offset: 1, transform: 'rotateY(0deg)' }]
const fxZone: Keyframe[] = [{ offset: 0, opacity: '0' }, { offset: 0.15, opacity: '1' }, { offset: 0.7, opacity: '1' }, { offset: 1, opacity: '0' }]
const matDiamond: Keyframe[] = [{ offset: 0, opacity: '0.55', scale: '0.85' }, { offset: 0.5, opacity: '1', scale: '1.1' }, { offset: 1, opacity: '0.55', scale: '0.85' }]
const plateIn: Keyframe[] = [{ offset: 0, opacity: '0', transform: 'scale(0.7) rotate(-8deg)' }, { offset: 0.6, opacity: '1', transform: 'scale(1.05) rotate(0deg)' }, { offset: 1, opacity: '1', transform: 'scale(1) rotate(0deg)' }]
const bannerVeil: Keyframe[] = [{ offset: 0, opacity: '0' }, { offset: 0.12, opacity: '1' }, { offset: 0.78, opacity: '1' }, { offset: 1, opacity: '0' }]
const bannerRise: Keyframe[] = [{ offset: 0, opacity: '0', transform: 'translateY(0.75rem) scale(0.96)' }, { offset: 1, opacity: '1', transform: 'translateY(0) scale(1)' }]
const lethalFlash: Keyframe[] = [{ offset: 0, opacity: '0', transform: 'scale(0.2)' }, { offset: 0.14, opacity: '1', transform: 'scale(1)' }, { offset: 1, opacity: '0', transform: 'scale(1.7)' }]
const lethalRay: Keyframe[] = [{ offset: 0, opacity: '1', transform: 'scaleY(0)' }, { offset: 0.35, opacity: '1', transform: 'scaleY(1)' }, { offset: 1, opacity: '0', transform: 'scaleY(1.15)' }]
const lethalNumber: Keyframe[] = [{ offset: 0, opacity: '0', transform: 'scale(2.4)' }, { offset: 0.16, opacity: '1', transform: 'scale(1.6)' }, { offset: 0.82, opacity: '1', transform: 'scale(1.45)' }, { offset: 1, opacity: '0', transform: 'scale(1.4)' }]
const splitA: Keyframe[] = [{ offset: 1, opacity: '0', transform: 'translate(-22px, 6px) rotate(-10deg)' }]
const splitB: Keyframe[] = [{ offset: 1, opacity: '0', transform: 'translate(22px, 6px) rotate(10deg)' }]
const spin: Keyframe[] = [{ offset: 1, transform: 'rotate(360deg)' }]
const menuIn: Keyframe[] = [{ offset: 0, opacity: '0', transform: 'scale(0.85)' }, { offset: 0.3, opacity: '1' }, { offset: 1, opacity: '1', transform: 'scale(1)' }]
const screenIn: Keyframe[] = [{ offset: 0, transform: 'translate(var(--barrido-x, 0), var(--barrido-y, 0))' }]
const bandIn: Keyframe[] = [{ offset: 0, transform: 'scaleX(0)' }]
const feelHit: Keyframe[] = [{ offset: 0, scale: '2.6', opacity: '0' }, { offset: 0.35, opacity: '1' }, { offset: 1, scale: '1', opacity: '1' }]
const fxMaterial: Keyframe[] = [{ offset: 0.5, opacity: '0.25' }]
const chainEnergy: Keyframe[] = [{ offset: 0, scale: '0 1', opacity: '1' }, { offset: 0.375, scale: '1 1', opacity: '1' }, { offset: 0.5, scale: '1 1', opacity: '1' }, { offset: 1, scale: '1 1', opacity: '0' }]
const chainResolve: Keyframe[] = [{ offset: 0, scale: '0.75' }, { offset: 0.5, scale: '0.87' }, { offset: 1, scale: '1' }]
const chainGlint: Keyframe[] = [{ offset: 0, opacity: '0' }, { offset: 0.19, opacity: '1' }, { offset: 1, opacity: '0' }]
const chainVoid: Keyframe[] = [{ offset: 0, opacity: '1' }, { offset: 0.125, opacity: '0' }, { offset: 0.25, opacity: '1' }, { offset: 0.375, opacity: '0' }, { offset: 0.5, opacity: '1' }, { offset: 0.625, opacity: '0' }, { offset: 0.75, opacity: '1' }, { offset: 0.875, opacity: '0' }, { offset: 1, opacity: '1' }]
const chainVoidFlash: Keyframe[] = [{ offset: 0, opacity: '1' }, { offset: 1, opacity: '0' }]
const staggerIn: Keyframe[] = [{ offset: 0, opacity: '0', transform: 'translateY(0.75rem)' }]
const fxRingBreathe: Keyframe[] = [{ offset: 0, opacity: '0.3' }, { offset: 0.5, opacity: '1' }, { offset: 1, opacity: '0.3' }]
const fxHaloGlow: Keyframe[] = [{ offset: 0, opacity: '0.8' }, { offset: 0.55, opacity: '1' }, { offset: 1, opacity: '0' }]
const fxHaloWave: Keyframe[] = [{ offset: 0, opacity: '1', scale: '1' }, { offset: 0.55, opacity: '0', scale: '1.5 1.34' }, { offset: 1, opacity: '0', scale: '1.5 1.34' }]
const fxPointPulse: Keyframe[] = [{ offset: 0, opacity: '0' }, { offset: 0.1, opacity: '1' }, { offset: 0.75, opacity: '1' }, { offset: 1, opacity: '0' }]
const foilDrift: Keyframe[] = [{ offset: 0, '--foil-ax': '14%', '--foil-ay': '18%' }, { offset: 0.35, '--foil-ax': '78%', '--foil-ay': '34%' }, { offset: 0.7, '--foil-ax': '38%', '--foil-ay': '82%' }, { offset: 1, '--foil-ax': '88%', '--foil-ay': '66%' }]
const foilTwinkle: Keyframe[] = [{ offset: 0, opacity: '0.4' }, { offset: 0.5, opacity: '1' }, { offset: 1, opacity: '0.4' }]

export const NAMED: Record<string, Named> = {
  shimmer: { frames: shimmer, ms: 1200, easing: EASE_RESPIRAR, iterations: Infinity },
  shine: { frames: shine, ms: 3600, easing: EASE_OUT, iterations: Infinity },
  pulse: { frames: pulse, ms: 2000, easing: EASE_RESPIRAR, iterations: Infinity },
  'pulse-twice': { frames: pulse, ms: 2000, easing: EASE_RESPIRAR, iterations: 2 },
  'toast-in': { frames: toastIn, ms: 160, easing: 'entrada', fill: 'both', reduced: { frames: navScrim, ms: 160, easing: EASE_OUT, fill: 'both' } },
  'toast-out': { frames: toastOut, ms: 150, easing: EASE_OUT, fill: 'both', reduced: { frames: navScrimOut, ms: 150, easing: EASE_OUT_MIRROR, fill: 'both' } },
  'fab-pulse': { frames: fabPulse, ms: 700, easing: EASE_OUT },
  'mascot-drop': { frames: mascotDrop, ms: 420, easing: EASE_SNAP, fill: 'both' },
  'marching-ants': { frames: marchingAnts, ms: UI_ANIMATION_MS, easing: 'linear', iterations: Infinity },
  'card-armed': { frames: cardArmed, ms: 160, easing: EASE_OUT },
  'step-in': { frames: stepIn, ms: 150, easing: EASE_OUT, fill: 'both' },
  'veil-in': { frames: navScrim, ms: 200, easing: EASE_OUT, fill: 'backwards' },
  pop: { frames: pop, ms: UI_ANIMATION_MS, easing: EASE_SNAP, fill: 'both' },
  linger: { frames: linger, ms: 1600, easing: EASE_OUT, fill: 'both' },
  'card-in': { frames: cardIn, ms: 240, easing: EASE_OUT, fill: 'backwards' },
  'flip-hint': { frames: flipHint, ms: 3600, easing: EASE_OUT, delay: 700, fill: 'both' },
  reveal: { frames: pop, ms: UI_ANIMATION_MS, easing: EASE_SNAP, delay: 1400, fill: 'both' },
  'toss-hop': { frames: tossHop, ms: 1400, easing: 'linear', fill: 'both' },
  'toss-shadow': { frames: tossShadow, ms: 1400, easing: 'linear', fill: 'both' },
  'coin-spin': { frames: coinSpin, ms: 1400, easing: EASE_SNAP, fill: 'both' },
  'rps-reveal': { frames: rpsReveal, ms: 1200, easing: EASE_OUT, fill: 'both' },
  'die-spin': { frames: dieSpin, ms: 1400, easing: EASE_SNAP, fill: 'both' },
  'toss-hop-mark': { frames: tossHop, ms: 1080, easing: 'linear', fill: 'both' },
  'toss-shadow-mark': { frames: tossShadow, ms: 1080, easing: 'linear', fill: 'both' },
  'coin-spin-mark': { frames: coinSpin, ms: 1080, easing: EASE_SNAP, fill: 'both' },
  'toss-bounce': { frames: tossBounce, ms: 1080, easing: 'linear', fill: 'both' },
  'toss-bounce-shadow': { frames: tossBounceShadow, ms: 1080, easing: 'linear', fill: 'both' },
  'die-spin-mark': { frames: dieSpin, ms: 1080, easing: EASE_SNAP, fill: 'both' },
  'toss-mark': { frames: feelRing, ms: 320, easing: EASE_OUT, delay: 1080, fill: 'forwards' },
  'toss-flash': { frames: feelFlash, ms: 320, easing: EASE_OUT, delay: 1080, fill: 'forwards' },
  'result-slam': { frames: resultSlam, ms: 600, easing: EASE_GOLPE, fill: 'both' },
  'letter-slide': { frames: letterSlide, ms: 300, easing: EASE_OUT, fill: 'both' },
  'result-grow': { frames: resultGrow, ms: 300, easing: EASE_SNAP, fill: 'both' },
  'result-rise': { frames: resultRise, ms: 300, easing: EASE_OUT, fill: 'both' },
  'rule-in': { frames: ruleIn, ms: UI_ANIMATION_MS, easing: EASE_SNAP, fill: 'both' },
  'reaction-press': { frames: reactionPress, ms: 350, easing: EASE_SNAP },
  'reaction-rise': { frames: reactionRise, ms: 800, easing: EASE_OUT, fill: 'forwards' },
  'turn-blink': { frames: turnBlink, ms: 1000, easing: EASE_RESPIRAR, iterations: Infinity },
  'message-in': { frames: messageIn, ms: 240, easing: EASE_SNAP, fill: 'both' },
  'sheet-in': { frames: sheetIn, ms: 220, easing: 'entrada', fill: 'both', reduced: { frames: navScrim, ms: 160, easing: EASE_OUT, fill: 'both' } },
  'card-glow': { frames: cardGlow, ms: UI_ANIMATION_MS, easing: EASE_OUT },
  'card-activate-center': { frames: cardActivateCenter, ms: 950, easing: EASE_OUT, fill: 'both' },
  'card-activate-linger': { frames: cardActivateLinger, ms: 3000, easing: EASE_OUT, fill: 'both' },
  'card-activate-read': { frames: cardActivateLinger, ms: 7000, easing: EASE_OUT, fill: 'both' },
  'pile-draw': { frames: pileDraw, ms: 200, easing: EASE_OUT },
  'hold-press': { frames: holdPress, ms: 330, easing: EASE_OUT, delay: 120, fill: 'both' },
  'fx-frame-in': { frames: fxFrameIn, ms: 200, easing: EASE_OUT, fill: 'both' },
  'chip-drop': { frames: chipDrop, ms: 380, easing: EASE_SNAP, fill: 'backwards' },
  'chip-rise': { frames: chipRise, ms: 380, easing: EASE_SNAP, fill: 'backwards' },
  'fx-orbit': { frames: fxOrbit, ms: 1200, easing: 'linear', iterations: 3 },
  'fx-shine': { frames: fxShine, ms: 850, easing: EASE_OUT, delay: 100, fill: 'both' },
  'fx-lock': { frames: fxLock, ms: 480, easing: EASE_SNAP, fill: 'both' },
  'fx-ping': { frames: fxPing, ms: 750, easing: EASE_OUT, fill: 'both' },
  'fx-spin': { frames: fxSpin, ms: 6000, easing: 'linear', iterations: Infinity },
  'fx-void': { frames: pulse, ms: 1000, easing: EASE_RESPIRAR, iterations: Infinity },
  'fx-flash': { frames: fxFlash, ms: 560, easing: EASE_OUT, fill: 'both' },
  'fx-shock': { frames: fxShock, ms: 720, easing: EASE_SNAP, fill: 'forwards' },
  'fx-spark': { frames: fxSpark, ms: 680, easing: EASE_SNAP, fill: 'forwards' },
  'fx-beam': { frames: fxBeam, ms: 900, easing: EASE_OUT, fill: 'both' },
  'fx-blade': { frames: fxBlade, ms: 900, easing: EASE_OUT, fill: 'both' },
  chevrons: { frames: chevrons, ms: 700, easing: 'linear', iterations: Infinity },
  'fx-stage': { frames: fxStage, ms: 950, easing: EASE_OUT, fill: 'both' },
  'fx-flip-in': { frames: fxFlipIn, ms: 520, easing: EASE_SNAP, delay: 60, fill: 'both' },
  'fx-zone': { frames: fxZone, ms: 900, easing: EASE_OUT, fill: 'both' },
  'mat-diamond': { frames: matDiamond, ms: 1600, easing: EASE_RESPIRAR, iterations: Infinity },
  'plate-in': { frames: plateIn, ms: 700, easing: EASE_SNAP, fill: 'both' },
  'banner-veil': { frames: bannerVeil, ms: 2800, easing: EASE_OUT, fill: 'both' },
  'chain-veil': { frames: bannerVeil, ms: 700, easing: EASE_OUT, fill: 'both' },
  'banner-rise': { frames: bannerRise, ms: 600, easing: EASE_OUT, delay: 350, fill: 'both' },
  'lethal-flash': { frames: lethalFlash, ms: 1500, easing: EASE_OUT, fill: 'both' },
  'lethal-ray': { frames: lethalRay, ms: 1500, easing: EASE_OUT, fill: 'both' },
  'lethal-number': { frames: lethalNumber, ms: 1500, easing: EASE_OUT, fill: 'both' },
  'card-split-a': { frames: splitA, ms: 520, easing: EASE_OUT, fill: 'forwards' },
  'card-split-b': { frames: splitB, ms: 520, easing: EASE_OUT, fill: 'forwards' },
  spin: { frames: spin, ms: 700, easing: 'linear', iterations: Infinity },
  'menu-in': { frames: menuIn, ms: 160, easing: 'entrada', fill: 'both', reduced: { frames: navScrim, ms: 160, easing: EASE_OUT, fill: 'both' } },
  'screen-in': { frames: screenIn, ms: 220, easing: 'entrada', reduced: { frames: navScrim, ms: 160, easing: EASE_OUT } },
  'band-in': { frames: bandIn, ms: 220, easing: 'entrada', reduced: { frames: navScrim, ms: 160, easing: EASE_OUT } },
  'feel-ring': { frames: feelRing, ms: 340, easing: EASE_OUT, fill: 'both' },
  'feel-flash': { frames: feelFlash, ms: 260, easing: EASE_OUT, fill: 'both' },
  'feel-hit': { frames: feelHit, ms: 220, easing: EASE_OUT_BACK, fill: 'both' },
  'fx-material': { frames: fxMaterial, ms: 800, easing: EASE_RESPIRAR, iterations: Infinity },
  'chain-energy': { frames: chainEnergy, ms: 400, easing: EASE_OUT, delay: 250, fill: 'both' },
  'chain-solve-in': { frames: chainSolveIn, ms: 200, easing: EASE_SNAP, fill: 'both', reduced: { frames: fxFrameIn, ms: 200, easing: EASE_OUT, fill: 'both' } },
  'chain-wait': { frames: pulse, ms: 1333, easing: EASE_RESPIRAR, iterations: Infinity },
  'chain-resolve': { frames: chainResolve, ms: 517, easing: EASE_OUT, fill: 'both' },
  'chain-glint': { frames: chainGlint, ms: 517, easing: EASE_OUT, fill: 'both' },
  'chain-void': { frames: chainVoid, ms: 450, easing: EASE_RESPIRAR, fill: 'both' },
  'chain-void-flash': { frames: chainVoidFlash, ms: 50, easing: EASE_OUT, fill: 'both' },
  'stagger-in': { frames: staggerIn, ms: 380, easing: EASE_OUT, fill: 'backwards' },
  'fx-ring-breathe': { frames: fxRingBreathe, ms: 1500, easing: EASE_RESPIRAR, iterations: 2 },
  'fx-halo-glow': { frames: fxHaloGlow, ms: 950, easing: EASE_OUT, fill: 'both' },
  'fx-halo-wave': { frames: fxHaloWave, ms: 950, easing: EASE_OUT, fill: 'both' },
  'fx-point-pulse': { frames: fxPointPulse, ms: 2500, easing: EASE_OUT, fill: 'both' },
  'foil-drift': { frames: foilDrift, ms: 9000, easing: EASE_RESPIRAR, iterations: Infinity, alternate: true },
  'foil-twinkle': { frames: foilTwinkle, ms: 3400, easing: EASE_RESPIRAR, iterations: Infinity },
  'foil-twinkle-reverse': { frames: foilTwinkle, ms: 2600, easing: EASE_RESPIRAR, iterations: Infinity },
}
