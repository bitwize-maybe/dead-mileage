import {expect, test} from 'vitest'
import {createRemains} from '../src/game/core/remains'
import {pose} from '../src/game/world'

test('a forward pass pushes a body that keeps sliding after the truck backs away', () => {
  const remains = createRemains(9, pose(32, 0, -4))
  remains.spawn({x: 32, y: 0, z: 0}, 'walker')
  const priorView = remains.getView()
  const body = priorView.parts.find(part => part.kind === 'body')!
  const originalBody = {...body, position: {...body.position}}
  const bodyZ = () => remains.getView().parts.find(part => part.id === body.id)!.position.z
  const ignoreSlowdown = () => {}

  remains.update(pose(32, 0, -3), {x: 0, z: 10}, 10, ignoreSlowdown, priorView)
  expect(bodyZ()).toBeGreaterThan(originalBody.position.z)

  const clearPose = pose(32, 0, -7)
  remains.update(clearPose, {x: 0, z: -10}, -10, ignoreSlowdown)
  const separatedZ = bodyZ()
  remains.update(clearPose, {x: 0, z: 0}, 0, ignoreSlowdown)
  expect(bodyZ()).toBeGreaterThan(separatedZ)

  expect(Object.isFrozen(priorView)).toBe(true)
  expect(Object.isFrozen(priorView.parts)).toBe(true)
  expect(Object.isFrozen(body)).toBe(true)
  expect(Object.isFrozen(body.position)).toBe(true)
  expect(priorView.parts.find(part => part.id === body.id)).toEqual(originalBody)
})
