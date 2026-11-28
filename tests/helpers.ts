import { vi } from 'vitest'
import type { DrawContext } from '../src/lib/export'

export type Call = [name: string, ...args: unknown[]]
export type MockCtx = DrawContext & { calls: Call[] }

/** A recording stand-in for CanvasRenderingContext2D (jsdom has no canvas). */
export function mockCtx({ roundRect = true }: { roundRect?: boolean } = {}): MockCtx {
  const calls: Call[] = []
  const rec =
    (name: string) =>
    (...args: unknown[]) => {
      calls.push([name, ...args])
    }
  const ctx = {
    calls,
    fillStyle: '',
    font: '',
    textAlign: 'start',
    textBaseline: 'alphabetic',
    clearRect: rec('clearRect'),
    fillRect: rec('fillRect'),
    beginPath: rec('beginPath'),
    rect: rec('rect'),
    fill: vi.fn(function (this: { fillStyle: unknown }) {
      calls.push(['fill', this.fillStyle])
    }),
    fillText: rec('fillText'),
  } as unknown as MockCtx
  if (roundRect) ctx.roundRect = rec('roundRect') as MockCtx['roundRect']
  return ctx
}

/** Installs `mockCtx` as the result of every canvas.getContext('2d') call. */
export function stubCanvas(ctx: MockCtx = mockCtx()): MockCtx {
  HTMLCanvasElement.prototype.getContext = vi.fn(() => ctx) as unknown as HTMLCanvasElement['getContext']
  return ctx
}
