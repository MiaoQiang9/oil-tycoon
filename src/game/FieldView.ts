import { RoadArt } from './RoadArt'
import { surveyor } from './survey'
import { rockHit } from '../sim/geology'
import { contour } from '../sim/reservoir'
import { surveySteps } from '../sim/field'
import { buildingArt } from './buildings'
import { drawWagon, drillHead } from './motion'
import type Phaser from 'phaser'
import type { FieldController } from '../runtime/FieldController'
import { along, rules, type Point } from '../sim/field'
import { SURFACE } from './landscape'
import { STEP } from '../runtime/GameClock'

const ink = 0x361f1c,
  gold = 0xffcc64,
  cream = 0xffefb4
const X = (p: Point) => p.x * 2,
  Y = (p: Point) => SURFACE + p.depth * 2

export class FieldView {
  private g: Phaser.GameObjects.Graphics
  private road: RoadArt
  private fog: Phaser.Textures.CanvasTexture
  private signature = ''
  private structures: Phaser.GameObjects.Image[] = []
  private used = 0
  private wagonPositions: number[] = []
  private lastStep = -1
  private completed = 0
  private lastScans = -1
  private lastResult = false
  private travel: number[] = []
  constructor(
    private scene: Phaser.Scene,
    rail: boolean,
  ) {
    this.fog = scene.textures.createCanvas('geology', 1280, 720)!
    scene.add.image(0, 0, 'geology').setOrigin(0)
    buildingArt(scene, rail)
    this.road = new RoadArt(scene)
    this.g = scene.add.graphics().setDepth(1)
  }

  private line(color: number, width: number, x: number, y: number, u: number, v: number) {
    this.g.lineStyle(width, color).lineBetween(x, y, u, v)
  }

  private building(name: string, x: number) {
    const sprite = (this.structures[this.used] ??= this.scene.add
      .image(x, 116, name)
      .setOrigin(0.5, 0))
    this.used++
    if (sprite.texture.key !== name) sprite.setTexture(name)
    if (sprite.x !== x) sprite.setX(x)
    if (!sprite.visible) sprite.setVisible(true)
  }

  private rig(x: number, color: number, time = 0) {
    this.building('derrick', x)
    const g = this.g
    this.line(ink, 3, x, 111, x, 122)
    g.fillStyle(color).fillTriangle(x + 1, 110, x + 24, 115 + Math.sin(time * 5) * 2, x + 1, 122)
    g.fillStyle(ink).fillCircle(x, 215, 10)
    g.lineStyle(2, color).strokeCircle(x, 215, 7)
    const u = Math.cos(time * 5) * 6,
      v = Math.sin(time * 5) * 6
    this.line(color, 2, x - u, 215 - v, x + u, 215 + v)
    this.line(color, 2, x - v, 215 + u, x + v, 215 - u)
    g.fillStyle(cream).fillCircle(x, 215, 2)
  }

  private pipe(a: Point, b: Point, flow: boolean, time: number, offset = 0) {
    const x = X(a),
      y = Y(a),
      dx = X(b) - x,
      dy = Y(b) - y
    const length = Math.hypot(dx, dy)
    for (const [c, width] of [
      [ink, 13],
      [0xd7ac76, 9],
      [flow ? 0x211c2c : 0x543329, 6],
    ])
      this.line(c, width, x, y, X(b), Y(b))
    // Measure pulses from the wellhead so adjacent branches meet without a phase jump.
    if (flow && length > 0) {
      for (let d = 32 - ((time * 56 + offset) % 32); d < length + 12; d += 32) {
        const start = Math.max(0, d - 12) / length,
          end = Math.min(d, length) / length
        this.line(0xdc762b, 4, x + dx * start, y + dy * start, x + dx * end, y + dy * end)
        const head = Math.min(end, start + 5 / length)
        this.line(cream, 3, x + dx * start, y + dy * start, x + dx * head, y + dy * head)
      }
    }
    return length
  }

  private geology(f: FieldController['field']) {
    // Leave a small air pocket so even a newly discovered pool has a visible meniscus.
    const heights = f.deposits.map((d, i) =>
      Math.ceil((3.4 * d.ry * d.oil) / f.layout.pools[i].oil),
    )
    const key = [
      f.scans.length,
      this.completed,
      ...f.layout.rocks.map((r) => r.revealed),
      !!f.result,
      ...f.deposits.map((d, i) => d.revealed + ':' + heights[i]),
    ].join('/')
    if (key === this.signature) return
    this.signature = key
    const ctx = this.fog.context
    ctx.clearRect(0, 0, 1280, 720)
    // The same union of circular windows clips both the shading and oil silhouettes.
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, SURFACE, 1280, 480)
    ctx.clip()
    if (!f.result) {
      const shade = ctx.createLinearGradient(0, SURFACE + 300, 0, SURFACE + 440)
      shade.addColorStop(0, 'rgba(30,19,36,.34)')
      shade.addColorStop(1, 'rgba(30,19,36,0)')
      ctx.fillStyle = shade
      ctx.fillRect(0, SURFACE, 1280, 480)
      const fade = ctx.createLinearGradient(0, SURFACE + 332, 0, SURFACE + 360)
      fade.addColorStop(0, '#000')
      fade.addColorStop(1, 'transparent')
      for (const job of f.surveys) {
        if (job.found === undefined) continue
        const left = 2 * (job.x - f.config.radius)
        ctx.globalCompositeOperation = 'destination-out'
        ctx.fillStyle = fade
        ctx.fillRect(left, SURFACE, f.config.radius * 4, 360)
        ctx.globalCompositeOperation = 'source-over'
        ctx.fillStyle = job.found ? '#91f3d1' : '#ffcf87'
        ctx.fillRect(left, SURFACE, f.config.radius * 4, 3)
      }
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
    const atlas = this.scene.textures.get('rock').getSourceImage() as HTMLImageElement
    ctx.imageSmoothingQuality = 'high'
    for (const b of f.layout.bands) {
      const { x, depth, width, height } = b
      const blocks = b.pieces ?? [
        [
          b,
          { x: x + width, depth },
          { x: x + width, depth: depth + height },
          { x, depth: depth + height },
        ],
      ]
      for (const [index, vertices] of blocks.entries()) {
        const xs = vertices.map(X),
          ys = vertices.map(Y)
        const left = Math.min(...xs),
          top = Math.min(...ys)
        const w = Math.max(...xs) - left,
          h = Math.max(...ys) - top
        ctx.save()
        ctx.setLineDash([])
        ctx.beginPath()
        for (const p of vertices) ctx.lineTo(X(p), Y(p))
        ctx.closePath()
        ctx.fillStyle = '#442325'
        ctx.shadowColor = '#270e18'
        ctx.shadowBlur = 5
        ctx.shadowOffsetY = 3
        ctx.fill()
        ctx.shadowColor = 'transparent'
        ctx.clip()
        // Sample different outcrops of the shale strip for adjacent blocks.
        ctx.drawImage(
          atlas,
          (x + index * 127) % 311,
          402 + ((depth * 3 + index * 59) % 53),
          310,
          170,
          left,
          top,
          w,
          h,
        )
        // Light the rock face without tracing its silhouette.
        ctx.translate(left, top)
        ctx.scale(w, h)
        const light = ctx.createRadialGradient(0.32, 0.22, 0, 0.32, 0.22, 0.63)
        light.addColorStop(0, '#ffbc7359')
        light.addColorStop(1, '#ffbc7300')
        ctx.fillStyle = light
        ctx.fillRect(0, 0, 1, 1)
        const shade = ctx.createLinearGradient(0, 0.22, 0.24, 1)
        shade.addColorStop(0, '#28132500')
        shade.addColorStop(1, '#281325a6')
        ctx.fillStyle = shade
        ctx.fillRect(0, 0, 1, 1)
        ctx.restore()
      }
    }
    for (const [i, d] of [...f.deposits, ...f.layout.rocks].entries()) {
      if (!d.revealed && !f.result && !f.scans.length) continue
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

      if (!('oil' in d)) {
        // Rows in the transparent atlas end at y=196 and y=396, above the shale.
        const variant = (i - f.deposits.length + d.rx) % 4
        const w = 4 * d.rx,
          h = 4 * d.ry
        ctx.shadowColor = '#210f18'
        ctx.shadowBlur = 5
        ctx.shadowOffsetY = 3
        ctx.drawImage(
          atlas,
          variant % 2 ? 314 : 0,
          variant < 2 ? 0 : 198,
          313,
          196,
          x - w / 2,
          y - h / 2,
          w,
          h,
        )
        ctx.restore()
        continue
      }
      const pool = f.deposits[i]
      for (const p of contour(pool)) ctx.lineTo(X(p), Y(p))
      ctx.closePath()
      const top = y - 2 * d.ry,
        bottom = y + 2 * d.ry
      const level = bottom - heights[i]
      const air = ctx.createLinearGradient(0, top, 0, bottom)
      air.addColorStop(0, '#72aabe')
      air.addColorStop(1, '#e7fcff')
      ctx.fillStyle = air
      ctx.fill()
      ctx.lineWidth = 4
      ctx.lineJoin = 'round'
      ctx.strokeStyle = '#edaf65'
      ctx.stroke()
      ctx.clip()
      const oil = ctx.createLinearGradient(0, level, 0, bottom)
      oil.addColorStop(0, '#414054')
      oil.addColorStop(0.16, '#14121c')
      oil.addColorStop(1, '#040409')
      ctx.fillStyle = oil
      ctx.fillRect(x - 2 * d.rx, level, 4 * d.rx, bottom - level)
      // Stroke only inside the pocket so the dark ledge never hides nearby pipes.
      ctx.strokeStyle = '#27141a80'
      ctx.lineWidth = 10
      ctx.stroke()
      if (pool.oil) {
        ctx.fillStyle = '#fff6ce'
        ctx.fillRect(x - 2 * d.rx, level - 1, 4 * d.rx, 2)
        ctx.fillStyle = '#434353'
        ctx.fillRect(x - 2 * d.rx, level + 1, 4 * d.rx, 2)
      }
      ctx.restore()
    }
    ctx.restore()
    this.fog.refresh()
  }

  private tank(x: number, oil: number, color: number, size = rules.tankSize) {
    this.building('reservoir', x)
    const height = (oil / size) * 31
    this.g.fillStyle(ink, 0.92).fillRect(x - 11, 172, 22, 35)
    this.g.lineStyle(2, color).strokeRect(x - 11, 172, 22, 35)
    this.g.fillStyle(color).fillRect(x - 8, 205 - height, 16, height)
    for (let i = 1; i < 4; i++) this.line(cream, 1, x - 10, 205 - i * 8, x - 5, 205 - i * 8)
  }

  draw(c: FieldController, fraction: number) {
    const f = c.field,
      g = this.g
    const time = (f.step * STEP + fraction) / 1000
    if (
      this.lastStep !== f.step ||
      this.lastScans !== f.scans.length ||
      this.lastResult !== !!f.result
    ) {
      this.completed = f.surveys.length - Number(!!f.surveying)
      this.geology(f)
      this.lastScans = f.scans.length
      this.lastResult = !!f.result
    }
    g.clear()
    this.road.details.clear()
    this.used = 0
    f.tanks.forEach((t, i) =>
      this.tank(t.x * 2, t.oil, i === c.tank ? cream : gold, f.config.tankSize),
    )
    f.wells.forEach((w, i) => {
      const color = i === c.selected ? gold : 0xd08041
      const pumping = w.oil < f.buffer && w.flow > 0
      this.rig(w.x * 2, color, pumping || (w.drill && !w.drill.pending) ? time : 0)
      g.fillStyle(ink).fillRoundedRect(w.x * 2 - 33, 90, 66, 12, 3)
      g.fillStyle(w.oil === f.buffer ? 0xff613a : gold).fillRect(
        w.x * 2 - 30,
        93,
        (60 * w.oil) / f.buffer,
        6,
      )
      const distances = [0]
      for (let n = 1; n < w.path.length; n++) {
        const { parent, flow } = w.links[n]
        distances[n] =
          distances[parent] +
          this.pipe(w.path[parent], w.path[n], pumping && flow > 0, time, distances[parent])
      }
      if (w.drill) {
        const r = w.drill,
          tip = along(r.from, r.target, r.progress / r.length)
        this.line(cream, 1, X(tip), Y(tip), X(r.target), Y(r.target))
        this.pipe(r.from, tip, false, time)
        drillHead(
          g,
          X(tip),
          Y(tip),
          Math.atan2(r.target.depth - r.from.depth, r.target.x - r.from.x),
          time,
          !!r.pending,
        )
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
    if (this.lastStep !== f.step) {
      const elapsed = f.step - this.lastStep
      f.wagons.forEach((wagon, i) => {
        const previous = this.wagonPositions[i] ?? wagon.x
        this.travel[i] = elapsed <= 2 ? (wagon.x - previous) / elapsed : 0
        this.wagonPositions[i] = wagon.x
      })
      this.lastStep = f.step
    }
    f.wagons.forEach((wagon, i) => {
      const x = wagon.x - (this.travel[i] ?? 0) * (1 - fraction / STEP)
      drawWagon(g, this.road, wagon, time, f.config.transferMs, x * 2)
    })
    const job = f.surveying
    if (job && !f.result)
      surveyor(
        g,
        this.road,
        job.x * 2,
        f.config.radius * 2,
        (f.step - job.start + fraction / STEP) / surveySteps,
      )
    const cmd = c.preview
    if (cmd) {
      const color = f.quote(cmd).error ? 0xff5533 : 0x98ffb9
      if (cmd.kind === '探测') surveyor(g, this.road, X(cmd.at), f.config.radius * 2, -1, color)
      else if (cmd.kind === '建罐') this.tank(X(cmd.at), 0, color)
      else if (cmd.kind === '建井') {
        this.rig(X(cmd.at), color)
        this.line(color, 5, X(cmd.at) - 34, SURFACE, X(cmd.at) + 34, SURFACE)
      } else {
        const p = f.wells[cmd.well].path[cmd.node ?? cmd.version - 1]
        // Reveal the exact collision envelope only for known obstacles on the proposed route.
        for (const r of f.layout.rocks) {
          if (!r.revealed || rockHit(p, cmd.at, r) === null) continue
          g.lineStyle(2, f.config.bit ? gold : 0xff7654).strokeEllipse(
            X(r),
            Y(r),
            4 * r.rx,
            4 * r.ry,
          )
        }
        this.line(ink, 6, X(p), Y(p), X(cmd.at), Y(cmd.at))
        this.line(color, 3, X(p), Y(p), X(cmd.at), Y(cmd.at))
        g.lineStyle(2, color).strokeCircle(X(cmd.at), Y(cmd.at), 7)
      }
    }
    this.road.finish()
    for (let i = this.used; i < this.structures.length; i++) this.structures[i].setVisible(false)
  }
}
