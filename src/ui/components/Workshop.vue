<script setup lang="ts">
import { totalRounds } from '../../sim/regions'
import { computed, ref, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { tech, preview } from '../../sim/upgrades'
import { money } from '../../sim/model'
import { threshold } from '../../sim/auction'
import SoundControls from './SoundControls.vue'

const props = defineProps<{
  cash: number
  levels: number[]
  modern: boolean
  round: number
  notice: string
  warning: string
}>()
const emit = defineEmits<{ back: []; save: []; buy: [index: number, level: number] }>()
const centers = [9.8, 25, 40.4, 57.1, 10.5, 27.4, 43, 58.6]
function cancel(event: KeyboardEvent) {
  if (event.key === 'Escape' && confirming.value) {
    event.stopPropagation()
    confirming.value = false
  }
}
const selected = ref(0)
const confirming = ref(false)
const receipt = ref('')
const shelf = ref<HTMLElement>()
const stock = computed(() => tech.map((_, i) => preview(i, props.levels, props.cash)))
const item = computed(() => stock.value[selected.value])
const descriptions = computed(() => ({
  radius: '扩大探测半径，一次就能探明更宽的地层。',
  drillSpeed: '钻得越快，越早出油。升到一级还能解锁岩石钻头。',
  flow: '加粗管道，提高每秒出油量。记得让车队跟上！',
  capacity: props.modern
    ? '马车每趟多拉油，井口也能暂存两车原油。'
    : '马车每趟能运更多原油，减少往返次数。',
  transferMs: '缩短每次装油和卸油的时间，让马车更快上路。',
  tankSize: '每座储罐可以多存些油，等价格涨上去再卖。',
  bonus: '按时完成铁路合同，每桶原油能多拿一笔奖励。',
  bit: '钻头可以穿过岩石。岩层内每米 $12，钻速为平时的四分之一。',
}))
function choose(index: number) {
  selected.value = index
  confirming.value = false
  receipt.value = ''
}
function upgrade() {
  if (item.value.reason) return
  if (!confirming.value) {
    receipt.value = ''
    confirming.value = true
    return
  }
  confirming.value = false
  emit('buy', selected.value, item.value.level + 1)
}
watch(
  () => props.cash,
  (cash, old) => {
    const level = item.value.level
    if (cash < old) {
      receipt.value = item.value.name + ' 已升至 ' + level + ' 级'
    }
  },
)
const choices = ref<HTMLElement>()
watch(confirming, () =>
  nextTick(() => choices.value?.querySelector<HTMLButtonElement>('button:enabled')?.focus({ preventScroll: true })),
)
onMounted(() => {
  shelf.value?.querySelector('button')?.focus({ preventScroll: true })
  document.addEventListener('keydown', cancel)
})
onBeforeUnmount(() => document.removeEventListener('keydown', cancel))
</script>
<template>
  <section class="workshop" aria-label="科技工坊">
    <div class="lintel">
      <h1>科技工坊</h1>
      <span>第 {{ round }} / {{ totalRounds }} 轮</span>
      <b>{{ money(cash) }}</b>
      <span>可投资 {{ money(Math.max(0, cash - threshold)) }}</span>
      <SoundControls />
      <button @click="$emit('save')">{{ notice }}</button>
      <button @click="$emit('back')">回到小镇</button>
    </div>
    <div class="light" aria-hidden="true"></div>
    <div ref="shelf" class="shelf">
      <button
        v-for="(piece, i) in stock"
        :key="piece.name"
        class="model"
        :aria-pressed="selected === i"
        :aria-label="piece.name"
        :style="{ '--center': centers[i] + '%' }"
        :class="{ bottom: i >= 4, unavailable: piece.reason && piece.cost, finished: !piece.cost }"
        @click="choose(i)"
      >
        <span v-if="selected === i && receipt" :key="piece.level" class="spark" aria-hidden="true"
          >✦</span
        >
        <span class="sign"
          >{{ piece.name }}
          <span class="stars" aria-hidden="true"
            ><i v-for="n in tech[i][3].length" :key="n" :class="{ filled: n <= piece.level }"
              >★</i
            ></span
          >
          <small>{{
            !piece.cost ? '已满级' : i === 7 && !levels[1] ? '未解锁' : money(piece.cost)
          }}</small>
        </span>
      </button>
    </div>
    <div class="shop-message" aria-live="polite">
      <span v-if="warning" role="alert">{{ warning }}</span>
      <span v-else-if="receipt" class="success" :key="receipt">✦　{{ receipt }}　✦</span>
      <span v-else>点击架上的设备查看升级　·　改装效果保留到战役结束</span>
    </div>
    <article class="order" aria-live="polite">
      <div class="heading">
        <h2>{{ item.name }}</h2>
        <b>{{ item.level }} / {{ tech[selected][3].length }} 级</b>
      </div>
      <p>{{ descriptions[tech[selected][1]] }}</p>
      <div class="change">
        <span>{{ item.current }}</span
        ><template v-if="item.next"
          ><i>➜</i><b>{{ item.next }}</b></template
        ><b v-else>已满级</b>
      </div>
      <div class="terms" v-if="selected === 7 && !levels[1]">先将钻探速度升至 1 级</div>
      <div class="terms" v-else-if="item.reason && item.cost">
        还差 {{ money(threshold - item.after) }} · 需保留 {{ money(threshold) }}
      </div>
      <div class="terms" v-else-if="item.cost">
        升级 {{ money(item.cost) }}　·　余款 {{ money(item.after) }}
      </div>
      <div class="terms" v-else>已完成全部改装</div>
      <div ref="choices" class="choices">
        <button v-if="selected === 7 && !levels[1]" class="gold" @click="choose(1)">
          查看钻探速度
        </button>
        <template v-else-if="confirming">
          <button @click="confirming = false">取消</button>
          <button class="gold" @click="upgrade">确认购买</button>
        </template>
        <button v-else class="gold" :disabled="!!item.reason" @click="upgrade">
          {{ item.reason ? (item.cost ? '可投资资金不足' : '已满级') : '升级' }}
        </button>
      </div>
    </article>
  </section>
</template>
<style scoped lang="scss">
.workshop {
  position: relative;
  width: min(100vw, 177.77778dvh);
  aspect-ratio: 16/9;
  container-type: inline-size;
  background: #28201b url('../workshop.webp') center / 100% 100% no-repeat;
  user-select: none;
  color: #ffe7b7;
  .lintel {
    display: flex;
    align-items: center;
    gap: 1.5cqw;
    padding: 0 1.5cqw;
    height: 8.1%;
    background: linear-gradient(#291811f5, #492819ec);
    border-bottom: 0.18cqw solid #bb8341;
    position: relative;
    z-index: 2;
    font-size: 1.25cqw;
    h1 {
      font:
        900 2cqw 'STZhongsong',
        'Songti SC',
        'SimSun',
        serif;
      letter-spacing: 0.15em;
      margin: 0;
    }
    b {
      font:
        bold 1.7cqw Georgia,
        serif;
      color: #ffd46e;
    }
    .sound {
      margin-left: auto;
      font-size: 1.1cqw;
    }
    button {
      font-size: 1.12cqw;
      padding: 0.45cqw 0.85cqw;
      border-radius: 0.4cqw;
    }
  }
  .light {
    position: absolute;
    left: 96.6%;
    top: 15%;
    translate: -50% -50%;
    width: 13cqw;
    height: 13cqw;
    border-radius: 50%;
    background: radial-gradient(#ffef9e88, #ffb83433 39%, transparent 68%);
    pointer-events: none;
  }
  button.model {
    position: absolute;
    top: 10%;
    left: var(--center);
    translate: -50%;
    height: 37%;
    width: 15%;
    border: 0;
    box-shadow: none;
    background: transparent;
    padding: 0;
    &:active {
      transform: none;
    }
    &:focus-visible {
      outline: 0.15cqw dashed #ffedb7;
      outline-offset: 0.1cqw;
    }
    &.bottom {
      top: 51%;
      height: 35.5%;
    }
    .sign {
      position: absolute;
      left: 50%;
      top: 96%;
      translate: -50% -50%;
      width: 13.8cqw;
      display: grid;
      grid-template-columns: 1fr auto;
      align-items: center;
      gap: 0.1cqw 0.35cqw;
      padding: 0.36cqw 0.66cqw;
      font-size: 1.26cqw;
      font-weight: 800;
      color: #fff2c8;
      border: 0.15cqw solid #db9b4c;
      outline: 0.14cqw solid #341b0d;
      box-shadow:
        inset 0 0 0 0.14cqw #482314,
        0 0.26cqw 0.46cqw #150e08bf;
      border-radius: 0.38cqw;
      background: linear-gradient(#703d1e, #421e10);
      transition:
        translate 0.15s,
        box-shadow 0.15s;
    }
    .stars {
      font:
        1.24cqw Georgia,
        serif;
      grid-row: 1;
      grid-column: 2;
    }
    i {
      font-style: normal;
      color: #291711;
      -webkit-text-stroke: 0.06cqw #ddb57b;
    }
    .filled {
      color: #ffda59;
      -webkit-text-stroke: 0.04cqw #65321c;
    }
    small {
      color: #ffcf74;
      font:
        bold 1.13cqw Georgia,
        'Microsoft YaHei',
        sans-serif;
      grid-column: 1 / -1;
    }
    &.unavailable small {
      color: #ffb9a3;
    }
    &.finished small {
      color: #aff3cf;
    }
    &:hover .sign,
    &:focus-visible .sign {
      translate: -50% -60%;
      box-shadow: 0 0 1cqw #ffbd54;
    }
    &[aria-pressed='true'] {
      background: radial-gradient(ellipse at 50% 83%, #ffe18038, transparent 70%);
      .sign {
        background: linear-gradient(#2b796b, #103d3c);
        border-color: #ffe391;
        box-shadow:
          inset 0 0 0 0.15cqw #0c3935,
          0 0 1.2cqw #ffc256a1;
      }
      .sign::before {
        content: '';
        position: absolute;
        top: -1.1cqw;
        left: 50%;
        translate: -50%;
        border-inline: 0.65cqw solid transparent;
        border-bottom: 1cqw solid #ffe39c;
      }
    }
  }
  .shop-message {
    position: absolute;
    bottom: 2.9%;
    left: 0;
    width: 65.5%;
    text-align: center;
    font-size: 1.19cqw;
    text-shadow: 0 0.14cqw 0.22cqw black;
    .success {
      color: #ffdb7c;
      font-size: 1.5cqw;
      font-weight: bold;
      display: inline-block;
    }
  }
  .order {
    position: absolute;
    right: 1.6%;
    bottom: 3%;
    width: 31%;
    padding: 1.24cqw 1.65cqw;
    border: 0.35cqw double #995d2f;
    border-radius: 0.58cqw;
    background: radial-gradient(ellipse at center, #ffefc3 12%, #f5d69a 80%, #d89f51);
    box-shadow:
      0 0.4cqw 1cqw #140a05b8,
      inset 0 0 1.5cqw #bd783b75;
    color: #472618;
    .heading,
    .change,
    .choices {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.72cqw;
    }
    .heading {
      border-bottom: 0.13cqw solid #9056218c;
      padding-bottom: 0.58cqw;
      font-size: 1.23cqw;
    }
    h2 {
      font:
        900 2cqw 'STZhongsong',
        'Songti SC',
        'SimSun',
        serif;
      margin: 0;
    }
    p {
      font-size: 1.18cqw;
      line-height: 1.52;
      min-height: 3.65cqw;
      margin: 0.65cqw 0;
    }
    .change {
      font-size: 1.43cqw;
      font-weight: bold;
      background: #ac6c2924;
      border-block: 1px dashed #95532488;
      padding: 0.72cqw 0.54cqw;
    }
    .change b {
      color: #116052;
    }
    .change i {
      color: #a86121;
      font-style: normal;
    }
    .terms {
      text-align: center;
      font-size: 1.13cqw;
      margin: 0.86cqw 0;
      font-weight: bold;
    }
    button {
      flex: 1;
      font-size: 1.38cqw;
      padding: 0.51cqw 0.5cqw;
      border-radius: 0.4cqw;
      border: 0.16cqw solid #753d17;
      box-shadow: 0 0.22cqw #673015;
    }
    button:disabled {
      opacity: 1;
      background: #95704c;
      color: #fff3d6;
      box-shadow: none;
    }
  }
}
@media (prefers-reduced-motion: no-preference) {
  .light {
    animation: flame 2.5s ease-in-out infinite alternate;
  }
  .success {
    animation: stamp 0.36s ease-out;
  }
}
.spark {
  display: none;
}
@media (prefers-reduced-motion: no-preference) {
  .spark {
    display: block;
    position: absolute;
    top: 46%;
    left: 50%;
    color: #fff8be;
    text-shadow: 0 0 0.7cqw #ffbf43;
    font-size: 3cqw;
    animation: shine 0.9s ease-out forwards;
  }
}
@keyframes shine {
  0% {
    opacity: 0;
    transform: translate(-50%, 1cqw) scale(0.5);
  }
  30% {
    opacity: 1;
  }
  100% {
    opacity: 0;
    transform: translate(-50%, -6cqw) scale(1.4);
  }
}
@keyframes flame {
  from {
    opacity: 0.45;
  }
  to {
    opacity: 1;
  }
}
@keyframes stamp {
  from {
    scale: 1.25;
    opacity: 0.2;
  }
  to {
    scale: 1;
    opacity: 1;
  }
}
</style>
