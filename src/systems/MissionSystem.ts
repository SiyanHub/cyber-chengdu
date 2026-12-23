import * as T from 'three'
import { Session } from '../core/Session'
import { Ecology } from '../core/Ecology'
import { type Point, dist2 } from '../config/Constants'
import { JOB_NAMES } from '../config/ChengduLore'
import { shapes, StreamMesh, glow } from '../assets/MeshBuilder'
import { type ResumeJob, type SavedVehicle } from '../core/GameState'
import { Vehicle } from '../entities/Vehicle'
import { steerTo } from '../entities/TrafficAI'
const pt = (x: number, z: number) => ({ x, z })
export const JOBS = [
  {
    name: JOB_NAMES[0],
    start: pt(102, -26),
    reward: 1500,
    brief: '骑闪送电瓶车，90 秒内送达五处路标。',
    tag: '限时配送',
  },
  {
    name: JOB_NAMES[1],
    start: pt(398, 305),
    reward: 3000,
    brief: '驾驶 GT-R，与三名车手争夺十二站环线第一。',
    tag: '街头竞速',
  },
  {
    name: JOB_NAMES[2],
    start: pt(148, -24),
    reward: 4000,
    brief: '在终端接入八秒，夺取大屏后甩脱三星追捕。',
    tag: '终端接入',
  },
  {
    name: JOB_NAMES[3],
    start: pt(-299, 13),
    reward: 3500,
    brief: '步行进入锦里，清除八名枪手和两架无人机，取回芯片。',
    tag: '街区委托',
  },
  {
    name: JOB_NAMES[4],
    start: pt(9, -41),
    reward: 8000,
    brief: '夺取数据装甲车，穿过四星封锁抵达东郊安全屋。',
    tag: '装甲突围',
  },
] as const
export const DELIVERY = [pt(3, -96), pt(-192, -96), pt(-198, 0), pt(-95, 100), pt(1, 184)]
export const CIRCUIT = [
  pt(401, 393),
  pt(308, 401),
  pt(205, 399),
  pt(199, 308),
  pt(198, 262),
  pt(196, 181),
  pt(104, 185),
  pt(4, 184),
  pt(1, 263),
  pt(2, 298),
  pt(196, 298),
  pt(398, 301),
]
const TERMINAL = pt(151, -27),
  LOOT = pt(-298, 49),
  SAFE = pt(350, -306)
const enemySpots = [
  [-288, 26],
  [-305, 34],
  [-311, 50],
  [-280, 55],
  [-318, 57],
  [-302, 74],
  [-285, 67],
  [-325, 45],
  [-315, 60],
  [-285, 41],
]
interface Rival {
  car: Vehicle
  step: number
  path: Point[]
  leg: number
  finish: boolean
}
function positions(v: Vehicle): SavedVehicle {
  return { x: v.p.x, y: v.p.y, z: v.p.z, yaw: v.yaw, hp: v.hp, paint: v.paint, nitro: v.nitro }
}
function restoreVehicle(v: Vehicle, saved?: SavedVehicle) {
  if (
    !saved ||
    ![saved.x, saved.y, saved.z, saved.yaw, saved.hp, saved.paint, saved.nitro].every(Number.isFinite)
  )
    return
  v.p.set(saved.x, saved.y, saved.z)
  v.yaw = saved.yaw
  v.paint = saved.paint
  v.hp = Math.min(v.spec.hp, Math.max(0, saved.hp))
  v.nitro = Math.min(100, Math.max(0, saved.nitro))
  if (!v.hp) v.fuse = 2
}
export class MissionSystem {
  active: ResumeJob | null = null
  failed = -1
  rivals: Rival[] = []
  assigned: Vehicle | null = null
  rank = 1
  private beacons: StreamMesh
  private rings: StreamMesh
  private loot: StreamMesh
  constructor(
    private g: Session,
    private eco: Ecology
  ) {
    const scene = g.engine.scene
    const beam = new T.MeshBasicMaterial({
      color: 0xffce70,
      transparent: true,
      opacity: 0.13,
      depthWrite: false,
    })
    this.beacons = new StreamMesh(scene, shapes.tube, beam, 6)
    this.rings = new StreamMesh(scene, shapes.ring, glow, 8)
    this.loot = new StreamMesh(scene, shapes.box, glow, 1)
    this.failed = g.state.retryJob
    const saved = g.state.job
    if (saved) {
      this.active = saved
      if (saved.stage >= 0) this.prepare(true)
    }
  }
  sync() {
    this.g.state.retryJob = this.failed
    if (!this.active) return
    if (this.assigned)
      this.active.assigned = { ...positions(this.assigned), occupied: this.assigned === this.g.player.ride }
    if (this.rivals.length) {
      this.active.race = this.rivals.map((r) => r.step)
      this.active.rivalCars = this.rivals.map((r) => positions(r.car))
    }
  }
  get target(): Point | null {
    const j = this.active
    if (!j) return null
    if (j.stage < 0) return JOBS[j.id].start
    if (j.id === 0) return DELIVERY[Math.min(4, j.step)]
    if (j.id === 1) return CIRCUIT[Math.min(11, j.step)]
    if (j.id === 2) return j.stage === 0 ? TERMINAL : null
    if (j.id === 3) return LOOT
    return j.stage === 0 ? (this.assigned?.p ?? JOBS[4].start) : SAFE
  }
  get text() {
    const j = this.active
    if (!j) return ''
    if (j.stage < 0) return '前往集合点 · 按 E 开始'
    if (j.id === 0)
      return (
        '闪送路标 ' +
        Math.min(5, j.step + 1) +
        '/5　·　剩余 ' +
        Math.max(0, Math.ceil(90 - j.elapsed)) +
        ' 秒'
      )
    if (j.id === 1) return '路标 ' + Math.min(12, j.step + 1) + '/12　·　排名 ' + this.rank + '/4'
    if (j.id === 2)
      return j.stage === 0
        ? '步行接入终端　' + Math.floor((j.charge / 8) * 100) + '%'
        : '甩开特警与空中无人机'
    if (j.id === 3)
      return j.stage === 0 ? '步行清场　' + (10 - (j.remaining?.length ?? 10)) + '/10' : '拾取巷口加密芯片'
    return j.stage === 0 ? '按 F 劫走数据装甲车' : '驾驶任务装甲车驶入东郊安全屋'
  }
  closest(p: Point) {
    let best = -1,
      min = 50
    for (let i = 0; i < JOBS.length; i++) {
      const d = dist2(p, JOBS[i].start)
      if (d < min) {
        min = d
        best = i
      }
    }
    return best
  }
  request(id: number) {
    if (id < 0 || id >= 5) return false
    if (this.active) {
      this.g.bus.emit('toast', '先完成当前任务，或在手机中放弃')
      return false
    }
    this.failed = -1
    this.active = { id, step: 0, stage: -1, elapsed: 0, charge: 0 }
    this.g.state.job = this.active
    if (dist2(this.g.player.focus, JOBS[id].start) < 90) this.begin()
    else this.g.bus.emit('toast', '已追踪 · ' + JOBS[id].name)
    return true
  }
  interact() {
    const j = this.active
    if (j && j.stage < 0 && dist2(this.g.player.focus, JOBS[j.id].start) < 90) {
      this.begin()
      return true
    }
    if (!j) {
      const i = this.closest(this.g.player.focus)
      if (i >= 0) {
        this.request(i)
        return true
      }
    }
    return false
  }
  private begin() {
    const j = this.active!
    j.stage = 0
    j.step = j.elapsed = j.charge = 0
    this.prepare(false)
    this.g.bus.emit('toast', JOBS[j.id].name)
    this.g.bus.emit('sound', { kind: 'accept' })
  }
  private prepare(resume: boolean) {
    const j = this.active!,
      g = this.g,
      p = g.player,
      start = JOBS[j.id].start
    if (j.id === 0 || j.id === 1 || j.id === 4) {
      const kind = j.id === 0 ? 2 : j.id === 4 ? 5 : 0
      this.assigned =
        resume && j.assigned?.occupied !== false && p.ride?.kind === kind
          ? p.ride
          : g.fleet.add(kind, start.x, start.z + (j.id === 4 ? 5 : 0), j.id === 1 ? 0 : Math.PI, 'mission')
      this.assigned.missionId = j.id
      if (resume) restoreVehicle(this.assigned, j.assigned)
      else if (j.id !== 4) p.enter(this.assigned)
      if (j.id === 1)
        for (let i = 0; i < 3; i++) {
          const saved = j.race?.[i] ?? 0,
            step = Math.floor(saved),
            progress = saved - step
          const last = step > 0 ? CIRCUIT[Math.min(11, step - 1)] : start,
            next = CIRCUIT[Math.min(11, step)]
          const v = g.fleet.add(
            [0, 4, 1][i],
            last.x + (next.x - last.x) * progress + (i - 1) * 2.8,
            last.z + (next.z - last.z) * progress + 5 + i * 2,
            Math.atan2(next.x - last.x, next.z - last.z),
            'racer'
          )
          v.paint = [0xff8985, 0xb599e6, 0x8ecba8][i]
          if (resume) restoreVehicle(v, j.rivalCars?.[i])
          this.rivals.push({ car: v, step, path: [], leg: 0, finish: step >= 12 })
        }
    }
    if (j.id === 3 && j.stage === 0) {
      j.remaining ??= [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
      for (const i of j.remaining) {
        const [x, z] = enemySpots[i]
        if (i < 8) this.eco.enemies.spawn(x, z, 'gang', i)
        else this.eco.drones.spawn(x, z, 'gang', i)
      }
      if (!resume) {
        g.state.ammo[1] += 72
        g.bus.emit('toast', '锦里补给 · 手枪弹药 +72')
      }
    }
  }
  private finish() {
    const j = this.active!
    const job = JOBS[j.id]
    this.g.state.cash += job.reward
    if (!this.g.state.completed.includes(j.id)) this.g.state.completed.push(j.id)
    if (j.id === 4) this.eco.wanted.clear()
    this.cleanup()
    this.g.bus.emit('sound', { kind: 'success' })
    this.g.bus.emit('toast', '任务完成 · ' + job.name + '　+¥' + job.reward)
  }
  fail(reason: string) {
    if (!this.active) return
    this.failed = this.active.id
    this.cleanup()
    this.g.bus.emit('toast', '任务失败 · ' + reason + '　按 Enter 重试')
  }
  abandon() {
    if (this.active) {
      this.cleanup()
      this.failed = -1
      this.g.bus.emit('toast', '已放弃当前委托')
    }
  }
  retry() {
    if (this.failed < 0) return
    const id = this.failed
    const p = this.g.player
    if (p.ride) p.exit(this.g.city.physics)
    p.teleport(JOBS[id].start.x, 0, JOBS[id].start.z)
    this.eco.wanted.clear()
    this.request(id)
  }
  private cleanup() {
    this.eco.enemies.clear('gang')
    this.eco.drones.clear('gang')
    for (const r of this.rivals) {
      if (r.car !== this.g.player.ride) r.car.active = false
    }
    this.rivals.length = 0
    if (this.assigned) {
      this.assigned.missionId = -1
      if (this.assigned.driver === 'mission') this.assigned.driver = 'parked'
    }
    this.assigned = null
    this.active = this.g.state.job = null
  }
  fixed(dt: number) {
    const j = this.active
    if (!j || j.stage < 0) return
    const g = this.g,
      p = g.player
    if (p.state.hp <= 0) {
      this.fail('重伤送医')
      return
    }
    j.elapsed += dt
    if ((j.id === 0 || j.id === 1 || j.id === 4) && this.assigned && !this.assigned.alive) {
      this.fail('任务载具已损毁')
      return
    }
    if (j.id === 0) {
      if (j.elapsed > 90) {
        this.fail('底料配送超时')
        return
      }
      if (p.ride === this.assigned && dist2(p.focus, DELIVERY[j.step]) < 105) {
        j.step++
        g.bus.emit('sound', { kind: 'checkpoint' })
        if (j.step >= 5) this.finish()
      }
    } else if (j.id === 1) {
      for (let i = 0; i < this.rivals.length; i++) {
        const r = this.rivals[i],
          v = r.car
        if (r.finish || v.driver !== 'racer' || !v.alive) continue
        const cp = CIRCUIT[r.step]
        if (!r.path.length) {
          r.path = g.city.roads.path(v.p, cp)
          r.leg = 1
          if (r.path.length > 2 && dist2(v.p, r.path[1]) < 196) r.leg = 2
        }
        const target = r.path[Math.min(r.leg, r.path.length - 1)]
        if (dist2(target, v.p) < 80 && r.leg < r.path.length - 1) r.leg++
        steerTo(v, target.x + (i - 1) * 1.5, target.z, 16 + i * 1.55, dt, g)
        if (dist2(v.p, cp) < 150) {
          r.step++
          r.path = []
          r.finish = r.step >= 12
        }
      }
      this.rank = 1
      for (const r of this.rivals)
        if (
          r.step > j.step ||
          (r.step === j.step && dist2(r.car.p, CIRCUIT[j.step]) < dist2(p.focus, CIRCUIT[j.step]))
        )
          this.rank++
      if (p.ride === this.assigned && dist2(p.focus, CIRCUIT[j.step]) < 132) {
        j.step++
        g.bus.emit('sound', { kind: 'checkpoint' })
        if (j.step === 12) {
          if (this.rivals.some((r) => r.finish)) this.fail('未取得第一名')
          else this.finish()
        }
      }
    } else if (j.id === 2) {
      if (j.stage === 0) {
        j.charge = !p.ride && p.moving < 0.1 && dist2(p.focus, TERMINAL) < 35 ? Math.min(8, j.charge + dt) : 0
        if (j.charge >= 8) {
          j.stage = 1
          g.state.hacked = true
          this.eco.wanted.setStars(3)
          g.bus.emit('sound', { kind: 'accept' })
          g.bus.emit('toast', '巨屏已接管 · 摆脱三星追捕')
        }
      } else if (!this.eco.wanted.stars) this.finish()
    } else if (j.id === 3) {
      if (j.stage === 0) {
        j.remaining = j.remaining!.filter((id) =>
          id < 8
            ? this.eco.enemies.actors.some((e) => e.team === 'gang' && e.id === id && e.alive)
            : this.eco.drones.actors.some((e) => e.faction === 'gang' && e.id === id && e.alive)
        )
        if (!j.remaining.length) {
          j.stage = 1
          g.bus.emit('toast', '巷区已清空 · 前往拾取加密芯片')
        }
      } else if (!p.ride && dist2(p.focus, LOOT) < 10) this.finish()
    } else if (j.id === 4) {
      if (j.stage === 0 && p.ride === this.assigned) {
        j.stage = 1
        this.eco.wanted.setStars(4)
      } else if (j.stage === 1 && p.ride === this.assigned && dist2(p.focus, SAFE) < 66) this.finish()
    }
  }
  render(t: number) {
    const j = this.active
    this.beacons.begin()
    this.rings.begin()
    this.loot.begin()
    for (let i = 0; i < JOBS.length; i++) {
      if (j && j.stage >= 0) break
      const s = JOBS[i].start
      this.beacons.add(s.x, 7, s.z, 2.4, 14, 2.4)
      this.rings.add(s.x, 0.13, s.z, 4.8, 4.8, 0.54, -Math.PI / 2, 0, 0, 0xffcf72)
    }
    const o = this.target
    if (o && j && j.stage >= 0) {
      this.beacons.add(o.x, 4.4, o.z, 3.3, 8.7, 3.3)
      this.rings.add(
        o.x,
        0.16,
        o.z,
        7.2 + Math.sin(t * 3) * 0.5,
        7.2 + Math.sin(t * 3) * 0.5,
        0.7,
        -Math.PI / 2,
        0,
        0,
        0xffd66f
      )
    }
    if (j?.id === 3 && j.stage === 1)
      this.loot.add(LOOT.x, 1.25, LOOT.z, 0.92, 0.92, 0.25, 0.2, t, 0.76, 0xffe291)
    this.beacons.end()
    this.rings.end()
    this.loot.end()
  }
}
