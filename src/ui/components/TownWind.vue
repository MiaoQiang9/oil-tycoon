<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'

const smoke = ref<HTMLElement[]>([])
const tumble = ref<HTMLElement>()
const bush = ref<HTMLElement>()
const shadow = ref<HTMLElement>()
const motion = matchMedia('(prefers-reduced-motion: no-preference)')
const { sin, cos, max, min, abs } = Math
const gust = (t: number) => 0.54 + 0.28 * sin(1.48 * t) + 0.18 * cos(2.72 * t)

function chimney(t: number) {
  smoke.value.forEach((puff, i) => {
    const age = (t / 3.8 + i / smoke.value.length) % 1
    const birth = t - age * 3.8
    const wind = gust(birth + age * 1.9)
    const side = i % 2 ? 1 : -1
    // Buoyancy first, then the crosswind stretches the smoke above the roof.
    const x = age * (0.7 + age * (4 + wind * 8) + 0.52 * sin(birth * 4))
    const y = age * (8 - wind * 2) + 0.15
    const size = 0.4 + age * (1.5 + 0.25 * sin(i * 7))
    const density = 0.32 + 0.23 * sin(birth * 2.1) + 0.13 * cos(birth * 4.1)
    puff.style.opacity = String(max(0, density) * min(1, age * 14) * (1 - age) ** 1.5)
    puff.style.transform = `translate(${x}cqw, ${-y}cqw) rotate(${side * age * 65}deg) scale(${size * (1 + age * wind)}, ${size})`
  })
}

// Distances and speeds use hundredths of the street width, independent of resolution.
let x = -4,
  speed = 0,
  height = 0,
  up = 0,
  start = 3,
  bump = 6
let diameter = 4.3
function roll(t: number, dt: number) {
  if (t < start) return
  if (x > 104) {
    start = t + 12 + Math.random() * 17
    diameter = 3.5 + Math.random() * 1.2
    x = -4
    speed = height = up = 0
    bump = 5 + Math.random() * 16
    return
  }
  speed += (1.8 + 15 * gust(t) - speed) * dt * 1.9
  x += speed * dt
  if (height === 0 && x >= bump) {
    up = speed * (0.29 + Math.random() * 0.48)
    bump = x + 7 + Math.random() * 23
  }
  up -= 42 * dt
  height = max(0, height + up * dt)
  if (!height) up = up < -4 ? -up * 0.28 : 0
  const angle = x / (diameter * 0.44)
  const lift = height + 0.09 * abs(sin(angle * 3)) + 0.05 * sin(angle * 5)
  const ground = 0.17 * sin(x * 0.35) + 0.09 * cos(x * 0.92)
  tumble.value!.style.transform = `translate(${x}cqw, ${ground}cqw) scale(${diameter / 4})`
  bush.value!.style.transform = `translateY(${-lift}cqw) rotate(${angle}rad)`
  shadow.value!.style.opacity = String(0.8 / (1 + height * 2))
  shadow.value!.style.transform = `scaleX(${1 + height * 0.4})`
}

let frame = 0,
  previous = 0,
  time = 0
function tick(ms: number) {
  const dt = min((ms - previous) / 1000, 0.05)
  if (dt >= 0.032) {
    previous = ms
    time += dt
    chimney(time)
    roll(time, dt)
  }
  frame = requestAnimationFrame(tick)
}
function sync() {
  cancelAnimationFrame(frame)
  if (motion.matches && !document.hidden) {
    previous = performance.now()
    frame = requestAnimationFrame(tick)
  }
}
onMounted(() => {
  motion.addEventListener('change', sync)
  document.addEventListener('visibilitychange', sync)
  sync()
})
onUnmounted(() => {
  cancelAnimationFrame(frame)
  motion.removeEventListener('change', sync)
  document.removeEventListener('visibilitychange', sync)
})
</script>

<template>
  <div class="wind">
    <div class="chimney">
      <i v-for="n in 15" :key="n" ref="smoke"></i>
    </div>
    <div class="tumble" ref="tumble">
      <i ref="shadow" class="shadow"></i>
      <i ref="bush" class="bush"></i>
    </div>
  </div>
</template>

<style scoped>
.wind,
.chimney,
.tumble,
i {
  position: absolute;
}
.wind {
  inset: 0;
}
.chimney {
  top: 14.1%;
  left: 6.95%;
  clip-path: inset(-4cqw -18cqw 0 -3cqw);
}
.chimney i,
.bush {
  width: 4cqw;
  height: 4cqw;
  background: url('../wind.webp') right center / 200% 100% no-repeat;
}
.chimney i {
  left: -2cqw;
  top: -2cqw;
  opacity: 0;
}
.tumble {
  top: 86.4%;
  left: 0;
  transform: translateX(-4cqw);
}
.bush {
  left: -2cqw;
  bottom: -0.23cqw;
  background-position: left center;
}
.shadow {
  width: 4.7cqw;
  height: 0.85cqw;
  left: -2.55cqw;
  top: -0.42cqw;
  background: radial-gradient(ellipse, #461c0ce0, transparent 70%);
}
@media (prefers-reduced-motion: reduce) {
  .wind {
    display: none;
  }
}
</style>
