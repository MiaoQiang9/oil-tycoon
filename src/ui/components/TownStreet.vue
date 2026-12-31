<script setup lang="ts">
import { regionAt, roundsPerRegion, totalRounds } from '../../sim/regions'
import { ref } from 'vue'
import { money } from '../../sim/model'
import TownWind from './TownWind.vue'
import SoundControls from './SoundControls.vue'

// Each goose beats five times, coasts, then resumes at its own cadence.
const flock = [
  { pose: 'translate(19 22)', cycle: '3.4s', phase: '-0.18s' },
  { pose: 'translate(53 34) scale(.73)', cycle: '3.05s', phase: '-1.5s' },
  { pose: 'translate(90 15) scale(.9)', cycle: '3.26s', phase: '-2.67s' },
]

const places = [
  { name: '科技工坊', key: 'shop', hint: '升级探测、钻井和运输设备，参拍前都可以来工坊。' },
  { name: '拍卖行', key: 'hall', hint: '与三家公司竞拍油田。确认参拍后，本轮将无法再升级。' },
  { name: '公告栏', key: 'board', hint: '查看各家公司的排名、收益和竞拍偏好。' },
] as const

defineProps<{ round: number; cash: number; rank: number; notice: string; warning: string }>()
defineEmits<{ visit: [place: (typeof places)[number]['name']]; home: []; save: []; menu: [] }>()
const doors = ref<HTMLButtonElement[]>([])
defineExpose({
  focusPlace(name: string) {
    doors.value.find((button) => button.ariaLabel === name)?.focus({ preventScroll: true })
  },
})
const hovered = ref('')
const focused = ref('')
</script>
<template>
  <section class="avenue" :style="{ backgroundColor: regionAt(round).tint }" :aria-label="regionAt(round).name + '街道'">
    <div class="skyline">
      <h1>{{ regionAt(round).name }}</h1>
      <span>第 {{ round }} / {{ totalRounds }} 轮</span>
      <b>{{ money(cash) }}</b>
      <span>第 {{ rank }} 名</span>
      <div class="tools">
        <SoundControls />
        <button @click="$emit('save')">{{ notice }}</button>
        <button @click="$emit('menu')">模式选择</button>
        <button @click="$emit('home')">返回首页</button>
      </div>
    </div>
    <p v-if="warning" role="alert">{{ warning }}</p>
    <div aria-hidden="true" class="atmosphere">
      <TownWind />
      <svg viewBox="0 0 108 52" class="flock">
        <g
          v-for="bird in flock"
          :key="bird.pose"
          :transform="bird.pose"
          :style="{ '--cycle': bird.cycle, '--phase': bird.phase }"
        >
          <g class="goose">
            <g v-for="side in [1, -1]" :key="side" :transform="'scale(' + side + ' 1)'">
              <g class="wing">
                <path d="M-1 0 Q3 -3 8 -2 L9 0 Q4 0 0 2Z" />
                <g transform="translate(8 -1)">
                  <path class="tip" d="M-1 -1 Q5 -2 10 1 Q5 0 1 1.3 L-1 1Z" />
                </g>
              </g>
            </g>
            <path d="M-6 0 Q-5 -2 -3 -1 L0 -1 Q2 -1 4 2 L1 1.5 Q-1 3 -3 0Z" />
          </g>
        </g>
      </svg>
      <i
        class="lamp"
        v-for="left in [20.9, 49.8, 63]"
        :key="left"
        :style="{ left: left + '%' }"
      ></i>
      <i
        v-for="n in 18"
        :key="n"
        class="dust"
        :style="{
          left: ((n * 37) % 93) + '%',
          top: 76 + ((n * 17) % 19) + '%',
          animationDelay: -n * 1.13 + 's',
        }"
      ></i>
    </div>
    <button
      v-for="place in places"
      :key="place.key"
      ref="doors"
      class="place"
      :class="place.key"
      :aria-label="place.name"
      aria-describedby="town-hint"
      @mouseenter="hovered = place.hint"
      @mouseleave="hovered = ''"
      @focus="focused = place.hint"
      @blur="focused = ''"
      @click="$emit('visit', place.name)"
    >
      <span>{{ place.name }}</span>
    </button>
    <div class="guide" id="town-hint">
      {{ hovered || focused || (round <= roundsPerRegion ? '点击建筑进入 · 先到工坊升级，再去拍卖行选地' : regionAt(round).hint) }}
    </div>
  </section>
</template>

<style scoped lang="scss">
.avenue {
  position: relative;
  width: min(100vw, 177.77778dvh);
  aspect-ratio: 16/9;
  container-type: inline-size;
  background: url('../red-rock.webp') center / 100% 100% no-repeat;
  background-blend-mode: luminosity;
  box-shadow: 0 0 4vw #200e12aa;
  user-select: none;
  .skyline {
    position: absolute;
    inset: 0 0 auto;
    height: 7.8%;
    display: flex;
    align-items: center;
    gap: 1.7cqw;
    padding: 0 1.5cqw;
    background: linear-gradient(#301c18f5, #42241cec);
    border-bottom: 0.2cqw solid #d59a55;
    box-shadow: 0 0.22cqw 0.6cqw #24120f66;
    font-size: 1.26cqw;
    font-weight: 700;
    color: #ffe8bf;
    z-index: 3;
    h1 {
      font-size: 2.1cqw;
      margin: 0;
      letter-spacing: 0.16em;
      font-family: 'STZhongsong', 'Songti SC', 'SimSun', serif;
      text-shadow: 0 0.14cqw #8f4220;
    }
    b {
      color: #ffce69;
      font:
        bold 1.7cqw Georgia,
        serif;
      border-left: 1px solid #e4b37c77;
      padding-left: 1.7cqw;
    }
  }
  .tools {
    margin-left: auto;
    display: flex;
    align-items: center;
    gap: 0.6cqw;
    font-size: 1.08cqw;
    button {
      font-size: inherit;
      padding: 0.45cqw 0.85cqw;
      border-radius: 0.4cqw;
    }
  }
  [role='alert'] {
    position: absolute;
    top: 8%;
    left: 1%;
    background: #421e19;
    border-radius: 0.4cqw;
    padding: 0.5cqw;
    z-index: 2;
  }
  // Hotspots use the same coordinate system as the painted facades.
  button.place {
    position: absolute;
    display: block;
    background: none;
    border: 0;
    box-shadow: none;
    padding: 0;
    color: #ffdc89;
    font:
      900 2.12cqw/1.2 'STZhongsong',
      'Songti SC',
      'SimSun',
      serif;
    letter-spacing: 0.16em;
    text-shadow:
      0 0.14cqw #4d1e0b,
      0 0.18cqw 0.26cqw #190d06;
    -webkit-text-stroke: 0.035em currentColor;
    &:focus-visible {
      outline: none;
    }
    span {
      position: absolute;
      left: 50%;
      white-space: nowrap;
      translate: -50% -50%;
      transition:
        scale 0.16s,
        color 0.16s;
    }
    &:hover span,
    &:focus-visible span {
      color: #fff9d8;
      scale: 1.09;
      text-shadow:
        0 2px #321812,
        0 0 1cqw #ff9622;
    }
    &:focus-visible span {
      outline: 2px solid #ffdc89;
      outline-offset: 0.28cqw;
    }
    &:active {
      transform: none;
    }
    &:active span {
      scale: 0.97;
    }
  }
  .shop {
    left: 1.4%;
    top: 21%;
    width: 29.8%;
    height: 57%;
    span {
      top: 45.5%;
    }
  }
  .hall {
    left: 35%;
    top: 13%;
    width: 43.5%;
    height: 65%;
    span {
      top: 51.1%;
    }
  }
  .board {
    left: 79.1%;
    top: 44%;
    width: 19.1%;
    height: 38%;
    span {
      top: 76%;
      font-size: 1.68cqw;
      background: linear-gradient(#73401f, #3a1b10);
      padding: 0.32cqw 1.85cqw;
      border: 0.16cqw solid #cd8b47;
      box-shadow:
        0 0 0 0.13cqw #361909,
        0 0.3cqw 0.4cqw #351b0bb0;
      border-radius: 0.26cqw;
      rotate: -1deg;
    }
  }
  .guide {
    position: absolute;
    left: 50%;
    bottom: 4.2%;
    transform: translateX(-50%);
    background: #321c16ed;
    box-shadow: 0 0.25cqw 0.55cqw #32150870;
    border: 0.18cqw double #e9b063;
    border-radius: 0.5cqw;
    padding: 0.7cqw 1.55cqw;
    font-size: 1.25cqw;
    color: #ffedc3;
    white-space: nowrap;
    pointer-events: none;
  }
}
.atmosphere {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  .lamp,
  .dust {
    position: absolute;
    translate: -50% -50%;
    border-radius: 50%;
  }
  .lamp {
    width: 6cqw;
    height: 6cqw;
    top: 55.6%;
    background: radial-gradient(#fff9ba99, #ffb13345 32%, transparent 70%);
  }
  .dust {
    width: 0.25cqw;
    height: 0.25cqw;
    background: #ffe7a0;
    opacity: 0;
  }
  .flock {
    position: absolute;
    width: 7%;
    height: auto;
    left: 31%;
    top: 9.8%;
    fill: #402825;
    stroke: none;
  }
  @media (prefers-reduced-motion: no-preference) {
    .flock {
      animation: drift 32s linear -19s infinite;
      .goose,
      .wing,
      .tip {
        transform-origin: 0 0;
        animation: lift var(--cycle) ease-in-out var(--phase) infinite;
      }
      .wing {
        animation-name: stroke;
      }
      .tip {
        animation-name: bend;
        animation-delay: calc(var(--phase) + 65ms);
      }
    }
    .dust {
      animation: breeze 7s ease-in-out infinite;
    }
    .lamp {
      animation: glow 2.6s ease-in-out infinite alternate;
    }
    .lamp:nth-child(4) {
      animation-delay: -1.2s;
    }
  }
}
@keyframes drift {
  0% {
    translate: 1020% 12%;
  }
  32% {
    translate: 535% 24%;
  }
  43% {
    translate: 368% -23%;
  }
  54% {
    translate: 200% -24%;
  }
  78% {
    translate: -165% 30%;
  }
  100% {
    translate: -500% 4%;
  }
}
@keyframes stroke {
  0%,
  72%,
  100% {
    transform: rotate(-9deg);
  }
  4%,
  18%,
  32%,
  46%,
  60% {
    transform: rotate(-39deg);
  }
  11%,
  25%,
  39%,
  53%,
  67% {
    transform: rotate(26deg);
  }
}
@keyframes bend {
  0%,
  72%,
  100% {
    transform: rotate(4deg);
  }
  4%,
  18%,
  32%,
  46%,
  60% {
    transform: rotate(13deg);
  }
  11%,
  25%,
  39%,
  53%,
  67% {
    transform: rotate(-16deg);
  }
}
@keyframes lift {
  0%,
  72%,
  100% {
    transform: translateY(0);
  }
  4%,
  18%,
  32%,
  46%,
  60% {
    transform: translateY(1.2px);
  }
  11%,
  25%,
  39%,
  53%,
  67% {
    transform: translateY(-1.2px);
  }
  84% {
    transform: translateY(-2px);
  }
}
@keyframes breeze {
  0% {
    translate: 0 0;
  }
  45% {
    opacity: 0.75;
  }
  100% {
    translate: 9cqw -3cqw;
  }
}
@keyframes glow {
  from {
    opacity: 0.3;
  }
  to {
    opacity: 1;
  }
}
</style>
