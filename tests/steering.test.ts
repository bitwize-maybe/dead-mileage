import {expect, test, vi} from 'vitest'
import {createGame} from '../src/game/core'
import {createInput, type Controller} from '../src/game/input'

function withDrivingInput(run: (input: Controller, browser: EventTarget, drive: () => number) => void) {
  const browser = new EventTarget()
  vi.stubGlobal('window', browser)
  vi.stubGlobal('document', new EventTarget())
  vi.stubGlobal('HTMLInputElement', class extends EventTarget {})
  const game = createGame()
  game.dispatch({type: 'start', seed: 9})
  const input = createInput(game)
  try {
    run(input, browser, () => {
      const x = game.getScene().truck.pose.position.x
      game.advance(.2, input.read())
      return game.getScene().truck.pose.position.x - x
    })
  } finally {
    input.dispose()
    vi.unstubAllGlobals()
  }
}

function key(browser: EventTarget, type: 'keydown' | 'keyup', code: string) {
  const event = Object.assign(new Event(type, {cancelable: true}), {code})
  browser.dispatchEvent(event)
  return event
}

test('A/D and arrow keys steer left and right from the chase camera view', () => {
  for (const [code, expected] of [['KeyA', 1], ['ArrowLeft', 1], ['KeyD', -1], ['ArrowRight', -1]] as const) {
    withDrivingInput((input, browser, drive) => {
      key(browser, 'keydown', 'KeyW')
      expect(key(browser, 'keydown', code).defaultPrevented).toBe(true)
      expect(input.read().steer).toBe(expected)
      expect(drive() * expected).toBeGreaterThan(0)
      key(browser, 'keyup', code)
      expect(input.read().steer).toBe(0)
    })
  }
})

test('joystick drag steers in the matching direction while a separate touch accelerates', () => {
  for (const [drag, expected] of [[-.5, .5], [.5, -.5]] as const) {
    withDrivingInput((input, browser, drive) => {
      input.press(1, 'throttle')
      input.startStick(2)
      expect(input.moveStick(2, drag)).toBe(drag)
      expect(input.read()).toMatchObject({throttle: 1, steer: expected})
      expect(drive() * expected).toBeGreaterThan(0)

      browser.dispatchEvent(Object.assign(new Event('pointercancel'), {pointerId: 2}))
      expect(input.read()).toMatchObject({throttle: 1, steer: 0})
    })
  }
})

test('opposed steering keys cancel and only the active joystick touch overrides them', () => {
  withDrivingInput((input, browser) => {
    key(browser, 'keydown', 'KeyA')
    key(browser, 'keydown', 'ArrowRight')
    expect(input.read().steer).toBe(0)
    key(browser, 'keyup', 'ArrowRight')
    expect(input.read().steer).toBe(1)

    input.startStick(2)
    input.startStick(3)
    input.moveStick(3, 2)
    expect(input.read().steer).toBe(1)
    expect(input.moveStick(2, 2)).toBe(1)
    expect(input.read().steer).toBe(-1)
    input.release(3)
    expect(input.read().steer).toBe(-1)
    input.release(2)
    expect(input.read().steer).toBe(1)
  })
})
