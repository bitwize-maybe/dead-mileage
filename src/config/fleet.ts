import type {SaveV2,VehicleId,VehicleQuote} from '../game/contracts'

export const fleet:Record<VehicleId,{name:string;price:number;description:string;speed:number;acceleration:number;grip:number}>={
  pickup:{name:'Pickup',price:0,description:'Balanced',speed:1,acceleration:1,grip:1},
  scout:{name:'Scout',price:2,description:'Fast / low grip',speed:1.15,acceleration:1.2,grip:.85},
  hauler:{name:'Hauler',price:4,description:'Steady / slower',speed:.88,acceleration:.8,grip:1.15},
}
export const vehicleIds:VehicleId[]=['pickup','scout','hauler']
export const vehicleQuotes=(save:SaveV2):VehicleQuote[]=>vehicleIds.map(id=>({id,name:fleet[id].name,price:fleet[id].price,description:fleet[id].description,owned:save.ownedVehicleIds.includes(id),selected:save.selectedVehicleId===id}))
