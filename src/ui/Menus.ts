import { DISTRICTS } from '../config/ChengduLore'
import type { Prefs } from '../core/SaveSystem'
import type { Quality } from '../config/Constants'
export const KEYS = [
  ['W A S D', '步行 / 驾驶，S 刹车和倒车'],
  ['鼠标', '调整视角，点击场景锁定鼠标'],
  ['左键 / 右键', '攻击、喇叭或切警笛 / 越肩瞄准'],
  ['Shift', '冲刺 / 氮气加速'],
  ['Space', '跳跃 / 手刹漂移 / 跳过航拍'],
  ['F / E', '上下车或抢车 / 接取任务与街头互动'],
  ['1 – 4 / 滚轮', '选择已拥有的武器'],
  ['R / C', '换弹或切换电台 / 切驾驶视角'],
  ['M', '地图，点击设点、右键清除、滚轮缩放'],
  ['P / Tab', '手机，叫车、委托、天气和存档'],
  ['T / Y', '切换时段 / 天气'],
  ['F9 / Esc', '开发者面板 / 暂停或关闭窗口'],
  ['Enter', '任务失败后重试'],
]
type Action = 'new' | 'continue' | 'resume' | 'title' | 'save' | 'settings' | 'keys' | 'back' | 'skip'
interface Hooks {
  action: (a: Action) => void
  setPrefs: (p: Prefs) => void
  preview: (i: number) => void
}
export class Menus {
  el = document.createElement('div')
  previewIndex = 2
  constructor(private hooks: Hooks) {}
  private bind() {
    this.el
      .querySelectorAll<HTMLButtonElement>('[data-action]')
      .forEach((b) => (b.onclick = () => this.hooks.action(b.dataset.action as Action)))
  }
  title(hasSave: boolean) {
    this.el.className = 'cover'
    this.el.innerHTML = `<div class="cover-shade"></div><div class="cover-grain"></div>
 <header class="mast"><div class="identity"><b class="seal">蓉</b><div><strong>天府风云</strong><small>TIANFU CHRONICLES</small></div></div><span class="live"><i></i> 城市实景 <span> / LIVE</span></span></header>
 <div class="hero"><div class="hero-kicker"><i></i> 开放世界动作驾驶</div><h1>赛博成都</h1><div class="english-title">CYBER <b>CHENGDU</b></div>
 <div class="hero-rule"></div><div class="subtitle">天府风云<span>／</span><em>蓉城 · 2077</em></div>
 <nav class="primary-nav"><button data-action="${hasSave ? 'continue' : 'new'}" class="start"><span class="play-icon">▶</span>${hasSave ? '继续游戏' : '开始游戏'}<span class="right-arrow">↗</span></button>
 <div class="minor-nav">${hasSave ? '<button data-action="new">新游戏</button>' : ''}<button data-action="settings">画质与声音</button><button data-action="keys">操作指南</button></div></nav></div>
 <aside class="postcard"><div class="post-top"><span class="signal">▥</span><span>城市取景</span><i></i><span id="post-no"></span></div><div class="post-line"><div><small id="post-en"></small><h3 id="post-name"></h3></div><div class="post-buttons"><button aria-label="上一个地标">‹</button><button aria-label="下一个地标">›</button></div></div></aside>
 <footer class="cover-foot"><span><i></i> 成都 · 四川</span><span>30°39′ N　104°04′ E</span></footer>`
    this.bind()
    const buttons = this.el.querySelectorAll<HTMLButtonElement>('.post-buttons button')
    buttons.forEach(
      (b, i) =>
        (b.onclick = () => {
          this.previewIndex = (this.previewIndex + (i ? 1 : 5)) % 6
          this.post()
        })
    )
    this.post()
  }
  private post() {
    const d = DISTRICTS[this.previewIndex]
    this.el.querySelector('#post-no')!.textContent = String(this.previewIndex + 1).padStart(2, '0') + ' / 06'
    this.el.querySelector('#post-en')!.textContent = d.en
    this.el.querySelector('#post-name')!.textContent = d.name
    this.hooks.preview(this.previewIndex)
  }
  private panel(kicker: string, title: string, inner: string) {
    this.el.className = 'panel menu-panel'
    this.el.innerHTML =
      '<header><div><small>' +
      kicker +
      '</small><h2>' +
      title +
      '</h2></div><button class="close" data-action="back" aria-label="返回">×</button></header>' +
      inner
    this.bind()
  }
  pause() {
    this.panel(
      'SESSION / PAUSED',
      '游戏暂停',
      '<div class="stack"><button class="primary" data-action="resume">继续游戏</button><button data-action="save">保存进度</button><button data-action="settings">画质与声音</button><button data-action="keys">操作指南</button><button data-action="title">返回主菜单</button></div><output></output>'
    )
  }
  settings(p: Prefs) {
    this.panel(
      'SYSTEM / PREFERENCES',
      '画质与声音',
      `<label>画质<select id="quality"><option value="high">高 · 完整辉光</option><option value="medium">中 · 降采样辉光</option><option value="low">低 · 原色渲染</option></select></label><label>主音量<input id="volume" type="range" min="0" max="100" value="${Math.round(p.volume * 100)}"></label><label>鼠标灵敏度<input id="sensitivity" type="range" min="30" max="250" value="${Math.round(p.sensitivity * 100)}"></label><output>更改即时生效并自动保存</output>`
    )
    const q = this.el.querySelector<HTMLSelectElement>('select')!,
      v = this.el.querySelector<HTMLInputElement>('#volume')!,
      s = this.el.querySelector<HTMLInputElement>('#sensitivity')!
    q.value = p.quality
    const change = () =>
      this.hooks.setPrefs({
        quality: q.value as Quality,
        volume: +v.value / 100,
        sensitivity: +s.value / 100,
      })
    q.onchange = v.oninput = s.oninput = change
  }
  keys() {
    this.panel(
      'FIELD MANUAL / CONTROLS',
      '操作指南',
      '<div class="keylist">' +
        KEYS.map(([k, v]) => '<div><kbd>' + k + '</kbd><span>' + v + '</span></div>').join('') +
        '</div>'
    )
  }
  confirmNew() {
    this.panel(
      'SESSION / NEW GAME',
      '重新开始？',
      '<p>新进度将在保存时覆盖当前存档。</p><div class="button-grid"><button class="primary" data-action="new">开始新游戏</button><button data-action="back">返回</button></div>'
    )
  }
  intro() {
    this.el.className = 'intro'
    this.el.innerHTML =
      '<div><small>CHENGDU / 2077</small><h2>天府风云</h2></div><button data-action="skip"><kbd>Space</kbd> 跳过航拍</button>'
    this.bind()
  }
  result(arrest: boolean) {
    this.el.className = 'result ' + (arrest ? 'arrested' : 'injured')
    this.el.innerHTML =
      '<div><small>' +
      (arrest ? 'CHUNXI PRECINCT' : 'HUAXI HOSPITAL') +
      '</small><h2>' +
      (arrest ? '已被带走' : '重伤送医') +
      '</h2><p>' +
      (arrest ? '春熙路治安署' : '华西医院') +
      '</p></div>'
  }
}
