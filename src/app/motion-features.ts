import { domAnimation } from 'motion/react'

/**
 * Lo que `motion` necesita para animar (`animate`, `exit`, `whileHover`, `whileTap`, `whileFocus`, `whileInView`): `MotionRoot` lo pide con `import()` después
 * del primer pintado, así no viaja en el arranque. Si una tanda necesita arrastre o `layout`, se cambia acá por `domMax` (pesa más: medirlo con `check-weight`).
 */
export default domAnimation
