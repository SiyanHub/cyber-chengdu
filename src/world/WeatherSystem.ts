import * as T from 'three'
import { randomSeed } from '../config/Constants'
const presets = [
  ['#081433', '#443859', '#7298c4', '#e4b7ca', 0.0018, 1.06],
  ['#8197ad', '#c0b4ab', '#c4d7dd', '#ffe6d0', 0.003, 1.65],
  ['#291d56', '#e68c75', '#e2a4df', '#ffad73', 0.0016, 1.45],
  ['#486e93', '#edceb4', '#b7d8f2', '#ffe1b0', 0.0015, 1.65],
] as const
export class WeatherSystem {
  time = 0
  weather = 0
  private t = 0
  private clock = 0
  private sky: T.Mesh
  private rain: T.LineSegments
  hemi = new T.HemisphereLight(0xffffff, 0x433b59, 1)
  sun = new T.DirectionalLight(0xffe1be, 1.8)
  road?: T.MeshStandardMaterial
  reflections?: T.Object3D
  shadows?: T.Object3D
  lamps: T.MeshStandardMaterial[] = []
  signs: T.MeshStandardMaterial[] = []
  private skyMat = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: {
      zen: { value: new T.Color() },
      rim: { value: new T.Color() },
      sunDir: { value: new T.Vector3() },
      night: { value: 1 },
    },
    vertexShader:
      'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 d;uniform vec3 zen,rim,sunDir;uniform float night;
 float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
 void main(){vec3 v=normalize(d);float h=max(v.y,0.);vec3 c=mix(rim,zen,smoothstep(-.09,.55,v.y));
 float disc=dot(v,sunDir);c+=vec3(1.1,.69,.49)*(.7*smoothstep(.9990,.99965,disc)+.10*pow(max(0.,disc),16.));
 vec2 star=v.xz/max(.06,h)*140.;c+=night*step(.995,hash(floor(star)))*(1.-smoothstep(0.,.45,length(fract(star)-.5)))*smoothstep(.02,.3,h)*.6;
 gl_FragColor=vec4(c,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
  })
  private rainMat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { t: { value: 0 } },
    vertexShader: `attribute float tip;uniform float t;varying float v;void main(){vec3 p=position;p.y=mod(p.y-t*17.,52.)-12.;p.x+=p.y*.19;p+=vec3(.07,.39,.015)*tip;v=tip;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader: 'varying float v;void main(){gl_FragColor=vec4(.47,.76,.88,.11+v*.12);}',
  })
  constructor(private scene: T.Scene) {
    this.sky = new T.Mesh(new T.SphereGeometry(1100, 36, 16), this.skyMat)
    this.sky.frustumCulled = false
    this.sky.renderOrder = -100
    scene.add(this.sky, this.hemi, this.sun)
    scene.fog = new T.FogExp2(0x283c54, 0.002)
    const p = new Float32Array(3500 * 6),
      tips = new Float32Array(7000),
      rnd = randomSeed(2077)
    for (let i = 0; i < 3500; i++) {
      const x = (rnd() - 0.5) * 70,
        y = rnd() * 52,
        z = (rnd() - 0.5) * 70
      for (let j = 0; j < 2; j++) {
        p.set([x, y, z], i * 6 + j * 3)
        tips[i * 2 + j] = j
      }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(p, 3))
    g.setAttribute('tip', new T.BufferAttribute(tips, 1))
    this.rain = new T.LineSegments(g, this.rainMat)
    this.rain.frustumCulled = false
    scene.add(this.rain)
    this.set(0, 0)
  }
  nextTime() {
    const next = (this.time + 1) % 4
    this.set(next, next === 0 ? 0 : next === 1 ? 1 : 2)
  }
  set(time: number, weather: number) {
    this.time = ((time % 4) + 4) % 4
    this.weather = ((weather % 3) + 3) % 3
    const p = presets[this.time],
      night = this.time === 0
    this.skyMat.uniforms.zen.value.set(p[0])
    this.skyMat.uniforms.rim.value.set(p[1])
    this.skyMat.uniforms.night.value = night ? 1 : 0
    this.sun.position.set(this.time === 2 ? -100 : 100, this.time === 2 ? 28 : 90, 160)
    this.skyMat.uniforms.sunDir.value.copy(this.sun.position).normalize()
    this.hemi.color.set(p[2])
    this.hemi.intensity = p[5] * 1.45
    this.sun.color.set(p[3])
    this.sun.intensity = night ? 1.12 : 2.05
    const fog = this.scene.fog as T.FogExp2
    fog.color.set(night ? '#283449' : p[1])
    fog.density = p[4] * (this.weather === 1 ? 1.5 : this.weather === 2 ? 0.68 : 1)
    this.rain.visible = this.weather === 0
    if (this.road) {
      this.road.roughness = this.weather === 0 ? 0.14 : 0.77
      this.road.metalness = this.weather === 0 ? 0.47 : 0.12
    }
    this.scene.environmentIntensity = night ? 0.6 : 0.88
    if (this.reflections) this.reflections.visible = this.weather === 0
    if (this.shadows) this.shadows.visible = this.time === 2 || this.time === 3
    for (const m of this.lamps) m.emissiveIntensity = night ? 1.25 : this.time === 2 ? 0.45 : 0
    for (const m of this.signs) m.emissiveIntensity = night ? 0.88 : 0.27
  }
  update(dt: number, camera: T.Camera, advance = true) {
    this.t += dt
    this.sky.position.copy(camera.position)
    this.rain.position.copy(camera.position)
    this.rainMat.uniforms.t.value = this.t
    if (advance) {
      this.clock += dt
      if (this.clock >= 300) {
        this.clock = 0
        this.nextTime()
      }
    }
  }
}
