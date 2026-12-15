// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { cleanup, render, screen } from '@testing-library/react'
import '@testing-library/jest-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { CardArtPicker } from '../components/card-detail/CardArtPicker'
import { FX_RGB, FX_TEXT_RGB, type FxTone } from '../components/probability/practice-styles'

// Textos que se apagaban por debajo de 4,5:1 (WCAG AA): el chip «Atacar» de la lista de pasos (el rojo crudo sobre su tinte, 4,33:1) y las iniciales de un arte sin imagen en el
// selector de artes (el botón entero al 70 %, 4,24:1). Se miden con los valores de `index.css`, en las dos paletas.

vi.mock('../components/CardArt', () => ({ CardArt: () => <span data-card-art /> }))

const CSS = readFileSync(path.join(process.cwd(), 'src', 'index.css'), 'utf8')
const BLOCK = (head: string) => new RegExp(`${head} \\{([\\s\\S]*?)\\n  \\}`).exec(CSS)?.[1] ?? ''
const declarations = (block: string) => new Map([...block.matchAll(/^\s+(--[\w-]+):\s*([^;]+);/gm)].map((match) => [match[1]!, match[2]!.trim()]))
const CARBON = declarations(BLOCK(':root'))
const PALETTES = { carbon: CARBON, indigo: new Map([...CARBON, ...declarations(BLOCK(":root\\[data-palette='indigo'\\]"))]) }

type Rgb = [number, number, number]
const hex = (value: string): Rgb => [1, 3, 5].map((start) => parseInt(value.slice(start, start + 2), 16)) as Rgb
const triple = (value: string): Rgb => value.split(/\s+/).map(Number) as Rgb
/** Un `r g b` o un `var(--x-rgb)` de la paleta. */
const resolve = (value: string, palette: Map<string, string>): Rgb => {
  const name = /^var\((--[\w-]+)\)$/.exec(value)?.[1]
  return triple(name ? palette.get(name)! : value)
}
const over = (top: Rgb, alpha: number, under: Rgb): Rgb => top.map((channel, index) => channel * alpha + under[index]! * (1 - alpha)) as Rgb
const luminance = (color: Rgb) => {
  const [r, g, b] = color.map((channel) => {
    const value = channel / 255
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}
const ratio = (a: Rgb, b: Rgb) => {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (high! + 0.05) / (low! + 0.05)
}

describe('los textos que se apagaban, a 4,5:1 o más', () => {
  afterEach(cleanup)

  for (const [name, palette] of Object.entries(PALETTES)) {
    it(`${name}: el chip de cada jugada (Badge rgb, fondo al 12 % sobre la tarjeta) se lee, el rojo de «Atacar» con su texto claro`, () => {
      const card = hex(palette.get('--card-background')!)

      for (const tone of Object.keys(FX_RGB) as FxTone[]) {
        const fill = over(triple(FX_RGB[tone]), 0.12, card)
        const text = resolve(FX_TEXT_RGB[tone] ?? FX_RGB[tone], palette)
        expect(ratio(text, fill), tone).toBeGreaterThanOrEqual(4.5)
      }
      // Sin el texto claro, el rojo crudo no llega en Carbón: por eso está `FX_TEXT_RGB.red`.
      if (name === 'carbon') expect(ratio(triple(FX_RGB.red), over(triple(FX_RGB.red), 0.12, card))).toBeLessThan(4.5)
    })

    it(`${name}: las iniciales de un arte sin imagen (ámbar sobre el campo) se leen enteras`, () => {
      expect(ratio(hex(palette.get('--warning')!), hex(palette.get('--input')!))).toBeGreaterThanOrEqual(4.5)
    })
  }

  it('el arte que no está elegido se apaga sólo en la imagen: el botón no lleva opacidad (bajaría las iniciales de un arte sin imagen a 4,2:1)', () => {
    const arts = ['0', '1'].map((id) => ({ id, label: '', imageUrl: `https://images.ygoprodeck.com/images/cards/${id}.jpg`, imageUrlSmall: null }))

    render(<CardArtPicker arts={arts} selectedId="0" onSelect={() => {}} />)

    const [chosen, other] = screen.getAllByRole('button')
    for (const button of [chosen!, other!]) expect(button.className).not.toMatch(/(^|\s)(hover:)?opacity-/)
    expect(other).toHaveClass('[&_img]:opacity-70')
  })
})
