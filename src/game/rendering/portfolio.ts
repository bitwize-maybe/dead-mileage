import * as T from 'three'
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const files = {
  tree: 'oakTreesVisual.glb',
  bench: 'benches.glb',
  sign: 'bowlingSigns.glb',
} as const

export type PortfolioKind = keyof typeof files
export type PortfolioStatus = 'loading' | 'ready' | 'failed'

const assetRoot = `${import.meta.env.BASE_URL}portfolio/`

function requireNode(root: T.Object3D, name: string) {
  const matches: T.Object3D[] = []
  root.traverse(node => {
    if (node.userData.name === name || node.name === name) matches.push(node)
  })
  if (!matches.length) throw new Error(`Missing portfolio node: ${name}`)
  return matches[0]
}

function selectNodes(scene: T.Object3D, kind: PortfolioKind): T.Object3D[] {
  switch (kind) {
    case 'tree': return [scene]
    case 'sign': return ['sign.001', 'sign.002'].map(name => {
      const node = requireNode(scene, name)
      node.position.set(0, 0, 0)
      node.quaternion.identity()
      return node
    })
    case 'bench': {
      const node = requireNode(scene, 'benchPhysicalDynamic')
      node.position.set(0, 0, 0)
      node.quaternion.identity()
      node.scale.setScalar(1)
      return [node]
    }
  }
}

function palettePixels(texture: T.Texture) {
  const image = texture.image as CanvasImageSource & { width: number; height: number }
  const canvas = document.createElement('canvas')
  canvas.width = image.width
  canvas.height = image.height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Cannot read portfolio palette')
  context.drawImage(image, 0, 0)
  return context.getImageData(0, 0, canvas.width, canvas.height)
}

function bakeMesh(mesh: T.Mesh<T.BufferGeometry, T.MeshStandardMaterial | T.MeshBasicMaterial>, palettes: Map<T.Texture, ImageData>) {
  const source = mesh.geometry
  const material = mesh.material
  const uv = source.getAttribute('uv')
  const vertexColor = source.getAttribute('color')
  const map = material.map
  let pixels = map && palettes.get(map)
  if (map && !pixels) {
    pixels = palettePixels(map)
    palettes.set(map, pixels)
    map.updateMatrix()
  }

  const color = new T.Color(), sample = new T.Color(), point = new T.Vector2()
  const count = source.getAttribute('position').count
  const colors = new T.Float32BufferAttribute(new Float32Array(count * 3), 3)
  const emissive = 'emissive' in material ? material.emissive : undefined
  const strength = 'emissiveIntensity' in material ? Math.min(material.emissiveIntensity, .85) : 0
  for (let i = 0; i < count; i++) {
    color.copy(material.color)
    if (map && pixels && uv) {
      map.transformUv(point.set(uv.getX(i), uv.getY(i)))
      const x = T.MathUtils.clamp(Math.floor(point.x * pixels.width), 0, pixels.width - 1)
      const y = T.MathUtils.clamp(Math.floor(point.y * pixels.height), 0, pixels.height - 1)
      const p = (y * pixels.width + x) * 4
      color.multiply(sample.setRGB(pixels.data[p] / 255, pixels.data[p + 1] / 255, pixels.data[p + 2] / 255, T.SRGBColorSpace))
    }
    if (vertexColor) color.multiply(sample.setRGB(vertexColor.getX(i), vertexColor.getY(i), vertexColor.getZ(i)))
    if (emissive) {
      color.r += emissive.r * strength
      color.g += emissive.g * strength
      color.b += emissive.b * strength
    }
    colors.setXYZ(i, color.r, color.g, color.b)
  }

  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', source.getAttribute('position').clone())
  const normal = source.getAttribute('normal')
  if (normal) geometry.setAttribute('normal', normal.clone())
  geometry.setAttribute('color', colors)
  if (source.index) geometry.setIndex(source.index.clone())
  else geometry.setIndex(Array.from({ length: count }, (_, i) => i))
  if (!normal) geometry.computeVertexNormals()
  return geometry.applyMatrix4(mesh.matrixWorld)
}

function bake(scene: T.Object3D, kind: PortfolioKind) {
  const nodes = selectNodes(scene, kind)
  const palettes = new Map<T.Texture, ImageData>()
  const parts: T.BufferGeometry[] = []
  scene.updateMatrixWorld(true)
  let geometry: T.BufferGeometry | undefined
  try {
    for (const node of nodes) {
      node.traverseVisible(child => {
        if (!(child instanceof T.Mesh)) return
        if (!(child.material instanceof T.MeshStandardMaterial || child.material instanceof T.MeshBasicMaterial)) return
        parts.push(bakeMesh(child, palettes))
      })
    }
    if (parts.length) geometry = mergeGeometries(parts)
  } finally {
    for (const part of parts) part.dispose()
  }
  if (!geometry) throw new Error(`Cannot bake portfolio geometry: ${kind}`)

  geometry.computeBoundingBox()
  const bounds = geometry.boundingBox!
  const center = bounds.getCenter(new T.Vector3())
  const size = bounds.getSize(new T.Vector3())
  geometry.translate(-center.x, -bounds.min.y, -center.z)
  if (kind === 'tree') geometry.scale(5 / size.y, 5 / size.y, 5 / size.y)
  geometry.computeBoundingSphere()
  return geometry
}

function disposeScene(scene: T.Object3D) {
  const geometries = new Set<T.BufferGeometry>()
  const materials = new Set<T.Material>()
  const textures = new Set<T.Texture>()
  const bitmaps = new Set<ImageBitmap>()
  scene.traverse(node => {
    if (!(node instanceof T.Mesh)) return
    geometries.add(node.geometry)
    for (const material of Array.isArray(node.material) ? node.material : [node.material]) materials.add(material)
  })
  for (const geometry of geometries) geometry.dispose()
  for (const material of materials) {
    for (const value of Object.values(material)) {
      if (value instanceof T.Texture) textures.add(value)
    }
    material.dispose()
  }
  for (const texture of textures) {
    if (typeof ImageBitmap !== 'undefined' && texture.image instanceof ImageBitmap) bitmaps.add(texture.image)
    texture.dispose()
  }
  for (const bitmap of bitmaps) bitmap.close()
}

export function createPortfolio(onLoad: () => void) {
  const draco = new DRACOLoader().setDecoderPath(`${assetRoot}draco/`).setWorkerLimit(2)
  const loader = new GLTFLoader().setDRACOLoader(draco)
  const geometries = new Map<PortfolioKind, T.BufferGeometry>()
  const failures = new Set<PortfolioKind>()
  let disposed = false

  const loads = (Object.keys(files) as PortfolioKind[]).map(async kind => {
    try {
      const { scene } = await loader.loadAsync(assetRoot + files[kind])
      try {
        if (!disposed) geometries.set(kind, bake(scene, kind))
      } finally {
        disposeScene(scene)
      }
    } catch (error) {
      if (!disposed) {
        failures.add(kind)
        console.warn(`Portfolio asset failed: ${kind}`, error)
      }
      return
    }
    if (!disposed) onLoad()
  })
  void Promise.allSettled(loads).then(() => draco.dispose())

  return {
    get: (kind: PortfolioKind) => geometries.get(kind),
    status: (kind: PortfolioKind): PortfolioStatus => geometries.has(kind) ? 'ready' : failures.has(kind) ? 'failed' : 'loading',
    dispose() {
      disposed = true
      for (const geometry of geometries.values()) geometry.dispose()
      geometries.clear()
    },
  }
}
