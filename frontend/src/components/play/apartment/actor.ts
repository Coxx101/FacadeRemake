import * as T from 'three'
import { batch, box, group, oval, plaque, solid, tube } from './ink'
import { poses, type Role, type Mood } from '../moods'
import { mouthLevel } from '../speech'
import { rooms, route, type Point, type Room } from './layout'

// Horizontal rings define the jaw, temples, shoulders and waist independently.
type Ring = [height: number, width: number, depth: number, offset?: number]
function profile(rows: Ring[], segments = 16) {
  const position: number[] = [],
    uv: number[] = [],
    indices: number[] = []
  rows.forEach(([y, w, d, offset = 0], r) => {
    for (let i = 0; i <= segments; i++) {
      const u = i / segments,
        a = (u - 0.5) * 2 * Math.PI
      position.push(w * Math.sin(a), y, offset + d * Math.cos(a))
      uv.push(u, (y + 0.24) / 0.48)
      if (i && r) {
        const k = r * (segments + 1) + i
        indices.push(k - segments - 2, k - segments - 1, k, k - segments - 2, k, k - 1)
      }
    }
  })
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(indices)
  return geo
}

function faceTexture(trip: boolean) {
  const surface = document.createElement('canvas')
  surface.width = 1024
  surface.height = 512
  const ctx = surface.getContext('2d')!
  const texture = new T.CanvasTexture(surface)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 4
  const ink = '#0c1121',
    hair = trip ? '#382b2a' : '#522434'
  let last = ''
  function paint(mood: Mood, blink: boolean, mouth: number, gaze: number, smile: number) {
    const [brow, open, curve, , look] = poses[mood]
    const key = [mood, blink, Math.round(smile * 5), Math.round(mouth * 6), Math.round(gaze * 3)].join()
    if (key === last) return
    last = key
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    // Keep the planes of the face readable in dim light, including in profile.
    const plane = (color: string, data: string) => {
      ctx.fillStyle = color
      ctx.fill(new Path2D(data))
    }
    ctx.fillStyle = '#96838b'
    ctx.fillRect(0, 0, 1024, 512)
    plane(trip ? '#c3a098' : '#d2b2ad', 'M305 0H703V512H305Z')
    plane(trip ? '#e5c1a9' : '#efd2c2', 'M344 0H614L648 194L613 261L641 304L581 346L594 431L542 477H353Z')
    plane('#e0c8bb', 'M285 120L371 153L338 241L351 308L328 453H284Z')
    plane('#baa7a8', 'M656 186L701 116V454L636 429L673 301Z')
    plane('#35283b14', 'M352 208L387 178L484 213L501 259L407 280L376 259Z')
    plane('#35283b1c', 'M523 248L545 211L620 174L664 223L604 285L554 275Z')
    plane('#36192f22', 'M511 255L539 303L536 318L505 322L525 310Z')
    plane('#281d3317', 'M479 388L548 388L533 398L496 398Z')
    ctx.fillStyle = hair
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(0, 254)
    ctx.lineTo(344, 254)
    ctx.lineTo(364, trip ? 128 : 179)
    ctx.lineTo(trip ? 606 : 548, trip ? 89 : 65)
    ctx.lineTo(661, trip ? 133 : 175)
    ctx.lineTo(680, 250)
    ctx.lineTo(1024, 250)
    ctx.lineTo(1024, 0)
    ctx.fill()
    ctx.translate(512, 256)
    ctx.lineWidth = 5
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    const path = (data: string, fill?: string, stroke = ink, width = 5) => {
      const p = new Path2D(data)
      if (fill) {
        ctx.fillStyle = fill
        ctx.fill(p)
      }
      ctx.strokeStyle = stroke
      ctx.lineWidth = width
      ctx.stroke(p)
    }
    const circle = (x: number, y: number, r: number, c: string) => {
      ctx.fillStyle = c
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fill()
    }
    for (const s of [-1, 1]) {
      ctx.save()
      ctx.translate(s * 72, -5)
      ctx.scale(-s, 1)
      path('M-39 13L-17 24L11 23', undefined, '#b18e84', 3)
      const lift = mood === 'confused' && s === -1 ? 17 : 0
      path('M-46 -32L-20 ' + (-52 - lift) + 'L36 ' + (-45 - brow * 3 - lift) + 'v11L-20 ' + (-41 - lift) + 'Z', hair)
      if (blink) path('M-38 2 Q0 14 35 2')
      else {
        ctx.save()
        ctx.scale(1, open * (trip ? 0.84 : 0.9))
        path('M-44 -2 Q-9 -32 38 2 Q2 30 -44 -2Z', '#edf6fa', ink, 5)
        path('M-45 -3Q-10 -33 38 2', undefined, ink, 7)
        const eye = -s * (look * 3 + gaze * 8)
        circle(eye, -1, 14, ink)
        circle(eye, -1, 9, trip ? '#617694' : '#53757c')
        circle(eye, 0, 8, ink)
        circle(eye + 4, -6, 3, 'white')
        if (!trip) path('M-37 0L-48 -11M-30 -7L-40 -18')
        ctx.restore()
      }
      if (mood === 'embarrassed') path('M-18 35l-8 14M-6 35l-8 14M6 35l-8 14', undefined, '#b87166', 4)
      ctx.restore()
    }
    path(trip ? 'M4 0L22 54L7 61L-9 59' : 'M6 1L20 53L0 60', undefined, '#472e3e', 5)
    if (trip) path('M-33 65L-50 83M37 65L53 86', undefined, '#b18e84', 3)
    const h = mouth * 35 + smile * 9
    const c = curve * (mood === 'happy' ? 1.15 + smile : 2.4)
    const end = mood === 'smirk' ? -16 : 0
    const w = 58 + smile * 11 - mouth * 7
    ctx.translate(0, 108)
    const lip = trip ? ink : '#761a38'
    if (h > 3) {
      path(
        'M-' + w + ' 0 Q0 ' + (c - h * 0.65) + ' ' + w + ' ' + end + ' Q0 ' + (c + h * 1.5) + ' -' + w + ' 0Z',
        mood === 'happy' && mouth < 0.2 ? '#fffdf6' : '#511829',
        lip,
        trip ? 6 : 10,
      )
      if (mouth > 0.5) path('M-16 ' + (c * 0.5 + h * 0.38) + ' q16 -8 32 0 q-16 9 -32 0', '#f47975', '#f47975', 2)
    } else path('M-' + w + ' 0 Q0 ' + c + ' ' + w + ' ' + end, undefined, lip, trip ? 6 : 10)
    texture.needsUpdate = true
  }
  return { texture, paint }
}

export function actor(scene: T.Scene, role: Role, room: Room) {
  const trip = role === 'trip',
    index = trip ? 0 : 1
  const skin = trip ? 0xd4b19f : 0xdebfae,
    hair = trip ? 0x42312b : 0x642636
  const cloth = trip ? 0x236272 : 0x863856,
    pants = trip ? 0x192338 : 0x421f39
  const root = group(scene)
  root.userData.role = role
  const body = group(root)
  const trunk = group(body)
  const neckY = trip ? 1.59 : 1.515
  const shoulder = neckY - 0.355
  const shadow = tube(root, 0x0c1226, 0, 0.029, 0, 0.34, 0.34, 0.005, 20, false)
  shadow.scale.z = 0.65
  const chest = trip ? 0.254 : 0.215
  solid(
    trunk,
    profile([
      [0.76, 0.197, 0.139],
      [0.98, 0.176, 0.125],
      [shoulder - 0.1, chest, 0.149],
      [shoulder, chest, 0.126],
      [shoulder + 0.07, 0.103, 0.09],
      [shoulder + 0.07, 0, 0],
    ]),
    cloth,
    0,
    0,
    0,
  )
  tube(trunk, skin, 0, neckY - 0.225, 0, 0.069, 0.074, 0.207)
  if (trip) {
    tube(trunk, 0x171727, 0, 0.785, 0, 0.207, 0.209, 0.067).scale.z = 0.72
    box(trunk, 0xa99e88, 0, 0.785, 0.154, 0.069, 0.043, 0.012)
    box(trunk, 0x124649, 0, 1.004, 0.148, 0.008, 0.36, 0.007, false)
    for (let i = 0; i < 3; i++) oval(trunk, 0xb8cfd7, 0.018, 0.9 + 0.098 * i, 0.153, 0.009, 0.009, 0.008)
    for (const s of [-1, 1])
      plaque(trunk, 0x95b2c4, [
        [s * 0.071, 1.33, 0.104],
        [s * 0.149, 1.272, 0.138],
        [s * 0.082, 1.143, 0.163],
        [0, 1.204, 0.157],
      ])
    plaque(trunk, skin, [
      [-0.074, 1.31, 0.121],
      [0.074, 1.31, 0.121],
      [0, 1.202, 0.156],
    ])
    box(trunk, 0x135157, 0.131, 1.112, 0.128, 0.104, 0.008, 0.009, false)
  } else {
    solid(
      trunk,
      profile([
        [0.49, 0.245, 0.21],
        [0.794, 0.218, 0.169],
        [0.844, 0.194, 0.147],
        [0.844, 0, 0],
      ]),
      pants,
      0,
      0,
      0,
    )
    plaque(trunk, skin, [
      [-0.105, 1.212, 0.151],
      [0.105, 1.212, 0.151],
      [0, 1.058, 0.165],
    ])
    for (const s of [-1, 1]) {
      const chain = box(trunk, 0x593330, s * 0.053, 1.158, 0.169, 0.007, 0.153, 0.008, false)
      chain.rotation.z = -s * 0.83
      chain.rotation.x = -0.11
    }
    box(trunk, 0xd1bda1, 0, 1.095, 0.184, 0.042, 0.042, 0.016).rotation.z = Math.PI / 4
  }
  // A hard edge of window light along the sleeve and shoulder.
  plaque(trunk, trip ? 0x578ba3 : 0x926080, [
    [-chest, shoulder, 0.007],
    [-0.104, shoulder + 0.07, 0.015],
    [-chest * 0.83, shoulder + 0.002, 0.08],
  ])
  batch(trunk)

  const head = group(body, 0, neckY, 0)
  // Narrow the entire hair/ear assembly with the skull so the temples stay covered.
  head.scale.set(trip ? 0.78 : 0.73, 0.94, 0.81)
  const detail = group(head)
  const face = faceTexture(trip)
  // A broad, cut-off chin and straight jaw versus a high cheekbone and tapered chin.
  const jaw: Ring[] = trip
    ? [
        [-0.229, 0.004, 0.009, 0.097],
        [-0.225, 0.071, 0.073, 0.092],
        [-0.166, 0.151, 0.144, 0.031],
        [-0.066, 0.174, 0.177, 0.008],
        [-0.049, 0.179, 0.183, 0.005],
      ]
    : [
        [-0.228, 0.004, 0.009, 0.095],
        [-0.222, 0.042, 0.063, 0.092],
        [-0.155, 0.128, 0.141, 0.024],
        [-0.066, 0.166, 0.176, 0.006],
        [-0.049, 0.176, 0.181, 0.002],
      ]
  const skull = profile(
    [
      ...jaw,
      [0.012, 0.183, 0.188],
      [0.081, 0.185, 0.19],
      [0.164, 0.165, 0.164],
      [0.217, 0.09, 0.1],
      [0.22, 0.001, 0.001],
    ],
    24,
  )
  // Raise the bridge directly in the textured surface to keep the ink line
  // attached to the nose as the actor turns away from the camera.
  const vertices = skull.getAttribute('position')
  for (let i = 0; i < vertices.count; i++) {
    if (Math.abs(vertices.getX(i)) > 0.001 || vertices.getZ(i) < 0.17) continue
    const y = vertices.getY(i)
    const depth = y < -0.06 ? 0.006 : y < -0.04 ? (trip ? 0.041 : 0.032) : y < 0.02 ? 0.01 : 0
    vertices.setZ(i, vertices.getZ(i) + depth)
  }
  head.add(new T.Mesh(skull, new T.MeshBasicMaterial({ map: face.texture })))
  // Back-facing shells give the head an ink silhouette at any viewing angle.
  const outline = new T.Mesh(skull, new T.MeshBasicMaterial({ color: 0x0b0c19, side: T.BackSide }))
  outline.scale.setScalar(1.026)
  head.add(outline)
  for (const s of [-1, 1]) {
    oval(detail, skin, s * 0.178, -0.031, 0, 0.031, 0.058, 0.038)
    if (!trip) oval(detail, 0xc5bba6, s * 0.19, -0.089, 0.024, 0.02, 0.022, 0.02)
  }
  solid(
    detail,
    profile([
      [-0.063, 0.21, 0.15, -0.075],
      [0.11, 0.222, 0.186, -0.052],
      [0.21, 0.176, 0.175, -0.024],
      [0.26, 0.083, 0.085, -0.03],
      [0.267, 0, 0],
    ]),
    hair,
    0,
    0,
    0,
  )
  if (trip) {
    for (let i = 0; i < 6; i++) {
      const x = -0.162 + i * 0.062
      const h = 0.138 + Math.cos(i - 2) * 0.044
      const tuft = tube(detail, hair, x, 0.217, 0, 0, 0.103, h, 5)
      tuft.rotation.z = 0.72 - i * 0.18
    }
    for (let i = 0; i < 4; i++) {
      const x = -0.182 + 0.083 * i
      // Fold each lock back into the hair cap at the temples.
      const fringe = (u: number, y: number, radius: number) => [
        u,
        y,
        Math.sqrt(Math.max(0.003, radius * radius - u * u)),
      ]
      const a = fringe(x, 0.172, 0.186)
      const b = fringe(x + 0.115, 0.185, 0.179)
      const tip = fringe(x + 0.027, 0.08 + i * 0.013, 0.202 - i * 0.004)
      plaque(detail, hair, [a, b, tip])
      plaque(detail, hair, [a, tip, [x, 0.138, 0.015]])
      plaque(detail, hair, [b, tip, [x + 0.075, 0.15, 0.022]])
    }
    for (const s of [-1, 1])
      plaque(detail, hair, [
        [s * 0.206, 0.138, 0.09],
        [s * 0.146, 0.14, 0.16],
        [s * 0.175, 0.005, 0.099],
      ])
  } else {
    solid(
      detail,
      profile([
        [-0.434, 0.275, 0.128, -0.139],
        [-0.319, 0.23, 0.132, -0.126],
        [0.027, 0.216, 0.162, -0.076],
        [0.138, 0.197, 0.152, -0.043],
      ]),
      hair,
      0,
      0,
      0,
    )
    for (const s of [-1, 1]) {
      plaque(detail, hair, [
        [0.049, 0.178, 0.168],
        [0.029, 0.205, 0.145],
        [s * 0.161, 0.163, 0.15],
        [s * 0.204, 0.062, 0.085],
        [s * 0.14, 0.08, 0.155],
      ])
      plaque(detail, 0x82435a, [
        [0.04, 0.19, 0.173],
        [s * 0.129, 0.16, 0.161],
        [s * 0.163, 0.128, 0.148],
      ])
    }
  }
  batch(detail)

  const limbs = [-1, 1].map((s) => {
    const arm = group(body, s * chest, shoulder - 0.036, 0)
    const elbow = group(arm, 0, -0.279, 0)
    const sleeve = group(arm)
    tube(sleeve, cloth, 0, -0.105, 0, 0.078, 0.067, 0.263)
    oval(sleeve, cloth, 0, 0.008, 0, 0.078, 0.067, 0.078)
    tube(sleeve, trip ? cloth : skin, 0, -0.253, 0, 0.061, 0.054, 0.095)
    tube(elbow, skin, 0, -0.119, 0, 0.057, 0.04, 0.272)
    oval(elbow, skin, 0, -0.308, 0.009, 0.052, 0.089, 0.048)
    oval(elbow, skin, -s * 0.033, -0.279, 0.037, 0.022, 0.049, 0.021)
    if (trip) tube(elbow, 0xa9c2cc, 0, -0.037, 0, 0.065, 0.064, 0.061)
    if (s > 0) tube(elbow, trip ? 0x382338 : 0xa7958e, 0, -0.215, 0, 0.049, 0.048, 0.031)
    const leg = group(root, s * (trip ? 0.098 : 0.083), 0.78, 0)
    const thigh = group(leg)
    const knee = group(leg, 0, -0.366, 0)
    tube(thigh, trip ? pants : skin, 0, -0.158, 0, trip ? 0.101 : 0.082, 0.071, 0.423, 10)
    tube(knee, trip ? pants : skin, 0, -0.155, 0, 0.075, 0.057, 0.374, 10)
    oval(knee, 0x0b0d19, 0, -0.359, 0.037, 0.076, 0.056, 0.154)
    for (const joint of [sleeve, elbow, thigh, knee]) batch(joint)
    return { arm, elbow, leg, knee, s }
  })

  const [x, z] = rooms[room].seats[index]
  root.position.set(x, 0, z)
  let target = room
  let path: Point[] = []
  let stride = 0
  let listeningUntil = 0
  let glance = 0
  let lastLine = 0
  let previousMood: Mood | undefined
  function update(
    dt: number,
    t: number,
    next: Room,
    eye: Point,
    partner: Point,
    mood: Mood,
    talk: boolean,
    listen: boolean,
    snap: boolean,
  ) {
    const pos = root.position
    if (next !== target || snap) {
      target = next
      path = route(pos, next, index)
      if (snap) {
        const end = path.pop()!
        pos.set(end.x, 0, end.z)
        path = []
      }
    }
    const walking = path.length > 0
    const look = walking ? path[0] : eye
    const dx = look.x - pos.x,
      dz = look.z - pos.z
    let yaw = Math.atan2(dx, dz)
    // Let the eyes lead the turn. Hold the listener's gaze for a beat after
    // a line, but never carry that beat through a room change or undo.
    if (snap || walking || talk) listeningUntil = 0
    if (listen && !walking) listeningUntil = t + (trip ? 0.36 : 0.68)
    const towardsOther = Math.atan2(partner.x - pos.x, partner.z - pos.z) - yaw
    const looking =
      t < listeningUntil
        ? T.MathUtils.clamp(Math.atan2(Math.sin(towardsOther), Math.cos(towardsOther)), -1.15, 1.15)
        : 0
    glance = snap ? looking : T.MathUtils.damp(glance, looking, 6, dt)
    yaw += glance * 0.22
    const turn = Math.atan2(Math.sin(yaw - root.rotation.y), Math.cos(yaw - root.rotation.y))
    root.rotation.y += snap ? turn : turn * (1 - Math.exp(-dt * 7))
    if (walking) {
      const l = Math.hypot(dx, dz),
        step = Math.min(l, dt * 1.62)
      if (l > 0.001) {
        pos.x += (step * dx) / l
        pos.z += (step * dz) / l
      }
      if (l <= step + 0.005) path.shift()
      stride += step * 5.1
    }
    root.visible = Math.hypot(pos.x - eye.x, pos.z - eye.z) > 0.35
    const phase = t + index * 1.7,
      sway = Math.sin(phase * 1.9)
    body.position.y = walking ? 0.023 * Math.abs(Math.sin(stride)) : 0.006 * sway
    head.rotation.y = T.MathUtils.clamp((snap ? 0 : turn) + glance * 0.31, -0.46, 0.46) + 0.025 * sway
    head.rotation.z = poses[mood][3] * 0.02 + 0.019 * sway
    head.rotation.x = (talk ? 0.055 * Math.sin(phase * 6) : 0.015 * sway) + (mood === 'sad' ? 0.135 : 0)
    for (const { arm, elbow, leg, knee, s } of limbs) {
      const wave = walking ? s * Math.sin(stride) : 0
      const gesture = talk && s === (trip ? 1 : -1) && !walking ? 0.64 + 0.28 * Math.sin(phase * 4) : 0
      const ease = 1 - Math.exp(-dt * 10)
      leg.rotation.x += (-wave * 0.45 - leg.rotation.x) * ease
      knee.rotation.x += (Math.max(0, Math.cos(stride) * s) * (walking ? 0.55 : 0) - knee.rotation.x) * ease
      arm.rotation.x += (wave * 0.45 - gesture * 0.54 - arm.rotation.x) * ease
      arm.rotation.z = s * (0.122 + 0.02 * sway + gesture * 0.25)
      elbow.rotation.x += (-0.15 - gesture * 1.46 - elbow.rotation.x) * ease
    }
    const mouth = talk ? (mouthLevel(role) ?? 0.52 + Math.sin(phase * 21) * 0.4) : 0
    if (talk || snap || previousMood !== mood) lastLine = t
    previousMood = mood
    // A greeting settles into a smaller, closed smile while the player types.
    const smile = mood === 'happy' ? 1 - T.MathUtils.smoothstep(t - lastLine, 0.45, 1.25) : 0
    const gaze = T.MathUtils.clamp((snap ? 0 : turn * 2) + looking, -1, 1)
    face.paint(mood, phase % (trip ? 4.15 : 5.05) < 0.12, mouth, gaze, smile)
  }
  return { position: root.position, update }
}
