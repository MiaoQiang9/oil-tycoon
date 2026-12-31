<script setup lang="ts">
import { totalRounds } from '../../sim/regions'
import OilPlume from './OilPlume.vue'
import SoundControls from './SoundControls.vue'

// Lit windows in the original 1672 × 941 illustration.
const windows = [
  [698, 604],
  [743, 611],
  [790, 609],
  [821, 597],
  [862, 572],
  [900, 562],
  [962, 607],
  [1030, 615],
]
defineProps<{ campaign: string; single: boolean }>()
defineEmits<{ play: []; single: []; menu: [] }>()
</script>

<template>
  <section class="title-screen" aria-labelledby="game-name">
    <!-- Match the cover crop of the illustration so the spray starts on the derrick. -->
    <svg
      aria-hidden="true"
      class="sunset"
      viewBox="0 0 1672 941"
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <radialGradient id="sun-halo">
          <stop stop-color="#fff6aa" stop-opacity=".8" />
          <stop offset="1" stop-color="#ffac36" stop-opacity="0" />
        </radialGradient>
      </defs>
      <circle class="halo" cx="1098" cy="298" r="178" fill="url(#sun-halo)" />
      <OilPlume />
      <circle
        v-for="([x, y], i) in windows"
        :key="'lamp' + i"
        class="window"
        :cx="x"
        :cy="y"
        r="13"
        fill="url(#sun-halo)"
        :style="{ animationDelay: -i * 0.63 + 's' }"
      />
    </svg>
    <div class="title-menu">
      <div class="crest" aria-hidden="true">
        <svg viewBox="0 0 48 56">
          <path
            d="M24 1C19 16 4 24 4 36a20 20 0 1 0 40 0C44 24 29 16 24 1"
            fill="currentColor"
            stroke="none"
          />
          <path d="M13 34q-2 9 7 12" stroke="#60341f" stroke-width="4" />
        </svg>
      </div>
      <h1 id="game-name">旷野油商</h1>
      <div class="western" aria-hidden="true">★　 WILDLAND OIL　 ★</div>
      <div class="actions">
        <button class="play" @click="$emit('play')">
          <i aria-hidden="true" class="glint"></i>
          {{ campaign ? '继续战役' : '开始游戏' }}
        </button>
        <span class="progress">{{ campaign || '长期经营 · ' + totalRounds + ' 轮' }}</span>
        <button @click="$emit('single')">{{ single ? '继续独立局' : '独立局与教学' }}</button>
        <button @click="$emit('menu')">模式选择</button>
      </div>
    </div>
    <SoundControls />
    <div class="region">赤岩镇启程　◆　五大地区</div>
  </section>
</template>

<style scoped lang="scss">
.title-screen {
  position: relative;
  width: 100%;
  min-height: 100dvh;
  display: grid;
  align-items: center;
  background:
    linear-gradient(90deg, #160e1a66, #29131b30 34%, transparent 51%),
    url('../frontier.webp') center center / cover no-repeat #301e21;
  padding: 44px 0;
  isolation: isolate;
  &::before {
    content: '';
    position: absolute;
    inset: 14px;
    border: 1px solid #ffe09c66;
    outline: 1px solid #ffdc9544;
    outline-offset: 4px;
    pointer-events: none;
  }
  :deep(.sound) {
    position: absolute;
    top: 32px;
    right: 32px;
    font-size: 16px;
    button {
      font:
        bold 16px 'Microsoft YaHei',
        sans-serif;
      padding: 8px;
      border-radius: 7px;
      border: 1px solid #f2bd78;
    }
  }
  button:focus-visible {
    outline: 3px solid #fff0b4;
    outline-offset: 5px;
  }
}
.title-menu {
  width: 47%;
  text-align: center;
  font-size: min(8.7vw, 16vh);
  color: #ffda88;
  text-shadow: 0 3px 3px #321917;
}
.crest {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.15em;
  svg {
    width: 0.36em;
    height: 0.42em;
    filter: drop-shadow(0 3px 0 #592c1e);
  }
  &::before,
  &::after {
    content: '';
    height: 0.04em;
    width: 1.1em;
    border-block: 1px solid currentColor;
    transform: skewX(40deg);
  }
  &::after {
    transform: skewX(-40deg);
  }
}
h1 {
  margin: 0.04em 0 0.12em;
  color: #fff0bb;
  font:
    900 1em/1.2 'STZhongsong',
    'Songti SC',
    'SimSun',
    serif;
  letter-spacing: 0.035em;
  -webkit-text-stroke: 0.036em currentColor;
  text-shadow:
    0 0.045em #cf7435,
    0 0.09em #642c1b,
    0 0.11em 0.08em #231119;
}
.western {
  font:
    bold 0.145em Georgia,
    serif;
  letter-spacing: 0.24em;
}
.actions {
  width: clamp(235px, 23vw, 360px);
  display: grid;
  margin: min(6vh, 52px) auto 0;
  gap: clamp(10px, 1.7vh, 18px);
  font-size: clamp(17px, 1.45vw, 24px);
  button {
    width: 100%;
    font: inherit;
    font-weight: bold;
    letter-spacing: 0.12em;
    padding: 0.63em 0;
    background: linear-gradient(#804d32, #43241b 48%, #351914 51%, #593121);
    border: 2px solid #d29b60;
    border-radius: 8px;
    color: #ffe6b4;
    box-shadow:
      inset 0 0 0 3px #391e19,
      0 4px #24141a,
      0 8px 14px #24141a66;
    transition: transform 0.15s;
    &:hover {
      transform: translateY(-2px);
    }
    &:active {
      transform: translateY(2px);
    }
  }
  .play {
    overflow: hidden;
    background: linear-gradient(#fff2b8, #ffca67 48%, #ef9c36 51%, #ffbe55);
    border-color: #ffe3a0;
    box-shadow:
      inset 0 0 0 2px #ae5f22,
      0 5px #6e3118,
      0 9px 16px #24141a88;
    font-size: 1.3em;
    color: #462219;
    &::before,
    &::after {
      top: calc(50% - 0.125em);
      content: '';
      width: 0.25em;
      height: 0.25em;
      transform: rotate(45deg);
      position: absolute;
      left: 10%;
      background: #985122;
    }
    &::after {
      left: auto;
      right: 10%;
    }
    position: relative;
  }
}
.progress {
  color: #fff1cf;
  font-size: 0.78em;
  font-weight: bold;
  letter-spacing: 0.08em;
}
.region {
  position: absolute;
  bottom: 30px;
  right: 34px;
  letter-spacing: 0.22em;
  font-size: 13px;
  color: #e0b478;
}
@media (max-aspect-ratio: 6/5) {
  .title-screen {
    background-position: 75% center;
    background-image: linear-gradient(#22132266, #221322aa), url('../frontier.webp');
  }
  .title-menu {
    width: 100%;
    font-size: min(17vw, 14vh);
  }
}
@media (max-height: 560px) {
  .region {
    display: none;
  }
  .actions {
    margin-top: 18px;
    gap: 9px;
    button {
      padding: 0.42em 0;
    }
  }
}

.sunset {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: -1;
  pointer-events: none;
  stroke: none;
  display: none;
}
@media (prefers-reduced-motion: no-preference) {
  @media (aspect-ratio > 6/5) {
    .title-screen {
      background-image:
        linear-gradient(90deg, #160e1a66, #29131b30 34%, transparent 51%),
        url('../frontier-sky.webp');
    }
    .sunset {
      display: block;
    }
    .halo {
      animation: sundown 5s ease-in-out infinite alternate;
    }
    .window {
      animation: sundown 1.8s ease-in-out infinite alternate;
    }
  }
  .title-menu {
    animation: arrival 0.65s ease-out;
  }
  .glint {
    position: absolute;
    inset: 0;
    pointer-events: none;
    background: linear-gradient(115deg, transparent 36%, #fff5c773 49%, transparent 62%);
    animation: shine 6s ease-in-out infinite;
  }
}
@keyframes sundown {
  from {
    opacity: 0.18;
  }
  to {
    opacity: 0.95;
  }
}
@keyframes arrival {
  from {
    opacity: 0.2;
    transform: translateY(1.4rem);
  }
}
@keyframes shine {
  0%,
  65% {
    transform: translateX(-100%);
  }
  87%,
  100% {
    transform: translateX(100%);
  }
}
</style>
