import { Session } from './Session'
import { PedestrianAI } from '../entities/PedestrianAI'
import { TrafficAI } from '../entities/TrafficAI'
import { EnemyAI } from '../entities/EnemyAI'
import { DroneAI } from '../entities/DroneAI'
import { WantedSystem } from '../systems/WantedSystem'
import type { Target } from '../entities/Vehicle'
export class Ecology {
  peds: PedestrianAI
  traffic: TrafficAI
  enemies: EnemyAI
  drones: DroneAI
  wanted: WantedSystem
  constructor(public g: Session) {
    this.peds = new PedestrianAI(g)
    this.traffic = new TrafficAI(g)
    this.enemies = new EnemyAI(g)
    this.drones = new DroneAI(g)
    this.wanted = new WantedSystem(g, this.enemies, this.drones)
    g.bus.on('effect', (e) => {
      if (e.kind !== 'blast') return
      const impact = (actor: Target) => {
        const dx = actor.p.x - e.x,
          dz = actor.p.z - e.z,
          dist = Math.hypot(dx, dz, actor.p.y - e.y)
        if (!actor.alive || dist > 13) return
        const power = 1 - dist / 13
        actor.hit(90 * power, (dx / (dist || 1)) * 55 * power, (dz / (dist || 1)) * 55 * power)
      }
      for (const car of g.fleet.cars) if (car.active) impact(car)
      this.peds.actors.forEach(impact)
      this.enemies.actors.forEach(impact)
      this.drones.actors.forEach(impact)
      const p = g.player.focus,
        dist = Math.hypot(p.x - e.x, p.y - e.y, p.z - e.z)
      if (dist < 10) g.bus.emit('hurt', (1 - dist / 10) * 42)
    })
  }
  targets() {
    const { g } = this,
      targets = g.targets,
      p = g.player.focus
    targets.length = 0
    for (const v of g.fleet.cars)
      if (v.active && v !== g.player.ride && v.p.distanceToSquared(p) < 180 ** 2) targets.push(v)
    for (const a of this.peds.actors) if (a.p.distanceToSquared(p) < 180 ** 2) targets.push(a)
    for (const e of this.enemies.actors) targets.push(e)
    for (const d of this.drones.actors) targets.push(d)
  }
  fixed(dt: number) {
    for (const car of this.g.fleet.cars)
      if (car.stolen) {
        car.stolen = false
        this.peds.eject(car.p.x, car.p.z)
      }
    this.traffic.update(dt)
    this.peds.update(dt)
    this.enemies.update(dt)
    this.drones.update(dt)
    this.wanted.update(dt)
  }
  render() {
    this.peds.render()
    this.enemies.render()
    this.drones.render()
  }
}
