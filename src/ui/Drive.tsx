import type { PointerEvent } from 'react'
import type { Controller, Pedal } from '../game/input'
import { number, perkName, type PanelProps } from './Console'

function Gauge({ label, value, max }: { label: string; value: number; max: number }) {
  return <div className={'gauge ' + label.toLowerCase()}><span>{label}</span><b>{number(value)}/{number(max)}</b><progress aria-label={label} max={max || 1} value={value}/></div>
}
function Touch({ input }: { input: Controller }) {
  const move = (e: PointerEvent<HTMLButtonElement>) => {
    const el = e.currentTarget, r = el.getBoundingClientRect()
    const steer = input.moveStick(e.pointerId, (e.clientX - r.left - r.width / 2) / (r.width * .42))
    el.style.setProperty('--shift', `${steer * 27}px`)
  }
  const release = (e: PointerEvent<HTMLButtonElement>) => { input.release(e.pointerId); e.currentTarget.style.removeProperty('--shift'); delete e.currentTarget.dataset.held }
  return <div className="touch"><button tabIndex={-1} className="stick" aria-label="Steering joystick: drag left or right" onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); input.startStick(e.pointerId); move(e) }} onPointerMove={move} onLostPointerCapture={release} onPointerUp={release} onPointerCancel={release}><i/>STEER</button><div className="pedals">{([['handbrake','Skid'],['brake','Brake'],['throttle','Gas']] as [Pedal,string][]).map(([key,label]) => <button key={key} tabIndex={-1} className={key} onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); input.press(e.pointerId,key); e.currentTarget.dataset.held = 'true' }} onPointerUp={release} onLostPointerCapture={release} onPointerCancel={release}>{label}</button>)}</div></div>
}
export function Drive({ ui, send, input }: PanelProps & {input: Controller}) {
  const r = ui.run
  if (!r) return null
  return <main className="drive"><div className="hud-top"><div className="instrument gauges"><Gauge label="Fuel" value={r.fuel} max={r.maxFuel}/><Gauge label="Hull" value={r.durability} max={r.maxDurability}/>{r.maxShield > 0 && <Gauge label="Shield" value={r.shield} max={r.maxShield}/>}</div><div className="instrument route"><small>{r.finishM ? 'EVAC ROUTE' : 'ENDLESS ROUTE'}</small><b>{number(r.distanceM)} m</b>{r.finishM !== null && <progress max={r.finishM} value={r.distanceM} aria-label="Evacuation progress"/>}</div><div className="instrument threat"><span>THREAT <b>{r.stage}</b></span><span>WAVES <b>{number(r.wavesCompleted)}</b></span><span>SCRAP <b>{number(ui.save.scrap)}</b></span><span>KILLS <b>{number(r.kills.walker+r.kills.runner+r.kills.brute)}</b></span></div>{ui.phase === 'driving' && <button className="pause" aria-label="Pause" onClick={() => send({type:'pause'})}>Ⅱ</button>}</div>
    {ui.phase === 'autoTravel' ? <div className="transmission" role="status"><small>RECOVERY SIGNAL</small><h2>Recovery in progress</h2>Protected transport to the service bay. Stand by.</div> : <div className="context">{r.canEnterStation && <button className="primary" onClick={() => send({type:'enterStation'})}>Enter service bay [E]</button>}{r.canRecover && <button onClick={() => send({type:'recover'})}>Recover vehicle [R]</button>}</div>}
    <div className="hud-bottom"><div className="instrument speed"><b>{number(Math.abs(r.speedKph))}</b> KM/H</div><div className="instrument xp">XP {r.xp}/{r.nextXp}<progress value={r.xp} max={r.nextXp} aria-label="Experience"/></div><div className="build-tags">{Object.entries(r.perks).filter(([,n])=>n>0).map(([name,n])=><span key={name}>{perkName(name)} {n}</span>)}</div></div>{ui.phase === 'driving' && <Touch input={input}/>}</main>
}
