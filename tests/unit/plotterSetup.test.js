import { describe, expect, it } from 'vitest'
import { SETUP_FORMAT, readSetupFile, setupFile } from '../../src/utils/plotterSetup'

const mine = { name: 'My plotter', downSpeed: 120, upSpeed: 450, liftSeconds: 0.104 }
const pens = [
  { id: 'black-03', name: 'Black 0.3', color: '#101014', width: 0.3, dot: 0.33, speed: 10, solid: 0.9, measured: true },
  { id: 'red-02', name: 'Red 0.2', color: '#c8202c', width: 0.2, dot: 0.22, speed: 10, solid: null, measured: false },
]

describe('the setup file', () => {
  it('carries the plotter and the pens there and back unchanged', () => {
    const text = setupFile(mine, pens)
    expect(JSON.parse(text)).toMatchObject({ format: SETUP_FORMAT, version: 1 })
    expect(readSetupFile(text)).toEqual({ plotter: mine, pens })
  })

  it('refuses what is not a setup file, and says why', () => {
    expect(() => readSetupFile('{')).toThrow('not JSON')
    expect(() => readSetupFile('{"format":"other"}')).toThrow('not an Erzberg plotter setup')
    expect(() => readSetupFile(JSON.stringify({ format: SETUP_FORMAT, version: 9, pens }))).toThrow('newer version')
    expect(() => readSetupFile(JSON.stringify({ format: SETUP_FORMAT, version: 1, pens: [] }))).toThrow('no pens')
  })

  it('cleans what it reads: values in range, and one id per pen', () => {
    const text = JSON.stringify({ format: SETUP_FORMAT, version: 1, plotter: { upSpeed: 9999 },
      pens: [pens[0], { ...pens[0], width: -1 }] })
    const { plotter, pens: read } = readSetupFile(text)
    expect(plotter.upSpeed).toBe(1000)
    expect(read[1].width).toBe(0.05)
    expect(new Set(read.map((p) => p.id)).size).toBe(2)
  })
})
