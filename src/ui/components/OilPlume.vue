<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'

const plume = ref<SVGGElement>()
const { sin, cos, hypot, max, min } = Math
const colors = ['#312029', '#1a121b', '#39232a', '#110e16', '#301e24', '#16121b', '#261720']

const duration = 1.25
const playback = 0.68
let pressure = 1

// Gate each parcel by its launch time so oil already airborne can fall after shutoff.
function flow(birth: number) {
  return max(0, min(1, birth / 0.12, (duration - birth) / 0.32))
}

// Follow each parcel from the wellhead. Pressure variations travel up the jet
// with the fluid, while gravity and the prevailing wind bend the whole stream.
function point(t: number, age: number, strand: number) {
  const birth = t - age
  const pulse = 17 * sin(3.7 * birth) + 8 * sin(8.3 * birth)
  const speed = (476 + pulse - 5 * strand * strand + 5 * sin(11 * birth + strand)) * pressure
  const drift = 9 * strand - 20 + 6 * sin(9 * birth + strand)
  const x = 988 + strand * 1.6 + drift * age - (135 + 13 * strand) * age * age
  const y = 215 - speed * age + 335 * age * age
  const vx = drift - 2 * (135 + 13 * strand) * age
  const vy = 670 * age - speed
  const length = hypot(vx, vy)
  return { x, y, dx: vx / length, dy: vy / length }
}

const coord = (x: number, y: number) => x.toFixed(1) + ' ' + y.toFixed(1)
function paint(time: number) {
  const group = plume.value
  if (!group) return
  let gleam = '',
    drops = ''
  for (let i = 0; i < colors.length; i++) {
    const strand = i - 3
    const end = 0.89 - 0.064 * Math.abs(strand) + 0.085 * sin(time * 4 + i * 3.8)
    const first = max(0, time - duration)
    const last = min(end, time)
    if (last <= first) {
      group.children[i].removeAttribute('d')
      continue
    }
    let inner = '',
      outer = ''
    for (let j = 0; j <= 36; j++) {
      const age = first + ((last - first) * j) / 36
      const { x, y, dx, dy } = point(time, age, strand)
      const phase = (time - age) * 39 + i * 5
      const width =
        (2.4 + 3.6 * sin(age * 3.5) + 1.7 * sin(phase) + 0.95 * cos(phase * 2.3)) *
        min(1, (end - age) * 4.5) *
        flow(time - age)
      const rim = coord(x - dy * width, y + dx * width)
      outer += (j ? 'L' : 'M') + rim
      inner = 'L' + coord(x + dy * width, y - dx * width) + inner
      if (width > 0.7 && j > 1 && (i === 6 || (i % 2 === 0 && sin(phase) > 0.78))) {
        const size = i === 6 ? 3.8 + 2 * cos(phase) : 2
        gleam += 'M' + rim + 'l' + coord(dx * size, dy * size)
      }
    }
    group.children[i].setAttribute('d', outer + inner + 'Z')
  }
  // Stagger the breakup and stretch each bead along its instantaneous velocity.
  for (let i = 0; i < 125; i++) {
    const age = 0.46 + ((time + i * 0.754877666) % 1.19)
    const strength = flow(time - age)
    if (!strength) continue
    const strand = 3.85 * sin(i * 2.643)
    const { x, y, dx, dy } = point(time, age, strand)
    const r =
      strength *
      (0.58 + 1.55 * sin(i * 71) ** 4) *
      min(1, (age - 0.46) * 8, max(0, (296 - y) / 120), max(0, (x - 690) / 88))
    if (r < 0.25) continue
    const size = r * (1.3 + Math.abs(age - 0.74) * 3)
    const tip = coord(x + dx * size, y + dy * size)
    drops +=
      'M' +
      coord(x - dx * size, y - dy * size) +
      'Q' +
      coord(x - dy * r * 1.8, y + dx * r * 1.8) +
      ' ' +
      tip +
      'Q' +
      coord(x + dy * r * 1.8, y - dx * r * 1.8) +
      ' ' +
      coord(x - dx * size, y - dy * size)
    if (r > 1.3) gleam += 'M' + coord(x + r * 0.45, y - r * 0.45) + 'l' + coord(dx * r, dy * r)
  }
  group.children[colors.length].setAttribute('d', drops)
  group.children[colors.length + 1].setAttribute('d', gleam)
}

let frame = 0
let timer = 0
let started = 0
let lastPaint = 0
const enabled = matchMedia('(prefers-reduced-motion: no-preference) and (aspect-ratio > 6/5)')
function tick(ms: number) {
  const time = ((ms - started) / 1000) * playback
  if (time >= duration + 1.65) {
    plume.value?.querySelectorAll('path').forEach((path) => path.removeAttribute('d'))
    timer = window.setTimeout(sync, 3200 + Math.random() * 2200)
    return
  }
  if (ms - lastPaint >= 1000 / 30 - 1) {
    paint(time)
    lastPaint = ms
  }
  frame = requestAnimationFrame(tick)
}
function stop() {
  cancelAnimationFrame(frame)
  clearTimeout(timer)
}
function sync() {
  stop()
  if (!enabled.matches || document.hidden) return
  pressure = 0.89 + Math.random() * 0.11
  started = performance.now()
  tick(started)
}
onMounted(() => {
  enabled.addEventListener('change', sync)
  document.addEventListener('visibilitychange', sync)
  sync()
})
onUnmounted(() => {
  stop()
  enabled.removeEventListener('change', sync)
  document.removeEventListener('visibilitychange', sync)
})
</script>

<template>
  <g ref="plume" class="plume" stroke="none">
    <path v-for="(fill, i) in colors" :key="i" :fill="fill" />
    <path fill="#1b1219" />
    <path fill="none" stroke="#ffbf67" stroke-width="1.28" opacity=".7" />
  </g>
</template>
