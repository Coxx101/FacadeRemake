import * as T from 'three'
import { usePlayStore } from '../../../store/usePlayStore'
import { spatialVoice } from '../speech'
import { actor } from './actor'
import { apartment } from './apartment'
import { rain } from './night'
import { free, isRoom, roomAt, rooms, type Room } from './layout'
import type { Mood, Role } from '../moods'

export type Performance = Record<Role, Mood> & { speaking: string | null }

export function mount(
  canvas: HTMLCanvasElement,
  performanceState: () => Performance,
  input: (role?: Role) => void,
) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false })
  const scene = new T.Scene()
  scene.background = new T.Color(0x0a1121)
  const blocks = apartment(scene)
  const rainfall = rain(scene)
  const camera = new T.PerspectiveCamera(50, 1, 0.035, 65)
  const player = camera.position
  const initial = usePlayStore.getState()
  const positions = initial.entityLocations
  const trip = actor(scene, 'trip', isRoom(positions.trip) ? positions.trip : 'living_room')
  const grace = actor(scene, 'grace', isRoom(positions.grace) ? positions.grace : 'living_room')
  let yaw = 0,
    pitch = 0,
    travelled = 0,
    time = 1
  let room: Room = 'living_room'
  let crossing: Room | null = null
  let snap = true
  const keys = new Set<string>()
  let pointer: { x: number; y: number; id: number; distance: number } | null = null
  function home(next: Room) {
    room = next
    const spawn = rooms[next]
    player.set(spawn.x, 1.49, spawn.z)
    yaw = spawn.yaw
    pitch = next === 'balcony' ? 0 : next === 'dining_room' ? -0.17 : -0.094
    crossing = null
    keys.clear()
  }
  home(isRoom(initial.playerLocation) ? initial.playerLocation : 'living_room')
  // Server confirmation preserves the exact crossing point. Map clicks, undo
  // and a new session instead place the camera at the room's viewing position.
  const unsubscribe = usePlayStore.subscribe((s, prev) => {
    if (s.restoring || !s.playerLocation || s.turn < prev.turn) {
      snap = true
      home(isRoom(s.playerLocation) ? s.playerLocation : 'living_room')
    } else if (isRoom(s.playerLocation) && s.playerLocation !== prev.playerLocation) {
      if (crossing === s.playerLocation) {
        room = crossing
        crossing = null
      } else home(s.playerLocation)
    } else if (crossing && !s.isLoading && prev.isLoading) home(room)
  })
  function step(dx: number, dz: number) {
    const p = { x: player.x + dx, z: player.z + dz }
    if (!free(p, blocks)) return
    for (const a of [trip, grace]) {
      const dist = Math.hypot(p.x - a.position.x, p.z - a.position.z)
      if (dist < 0.61 && dist < Math.hypot(player.x - a.position.x, player.z - a.position.z)) return
    }
    const next = roomAt(p)
    if (next !== room) {
      const s = usePlayStore.getState()
      if (
        crossing ||
        s.isLoading ||
        s.gameEnded ||
        s.restoring ||
        !s.connected ||
        !s.locations.find((l) => l.id === room)?.adjacent.includes(next)
      )
        return
      crossing = next
      s.moveToLocation(next)
    }
    player.x = p.x
    player.z = p.z
    travelled += Math.hypot(dx, dz)
  }
  const events = new AbortController()
  const opts = { signal: events.signal }
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button !== 0) return
      canvas.focus()
      canvas.setPointerCapture(e.pointerId)
      pointer = { x: e.clientX, y: e.clientY, id: e.pointerId, distance: 0 }
    },
    opts,
  )
  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (pointer?.id !== e.pointerId) return
      pointer.distance += Math.hypot(e.clientX - pointer.x, e.clientY - pointer.y)
      yaw -= (e.clientX - pointer.x) * 0.006
      pitch = T.MathUtils.clamp(pitch - (e.clientY - pointer.y) * 0.005, -1.15, 0.93)
      pointer.x = e.clientX
      pointer.y = e.clientY
    },
    opts,
  )
  // Test against the apartment too, so a wall blocks clicks on a hidden actor.
  const ray = new T.Raycaster()
  canvas.addEventListener(
    'pointerup',
    (e) => {
      if (pointer?.id !== e.pointerId || pointer.distance > 5) return
      const rect = canvas.getBoundingClientRect()
      ray.setFromCamera(
        new T.Vector2(
          (2 * (e.clientX - rect.left)) / rect.width - 1,
          1 - (2 * (e.clientY - rect.top)) / rect.height,
        ),
        camera,
      )
      const surfaces: T.Mesh[] = []
      scene.traverseVisible((child) => {
        if (child instanceof T.Mesh) surfaces.push(child)
      })
      let hit: T.Object3D | null = ray.intersectObjects(surfaces, false)[0]?.object
      while (hit && !hit.userData.role) hit = hit.parent
      if (hit) input(hit.userData.role)
    },
    opts,
  )
  canvas.addEventListener(
    'lostpointercapture',
    () => {
      pointer = null
    },
    opts,
  )
  canvas.addEventListener(
    'keydown',
    (e) => {
      if (e.altKey || e.metaKey || e.ctrlKey || e.isComposing) return
      if (e.code === 'Enter') {
        e.preventDefault()
        input()
        return
      }
      if (e.code === 'KeyR') {
        home(room)
        return
      }
      if (e.code === 'Escape') {
        canvas.blur()
        return
      }
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault()
        keys.add(e.code)
      }
    },
    opts,
  )
  canvas.addEventListener('keyup', (e) => keys.delete(e.code), opts)
  canvas.addEventListener('blur', () => keys.clear(), opts)
  window.addEventListener('blur', () => keys.clear(), opts)

  let scale = 1
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6, 1600 / w) * scale)
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.fov = T.MathUtils.clamp(T.MathUtils.radToDeg(2 * Math.atan(0.8 / camera.aspect)), 34, 82)
    camera.updateProjectionMatrix()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  let then = 0,
    frame = 0,
    slow = 0
  const key = (code: string) => Number(keys.has(code))
  function draw(now: number) {
    frame = requestAnimationFrame(draw)
    if (then && now - then < 1000 / 62) return
    // Bound the render cost on integrated GPUs and software WebGL.
    if (then && now - then > 85 && !document.hidden) slow++
    else slow = 0
    if (slow === 8 && scale > 0.7) {
      scale = 0.68
      resize()
    }
    const dt = then ? Math.min(0.16, (now - then) / 1000) : 0
    then = now
    time += dt
    yaw += (key('ArrowLeft') - key('ArrowRight')) * dt * 1.95
    const forward = key('KeyW') + key('ArrowUp') - key('KeyS') - key('ArrowDown')
    const side = key('KeyD') - key('KeyA')
    if ((forward || side) && !crossing) {
      const pace = (dt * 2.55) / Math.hypot(forward, side)
      step((side * Math.cos(yaw) - forward * Math.sin(yaw)) * pace, 0)
      if (!crossing) step(0, (-forward * Math.cos(yaw) - side * Math.sin(yaw)) * pace)
    }
    player.y = 1.49 + Math.sin(travelled * 7) * 0.012
    camera.rotation.set(pitch, yaw, 0, 'YXZ')
    const state = usePlayStore.getState()
    const loc = state.entityLocations
    const cue = performanceState()
    const together = loc.trip === loc.grace
    trip.update(
      dt,
      time,
      isRoom(loc.trip) ? loc.trip : 'living_room',
      player,
      grace.position,
      cue.trip,
      cue.speaking === 'trip',
      together && cue.speaking === 'grace',
      snap,
    )
    grace.update(
      dt,
      time,
      isRoom(loc.grace) ? loc.grace : 'living_room',
      player,
      trip.position,
      cue.grace,
      cue.speaking === 'grace',
      together && cue.speaking === 'trip',
      snap,
    )
    const source = cue.speaking === 'trip' ? trip.position : grace.position
    const dx = source.x - player.x,
      dz = source.z - player.z
    const distance = Math.hypot(dx, dz)
    spatialVoice((dx * Math.cos(yaw) - dz * Math.sin(yaw)) / Math.max(distance, 1), distance)
    snap = false
    rainfall(time)
    renderer.render(scene, camera)
  }
  frame = requestAnimationFrame(draw)
  return () => {
    cancelAnimationFrame(frame)
    events.abort()
    observer.disconnect()
    unsubscribe()
    spatialVoice(0, 0)
    scene.traverse((node) => {
      if (node instanceof T.Mesh || node instanceof T.LineSegments) {
        node.geometry.dispose()
        node.material.map?.dispose()
        node.material.dispose()
      }
    })
    renderer.dispose()
  }
}
