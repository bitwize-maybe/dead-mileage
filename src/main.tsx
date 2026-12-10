import { createRoot } from 'react-dom/client'
import { createStore } from 'zustand/vanilla'
import { createGame } from './game/core'
import { createRenderer } from './game/rendering'
import { createAudio } from './game/audio'
import { createInput } from './game/input'
import type { GameCommand } from './game/contracts'
import { App } from './ui/App'
import './ui/console.css'

const canvas = document.querySelector<HTMLCanvasElement>('#scene')!
const root = createRoot(document.querySelector('#root')!)
const saveKey = 'dead-mileage.save.v1'
function boot() {
  let renderer: ReturnType<typeof createRenderer>
  try { renderer = createRenderer(canvas) } catch {
    root.render(<main role="alert" className="overlay"><section className="sheet"><small className="eyebrow">DM / DISPLAY FAULT</small><h1>Graphics offline</h1><p>The 3D view requires WebGL 2. Enable hardware acceleration or try a WebGL-capable browser, then reload.</p><button onClick={() => location.reload()}>Retry display</button></section></main>)
    return
  }
  const game = createGame({storage:{read:()=>localStorage.getItem(saveKey),write:data=>localStorage.setItem(saveKey,data)}})
  const store = createStore(() => game.getUi())
  const input = createInput(game)
  const audio = createAudio()
  const unlock = () => { void audio.unlock().catch(() => undefined) }
  const abort = new AbortController()
  const options = {signal:abort.signal}
  window.addEventListener('pointerdown',unlock,options)
  window.addEventListener('keydown',unlock,options)
  const unsubscribe = game.subscribeUi(() => store.setState(game.getUi(), true))
  const send = (command: GameCommand) => { game.dispatch(command) }
  const resize = () => renderer.resize(canvas.clientWidth,canvas.clientHeight,window.devicePixelRatio || 1)
  window.addEventListener('resize',resize,options)
  resize()
  let prev = performance.now(), raf = 0
  document.addEventListener('visibilitychange',()=> { prev = performance.now() },options)
  const tick = (now: number) => {
    const dt = Math.min(.25, Math.max(0, (now-prev)/1000))
    prev = now
    if (!document.hidden) {
      game.advance(dt,input.read())
      const frame = game.getRenderScene(), events = game.drainEvents(), pref = store.getState().save.preferences
      renderer.render(frame,events,now / 1000,pref)
      audio.update(frame,events,pref)
    }
    raf = requestAnimationFrame(tick)
  }
  raf = requestAnimationFrame(tick)
  root.render(<App store={store} send={send} input={input}/>)
  return () => { cancelAnimationFrame(raf); unsubscribe(); abort.abort(); input.dispose(); audio.dispose(); renderer.dispose() }
}
const dispose = boot()
if (import.meta.hot) import.meta.hot.dispose(() => { dispose?.(); root.unmount() })
