import { useEffect, useRef, useState } from 'react'
import type { GameCommand, Preferences, UiSnapshot } from '../game/contracts'

export type PanelProps = { ui: UiSnapshot; send: (command: GameCommand) => void }
export const number = (n: number) => Math.round(n).toLocaleString('en-US')
export const perkName = (s: string) => s.replace(/[-_]/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2')

export function Settings({ ui, send }: PanelProps) {
  const options: [keyof Preferences, string][] = [['muted', 'Mute audio'], ['reducedShake', 'Reduce camera shake'], ['autoAccelerate', 'Auto-accelerate']]
  return <section><h2>Console settings</h2><div className="toggles">{options.map(([id, label]) => <label key={id}><input type="checkbox" checked={ui.save.preferences[id]} onChange={e => send({ type: 'preferences', patch: { [id]: e.currentTarget.checked } })}/>{label}</label>)}</div>
    <h3>Driver controls</h3><dl className="controls-list">{[['W / UP','Accelerate'],['S / DOWN','Brake, then reverse'],['A D / LEFT RIGHT','Steer'],['SPACE','Handbrake'],['E / R','Enter station / recover'],['ESC','Pause or resume']].map(([key,label]) => <div key={key}><dt>{key}</dt><dd>{label}</dd></div>)}</dl><p>Touch: drag the left stick while holding a right pedal.</p>
    {ui.phase === 'garage' && <><p>Progress is stored in this browser. Clearing site data removes it.</p><button className="danger" onClick={() => { if (window.confirm('Erase all saved scrap, credits, vehicles, parts, records and preferences? This cannot be undone.')) send({ type: 'resetSave' }) }}>Erase local progress</button></>}
  </section>
}

const partDescriptions: Record<string, string> = {
  chassis: 'Stronger frame', armor: 'Damage reduction', tank: 'More fuel', engine: 'More power', tires: 'Better terrain grip', suspension: 'Less impact slowdown', bumper: 'Harder impacts', efficiency: 'Lower fuel use'
}
const perkDescriptions: Record<string, string> = {
  shield: 'Protective shield', vampire: 'Damage restores hull', reactive: 'Chance to evade', kinetic: 'Driving restores hull', retribution: 'Contact retaliation', flame: 'Burn enemies ahead', shock: 'Damage nearby foes', trail: 'Leave a fire trail', chain: 'Lightning chains', infection: 'Chance of a burst', gun: 'Fire at nearest foe', drone: 'Attacking drone', lock: 'Sustained damage bonus', critical: 'Critical hit chance', execute: 'Finish weakened foes', magnet: 'Wider pickup reach', recycler: 'Fuel from kills', salvage: 'More scrap', recovery: 'Stronger pickups', reserve: 'Survive a lethal hit'
}

export function Shop({ ui, send }: PanelProps) {
  return <section><div className="section-head"><h2>Parts counter</h2><b>{number(ui.save.scrap)} SCRAP</b></div><p>Improvements stay with the truck between runs.</p><div className="shop-grid">{ui.shop.map((q, i) => <article key={q.id}><small>MECH / {String(i + 1).padStart(2, '0')} &middot; LV {q.level}/{q.maxLevel}</small><h3>{q.name}</h3><p className="card-description">{partDescriptions[q.id]}</p><p>{q.currentEffect}{q.nextEffect && <> &rarr; <strong>{q.nextEffect}</strong></>}</p><button aria-label={q.cost === null ? `${q.name}: maximum level` : `Buy ${q.name} for ${number(q.cost)} scrap`} disabled={q.cost === null || q.cost > ui.save.scrap} onClick={() => send({ type: 'buy', part: q.id })}>{q.cost === null ? 'Maximum level' : `Buy / ${number(q.cost)} scrap`}</button></article>)}</div></section>
}

export function Offers({ ui, send }: PanelProps) {
  const offer = ui.offer
  if (!offer) return null
  return <section><div className="section-head"><h2>Choose a perk</h2><small>RUN ONLY</small></div><div className="cards">{offer.cards.map(card => <button key={card.id} className={'card ' + card.category} onClick={() => send({ type: 'choosePerk', offerId: offer.id, perk: card.id })}><small>{card.category} / LEVEL {card.nextLevel}</small><strong>{card.name}</strong><span className="card-description">{perkDescriptions[card.id]}</span><span className="pips" aria-hidden="true">{Array.from({ length: 5 }, (_, i) => <i key={i} className={i < card.nextLevel ? 'lit' : ''}/>)}</span><span>{card.currentEffect} &rarr; {card.nextEffect}</span></button>)}</div></section>
}

export function Records({ ui }: Pick<PanelProps,'ui'>) {
  return <dl className="records">{[['Distance record', number(ui.save.bestDistanceM) + ' m'], ['Lifetime kills', number(ui.save.lifetimeKills)], ['Completed runs', number(ui.save.completedRuns)], ['Waves completed', number(ui.save.lifetimeWavesCompleted)]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
}

const vehicleDescriptions = { pickup: 'Balanced handling', scout: 'Fast / less grip', hauler: 'More grip / slower' }

export function Fleet({ ui, send }: PanelProps) {
  return <section><div className="section-head"><h2>Motor pool</h2><b>{number(ui.save.credits)} CREDITS</b></div><p>Purchase vehicles with credits and select one for your next run.</p><div className="shop-grid fleet-grid">{ui.vehicles.map(vehicle => <article key={vehicle.id}><small>{vehicle.selected ? 'ACTIVE VEHICLE' : vehicle.owned ? 'OWNED' : 'AVAILABLE'}</small><h3>{vehicle.name}</h3><p className="card-description">{vehicleDescriptions[vehicle.id]}</p><button aria-label={vehicle.selected ? `${vehicle.name}: selected` : vehicle.owned ? `Select ${vehicle.name}` : `Buy ${vehicle.name} for ${number(vehicle.price)} credits`} disabled={vehicle.selected || (!vehicle.owned && vehicle.price > ui.save.credits)} onClick={() => send(vehicle.owned ? { type: 'selectVehicle', vehicleId: vehicle.id } : { type: 'buyVehicle', vehicleId: vehicle.id })}>{vehicle.selected ? 'Selected' : vehicle.owned ? 'Select vehicle' : `Buy / ${number(vehicle.price)} credits`}</button></article>)}</div></section>
}

export function Garage(props: PanelProps) {
  const { ui, send } = props
  const [tab, setTab] = useState('Dispatch')
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus() }, [])
  return <main className="garage"><header className="mast"><span className="agency"><i className="mark" aria-hidden="true"/> EVACUATION AUTHORITY</span><span className="online"><i/> DEPOT ONLINE</span></header>
    {tab === 'Dispatch' ? <div className="dispatch"><div className="brief"><div className="eyebrow"><b>01</b> MOTOR POOL / DISPATCH</div><h1 ref={heading} tabIndex={-1}>DEAD<br/><em>MILEAGE</em></h1><p>Five kilometers to the evacuation gate. Choose your vehicle. Keep moving.</p><button className="primary launch" onClick={() => send({ type: 'start' })}>Start engine <span aria-hidden="true">&rarr;</span></button><div className="wallet">AVAILABLE SCRAP <b>{number(ui.save.scrap)}</b> / CREDITS <b>{number(ui.save.credits)}</b></div></div><div className="rig-tag"><b>ACTIVE</b> / {ui.vehicles.find(vehicle => vehicle.selected)?.name}</div></div> : <div className="desk">{tab === 'Parts' ? <Shop {...props}/> : tab === 'Fleet' ? <Fleet {...props}/> : tab === 'Records' ? <><h2>Service record</h2><Records ui={ui}/>{ui.save.endlessUnlocked ? <button className="primary" onClick={() => send({type:'endless'})}>Start endless route</button> : <p>Reach the evacuation gate to unlock the endless route.</p>}</> : <Settings {...props}/>}</div>}
    <footer className="dock"><nav aria-label="Garage console">{['Dispatch','Fleet','Parts','Records','Settings'].map((t, i) => <button key={t} aria-current={tab === t ? 'page' : undefined} onClick={() => setTab(t)}><small>0{i+1}</small>{t}</button>)}</nav><span className="serial">DM&ndash;07 // FIELD TERMINAL</span></footer></main>
}
