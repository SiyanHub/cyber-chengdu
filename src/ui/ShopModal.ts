import { Session } from '../core/Session'
import { ActivitySystem, GOODS } from '../systems/ActivitySystem'
export class ShopModal {
  el = document.createElement('section')
  constructor(
    private g: Session,
    private acts: ActivitySystem,
    private close: () => void
  ) {}
  open() {
    const s = this.g.state
    this.el.className = 'panel shop-panel'
    this.el.innerHTML =
      '<header><div><small>STREET SUPPLY / 24H</small><h2>军火贩卖机</h2></div><button class="close" aria-label="关闭商店">×</button></header><p>可用现金　<b>¥ ' +
      s.cash.toLocaleString() +
      '</b></p><div class="jobs">' +
      GOODS.map(
        (v, i) =>
          '<button data-item="' +
          i +
          '"><span>' +
          v.name +
          '</span><b>' +
          (i < 2 && s.owned[i + 2] ? '已购入' : '¥' + v.price) +
          '</b></button>'
      ).join('') +
      '</div><output></output>'
    this.el.onclick = (e) => {
      const b = (e.target as HTMLElement).closest('button')
      if (!b) return
      if (b.classList.contains('close')) {
        this.close()
        return
      }
      const id = Number(b.dataset.item),
        ok = this.acts.buy(id)
      this.open()
      this.el.querySelector('output')!.textContent = ok
        ? '交易完成 · ' + GOODS[id].name
        : s.cash < GOODS[id].price
          ? '余额不足'
          : '当前已满或已拥有'
    }
  }
}
