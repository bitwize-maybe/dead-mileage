import * as T from 'three'
import type { RenderSceneFrame, WorldObject } from '../contracts'

const wreckCapacity = 8
const renderRange = 85
const flameOffsets = [-.52, -.18, .18, .52]
const smokePuffs = 7
const fullTurn = Math.PI * 2

function hashId(id: string) {
  let hash = 2166136261
  for (let i = 0; i < id.length; i++) hash = Math.imul(hash ^ id.charCodeAt(i), 16777619)
  return (hash ^ (hash >>> 16)) >>> 0
}

export function createWreckFire(scene: T.Scene) {
  const flameGeometry = new T.ConeGeometry(.5, 1, 5)
  const smokeGeometry = new T.IcosahedronGeometry(1, 0)
  const orange = new T.MeshBasicMaterial({ color: 0xff6a16 })
  const yellow = new T.MeshBasicMaterial({ color: 0xffce52 })
  const soot = new T.MeshBasicMaterial({ color: 0x393432, transparent: true, opacity: .31, depthWrite: false })
  const flames = new T.InstancedMesh(flameGeometry, orange, wreckCapacity * flameOffsets.length)
  const cores = new T.InstancedMesh(flameGeometry, yellow, wreckCapacity * flameOffsets.length)
  const smoke = new T.InstancedMesh(smokeGeometry, soot, wreckCapacity * smokePuffs)
  const batches = [flames, cores, smoke]
  for (const batch of batches) {
    batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
    batch.frustumCulled = false
    batch.count = 0
    batch.visible = false
    scene.add(batch)
  }

  const wreck = new T.Object3D(), particle = new T.Object3D(), plume = new T.Vector3()
  let clock = 0, runId: RenderSceneFrame['runId'] | undefined, disposed = false

  function drawWreck(object: WorldObject, hash: number) {
    const { pose, scale } = object
    const seed = hash / 0x100000000
    const hoodX = (seed - .5) * .55
    const hoodZ = 1.19
    const phase = seed * fullTurn
    wreck.position.set(pose.position.x, pose.position.y, pose.position.z)
    wreck.rotation.set(pose.pitch, pose.yaw, pose.roll, 'YXZ')
    wreck.scale.set(scale.x, scale.y, scale.z)
    wreck.updateMatrix()

    for (let i = 0; i < flameOffsets.length; i++) {
      const beat = clock * (10 + i * 1.3) + phase + i * 2.4
      const height = .99 + .3 * Math.sin(beat) + .13 * Math.sin(beat * 1.6)
      const width = (.73 + .11 * Math.sin(beat + 1)) * scale.x
      const x = hoodX + flameOffsets[i]!
      const z = hoodZ + (i % 2 - .5) * .44
      particle.rotation.set(.19 * Math.cos(beat), pose.yaw + phase + i, .25 * Math.sin(beat + .6), 'YXZ')
      particle.position.set(x, .92 + height * .37, z).applyMatrix4(wreck.matrix)
      particle.scale.set(width, height * scale.y, width)
      particle.updateMatrix()
      flames.setMatrixAt(flames.count++, particle.matrix)

      particle.position.set(x - .08, .93 + height * .14, z - .17).applyMatrix4(wreck.matrix)
      particle.scale.set(width * .68, height * scale.y * .52, width * .83)
      particle.updateMatrix()
      cores.setMatrixAt(cores.count++, particle.matrix)
    }

    plume.set(hoodX, 1.48, hoodZ).applyMatrix4(wreck.matrix)
    for (let i = 0; i < smokePuffs; i++) {
      const age = (clock / 3.2 + i / smokePuffs + seed) % 1
      const curl = age * 5 + i * 2.4 + phase
      const fade = Math.min(1, (1 - age) * 5)
      const size = (.29 + age * .93) * fade * scale.y
      particle.position.set(
        plume.x + age * (1.55 + .52 * Math.sin(curl)),
        plume.y + age * 5.3 * scale.y,
        plume.z + age * (.53 + .65 * Math.cos(curl)),
      )
      particle.rotation.set(curl * .47, curl, curl * .26)
      particle.scale.set(size, size * .82, size * .91)
      particle.updateMatrix()
      smoke.setMatrixAt(smoke.count++, particle.matrix)
    }
  }

  function update(frame: RenderSceneFrame, dt: number) {
    if (disposed) return
    if (runId !== frame.runId) {
      runId = frame.runId
      clock = 0
    }
    for (const batch of batches) batch.count = 0
    if (frame.phase !== 'garage') {
      if (frame.phase !== 'paused' && frame.phase !== 'perk') clock += dt
      const truck = frame.truck.pose.position
      let active = 0
      for (const object of frame.objects) {
        if (object.kind !== 'wreck') continue
        const dx = object.pose.position.x - truck.x, dz = object.pose.position.z - truck.z
        if (dx * dx + dz * dz > renderRange * renderRange) continue
        const hash = hashId(object.id)
        if (hash % 3 !== 0) continue
        drawWreck(object, hash)
        if (++active === wreckCapacity) break
      }
    }
    for (const batch of batches) {
      batch.visible = batch.count > 0
      if (batch.visible) batch.instanceMatrix.needsUpdate = true
    }
  }

  function dispose() {
    if (disposed) return
    disposed = true
    for (const batch of batches) {
      scene.remove(batch)
      batch.dispose()
    }
    flameGeometry.dispose()
    smokeGeometry.dispose()
    orange.dispose()
    yellow.dispose()
    soot.dispose()
  }

  return { update, dispose }
}
