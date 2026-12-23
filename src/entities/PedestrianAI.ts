import * as T from 'three'
import { Session } from '../core/Session'
import { CHAT } from '../config/ChengduLore'
import { angleDelta, randomSeed } from '../config/Constants'
import { canvasTexture } from '../assets/TextureFactory'
import { CrowdView, type Figure } from './CrowdView'
import type { Target } from './Vehicle'
import { type RoadNode } from '../world/RoadNetwork'
type Mood = 'WALK' | 'CROSS' | 'FLEE' | 'DOWN'
class Walker implements Target, Figure {
  p = new T.Vector3()
  yaw = 0
  width = 0.58
  height = 1.94
  depth = 0.49
  alive = true
  team = 'civilian'
  phase = 0
  fallen = 0
  armed = false
  mood: Mood = 'WALK'
  age = 0
  vx = 0
  vz = 0
  vy = 0
  hp = 58
  to: RoadNode
  from: RoadNode
  side = 1
  crossed = false
  constructor(
    public color: number,
    node: RoadNode
  ) {
    this.from = this.to = node
  }
  hit(n: number, dx: number, dz: number) {
    this.hp -= n
    this.vx = dx * 0.22
    this.vz = dz * 0.22
    this.vy = 3
    this.fallen = 1
    this.age = 0
    this.alive = this.hp > 0
    this.mood = 'DOWN'
  }
}
export class PedestrianAI {
  actors: Walker[] = []
  private view: CrowdView
  private rng = randomSeed(932)
  private tick = 0
  private timer = 0
  private bubbleIndex = 0
  private bubbles: { sprite: T.Sprite; person: Walker | null; life: number }[] = []
  private lines: T.SpriteMaterial[] = []
  constructor(private g: Session) {
    const { roads } = g.city
    this.view = new CrowdView(g.engine.scene, 110)
    const colors = [0x7aa7aa, 0xc68c70, 0xead197, 0x8c769c, 0x63769c, 0x9e5463, 0x5f867d]
    for (let i = 0; i < 104; i++) {
      const n =
        i < 16
          ? roads.nearest(((i % 4) - 1) * 100, (Math.floor(i / 4) - 1) * 100)
          : roads.nodes[Math.floor(this.rng() * roads.nodes.length)]
      const a = new Walker(colors[i % 7], n)
      this.actors.push(a)
      this.place(a, n, i)
    }
    this.lines = CHAT.map(
      (line) =>
        new T.SpriteMaterial({
          map: canvasTexture(384, 80, (c) => {
            c.fillStyle = 'rgba(11,32,42,.86)'
            c.beginPath()
            c.roundRect(3, 7, 378, 64, 12)
            c.fill()
            c.strokeStyle = '#79c7c1'
            c.lineWidth = 2
            c.stroke()
            c.fillStyle = '#edf5ed'
            c.font = 'bold 32px "Microsoft YaHei",sans-serif'
            c.textAlign = 'center'
            c.textBaseline = 'middle'
            c.fillText(line, 192, 40, 357)
          }),
          transparent: true,
          depthWrite: false,
        })
    )
    for (let i = 0; i < 4; i++) {
      const sprite = new T.Sprite(this.lines[0])
      sprite.visible = false
      sprite.scale.set(4.8, 1, 1)
      g.engine.scene.add(sprite)
      this.bubbles.push({ sprite, person: null, life: 0 })
    }
    g.bus.on('alarm', (p) => {
      for (const a of this.actors) {
        const dx = a.p.x - p.x,
          dz = a.p.z - p.z,
          n = Math.hypot(dx, dz)
        if (n < 48 && a.mood !== 'DOWN') {
          a.mood = 'FLEE'
          a.age = 4 + this.rng() * 3
          a.yaw = Math.atan2(dx || 0.1, dz)
        }
      }
    })
  }
  private choose(a: Walker) {
    const n = a.to,
      links = n.links
    let id = links[Math.floor(this.rng() * links.length)]
    if (id === a.from.id && links.length > 1) id = links[(links.indexOf(id) + 1) % links.length]
    a.from = n
    a.to = this.g.city.roads.nodes[id]
    a.crossed = false
  }
  private place(a: Walker, n: RoadNode, i: number) {
    a.to = n
    this.choose(a)
    a.side = i % 2 ? 1 : -1
    const t = this.rng() * 0.8,
      dx = a.to.x - n.x,
      dz = a.to.z - n.z,
      len = Math.hypot(dx, dz) || 1
    a.p.set(n.x + dx * t + (dz / len) * 14 * a.side, 0, n.z + dz * t - (dx / len) * 14 * a.side)
    a.alive = true
    a.fallen = 0
    a.hp = 58
    a.mood = 'WALK'
  }
  eject(x: number, z: number) {
    let a = this.actors[0]
    for (const v of this.actors)
      if (v.p.distanceToSquared(this.g.player.focus) > a.p.distanceToSquared(this.g.player.focus)) a = v
    a.p.set(x + 2, 0, z)
    a.mood = 'FLEE'
    a.fallen = 0
    a.alive = true
    a.age = 7
    a.yaw = Math.PI / 2
    this.say(a, 6)
  }
  private say(a: Walker, i: number) {
    const b = this.bubbles[this.bubbleIndex++ % 4]
    b.person = a
    b.life = 2.8
    b.sprite.material = this.lines[i % this.lines.length]
    b.sprite.visible = true
  }
  update(dt: number) {
    const { city, player } = this.g,
      focus = player.focus,
      v = player.ride
    this.tick += dt
    this.timer -= dt
    let nearby: Walker | undefined
    for (let i = 0; i < this.actors.length; i++) {
      const a = this.actors[i]
      if (a.mood === 'DOWN') {
        a.age += dt
        a.vy -= 17 * dt
        city.physics.slide(a.p, a.vx * dt, a.vz * dt, 0.3)
        a.p.y = Math.max(city.physics.ground(a.p.x, a.p.z), a.p.y + a.vy * dt)
        a.vx *= 0.95
        a.vz *= 0.95
        if (a.age > (a.alive ? 2.5 : 26)) {
          this.place(a, city.roads.nearest(a.p.x, a.p.z), i)
        }
        continue
      }
      if (v && v.speed > 15 && v.p.distanceToSquared(a.p) < (v.width * 0.52 + 0.58) ** 2) {
        a.hit(v.speed * 1.5, v.v.x * 2, v.v.z * 2)
        this.g.bus.emit('crime', 24)
        this.g.bus.emit('alarm', a.p)
        continue
      }
      let speed = 1.25 + (i % 7) * 0.1
      if (a.mood === 'FLEE') {
        a.age -= dt
        speed = 5.1
        if (a.age <= 0) {
          a.to = city.roads.nearest(a.p.x, a.p.z)
          this.choose(a)
          a.mood = 'WALK'
        }
      } else {
        const dz = a.to.z - a.from.z,
          dx = a.to.x - a.from.x,
          n = Math.hypot(dx, dz) || 1
        const bridge = dx === 0 && Math.min(a.to.z, a.from.z) === 185 && Math.max(a.to.z, a.from.z) === 268
        const side = (bridge ? 10 : 14) * a.side
        const tx = a.to.x + (dz / n) * side,
          tz = a.to.z - (dx / n) * side,
          ex = tx - a.p.x,
          ez = tz - a.p.z,
          dist = Math.hypot(ex, ez)
        if (dist < 2) {
          this.choose(a)
          continue
        }
        if (dist < 16 && !a.crossed) {
          if (!city.roads.green(a.to, dz !== 0)) continue
          a.crossed = true
          a.mood = 'CROSS'
        }
        a.yaw += angleDelta(a.yaw, Math.atan2(ex, ez)) * Math.min(1, dt * 6)
      }
      const hit = city.physics.slide(a.p, Math.sin(a.yaw) * speed * dt, Math.cos(a.yaw) * speed * dt, 0.29)
      if (hit && a.mood === 'FLEE') a.yaw += 1.1
      if (hit && a.mood === 'WALK') {
        a.to = city.roads.nearest(a.p.x, a.p.z)
        this.choose(a)
      }
      a.p.y = city.physics.ground(a.p.x, a.p.z)
      city.physics.recover(a.p)
      a.phase += dt * speed * 4
      if (a.p.distanceToSquared(focus) < 26 * 26 && (i + Math.floor(this.tick)) % 3 === 0) nearby = a
    }
    if (this.timer <= 0 && nearby) {
      this.say(nearby, Math.floor(this.rng() * CHAT.length))
      this.timer = 3.5 + this.rng() * 3
    }
    for (const b of this.bubbles) {
      b.life -= dt
      if (b.life <= 0 || !b.person || !b.person.alive) {
        b.sprite.visible = false
        continue
      }
      b.sprite.position.copy(b.person.p)
      b.sprite.position.y += 2.7
    }
  }
  render() {
    this.view.render(this.actors, this.g.player.focus)
  }
}
