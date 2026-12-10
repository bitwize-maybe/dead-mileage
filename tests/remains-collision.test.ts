import {expect, test} from 'vitest'
import {createRemains} from '../src/game/core/remains'
import {pose} from '../src/game/world'

function sweepPart(kind: 'body' | 'head', sideGap: number) {
  const remains = createRemains(9)
  remains.spawn({x: 32, y: 0, z: 0}, 'walker')
  const view = remains.getView()
  const part = view.parts.find(part => part.kind === kind)!
  const x = part.position.x + 1.3 + sideGap * part.scale
  const z = part.position.z
  const slowdowns: number[] = []

  remains.reset(pose(x, 0, z - 4))
  remains.update(pose(x, 0, z + 4), {x: 0, z: 10}, 10,
    factor => slowdowns.push(factor), {...view, parts: [part]})

  return slowdowns
}

test('a body slows the truck on a swept pass just outside its side', () => {
  expect(sweepPart('body', .78)).toEqual([.9])
  expect(sweepPart('body', 1)).toEqual([])
})

test('a head slows the truck on a closer swept pass but clears the body-sized gap', () => {
  expect(sweepPart('head', .36)).toEqual([.9])
  expect(sweepPart('head', .78)).toEqual([])
})
