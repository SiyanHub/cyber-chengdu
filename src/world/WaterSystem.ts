import * as T from 'three'
import { RIVER } from '../config/Constants'
export const stairsX = [-450, -300, -150, -35, 40, 145, 245, 355, 480]
export function onBridge(x: number) {
  return Math.abs(x) < 13 || Math.abs(x - 200) < 13
}
export function underBridge(x: number, y: number, z: number) {
  return onBridge(x) && z > RIVER.north && z < RIVER.south && y < -0.95
}
export function inWater(x: number, z: number) {
  return z > RIVER.north && z < RIVER.south && !onBridge(x)
}
export function bankSteps(x: number) {
  return stairsX.some((n) => Math.abs(x - n) < 5)
}
export class WaterSystem {
  private mat = new T.ShaderMaterial({
    uniforms: { t: { value: 0 }, sky: { value: new T.Color('#263d60') } },
    vertexShader: `varying vec3 wp;void main(){vec4 p=modelMatrix*vec4(position,1.);wp=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}`,
    fragmentShader: `uniform float t;uniform vec3 sky;varying vec3 wp;void main(){vec2 p=wp.xz;
 float r=sin(p.x*1.7+p.y*3.+t*2.)*.45+sin(p.y*5.-t*2.+sin(p.x*.7))*.35;
 float col=.5+.5*sin(p.x*.125+r*.45);float streak=pow(.5+.5*sin(p.x*.64+r*2.),7.)*(.5+.5*r);
 vec3 tint=mix(vec3(.06,.72,.72),vec3(.99,.23,.35),col);vec3 c=sky*.52+vec3(.012,.05,.08)+streak*tint*(.32+.68*pow(abs(p.y-225.)/25.,2.));gl_FragColor=vec4(c,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
  })
  constructor(scene: T.Scene) {
    const w = new T.Mesh(new T.PlaneGeometry(1200, 50), this.mat)
    w.rotation.x = -Math.PI / 2
    w.position.set(0, RIVER.level, 225)
    scene.add(w)
  }
  ground(x: number, z: number) {
    if (!inWater(x, z)) return 0
    if (bankSteps(x)) {
      const d = Math.min(z - 200, 250 - z)
      if (d < 8) return -d * 0.3
    }
    return -3.9
  }
  update(t: number, day: number) {
    this.mat.uniforms.t.value = t
    this.mat.uniforms.sky.value.set(day === 0 ? '#293a5c' : day === 2 ? '#ac788c' : '#7195a0')
  }
}
