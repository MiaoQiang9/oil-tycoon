import type Phaser from 'phaser'
import type { FieldController } from '../runtime/FieldController'
import { along, rules, type Point, type Wagon } from '../sim/field'
import { SURFACE } from './landscape'

const ink = 0x361f1c,
  gold = 0xffcc64,
  cream = 0xffefb4
const X = (p: Point) => p.x * 2,
  Y = (p: Point) => SURFACE + p.depth * 2

export class FieldView {
  private g: Phaser.GameObjects.Graphics
  private fog: Phaser.Textures.CanvasTexture
  private signature = ''
  constructor(scene: Phaser.Scene) {
    this.fog = scene.textures.createCanvas('geology', 1280, 720)!
    scene.add.image(0, 0, 'geology').setOrigin(0)
    this.g = scene.add.graphics()
  }

  private line(color: number, width: number, x: number, y: number, u: number, v: number) {
    this.g.lineStyle(width, color).lineBetween(x, y, u, v)
  }

  private station() {
    const g = this.g,
      x = rules.station * 2
    g.fillStyle(ink).fillRect(x - 50, 165, 100, 63)
    for (let i = -46; i < 46; i += 9) g.fillStyle(0xb85031).fillRect(x + i, 166, 8, 58)
    g.fillStyle(ink).fillTriangle(x - 61, 173, x, 140, x + 61, 173)
    g.fillStyle(0xe08a43).fillTriangle(x - 48, 170, x, 146, x + 48, 170)
    g.fillStyle(0x482622).fillRect(x - 14, 185, 28, 43)
    for (const dx of [-41, 22]) {
      g.fillStyle(ink).fillRect(x + dx, 182, 20, 24)
      g.fillStyle(0xffde83).fillRect(x + dx + 3, 185, 14, 17)
      this.line(ink, 2, x + dx + 10, 185, x + dx + 10, 203)
      this.line(ink, 2, x + dx, 193, x + dx + 20, 193)
    }
    this.line(cream, 4, x - 52, 173, x + 52, 173)
    g.fillStyle(ink)
      .fillEllipse(x, 160, 12, 14)
      .fillTriangle(x - 5, 157, x, 148, x + 5, 157)
  }

  private rig(x: number, color: number) {
    const g = this.g
    for (const s of [-1, 1]) {
      this.line(ink, 9, x + 27 * s, 232, x + s * 5, 134)
      this.line(color, 4, x + 27 * s, 232, x + s * 5, 134)
      for (let i = 0; i < 4; i++) {
        this.line(ink, 4, x + s * (6 + i * 5), 141 + i * 21, x - s * (11 + i * 5), 162 + i * 21)
      }
    }
    for (const [y, w] of [
      [134, 15],
      [181, 26],
      [226, 33],
    ]) {
      g.fillStyle(ink).fillRect(x - w, y, w * 2, 9)
      g.fillStyle(color).fillRect(x - w + 1, y + 1, w * 2 - 2, 3)
    }
    g.fillStyle(ink).fillRect(x - 2, 113, 4, 21)
    g.fillStyle(0xd84624).fillTriangle(x + 2, 112, x + 24, 119, x + 2, 125)
    g.fillStyle(ink).fillRect(x - 6, 213, 12, 27)
  }

  private pipe(a: Point, b: Point, flow: boolean, step: number) {
    for (const [c, width] of [
      [ink, 12],
      [0xd7ac76, 8],
      [0x543329, 5],
    ])
      this.line(c, width, X(a), Y(a), X(b), Y(b))
    if (flow) {
      for (let i = 0; i < 9; i++) {
        const p = along(a, b, 1 - ((step % 24) / 24 + i) / 9)
        this.g.fillStyle(gold).fillCircle(X(p), Y(p), 2.5)
      }
    }
  }

  private wagon(v: Wagon, step: number, transferMs: number) {
    const g = this.g,
      dir = v.direction
    const x = v.x * 2,
      y = 233
    const horse = x + dir * 29
    g.fillStyle(ink, 0.28).fillEllipse(x + dir * 13, y, 78, 6)
    this.line(ink, 2, x, y - 8, horse, y - 12)
    const stride = v.phase === '取货' || v.phase === '送油' ? Math.sin(step * 0.65) * 4 : 0
    for (const side of [-1, 1]) {
      for (const leg of [-1, 1])
        this.line(ink, 3, horse + side * 6, y - 12, horse + side * 7 + leg * stride, y)
    }
    g.fillStyle(0x6d331e).fillEllipse(horse, y - 14, 24, 13)
    this.line(0x6d331e, 8, horse + dir * 7, y - 13, horse + dir * 11, y - 25)
    g.fillStyle(0x6d331e).fillEllipse(horse + dir * 13, y - 25, 13, 9)
    g.fillStyle(ink).fillCircle(horse + dir * 14, y - 26, 1.5)
    this.line(ink, 3, horse - dir * 9, y - 17, horse - dir * 15, y - 10)
    this.line(ink, 3, horse + dir * 9, y - 24, horse + dir * 8, y - 32)
    this.line(cream, 2, horse + dir * 6, y - 19, horse + dir * 5, y - 10)
    if (v.cargo) {
      g.fillStyle(0x24232a).fillRoundedRect(x - 15, y - 32, 30, 22, 5)
      for (const dx of [-10, 8]) g.fillStyle(gold).fillRect(x + dx, y - 31, 2, 17)
    }
    g.fillStyle(ink).fillRect(x - 19, y - 19, 38, 13)
    g.fillStyle(0xdf8b39).fillRect(x - 17, y - 17, 34, 7)
    for (const dx of [-12, 12]) {
      g.fillStyle(ink).fillCircle(x + dx, y - 6, 7)
      g.fillStyle(cream).fillCircle(x + dx, y - 6, 3)
    }
    if (v.timer) {
      g.fillStyle(ink).fillRect(x - 19, y - 41, 38, 6)
      g.fillStyle(gold).fillRect(x - 18, y - 40, 36 * (1 - v.timer / transferMs), 4)
    }
  }

  private geology(f: FieldController['field']) {
    const key = [
      f.scans.length,
      ...f.layout.rocks.map((r) => r.revealed),
      !!f.result,
      ...f.deposits.map((d) => d.revealed + ':' + !!d.oil),
    ].join('/')
    if (key === this.signature) return
    this.signature = key
    const ctx = this.fog.context
    ctx.clearRect(0, 0, 1280, 720)
    // The same union of circular windows clips both the shading and oil silhouettes.
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, SURFACE, 1280, 360)
    ctx.clip()
    if (!f.result) {
      ctx.fillStyle = 'rgba(30,19,36,.34)'
      ctx.fillRect(0, SURFACE, 1280, 360)
      for (const p of f.scans) {
        ctx.beginPath()
        ctx.arc(X(p), Y(p), f.config.radius * 2, 0, Math.PI * 2)
        ctx.globalCompositeOperation = 'destination-out'
        ctx.fillStyle = '#000'
        ctx.fill()
        ctx.globalCompositeOperation = 'source-over'
        ctx.strokeStyle = '#ffd67a99'
        ctx.setLineDash([5, 5])
        ctx.stroke()
      }
    }
    for (const b of f.layout.bands) {
      ctx.save()
      const x = X(b),
        y = Y(b),
        w = b.width * 2,
        h = b.height * 2
      ctx.fillStyle = '#583c3e'
      ctx.fillRect(x, y, w, h)
      ctx.strokeStyle = '#e4ac68'
      ctx.setLineDash([])
      ctx.strokeRect(x, y, w, h)
      ctx.beginPath()
      ctx.rect(x, y, w, h)
      ctx.clip()
      ctx.strokeStyle = '#ad7654'
      ctx.lineWidth = 4
      for (let i = -h; i < w; i += 14) {
        ctx.beginPath()
        ctx.moveTo(x + i, y + h)
        ctx.lineTo(x + i + h, y)
        ctx.stroke()
      }
      ctx.restore()
    }
    for (const d of [...f.deposits, ...f.layout.rocks]) {
      ctx.save()
      if (!d.revealed && !f.result) {
        ctx.beginPath()
        for (const p of f.scans) {
          ctx.moveTo(X(p) + f.config.radius * 2, Y(p))
          ctx.arc(X(p), Y(p), f.config.radius * 2, 0, Math.PI * 2)
        }
        ctx.clip()
      }
      const x = X(d),
        y = Y(d)
      ctx.setLineDash([])
      ctx.beginPath()
      ctx.ellipse(x, y, 2 * d.rx, 2 * d.ry, 0, 0, Math.PI * 2)
      if (!('oil' in d)) {
        ctx.fillStyle = '#45414a'
        ctx.strokeStyle = '#bdaba0'
        ctx.fill()
        ctx.stroke()
        ctx.clip()
        ctx.fillStyle = '#8c8282'
        ctx.beginPath()
        ctx.moveTo(x - 2 * d.rx, y + 3)
        ctx.lineTo(x - d.rx / 2, y - d.ry * 0.65)
        ctx.lineTo(x + d.rx, y - d.ry * 0.25)
        ctx.lineTo(x + d.rx * 2, y - d.ry * 2)
        ctx.lineTo(x - d.rx * 2, y - d.ry * 2)
        ctx.fill()
        ctx.fillStyle = '#302c35'
        ctx.fillRect(x - 2 * d.rx, y + d.ry, 4 * d.rx, d.ry)
        ctx.restore()
        continue
      }
      ctx.fillStyle = d.oil ? '#211b28' : '#61382d'
      ctx.fill()
      ctx.lineWidth = 3
      ctx.strokeStyle = '#f7b658'
      ctx.stroke()
      ctx.clip()
      ctx.fillStyle = '#726577'
      for (let j = 0; j < 18; j++) {
        ctx.beginPath()
        ctx.arc(
          x + d.rx * Math.sin(j * 17) * 1.65,
          y + d.ry * Math.cos(j * 11) * 1.45,
          1 + (j % 3),
          0,
          Math.PI * 2,
        )
        ctx.fill()
      }
      ctx.restore()
    }
    ctx.restore()
    this.fog.refresh()
  }

  private tank(x: number, oil: number, color: number, size = rules.tankSize) {
    const g = this.g
    g.fillStyle(ink).fillRoundedRect(x - 34, 161, 68, 70, 7)
    g.fillStyle(0xd89245).fillRect(x - 30, 166, 60, 60)
    g.fillStyle(0x76381f).fillRect(x + 17, 166, 13, 60)
    for (const y of [170, 212]) g.fillStyle(ink).fillRect(x - 34, y, 68, 5)
    g.fillStyle(ink).fillEllipse(x, 162, 68, 16)
    g.fillStyle(color).fillEllipse(x, 161, 61, 10)
    const height = (oil / size) * 43
    g.fillStyle(ink).fillRect(x - 12, 175, 24, 47)
    g.fillStyle(color).fillRect(x - 9, 220 - height, 18, height)
  }
  draw(c: FieldController) {
    const f = c.field,
      g = this.g
    this.geology(f)
    g.clear()
    this.station()
    if (f.setup.m3) {
      // Freight platform, depot and rail siding.
      const x = rules.rail * 2
      for (let i = x - 86; i < 1280; i += 10) g.fillStyle(ink).fillRect(i, 225, 5, 12)
      g.fillStyle(0x574339)
        .fillRect(x - 90, 225, 130, 4)
        .fillRect(x - 90, 233, 130, 3)
      g.fillStyle(ink).fillRect(x - 36, 168, 70, 58)
      g.fillStyle(0x366263).fillRect(x - 32, 170, 62, 51)
      for (let i = x - 30; i < x + 28; i += 8) g.fillStyle(0x264344).fillRect(i, 170, 2, 51)
      g.fillStyle(ink).fillTriangle(x - 44, 171, x, 141, x + 43, 171)
      g.fillStyle(0xf4b255).fillTriangle(x - 33, 168, x, 147, x + 33, 168)
      g.fillStyle(ink).fillRect(x - 20, 182, 40, 42)
      g.fillStyle(0xb77841).fillRect(x - 16, 186, 32, 34)
      for (const dir of [-1, 1]) this.line(ink, 3, x + dir * 16, 186, x - dir * 16, 220)
      g.fillStyle(0x8c502d).fillRect(x - 49, 205, 19, 18)
      g.fillStyle(0xd9a258)
        .fillRect(x - 49, 207, 19, 3)
        .fillRect(x - 49, 219, 19, 3)
    }
    f.tanks.forEach((t, i) =>
      this.tank(t.x * 2, t.oil, i === c.tank ? cream : gold, f.config.tankSize),
    )
    f.wells.forEach((w, i) => {
      const color = i === c.selected ? gold : 0xd08041
      this.rig(w.x * 2, color)
      g.fillStyle(ink).fillRoundedRect(w.x * 2 - 33, 90, 66, 12, 3)
      g.fillStyle(w.oil === rules.buffer ? 0xff613a : gold).fillRect(
        w.x * 2 - 30,
        93,
        (60 * w.oil) / rules.buffer,
        6,
      )
      w.path
        .slice(1)
        .forEach((p, k) =>
          this.pipe(w.path[w.links[k + 1].parent], p, w.links[k + 1].flow > 0, f.step),
        )
      if (w.drill) {
        const r = w.drill,
          tip = along(r.from, r.target, r.progress / r.length)
        this.line(cream, 1, X(tip), Y(tip), X(r.target), Y(r.target))
        this.pipe(r.from, tip, false, f.step)
        g.fillStyle(gold).fillCircle(X(tip), Y(tip), 7)
        for (let n = 0; n < 5; n++) {
          const t = f.step + n * 4
          g.fillStyle(cream).fillCircle(X(tip) + Math.cos(t) * 13, Y(tip) + Math.sin(t) * 12, 2)
        }
      } else
        for (const [n, p] of w.path.entries()) {
          if (w.links[n].deposit >= 0) continue
          if (n < w.path.length - 1 || w.connected) {
            g.fillStyle(ink).fillCircle(X(p), Y(p), 7)
            g.fillStyle(gold).fillCircle(X(p), Y(p), 4)
            continue
          }
          g.lineStyle(2, cream).strokeCircle(X(p), Y(p), 13 + Math.sin(f.step * 0.2) * 2)
          g.fillStyle(ink).fillCircle(X(p), Y(p), 10)
          g.fillStyle(gold).fillCircle(X(p), Y(p), 6)
        }
    })
    for (const wagon of f.wagons) this.wagon(wagon, f.step, f.config.transferMs)
    const cmd = c.preview
    if (cmd) {
      const color = f.quote(cmd).error ? 0xff5533 : 0x98ffb9
      if (cmd.kind === '扫描') {
        g.fillStyle(color, 0.15).fillCircle(X(cmd.at), Y(cmd.at), f.config.radius * 2)
        g.lineStyle(2, color).strokeCircle(X(cmd.at), Y(cmd.at), f.config.radius * 2)
        g.lineStyle(2, color).strokeCircle(X(cmd.at), Y(cmd.at), 6)
      } else if (cmd.kind === '建罐') this.tank(X(cmd.at), 0, color)
      else if (cmd.kind === '建井') {
        this.rig(X(cmd.at), color)
        this.line(color, 5, X(cmd.at) - 34, SURFACE, X(cmd.at) + 34, SURFACE)
      } else {
        const p = f.wells[cmd.well].path[cmd.node ?? cmd.version - 1]
        this.line(ink, 6, X(p), Y(p), X(cmd.at), Y(cmd.at))
        this.line(color, 3, X(p), Y(p), X(cmd.at), Y(cmd.at))
        g.lineStyle(2, color).strokeCircle(X(cmd.at), Y(cmd.at), 7)
      }
    }
  }
}
