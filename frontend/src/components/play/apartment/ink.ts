import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

const ink = 0x080c19
type Parent = T.Object3D

export function group(parent: Parent, x = 0, y = 0, z = 0) {
  const pivot = new T.Group()
  pivot.position.set(x, y, z)
  parent.add(pivot)
  return pivot
}

// Bake a limited palette into each facet. No lights, gloss or shadow maps.
export function solid(
  parent: Parent,
  geo: T.BufferGeometry,
  color: number,
  x: number,
  y: number,
  z: number,
  outline = true,
) {
  const geometry = geo.index ? geo.toNonIndexed() : geo
  if (geometry !== geo) geo.dispose()
  geometry.deleteAttribute('uv')
  geometry.computeVertexNormals()
  const n = geometry.getAttribute('normal')
  const base = new T.Color(color)
  const colors = []
  for (let i = 0; i < n.count; i++) {
    const light = n.getY(i) * 0.65 + n.getZ(i) * 0.35 - n.getX(i) * 0.32
    const shade = light < -0.2 ? 0.33 : light < 0.2 ? 0.64 : 1
    colors.push(base.r * shade, base.g * shade, base.b * (0.21 + shade * 0.79))
  }
  geometry.deleteAttribute('normal')
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  const mesh = new T.Mesh(
    geometry,
    new T.MeshBasicMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    }),
  )
  if (outline) {
    const edges = new T.EdgesGeometry(geometry, 44)
    mesh.add(new T.LineSegments(edges, new T.LineBasicMaterial({ color: ink })))
  }
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}

export function box(
  parent: Parent,
  color: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  outline = true,
) {
  return solid(parent, new T.BoxGeometry(w, h, d), color, x, y, z, outline)
}
export function tube(
  parent: Parent,
  color: number,
  x: number,
  y: number,
  z: number,
  top: number,
  bottom: number,
  h: number,
  sides = 12,
  outline = true,
) {
  return solid(parent, new T.CylinderGeometry(top, bottom, h, sides), color, x, y, z, outline)
}
export function oval(
  parent: Parent,
  color: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
) {
  return solid(parent, new T.SphereGeometry(1, 12, 8).scale(w, h, d), color, x, y, z, false)
}
export function plaque(parent: Parent, color: number, points: number[][]) {
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(points.flat(), 3))
  geo.setIndex(points.slice(2).flatMap((_, i) => [0, i + 1, i + 2]))
  return solid(parent, geo, color, 0, 0, 0)
}

// Batch rigid details (walls, furniture, individual limbs) into a fill and an ink pass.
export function batch(root: T.Group) {
  root.updateWorldMatrix(true, true)
  const local = root.matrixWorld.clone().invert()
  const items: (T.Mesh | T.LineSegments)[] = []
  root.traverse((child) => {
    if (child instanceof T.Mesh || child instanceof T.LineSegments) items.push(child)
  })
  for (const lines of [true, false]) {
    const parts = items.filter((m) => m instanceof T.LineSegments === lines)
    if (!parts.length) continue
    const merged = mergeGeometries(
      parts.map((m) => m.geometry.applyMatrix4(new T.Matrix4().multiplyMatrices(local, m.matrixWorld))),
    )
    const mat = parts[0].material
    root.add(lines ? new T.LineSegments(merged, mat) : new T.Mesh(merged, mat))
    for (const m of parts) {
      m.removeFromParent()
      m.geometry.dispose()
      if (m.material !== mat && !Array.isArray(m.material)) m.material.dispose()
    }
  }
}
