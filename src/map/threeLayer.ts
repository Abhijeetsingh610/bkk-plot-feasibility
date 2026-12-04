import * as THREE from 'three'
import earcut from 'earcut'
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MlMap } from 'maplibre-gl'
import { type Frame, type Poly, type Ring, toFrame } from '../engine/geom'
import { planeHeight } from '../engine/rules'
import type { Concept, Envelope } from '../engine/types'
import { MERC_PER_M, ORIGIN_MERC } from '../geo/local'

export interface SceneSpec {
  envelope: Envelope | null
  frame: Frame | null
  row: number
  concept: Concept | null
  blocked: boolean // envelope class not permitted on this plot (shown red)
}

const ENV_COLOR = 0x2f7df6
const MASS_COLORS = [0xe8a33d, 0xf2c27b] // podium, tower

function threeShape(p: Poly): THREE.Shape {
  const s = new THREE.Shape(p.outer.map(([x, y]) => new THREE.Vector2(x, y)))
  s.holes = p.holes.map((h) => new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, y))))
  return s
}

/** Prism with a sloped top: z(v) = cap or the road plane at that vertex. */
function envelopePieceGeometry(poly: Poly, top: (p: [number, number]) => number, skipWall: (a: [number, number], b: [number, number]) => boolean): THREE.BufferGeometry {
  const pos: number[] = []
  const rings: Ring[] = [poly.outer, ...poly.holes]
  const flat = rings.flat()
  const holeIdx: number[] = []
  let acc = poly.outer.length
  for (const h of poly.holes) { holeIdx.push(acc); acc += h.length }
  const tris = earcut(flat.flat(), holeIdx, 2)
  for (const i of tris) pos.push(flat[i][0], flat[i][1], top(flat[i]))
  for (const r of rings) {
    for (let i = 0; i < r.length; i++) {
      const a = r[i]
      const b = r[(i + 1) % r.length]
      if (skipWall(a, b)) continue
      const za = top(a)
      const zb = top(b)
      pos.push(a[0], a[1], 0, b[0], b[1], 0, b[0], b[1], zb, a[0], a[1], 0, b[0], b[1], zb, a[0], a[1], za)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.computeVertexNormals()
  return g
}

function disposeGroup(g: THREE.Group) {
  g.traverse((o) => {
    const m = o as THREE.Mesh
    m.geometry?.dispose()
    const mat = m.material as THREE.Material | THREE.Material[] | undefined
    if (Array.isArray(mat)) mat.forEach((x) => x.dispose())
    else mat?.dispose()
  })
  g.clear()
}

export class MassingLayer implements CustomLayerInterface {
  id = 'massing-3d'
  type = 'custom' as const
  renderingMode = '3d' as const
  private map?: MlMap
  private renderer?: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.Camera()
  private content = new THREE.Group()
  private model = new THREE.Matrix4()
    .makeTranslation(ORIGIN_MERC.x, ORIGIN_MERC.y, 0)
    .multiply(new THREE.Matrix4().makeScale(MERC_PER_M, -MERC_PER_M, MERC_PER_M))

  onAdd(map: MlMap, gl: WebGL2RenderingContext | WebGLRenderingContext): void {
    this.map = map
    this.scene.add(new THREE.AmbientLight(0xffffff, 1.6))
    const sun = new THREE.DirectionalLight(0xffffff, 1.8)
    sun.position.set(-0.4, -0.6, 1)
    this.scene.add(sun)
    this.scene.add(this.content)
    this.renderer = new THREE.WebGLRenderer({ canvas: map.getCanvas(), context: gl as WebGL2RenderingContext, antialias: true })
    this.renderer.autoClear = false
  }

  onRemove(): void {
    disposeGroup(this.content)
    this.renderer?.dispose()
  }

  update(spec: SceneSpec): void {
    disposeGroup(this.content)
    const { envelope, frame, concept, row, blocked } = spec
    const envColor = blocked ? 0xdc2626 : ENV_COLOR
    if (envelope && frame) {
      const tCap = envelope.cap === null ? null : envelope.cap / 2 - row
      const top = (p: [number, number]) => {
        const z = planeHeight(row, toFrame(frame, p)[1])
        return envelope.cap === null ? z : Math.min(envelope.cap, z)
      }
      const onSplit = (p: [number, number]) => tCap !== null && Math.abs(toFrame(frame, p)[1] - tCap) < 0.02
      for (const piece of envelope.pieces) {
        const g = envelopePieceGeometry(piece.poly, top, (a, b) => onSplit(a) && onSplit(b))
        const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: envColor, transparent: true, opacity: concept ? 0.1 : 0.22, side: THREE.DoubleSide, depthWrite: false }))
        this.content.add(mesh)
        const edges = new THREE.LineSegments(new THREE.EdgesGeometry(g, 20), new THREE.LineBasicMaterial({ color: envColor, transparent: true, opacity: 0.85 }))
        this.content.add(edges)
      }
    }
    if (concept) {
      concept.masses.forEach((m, i) => {
        for (const poly of m.shape) {
          const g = new THREE.ExtrudeGeometry(threeShape(poly), { depth: m.z1 - m.z0, bevelEnabled: false })
          g.translate(0, 0, m.z0)
          this.content.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: MASS_COLORS[Math.min(i, 1)] })))
          // one outline per floor slab, so floors on screen can be counted against the schedule
          const per = (m.z1 - m.z0) / m.floors
          const ring = [...poly.outer, poly.outer[0]]
          for (let k = 0; k <= m.floors; k++) {
            const z = m.z0 + k * per + 0.05
            const lg = new THREE.BufferGeometry().setFromPoints(ring.map(([x, y]) => new THREE.Vector3(x, y, z)))
            this.content.add(new THREE.Line(lg, new THREE.LineBasicMaterial({ color: 0x5b3a0c, transparent: true, opacity: k === 0 || k === m.floors ? 0.9 : 0.45 })))
          }
        }
      })
    }
    this.map?.triggerRepaint()
  }

  render(_gl: WebGL2RenderingContext | WebGLRenderingContext, options: CustomRenderMethodInput): void {
    if (!this.renderer) return
    const main = new THREE.Matrix4().fromArray(options.defaultProjectionData.mainMatrix as unknown as number[])
    this.camera.projectionMatrix = main.multiply(this.model)
    this.renderer.resetState()
    this.renderer.render(this.scene, this.camera)
  }
}
