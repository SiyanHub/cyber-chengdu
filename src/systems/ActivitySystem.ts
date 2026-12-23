import { Session } from '../core/Session'
import { Ecology } from '../core/Ecology'
import { CASH, dist2, randomSeed } from '../config/Constants'
import { CHIPS, JUMPS } from '../world/Landmarks'
import { STORES } from '../world/PropsManager'
import { Vehicle } from '../entities/Vehicle'
export const GOODS = [
  { name: '霓虹战术冲锋枪', price: 1200 },
  { name: '离子霰弹枪', price: 2000 },
  { name: '全武器弹药包', price: 120 },
  { name: '防弹护甲', price: 180 },
]
export class ActivitySystem {
  hint = ''
  paintTime = 0
  private inPaint = false
  private jumped: Vehicle | null = null
  private jumpIndex = -1
  slow = 0
  private airTime = 0
  private lastChip = -1
  private rng = randomSeed(610106)
  constructor(
    private g: Session,
    private eco: Ecology
  ) {}
  buy(id: number) {
    const g = this.g,
      s = g.state,
      item = GOODS[id]
    if (!item) return false
    if (id < 2 && s.owned[id + 2]) {
      g.bus.emit('toast', '已拥有此武器')
      return false
    }
    if (id === 3 && s.armor >= 100) {
      g.bus.emit('toast', '护甲已满')
      return false
    }
    if (!s.spend(item.price)) {
      g.bus.emit('toast', '余额不足 · 任务与芯片可获取现金')
      return false
    }
    if (id < 2) {
      const k = id + 2
      s.owned[k] = true
      s.mags[k] = k === 2 ? 30 : 6
      s.ammo[k] += k === 2 ? 90 : 30
      s.gun = k
    } else if (id === 2) {
      for (let i = 1; i < 4; i++) if (s.owned[i]) s.ammo[i] += [0, 48, 90, 24][i]
    } else s.armor = 100
    g.bus.emit('sound', { kind: 'cash' })
    g.bus.emit('toast', '已购买 · ' + item.name)
    return true
  }
  interact() {
    const g = this.g,
      p = g.player.focus
    for (const s of STORES) {
      if (dist2(s, p) > 36) continue
      if (s.type === 'food') {
        if (!g.state.spend(CASH.food)) {
          g.bus.emit('toast', '现金不足 ¥50')
          return true
        }
        g.state.hp = g.state.armor = 100
        g.bus.emit('sound', { kind: 'success' })
        g.bus.emit('toast', '巴适！状态已满')
        return true
      }
      if (s.type === 'arms') {
        g.bus.emit('menu', 'shop')
        return true
      }
    }
    return false
  }
  summon(k: number, gold = false) {
    if (gold && this.g.state.chips.length < 10) return null
    const g = this.g,
      p = g.player,
      focus = p.focus,
      phi = p.ride?.yaw ?? p.yaw
    let x = focus.x,
      z = focus.z,
      found = false
    for (let i = 0; i < 16; i++) {
      const a = phi + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.38,
        dist = 6 + Math.floor(i / 8) * 3
      x = focus.x + Math.sin(a) * dist
      z = focus.z + Math.cos(a) * dist
      if (
        g.city.physics.ground(x, z) >= 0 &&
        !g.city.physics.blocked(x, z, 2, 0) &&
        g.fleet.free(x, z, 4.1)
      ) {
        found = true
        break
      }
    }
    if (!found) {
      const n = g.city.roads.nearest(focus.x, focus.z)
      for (const id of n.links) {
        const end = g.city.roads.nodes[id],
          theta = Math.atan2(end.x - n.x, end.z - n.z)
        for (let dist = 4; dist <= 36; dist += 6) {
          x = n.x + Math.sin(theta) * dist - Math.cos(theta) * 3
          z = n.z + Math.cos(theta) * dist + Math.sin(theta) * 3
          if (g.fleet.free(x, z, 4.2) && !g.city.physics.blocked(x, z, 2, 0)) {
            found = true
            break
          }
        }
        if (found) break
      }
      if (!found) {
        g.bus.emit('toast', '附近道路已满 · 移动至下一路口后再叫车')
        return null
      }
    }
    const v = g.fleet.add(k, x, z, phi)
    v.p.y = g.city.physics.ground(x, z) + 4
    v.air = true
    v.drop = 0.25
    if (gold) v.paint = 0xf6c45d
    g.bus.emit('toast', (gold ? '黄金涂装 · ' : '空投已抵达 · ') + v.spec.name)
    g.bus.emit('sound', { kind: 'accept' })
    return v
  }
  fixed(dt: number) {
    const g = this.g,
      p = g.player.focus,
      v = g.player.ride,
      s = g.state
    this.hint = ''
    for (const store of STORES)
      if (dist2(store, p) < 48) {
        this.hint =
          store.type === 'arms'
            ? 'E　打开军火机'
            : store.type === 'food'
              ? 'E　吃火锅 · ¥50'
              : '驾车驶入 · 修复 / 消星'
        break
      }
    const garage = STORES[6],
      inside = !!v && dist2(garage, p) < 30
    if (inside && !this.inPaint && v) {
      const paid = s.spend(CASH.paint)
      g.bus.emit('paint', undefined)
      if (paid) {
        v.hp = v.spec.hp
        v.fuse = 0
        v.paint = [0x52c8c2, 0xea8094, 0xf0bd74, 0xad9fe8, 0x79b4eb][Math.floor(this.rng() * 5)]
      }
      this.paintTime = 1.2
      g.bus.emit('sound', { kind: 'paint' })
      g.bus.emit('toast', paid ? '涂装完成 · 耐久已满 · 通缉已清除' : '基础服务 · 免费清除通缉')
    }
    this.inPaint = inside
    if (v && this.paintTime > 0) {
      this.paintTime -= dt
      g.fx.burst('paint', p.x, p.y + 0.8, p.z, 3)
    }
    let near = -1
    for (let i = 0; i < CHIPS.length; i++) {
      if (s.chips.includes(i)) continue
      const chip = CHIPS[i],
        d = dist2(chip, p)
      if (d < 90 && Math.abs(p.y - chip.y) < 5) near = i
      if (d < 5.2 && Math.abs(p.y - chip.y) < 2.2 && (chip.y >= -1 || p.y < -0.95)) {
        s.chips.push(i)
        s.cash += CASH.chip
        g.bus.emit('sound', { kind: 'success' })
        g.bus.emit(
          'toast',
          s.chips.length === 10
            ? '十枚芯片集齐 · 手机已解锁黄金 GT-R'
            : '熊猫芯片 ' + s.chips.length + '/10　+¥1,000'
        )
      }
    }
    if (near !== this.lastChip && near >= 0) g.bus.emit('sound', { kind: 'chip' })
    this.lastChip = near
    if (this.jumped) {
      this.airTime += dt
      if (!this.jumped.air && this.airTime > 0.28) {
        if (v === this.jumped && v.alive && !v.sunk && !s.jumps.includes(this.jumpIndex)) {
          s.jumps.push(this.jumpIndex)
          s.cash += CASH.stunt
          g.bus.emit('sound', { kind: 'success' })
          g.bus.emit('toast', '特技飞跃完成！奖励 ¥500')
        }
        this.jumped = null
      }
      if (this.airTime > 9 || !this.jumped?.alive) this.jumped = null
    }
    if (!v || this.jumped || v.speed <= 100) return
    for (let i = 0; i < JUMPS.length; i++) {
      const r = JUMPS[i],
        dx = p.x - r.x,
        dz = p.z - r.z,
        c = Math.cos(r.yaw),
        sin = Math.sin(r.yaw)
      if (Math.abs(dx * c - dz * sin) > r.width * 0.52) continue
      const forward = dx * sin + dz * c
      if (forward < r.length * 0.2 || forward > r.length * 0.56 || v.v.x * sin + v.v.z * c < 20) continue
      this.jumped = v
      this.jumpIndex = i
      this.airTime = 0
      v.launch(9.5 + v.speed * 0.016)
      this.slow = 1.5
      g.engine.timeScale = 0.35
      g.camera.stunt = 1.5
      g.bus.emit('sound', { kind: 'stunt' })
      break
    }
  }
  realFrame(dt: number) {
    if (this.slow > 0) {
      this.slow = Math.max(0, this.slow - dt)
      if (!this.slow) {
        this.g.engine.timeScale = 1
        this.g.camera.stunt = 0
      }
    }
  }
}
