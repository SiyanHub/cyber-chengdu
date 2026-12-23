import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
const unitBox = new T.BoxGeometry(1, 1, 1),
  unitBall = new T.SphereGeometry(0.5, 12, 8),
  unitCylinder = new T.CylinderGeometry(0.5, 0.5, 1, 12),
  unitCone = new T.ConeGeometry(0.5, 1, 8)
const ring = new T.TorusGeometry(0.46, 0.012, 6, 64),
  plane = new T.PlaneGeometry(1, 1)
export const shapes = {
  box: unitBox,
  bevel: new RoundedBoxGeometry(1, 1, 1, 2, 0.12),
  ball: unitBall,
  tube: unitCylinder,
  cone: unitCone,
  ring,
  plane,
}
export type Shape = keyof typeof shapes
export const scratch = new T.Object3D()
const tint = new T.Color()
export function transform(
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  rx = 0,
  ry = 0,
  rz = 0
) {
  scratch.position.set(x, y, z)
  scratch.scale.set(w, h, d)
  scratch.rotation.set(rx, ry, rz, 'YXZ')
  scratch.updateMatrix()
  return scratch.matrix
}
export function standard(
  color: T.ColorRepresentation,
  metal = 0.2,
  rough = 0.6,
  emissive?: T.ColorRepresentation
) {
  return new T.MeshStandardMaterial({
    color,
    metalness: metal,
    roughness: rough,
    emissive: emissive ?? 0,
    emissiveIntensity: 1.2,
  })
}
export const solid = standard(0xffffff),
  glow = standard(0xffffff, 0.22, 0.38, 0xffffff),
  unlit = new T.MeshBasicMaterial({ color: 0xffffff })
glow.onBeforeCompile = (s) => {
  s.fragmentShader = s.fragmentShader.replace(
    '#include <emissivemap_fragment>',
    '#include <emissivemap_fragment>\n#ifdef USE_COLOR\ntotalEmissiveRadiance *= vColor.rgb;\n#endif'
  )
}
export class Batch {
  private parts = new Map<
    string,
    { g: T.BufferGeometry; m: T.Material; matrices: T.Matrix4[]; colors: T.Color[] }
  >()
  constructor(private parent: T.Object3D) {}
  add(
    shape: Shape | T.BufferGeometry,
    mat: T.Material,
    color: T.ColorRepresentation,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rx = 0,
    ry = 0,
    rz = 0
  ) {
    const g = typeof shape === 'string' ? shapes[shape] : shape,
      k = g.uuid + mat.uuid
    let entry = this.parts.get(k)
    if (!entry) {
      entry = { g, m: mat, matrices: [], colors: [] }
      this.parts.set(k, entry)
    }
    entry.matrices.push(transform(x, y, z, w, h, d, rx, ry, rz).clone())
    entry.colors.push(new T.Color(color))
  }
  finish() {
    for (const e of this.parts.values()) {
      const mesh = new T.InstancedMesh(e.g, e.m, e.colors.length)
      for (let i = 0; i < e.colors.length; i++) {
        mesh.setMatrixAt(i, e.matrices[i])
        mesh.setColorAt(i, e.colors[i])
      }
      mesh.computeBoundingSphere()
      this.parent.add(mesh)
    }
    this.parts.clear()
  }
}
export interface Piece {
  s: Shape
  c: T.ColorRepresentation
  p: [number, number, number]
  size: [number, number, number]
  r?: [number, number, number]
}
export function merged(pieces: Piece[]) {
  const copies: T.BufferGeometry[] = []
  for (const part of pieces) {
    const original = shapes[part.s],
      g = original.index ? original.toNonIndexed() : original.clone()
    g.applyMatrix4(transform(...part.p, ...part.size, ...(part.r ?? ([0, 0, 0] as [number, number, number]))))
    const color = new T.Color(part.c),
      values = new Float32Array(g.attributes.position.count * 3)
    for (let i = 0; i < values.length; i += 3) {
      values[i] = color.r
      values[i + 1] = color.g
      values[i + 2] = color.b
    }
    g.setAttribute('color', new T.BufferAttribute(values, 3))
    copies.push(g)
  }
  const result = mergeGeometries(copies)!
  for (const c of copies) c.dispose()
  return result
}
export class StreamMesh {
  readonly mesh: T.InstancedMesh
  count = 0
  constructor(parent: T.Object3D, g: T.BufferGeometry, m: T.Material, capacity: number) {
    this.mesh = new T.InstancedMesh(g, m, capacity)
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.mesh.frustumCulled = false
    this.mesh.count = 0
    parent.add(this.mesh)
  }
  begin() {
    this.count = 0
  }
  add(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rx = 0,
    ry = 0,
    rz = 0,
    color?: T.ColorRepresentation
  ) {
    if (this.count >= this.mesh.instanceMatrix.count) return
    this.mesh.setMatrixAt(this.count, transform(x, y, z, w, h, d, rx, ry, rz))
    if (color !== undefined) this.mesh.setColorAt(this.count, tint.set(color))
    this.count++
  }
  end() {
    this.mesh.count = this.count
    this.mesh.visible = this.count > 0
    this.mesh.instanceMatrix.needsUpdate = true
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true
  }
}
export function scaledFacade(map: T.Texture) {
  const m = new T.MeshStandardMaterial({
    color: 0xe0e1ec,
    map,
    emissive: 0xffffff,
    emissiveMap: map,
    emissiveIntensity: 0.7,
    metalness: 0.35,
    roughness: 0.45,
  })
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace(
      '#include <uv_vertex>',
      `#include <uv_vertex>
 #ifdef USE_INSTANCING
 vec3 span=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
 vec2 scaleUV= abs(normal.y)>.5 ? span.xz/19. : vec2(abs(normal.x)>.5?span.z:span.x,span.y)/22.;
 vMapUv *=scaleUV; vEmissiveMapUv *=scaleUV;
 #endif`
    )
  }
  return m
}
