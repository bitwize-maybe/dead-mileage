import type { DriveInput, Game, Phase } from '../contracts'

export type Pedal = 'throttle' | 'brake' | 'handbrake'
const bindings = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'])

export function createInput(game: Game) {
  const keys = new Set<string>()
  const pedals = new Map<number, Pedal>()
  let stick: number | null = null
  let steering = 0
  let phase: Phase = game.getUi().phase
  const abort = new AbortController()
  const options = { signal: abort.signal }
  const reset = () => { keys.clear(); pedals.clear(); stick = null; steering = 0 }
  const suspend = () => {
    reset()
    if (game.getUi().phase === 'driving') game.dispatch({ type: 'pause' })
  }
  window.addEventListener('keydown', event => {
    if (event.altKey || event.metaKey || event.ctrlKey) return
    if (event.code === 'Escape' && (phase === 'driving' || phase === 'paused')) {
      event.preventDefault()
      if (!event.repeat) game.dispatch({ type: phase === 'driving' ? 'pause' : 'resume' })
      return
    }
    if (phase !== 'driving' || event.target instanceof HTMLInputElement) return
    if (event.code === 'Space' && event.target instanceof HTMLButtonElement) return
    if (bindings.has(event.code)) {
      event.preventDefault()
      if (!event.repeat) keys.add(event.code)
    } else if (!event.repeat && (event.code === 'KeyR' || event.code === 'KeyE')) {
      game.dispatch({ type: event.code === 'KeyR' ? 'recover' : 'enterStation' })
    }
  }, options)
  window.addEventListener('keyup', e => keys.delete(e.code), options)
  window.addEventListener('blur', suspend, options)
  document.addEventListener('visibilitychange', () => { if (document.hidden) suspend() }, options)
  window.addEventListener('pointercancel', e => release(e.pointerId), options)
  const unsubscribe = game.subscribeUi(() => {
    const next = game.getUi().phase
    if (phase !== next) { reset(); phase = next }
  })
  function release(id: number) {
    pedals.delete(id)
    if (stick === id) { stick = null; steering = 0 }
  }
  return {
    release, reset,
    press(id: number, pedal: Pedal) { if (phase === 'driving') pedals.set(id, pedal) },
    startStick(id: number) { if (phase === 'driving' && stick === null) stick = id },
    moveStick(id: number, value: number) { if (stick === id) steering = Math.max(-1, Math.min(1, value)); return steering },
    read(): DriveInput {
      const held = (a: string, b: string) => keys.has(a) || keys.has(b)
      const active = (...values: Pedal[]) => Array.from(pedals.values()).some(p => values.includes(p))
      const brake = held('KeyS', 'ArrowDown') || active('brake')
      const steer = -steering || Number(held('KeyA', 'ArrowLeft')) - Number(held('KeyD', 'ArrowRight'))
      return { throttle: Number(held('KeyW', 'ArrowUp') || active('throttle')), brake: Number(brake), steer, handbrake: keys.has('Space') || active('handbrake') }
    },
    dispose() { reset(); unsubscribe(); abort.abort() }
  }
}
export type Controller = ReturnType<typeof createInput>
