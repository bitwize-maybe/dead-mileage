import { useStore, type StoreApi } from 'zustand'
import { useEffect, useRef } from 'react'
import type { GameCommand, UiSnapshot } from '../game/contracts'
import type { Controller } from '../game/input'
import { Garage, number, Offers, perkName, Records, Settings, Shop, type PanelProps } from './Console'
import { Drive } from './Drive'

function Operations(props: PanelProps) {
  const { ui, send } = props
  const { phase, station: s, result: r } = ui
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus() }, [phase])
  const titles = { paused: 'Engine on hold', perk: 'Field promotion', outOfFuel: 'Out of fuel', station: 'Service bay', defeat: 'Rig down', victory: 'Gate reached' }
  if (!(phase in titles)) return null
  return <main className="overlay"><div className="sheet"><small className="eyebrow">DM / FIELD OPERATIONS</small><h1 ref={heading} tabIndex={-1}>{titles[phase as keyof typeof titles]}</h1>
    {phase === 'paused' && <><div className="actions"><button className="primary" onClick={() => send({type:'resume'})}>Resume driving</button><button onClick={() => { if (window.confirm('Leave this run? Run perks and current route progress will be lost.')) send({type:'garage'}) }}>Return to garage</button></div><Settings {...props}/></>}
    {phase === 'perk' && <Offers {...props}/>}
    {phase === 'outOfFuel' && <><p className="service">A protected ride to the next service bay costs 1 Credit. Tow travel does not count toward route progress or checkpoint rewards.</p><div className="actions"><button className="primary" onClick={() => send({type:'acceptTow'})}>Call recovery / 1 Credit</button><button onClick={() => send({type:'declineTow'})}>End attempt</button></div></>}
    {phase === 'station' && s && <><p className="service">Tank refilled / +{number(s.freeRepairApplied)} durability applied / {s.creditsAwarded > 0 ? `+${number(s.creditsAwarded)} credits awarded` : 'No credits awarded: paid recovery never earns checkpoint rewards; manual arrivals require 150 m of new route progress'}</p><Offers {...props}/><div className="actions"><button disabled={s.repairCost === null || ui.save.scrap < s.repairCost} onClick={() => send({type:'repair'})}>{s.repairCost === null ? 'No repair needed' : `Full repair / ${s.repairCost} scrap`}</button><button disabled={s.rerollCost === null || ui.save.scrap < s.rerollCost} onClick={() => send({type:'reroll'})}>{s.rerollCost === null ? 'Reroll unavailable' : `Reroll / ${s.rerollCost} scrap`}</button></div><details><summary>Permanent upgrades / {number(ui.save.scrap)} scrap</summary><Shop {...props}/></details><button className="primary" disabled={!s.canDepart} onClick={() => send({type:'depart'})}>Depart / Threat {s.nextStage} &rarr;</button></>}
    {(phase === 'victory' || phase === 'defeat') && r && <><p className="service">{r.newDistanceRecord ? 'NEW DISTANCE RECORD' : 'AFTER-ACTION REPORT'} / {number(r.distanceM)} m</p><dl className="records">{Object.entries({...r.kills, 'Waves completed':r.wavesCompleted,'Credits earned':r.creditsEarned,'Scrap earned':r.scrapEarned,'Damage dealt':r.damageDealt,'Damage received':r.damageTaken,'Highest threat':r.highestStage}).map(([label,n])=><div key={label}><dt>{label}</dt><dd>{number(n)}</dd></div>)}</dl><p>Run perks: {Object.entries(r.perks).filter(([,n])=>n>0).map(([name,n])=>`${perkName(name)} ${n}`).join(', ') || 'none'}.</p><Records ui={ui}/><div className="actions">{phase === 'victory' && ui.save.endlessUnlocked && <button className="primary" onClick={()=>send({type:'endless'})}>Continue endless</button>}<button onClick={()=>send({type:'start'})}>Restart run</button><button onClick={()=>send({type:'garage'})}>Garage</button></div></>}
  </div></main>
}
export function App({store, send, input}: {store:StoreApi<UiSnapshot>; send:(c:GameCommand)=>void; input:Controller}) {
  const ui = useStore(store)
  return <>{ui.phase === 'garage' ? <Garage ui={ui} send={send}/> : ui.phase === 'driving' || ui.phase === 'autoTravel' ? <Drive ui={ui} send={send} input={input}/> : <Operations ui={ui} send={send}/>}{ui.storage !== 'ok' && <aside className="storage" role="status">{ui.storage === 'invalid' ? 'Saved data unreadable. Defaults loaded.' : 'Browser storage unavailable. Progress may not persist.'}</aside>}</>
}
