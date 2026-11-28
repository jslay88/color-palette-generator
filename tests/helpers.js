import { vi } from 'vitest'

export function mockCtx({ roundRect = true } = {}) {
  const calls = []
  const rec =
    (name) =>
    (...args) =>
      calls.push([name, ...args])
  const ctx = {
    calls,
    fillStyle: '',
    font: '',
    textAlign: '',
    textBaseline: '',
    clearRect: rec('clearRect'),
    fillRect: rec('fillRect'),
    beginPath: rec('beginPath'),
    rect: rec('rect'),
    fill: vi.fn(function () {
      calls.push(['fill', this.fillStyle])
    }),
    fillText: rec('fillText'),
  }
  if (roundRect) ctx.roundRect = rec('roundRect')
  return ctx
}
