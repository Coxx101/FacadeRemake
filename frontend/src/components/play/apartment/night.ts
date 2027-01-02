import * as T from 'three'

// The apartment is batched in world coordinates. Project the window and
// local pools of light onto its surfaces without a shadow-map pass.
export function lightInterior(interior: T.Group) {
  for (const surface of interior.children) {
    if (!(surface instanceof T.Mesh)) continue
    const material: T.MeshBasicMaterial = surface.material
    material.onBeforeCompile = (shader) => {
      shader.vertexShader =
        'varying vec3 roomPoint;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nroomPoint = position;')
      shader.fragmentShader =
        'varying vec3 roomPoint;\n' +
        shader.fragmentShader.replace(
          '#include <color_fragment>',
          `#include <color_fragment>
        vec3 p = roomPoint;
        // Cloudy evening light spreads across the room without hard bars.
        float windowLight = (1. - smoothstep(2., 4.4, abs(p.x))) * (1. - smoothstep(-4., 3.5, p.z));
        float lamp = 1. - smoothstep(.1, 2.45, distance(p,vec3(-3.5,1.48,-1.72)));
        float kitchen = 1. - smoothstep(.4, 3., distance(p,vec3(-5.86,2.3,.13)));
        float dining = 1. - smoothstep(.15, 2.85, distance(p,vec3(6.15,2.1,-1.97)));
        vec3 light = vec3(.46,.54,.68) + windowLight * vec3(.12,.25,.44)
          + lamp * vec3(.83,.61,.35) + kitchen * vec3(.38,.54,.49) + dining * vec3(.62,.48,.36);
        diffuseColor.rgb *= light;
        `,
        )
    }
  }
}

// Distant light and a narrow band of haze at the horizon, behind the roofline.
export function sky(scene: T.Scene) {
  const surface = document.createElement('canvas')
  surface.width = 2048
  surface.height = 1024
  const ctx = surface.getContext('2d')!
  const gradient = ctx.createLinearGradient(0, 285, 0, 570)
  gradient.addColorStop(0, '#152341')
  gradient.addColorStop(0.45, '#47597d')
  gradient.addColorStop(0.73, '#9aa6bf')
  gradient.addColorStop(1, '#122239')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 2048, 1024)
  for (let i = 0; i < 76; i++) {
    ctx.fillStyle = i % 3 ? '#29396321' : '#c3d2df26'
    ctx.fillRect(960 + Math.sin(i * 17) * 492, 375 + ((i * 43) % 110), 40 + (i % 7) * 23, 1 + (i % 3))
  }
  const map = new T.CanvasTexture(surface)
  map.colorSpace = T.SRGBColorSpace
  const backdrop = new T.Mesh(new T.PlaneGeometry(100, 50), new T.MeshBasicMaterial({ map }))
  backdrop.position.z = -32
  scene.add(backdrop)
}

// Two identical vertical spans keep the drizzle continuous across the loop.
// The glass and balcony are at z=-4 and z=-6.8, respectively.
export function rain(scene: T.Scene) {
  const positions = []
  const span = 14
  for (let i = 0; i < 340; i++) {
    const x = Math.sin(72.6 * i) * 8
    const z = -4.35 - (i % 37) * 0.22
    const start = ((i * 1.61) % span) - 6
    for (const y of [start, start + span]) {
      positions.push(x, y, z, x + 0.019, y - 0.12 - (i % 5) * 0.016, z)
    }
  }
  const drops = new T.BufferGeometry()
  drops.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  const streaks = new T.LineSegments(
    drops,
    new T.LineBasicMaterial({
      color: 0xade0f6,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    }),
  )
  scene.add(streaks)
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
  return (t: number) => {
    streaks.visible = !reduced.matches
    streaks.position.y = -((t * 4.5) % span)
  }
}
