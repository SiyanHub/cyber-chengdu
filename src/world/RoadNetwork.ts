import { dist2, type Point } from '../config/Constants'
export interface RoadNode extends Point {
  id: number
  links: number[]
}
export const xs = [-500, -400, -300, -200, -100, 0, 100, 200, 300, 400, 500],
  zs = [-500, -400, -300, -200, -100, 0, 100, 185, 268, 300, 400, 500]
export class RoadNetwork {
  nodes: RoadNode[] = []
  edges: [RoadNode, RoadNode][] = []
  time = 0
  constructor() {
    for (const z of zs) for (const x of xs) this.nodes.push({ x, z, id: this.nodes.length, links: [] })
    const link = (a: RoadNode, b: RoadNode) => {
      a.links.push(b.id)
      b.links.push(a.id)
      this.edges.push([a, b])
    }
    for (let j = 0; j < zs.length; j++)
      for (let i = 0; i < xs.length; i++) {
        const a = this.nodes[j * xs.length + i]
        if (i + 1 < xs.length) link(a, this.nodes[a.id + 1])
        if (j + 1 < zs.length && (zs[j] !== 185 || a.x === 0 || a.x === 200))
          link(a, this.nodes[a.id + xs.length])
      }
  }
  nearest(x: number, z: number) {
    let best = this.nodes[0],
      min = Infinity
    for (const p of this.nodes) {
      const d = (p.x - x) ** 2 + (p.z - z) ** 2
      if (d < min) {
        min = d
        best = p
      }
    }
    return best
  }
  green(node: RoadNode, vertical: boolean) {
    const t = (this.time + ((node.id * 7) % 13)) % 20
    return vertical ? t < 8.6 : t >= 10 && t < 18.6
  }
  private project(p: Point) {
    let edge = this.edges[0],
      x = 0,
      z = 0,
      min = Infinity
    for (const pair of this.edges) {
      const [a, b] = pair,
        dx = b.x - a.x,
        dz = b.z - a.z,
        t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz)))
      const px = a.x + t * dx,
        pz = a.z + t * dz,
        dist = (px - p.x) ** 2 + (pz - p.z) ** 2
      if (dist < min) {
        edge = pair
        x = px
        z = pz
        min = dist
      }
    }
    return { x, z, edge }
  }
  path(a: Point, b: Point): Point[] {
    const start = this.project(a),
      end = this.project(b)
    const route: Point[] = [{ x: a.x, z: a.z }]
    const append = (p: Point) => {
      if (dist2(route[route.length - 1], p) > 0.09) route.push({ x: p.x, z: p.z })
    }
    append(start)
    if (start.edge !== end.edge) {
      const costs = new Float64Array(this.nodes.length).fill(Infinity),
        prev = new Int16Array(this.nodes.length).fill(-1),
        open = new Set<number>()
      for (const node of start.edge) {
        costs[node.id] = Math.sqrt(dist2(start, node))
        open.add(node.id)
      }
      let finish = -1,
        finishCost = Infinity
      while (open.size) {
        let best = -1,
          min = Infinity
        for (const id of open) {
          const n = this.nodes[id],
            f = costs[id] + Math.abs(end.x - n.x) + Math.abs(end.z - n.z)
          if (f < min) {
            min = f
            best = id
          }
        }
        if (min >= finishCost) break
        open.delete(best)
        const node = this.nodes[best]
        if (end.edge.includes(node)) {
          finish = best
          finishCost = costs[best] + Math.sqrt(dist2(node, end))
        }
        for (const id of node.links) {
          const next = this.nodes[id],
            cost = costs[best] + Math.sqrt(dist2(node, next))
          if (cost < costs[id]) {
            costs[id] = cost
            prev[id] = best
            open.add(id)
          }
        }
      }
      const via: RoadNode[] = []
      for (let id = finish; id !== -1; id = prev[id]) via.push(this.nodes[id])
      for (const n of via.reverse()) append(n)
    }
    append(end)
    append(b)
    return route
  }
}
