// One unit = one metre. +x is east, -z looks towards the balcony.
export type Point = { x: number; z: number }
export type Block = { x: number; z: number; w: number; d: number }
export const rooms = {
  living_room: {
    x: 0,
    z: 2.65,
    yaw: 0,
    seats: [
      [-0.72, 0.25],
      [0.72, 0.25],
    ],
  },
  kitchen: {
    x: -4.4,
    z: 0.52,
    yaw: 1.29,
    seats: [
      [-6.35, 0.64],
      [-6.35, -0.64],
    ],
  },
  dining_room: {
    x: 4.4,
    z: 0.7,
    yaw: -1.05,
    seats: [
      [6.35, -0.64],
      [6.35, 0.64],
    ],
  },
  balcony: {
    x: 0,
    z: -4.35,
    yaw: 0,
    seats: [
      [-0.86, -5.95],
      [0.86, -5.95],
    ],
  },
}
export type Room = keyof typeof rooms
export function isRoom(id: string): id is Room {
  return Object.hasOwn(rooms, id)
}
export function roomAt({ x, z }: Point): Room {
  if (x < -4) return 'kitchen'
  if (x > 4) return 'dining_room'
  if (z < -4) return 'balcony'
  return 'living_room'
}

export const walls: Block[] = [
  { x: 0, z: 4, w: 8, d: 0.14 },
  ...[-1, 1].flatMap((side) => [
    ...[-1, 1].map((dir) => ({ x: side * 4, z: 2.6 * dir, w: 0.14, d: 2.8 })),
    { x: side * 8, z: 0, w: 0.14, d: 6 },
    ...[-1, 1].map((dir) => ({ x: side * 6, z: 3 * dir, w: 4, d: 0.14 })),
    { x: side * 3.57, z: -4, w: 0.86, d: 0.14 },
  ]),
]
export const rail: Block[] = [
  { x: 0, z: -6.8, w: 6.4, d: 0.08 },
  ...[-1, 1].map((side) => ({ x: side * 3.2, z: -5.4, w: 0.08, d: 2.8 })),
]
export const glass = [-1, 1].map((side) => ({ x: side * 2.2, z: -4, w: 2, d: 0.08 }))

export function free(p: Point, objects: Block[], radius = 0.23) {
  return !objects.some((b) => Math.abs(p.x - b.x) < b.w / 2 + radius && Math.abs(p.z - b.z) < b.d / 2 + radius)
}

// The centre of each doorway and the lounge are clear of furniture.
// Use separate lanes for the two actors so they can cross in a doorway.
export function route(start: Point, destination: Room, actor: number): Point[] {
  const lane = actor ? 0.42 : -0.42
  const gates = {
    kitchen: { x: -4, z: -lane },
    dining_room: { x: 4, z: lane },
    balcony: { x: lane, z: -4 },
    living_room: { x: lane, z: 0 },
  }
  const [x, z] = rooms[destination].seats[actor]
  const current = roomAt(start)
  const path: Point[] = []
  if (current !== destination) {
    if (current !== 'living_room') path.push(gates[current])
    if (destination !== 'living_room') {
      path.push({ x: lane, z: lane }, gates[destination])
    }
  }
  path.push({ x, z })
  return path
}
