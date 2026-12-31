// Run with Node 22.6+ via node --experimental-strip-types --test tests/apartment.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { free, glass, rail, roomAt, rooms, route, walls } from '../src/components/play/apartment/layout.ts'

const barriers = [...walls, ...glass, ...rail]

test('map arrivals place the camera in the selected room, outside solid walls', () => {
  for (const [room, point] of Object.entries(rooms)) {
    assert.equal(roomAt(point), room)
    assert.ok(free(point, barriers))
  }
})

test('open doorways, closed walls, glass and railings stop the camera where expected', () => {
  for (const x of [-4, 4]) {
    assert.ok(free({ x, z: 0 }, barriers))
    assert.ok(!free({ x, z: 1.12 }, barriers))
    assert.ok(!free({ x, z: 2 }, barriers))
  }
  assert.ok(free({ x: 0, z: -4 }, barriers))
  assert.ok(!free({ x: 1.8, z: -4 }, barriers))
  assert.ok(!free({ x: 0, z: -6.7 }, barriers))
  assert.ok(!free({ x: 0, z: 3.9 }, barriers))
})

test('both actors go through doors and visit the lounge between side rooms', () => {
  for (const [from, room] of Object.entries(rooms)) {
    for (const to of Object.keys(rooms)) {
      for (const actor of [0, 1]) {
        const [x, z] = room.seats[actor]
        let pos = { x, z }
        const visited = new Set([from])
        for (const goal of route(pos, to, actor)) {
          for (let i = 1; i <= 80; i++) {
            const p = { x: pos.x + ((goal.x - pos.x) * i) / 80, z: pos.z + ((goal.z - pos.z) * i) / 80 }
            assert.ok(free(p, barriers), JSON.stringify({ from, to, p }))
            visited.add(roomAt(p))
          }
          pos = goal
        }
        assert.equal(roomAt(pos), to)
        assert.deepEqual([pos.x, pos.z], rooms[to].seats[actor])
        if (from !== to) assert.ok(visited.has('living_room'))
      }
    }
  }
})
