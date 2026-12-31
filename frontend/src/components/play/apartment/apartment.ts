import * as T from 'three'
import { batch, box, group, oval, plaque, tube } from './ink'
import { glass, rail, walls, type Block } from './layout'

const cream = 0xffedc6,
  wood = 0xb96b45,
  dark = 0x392438,
  trim = 0x70434a
const green = 0x158682,
  gold = 0xffb33f,
  red = 0xe64b36

function plant(parent: T.Group, x: number, z: number, size = 1, y = 0) {
  const g = group(parent, x, y, z)
  g.scale.setScalar(size)
  tube(g, 0xc2553c, 0, 0.25, 0, 0.27, 0.18, 0.5)
  tube(g, 0xf38048, 0, 0.48, 0, 0.29, 0.29, 0.07)
  tube(g, dark, 0, 0.52, 0, 0.24, 0.24, 0.01)
  for (let i = 0; i < 13; i++) {
    const leaf = group(g, 0, 0.5, 0)
    leaf.rotation.y = i * 2.4
    const length = 0.6 + (i % 5) * 0.16
    const r = 0.33 + (i % 4) * 0.09
    const tip = [r, length, 0],
      mid = [r * 0.48, length * 0.7, 0]
    for (const side of [-1, 1]) {
      plaque(leaf, side > 0 ? 0x24715c : 0x76a448, [[0, 0, 0], [r * 0.45, length * 0.6, side * 0.115], tip, mid])
    }
  }
}

function picture(parent: T.Group, x: number, y: number, z: number, scale: number, yaw = 0) {
  const g = group(parent, x, y, z)
  g.rotation.y = yaw
  g.scale.setScalar(scale)
  box(g, dark, 0, 0, 0, 1.66, 1.32, 0.08)
  box(g, cream, 0, 0, 0.044, 1.56, 1.22, 0.017)
  if (yaw < 0) {
    box(g, 0x31516b, 0, 0, 0.06, 1.34, 1, 0.014)
    box(g, 0x188e84, 0, -0.334, 0.075, 1.338, 0.33, 0.01)
    for (let i = 0; i < 3; i++) {
      const px = -0.31 + i * 0.31,
        py = i === 1 ? 0.022 : -0.104
      tube(g, [red, gold, 0xec7534][i], px, py, 0.102 + i * 0.01, 0.2, 0.2, 0.008, 22).rotation.x = Math.PI / 2
      plaque(g, 0x90b848, [
        [px, py + 0.19, 0.15],
        [px - 0.14, py + 0.21, 0.15],
        [px - 0.22, py + 0.34, 0.15],
        [px - 0.07, py + 0.31, 0.15],
      ])
    }
    plaque(g, cream, [
      [-0.59, -0.13, 0.16],
      [0.59, -0.13, 0.16],
      [0.32, -0.38, 0.16],
      [-0.32, -0.38, 0.16],
    ])
    return
  }
  box(g, 0xebb082, 0, 0, 0.06, 1.34, 1, 0.014)
  tube(g, red, 0.27, 0.18, 0.08, 0.24, 0.24, 0.014, 24).rotation.x = Math.PI / 2
  plaque(g, 0x177575, [
    [-0.66, -0.48, 0.095],
    [-0.66, 0.16, 0.095],
    [-0.34, 0.34, 0.095],
    [0.4, -0.48, 0.095],
  ])
  plaque(g, 0x37416b, [
    [-0.2, -0.48, 0.1],
    [0.65, 0.14, 0.1],
    [0.65, -0.48, 0.1],
  ])
  for (let i = 0; i < 4; i++) box(g, cream, -0.27 + i * 0.06, -0.31, 0.11, 0.012, 0.32, 0.01, false)
}

function pendant(g: T.Group, x: number, z: number, base: number) {
  tube(g, dark, x, (base + 3.15) / 2, z, 0.015, 0.015, 3.15 - base, 6)
  tube(g, 0xd76435, x, base, z, 0.12, 0.36, 0.29, 16)
  tube(g, 0xffdf86, x, base - 0.15, z, 0.35, 0.35, 0.025, 16)
  oval(g, 0xffefb2, x, base - 0.16, z, 0.105, 0.09, 0.105)
}

function city(g: T.Group) {
  // A cut-paper sunset and a layered three-dimensional skyline beyond the railing.
  const colors = [0xffb67c, 0xf48976, 0xd56475, 0x925983, 0x584b80, 0x343964]
  colors.forEach((c, i) => box(g, c, 0, 1 + i * 2.6, -32, 100, 2.61, 0.08, false))
  box(g, 0xffc079, 0, -10, -32, 100, 20, 0.08, false)
  tube(g, 0xffe293, 1.42, 4.28, -29, 1.47, 1.47, 0.08, 48).rotation.x = Math.PI / 2
  for (let i = 0; i < 14; i++) {
    box(
      g,
      i % 2 ? 0xffcf99 : 0xf7937c,
      Math.sin(i * 24) * 17,
      2.6 + (i % 6) * 0.52,
      -28,
      1.6 + (i % 4) * 1.1,
      0.115,
      0.06,
      false,
    )
  }
  for (let i = 0; i < 52; i++) {
    const x = ((i % 26) - 12.5) * 1.72
    const far = i < 26
    const z = (far ? -22 : -13) - (i % 4) * 0.8
    const top = (far ? 2.8 : 1.4) + Math.sin(i * 42) * 1.32 + (i % 5 === 0 ? 1.4 : 0)
    const c = far ? 0x754967 : i % 2 ? 0x383155 : 0x4b385e
    box(g, c, x, top - 7, z, 1.73, 14, 1.2)
    if (i % 3 === 0) {
      box(g, c, x, top + 0.18, z, 0.86, 0.36, 0.76)
      tube(g, dark, x, top + 0.66, z, 0.018, 0.028, 0.65, 6)
    }
    for (let k = 0; k < 7; k++)
      for (let j = -1; j <= 1; j++) {
        if (Math.sin(k * 21 + i * 72 + j * 12) < 0.12) continue
        box(
          g,
          (i + k) % 3 ? 0xffc174 : 0xffeac1,
          x + 0.43 * j,
          top - 0.42 - 0.62 * k,
          z + 0.615,
          0.21,
          0.29,
          0.02,
          false,
        )
      }
  }
  for (const s of [-1, 1]) {
    box(g, 0x584969, 11 * s, -4, -6, 3, 13, 16)
    for (let k = 0; k < 9; k++)
      for (let j = 0; j < 10; j++)
        box(g, (k + j) % 3 ? 0x393453 : 0xffba73, 9.47 * s, 1.95 - k * 0.86, -13 + j * 1.52, 0.05, 0.44, 0.76)
  }
}

export function apartment(scene: T.Scene) {
  const g = group(scene)
  const blocks: Block[] = [...walls, ...glass, ...rail]
  function block(x: number, z: number, w: number, d: number) {
    blocks.push({ x, z, w, d })
  }
  city(g)
  for (const b of walls) {
    const wall = Math.abs(b.x) > 4 ? (b.x < 0 ? 0x9fcec2 : 0xe29a78) : 0xffdfaf
    box(g, wall, b.x, 1.55, b.z, b.w, 3.1, b.d)
    for (const y of [0.08, 3.03]) box(g, trim, b.x, y, b.z, b.w + 0.042, 0.155, b.d + 0.042)
  }
  box(g, cream, 0, 3.17, 0, 8, 0.15, 8)
  for (const s of [-1, 1]) box(g, cream, s * 6, 3.17, 0, 4, 0.15, 6)
  for (let i = 0; i < 24; i++) {
    const z = -4 + (i + 0.5) / 3
    const w = Math.abs(z) < 3 ? 16 : 8
    box(g, [0xd1905c, 0xdda26b, 0xd79860][i % 3], 0, -0.04, z, w, 0.08, 0.333, false)
    box(g, 0x965a44, 0, 0.001, z - 0.166, w, 0.002, 0.009, false)
    for (let x = -w / 2 + 0.81 + (i % 3) * 0.84; x < w / 2; x += 3.1)
      box(g, 0x965a44, x, 0.001, z, 0.008, 0.002, 0.333, false)
  }
  // Cased doorways and floor-to-ceiling windows.
  for (const s of [-1, 1]) {
    box(g, 0xf2bc92, s * 4, 2.81, 0, 0.18, 0.6, 2.42)
    box(g, trim, s * 4, 2.52, 0, 0.23, 0.12, 2.58)
    for (const a of [-1, 1]) box(g, trim, s * 4, 1.26, 1.2 * a, 0.23, 2.51, 0.115)
    for (const x of [1.2, 2.2, 3.13]) box(g, dark, s * x, 1.51, -4, 0.07, 3.02, 0.115)
    box(g, dark, s * 2.18, 1, -4, 2, 0.06, 0.1)
    for (let i = 0; i < 5; i++)
      box(g, i % 2 ? 0xa24440 : 0xe47148, s * (3.13 - i * 0.083), 1.54, -3.83 + (i % 2) * 0.045, 0.091, 2.91, 0.09)
    picture(g, s * 3.884, 1.71, 2.46, 0.86, (-s * Math.PI) / 2)
  }
  box(g, dark, 0, 2.96, -4, 6.38, 0.26, 0.16)
  box(g, dark, 0, 2.52, -4, 6.3, 0.063, 0.09)
  box(g, trim, 0, 0.015, -4, 6.3, 0.03, 0.18)
  box(g, 0x9b7580, 0, -0.06, -5.4, 6.4, 0.12, 2.8)
  for (const b of rail) {
    box(g, dark, b.x, 1.02, b.z, b.w, 0.09, b.d)
    for (let i = -6; i <= 6; i++)
      box(g, 0x49334a, b.x + (b.w * i) / 12, 0.5, b.z + (b.d * i) / 12, 0.047, 1, 0.047)
  }
  plant(g, 2.67, -6.27, 0.85)
  block(2.67, -6.27, 0.54, 0.54)
  // Lounge: turquoise sofa, handmade rug, side table and reading lamp.
  const sofa = group(g, -2.32, 0, -2.65)
  block(-2.32, -2.65, 2.68, 1.03)
  box(sofa, 0x125256, 0, 0.22, 0, 2.62, 0.37, 0.97)
  box(sofa, green, 0, 0.67, -0.36, 2.6, 0.79, 0.24)
  for (const s of [-1, 1]) {
    box(sofa, 0x3ba699, s * 0.55, 0.433, 0.08, 1.08, 0.2, 0.81)
    box(sofa, 0x239689, s * 0.55, 0.82, -0.24, 1.08, 0.66, 0.24).rotation.x = -0.14
    box(sofa, 0x137976, s * 1.23, 0.49, 0, 0.28, 0.6, 0.99)
  }
  for (let i = 0; i < 3; i++) {
    const pad = box(sofa, [gold, 0xffefd1, red][i], [-0.83, -0.47, 0.8][i], 0.81, 0.09, 0.48, 0.45, 0.21)
    pad.rotation.set(-0.23, 0.08, i === 1 ? 0.17 : -0.19)
  }
  block(-2.36, -1.16, 1.68, 0.72)
  box(g, wood, -2.36, 0.4, -1.16, 1.68, 0.1, 0.72)
  for (const x of [-3.05, -1.67]) for (const z of [-1.43, -0.9]) box(g, trim, x, 0.2, z, 0.09, 0.4, 0.09)
  box(g, cream, -2.62, 0.484, -1.1, 0.44, 0.06, 0.31).rotation.y = 0.18
  plant(g, -1.9, -1.19, 0.32, 0.46)
  for (let i = 0; i < 4; i++)
    box(g, [trim, cream, red, 0xe8ac60][i], 0, 0.004 + i * 0.004, 0.56, 4.85 - i * 0.2, 0.004, 2.39 - i * 0.2)
  for (let i = -3; i <= 3; i++)
    box(g, 0xb3543a, i * 0.57, 0.022, 0.56, 0.36, 0.005, 0.36, false).rotation.y = Math.PI / 4
  plant(g, 1.62, -2.97, 1.12)
  block(1.62, -2.97, 0.66, 0.66)
  tube(g, dark, -3.5, 0.91, -1.72, 0.025, 0.025, 1.8)
  tube(g, 0xffc955, -3.5, 1.75, -1.72, 0.21, 0.38, 0.44, 16)
  tube(g, 0xffefb3, -3.5, 1.53, -1.72, 0.38, 0.38, 0.025)
  block(-3.5, -1.72, 0.34, 0.34)
  // Bookcase and abstract print.
  block(3.54, -2.46, 0.64, 1.94)
  const shelf = group(g, 3.54, 0, -2.46)
  shelf.rotation.y = -Math.PI / 2
  box(shelf, trim, 0, 1.07, -0.24, 1.95, 2.14, 0.12)
  for (const s of [-1, 1]) box(shelf, wood, s * 0.94, 1.07, 0, 0.09, 2.16, 0.58)
  for (let i = 0; i <= 5; i++) {
    box(shelf, wood, 0, 0.06 + i * 0.41, 0, 1.88, 0.075, 0.57)
    if (i === 5) break
    for (let j = 0; j < 12; j++) {
      const h = 0.22 + ((i + j * 3) % 5) * 0.026
      box(
        shelf,
        [red, cream, 0x426084, gold, green][(i * 3 + j) % 5],
        -0.79 + j * 0.14,
        0.1 + i * 0.41 + h / 2,
        0.02,
        0.12,
        h,
        0.35,
      )
    }
  }
  picture(g, 0, 1.69, 3.87, 1.35, Math.PI)
  box(g, wood, 0, 0.81, 3.6, 2.5, 0.11, 0.54)
  for (const s of [-1, 1]) box(g, trim, s * 1.02, 0.39, 3.6, 0.09, 0.78, 0.42)
  block(0, 3.6, 2.5, 0.54)
  plant(g, -0.91, 3.58, 0.38, 0.88)
  // Kitchen.
  block(-7.43, 0, 0.97, 5.8)
  block(-5.75, -2.44, 2.45, 1)
  for (let i = 0; i < 6; i++) {
    const z = -2.35 + i * 0.94
    box(g, green, -7.48, 0.46, z, 0.82, 0.92, 0.925)
    box(g, gold, -7.03, 0.79, z, 0.06, 0.05, 0.34)
    box(g, cream, -7.62, 2.23, z, 0.56, 0.99, 0.925)
    box(g, trim, -7.31, 1.94, z, 0.045, 0.17, 0.045)
  }
  box(g, cream, -7.43, 0.98, 0, 1, 0.13, 5.7)
  for (let i = 0; i < 4; i++) box(g, 0x347675, -6.64 + i * 0.61, 0.48, -2.43, 0.6, 0.96, 0.89)
  box(g, cream, -5.73, 0.98, -2.42, 2.5, 0.13, 0.98)
  box(g, 0x606779, -7.44, 1.06, 0.16, 0.64, 0.035, 1.04)
  for (const s of [-1, 1]) tube(g, dark, -7.44, 1.09, 0.16 + s * 0.24, 0.2, 0.2, 0.035)
  tube(g, red, -7.44, 1.2, 0.4, 0.198, 0.19, 0.2)
  tube(g, 0xffb35b, -7.44, 1.32, 0.4, 0.08, 0.208, 0.06)
  // Backsplash, copper utensils and a wine service.
  for (let i = 0; i < 5; i++) box(g, 0x578787, -7.88, 1.055 + i * 0.162, 0, 0.012, 0.012, 5.78, false)
  for (let i = 0; i < 19; i++) box(g, 0x578787, -7.88, 1.38, -2.88 + i * 0.32, 0.012, 0.65, 0.012, false)
  box(g, trim, -7.79, 1.62, 0.38, 0.045, 0.035, 1.88)
  for (const z of [0.12, 0.42, 0.72, 1.02]) {
    box(g, 0x643748, -7.75, 1.48, z, 0.018, 0.276, 0.034)
    oval(g, 0xb76f49, -7.75, 1.305, z, 0.025, 0.083, 0.061)
  }
  tube(g, 0x124c3d, -7.32, 1.225, -0.91, 0.088, 0.088, 0.36)
  tube(g, 0x155540, -7.32, 1.43, -0.91, 0.037, 0.088, 0.08)
  tube(g, 0x124c3d, -7.32, 1.514, -0.91, 0.035, 0.035, 0.12)
  tube(g, red, -7.32, 1.576, -0.91, 0.041, 0.041, 0.054)
  tube(g, cream, -7.32, 1.218, -0.91, 0.09, 0.09, 0.143)
  for (const z of [-0.61, -1.24]) {
    tube(g, cream, -7.22, 1.055, z, 0.067, 0.071, 0.017)
    tube(g, cream, -7.22, 1.127, z, 0.01, 0.01, 0.135)
    tube(g, 0xc3e1df, -7.22, 1.256, z, 0.075, 0.032, 0.145)
    tube(g, 0x8d2036, -7.22, 1.332, z, 0.068, 0.068, 0.009)
  }
  plant(g, -5.05, -2.46, 0.37, 1.05)
  picture(g, -5.68, 1.9, -2.88, 0.73)
  pendant(g, -5.86, 0.13, 2.52)
  // Dining suite.
  block(6.15, -1.91, 2.74, 1.42)
  box(g, wood, 6.15, 0.81, -1.97, 2.28, 0.115, 1.09)
  for (const s of [-1, 1]) {
    for (const a of [-1, 1]) box(g, dark, 6.15 + s * 0.99, 0.39, -1.97 + a * 0.4, 0.09, 0.78, 0.09)
    const x = 6.15 + s * 1.29
    box(g, green, x, 0.47, -1.96, 0.47, 0.1, 0.52)
    box(g, green, x + s * 0.18, 0.89, -1.96, 0.08, 0.88, 0.52)
    for (const j of [-1, 1]) box(g, trim, x, 0.23, -1.96 + j * 0.19, 0.38, 0.46, 0.07)
    tube(g, cream, 6.15 + s * 0.69, 0.89, -1.95, 0.25, 0.2, 0.042, 24)
    box(g, red, 6.15 + s * 0.69, 0.918, -1.95, 0.16, 0.012, 0.27)
  }
  tube(g, 0x267890, 6.15, 1.07, -1.97, 0.072, 0.14, 0.41)
  for (let i = -2; i <= 2; i++) {
    tube(g, green, 6.15 + i * 0.041, 1.39, -1.97, 0.01, 0.01, 0.3).rotation.z = -i * 0.24
    oval(g, i % 2 ? gold : red, 6.15 + i * 0.079, 1.535 - Math.abs(i) * 0.04, -1.97, 0.087, 0.086, 0.087)
  }
  pendant(g, 6.15, -1.97, 2.33)
  picture(g, 6.18, 1.85, -2.86, 1.04)
  picture(g, 7.86, 1.76, -0.12, 0.94, -Math.PI / 2)
  box(g, wood, 7.59, 0.48, 0.18, 0.49, 0.95, 2.35)
  block(7.59, 0.18, 0.49, 2.35)
  for (const z of [-0.56, 0.18, 0.92]) {
    box(g, 0x924945, 7.326, 0.48, z, 0.044, 0.76, 0.72)
    box(g, gold, 7.285, 0.73, z, 0.044, 0.044, 0.18)
  }
  plant(g, 7.59, 1.02, 0.48, 0.96)
  for (let i = 0; i < 4; i++) tube(g, cream, 7.58, 0.995 + i * 0.053, -0.44, 0.182, 0.144, 0.056)
  plant(g, 7.4, 2.28, 1.2)
  block(7.4, 2.28, 0.68, 0.68)
  batch(g)
  return blocks
}
