<script setup lang="ts">
import { regionAt } from '../../sim/regions'
import { computed, ref, nextTick, watch } from 'vue'
import { ceiling, names, threshold, increment, parcels, type LotAuction } from '../../sim/auction'
import { money } from '../../sim/model'
import SoundControls from './SoundControls.vue'

type Sale = Pick<
  LotAuction,
  'reports' | 'turn' | 'claims' | 'balances' | 'trace' | 'leases' | 'done'
> & { offers: number[] }
const props = defineProps<{
  seed: number
  round: number
  attempt: number
  cash: number
  sale?: Sale
  notice: string
  warning: string
}>()
defineEmits<{
  join: []
  choose: [index: number]
  drill: []
  save: []
  back: []
  menu: []
  home: []
}>()

// Adjacent parcels share survey points. Use the same geometry for paint and hit testing.
const west = [
  [286, 541],
  [428, 560],
  [512, 535],
  [688, 569],
  [782, 544],
  [842, 553],
]
const east = [
  [842, 553],
  [991, 527],
  [1091, 550],
  [1225, 518],
  [1384, 561],
]
const north = [
  [803, 323],
  [850, 410],
  [813, 469],
  [842, 553],
]
const south = [
  [842, 553],
  [897, 612],
  [867, 713],
  [946, 804],
]
const polygons = [
  [[349, 323], ...north, ...west.slice(0, -1).reverse()],
  [...north, ...east.slice(1), [1334, 323]],
  [...west, ...south.slice(1), [232, 804]],
  [...east, [1434, 804], ...south.slice(1).reverse()],
]
const labels = [
  [577, 442],
  [1096, 442],
  [556, 676],
  [1122, 676],
]
const percent = (a: number, b: number) => (100 * a) / b + '%'
const regions = polygons.map((points, i) => {
  const xs = points.map((p) => p[0]),
    ys = points.map((p) => p[1])
  const x = Math.min(...xs),
    y = Math.min(...ys)
  const w = Math.max(...xs) - x,
    h = Math.max(...ys) - y
  return {
    points: points.map((p) => p.join(',')).join(' '),
    style: {
      left: percent(x, 1672),
      top: percent(y, 941),
      width: percent(w, 1672),
      height: percent(h, 941),
      clipPath:
        'polygon(' +
        points.map(([u, v]) => percent(u - x, w) + ' ' + percent(v - y, h)).join(',') +
        ')',
    },
    label: { left: percent(labels[i][0] - x, w), top: percent(labels[i][1] - y, h) },
  }
})
const preview = computed(() => parcels(props.seed, props.round).reports)
const limit = computed(() => ceiling(props.cash))
const mine = computed(() => props.sale && !props.sale.done && props.sale.turn === 0)
const lots = computed(() =>
  (props.sale?.reports ?? preview.value).map((lot, i) => {
    const bid = props.sale?.claims[i]
    const owner = bid?.owner ?? -1
    const offer = props.sale?.offers[i] ?? lot.start
    const price = bid?.price || lot.start
    const action = props.sale?.done
      ? owner < 0
        ? '未出租'
        : '成交'
      : !props.sale
        ? '起拍'
        : !mine.value
          ? owner < 0
            ? '起拍'
            : '当前'
          : offer > limit.value
            ? '超出预算'
            : owner < 0
              ? '选地'
              : '抢地'
    return { ...lot, owner, price, offer, action, enabled: !!mine.value && offer <= limit.value }
  }),
)
// Compare the rendered bids: the campaign mutates its claims in place.
const raised = ref<{ id: number; price: number; lot: string }>()
watch(lots, (current, previous) => {
  const bid = current.find((lot, i) => lot.owner >= 0 && lot.owner !== previous[i].owner)
  if (bid) raised.value = { id: bid.owner, price: bid.price, lot: bid.name }
})
function holding(id: number) {
  const lease = props.sale?.leases[id]
  if (lease) return lease.name + ' · ' + money(lease.rent)
  const lot = lots.value.find((l) => l.owner === id)
  if (lot) return lot.name + ' · ' + money(lot.price)
  if (props.sale && props.sale.balances[id] < threshold) return '停业'
  return props.sale?.turn === id ? '正在选地' : '等待出价'
}
const log = ref<HTMLDialogElement>()
const focusTarget = ref<HTMLButtonElement>()
watch(
  () => [props.sale?.done, !!props.sale],
  () => nextTick(() => focusTarget.value?.focus({ preventScroll: true })),
  { immediate: true },
)
</script>
<template>
  <section class="hall" aria-label="油田拍卖行">
    <div class="funds">
      <h1>{{ regionAt(round).name }}拍卖行 · 第 {{ round }} 轮</h1>
      <span
        >现金 {{ money(sale?.balances[0] ?? cash) }}　{{
          sale?.done ? '已扣地租' : '最高可报 ' + money(limit)
        }}</span
      >
    </div>
    <div class="tools">
      <SoundControls />
      <button @click="$emit('save')">{{ notice }}</button>
      <button @click="$emit('menu')">模式选择</button>
      <button @click="$emit('home')">返回首页</button>
    </div>
    <div v-if="warning" role="alert">{{ warning }}</div>
    <div class="call" aria-live="polite" :class="{ mine }">
      {{
        !sale
          ? '本轮四块油田，欢迎各位出价！'
          : sale.done
            ? '一锤定音 · 拍卖结束'
            : mine
              ? '轮到你了，请点击地图选地'
              : names[sale.turn] + ' 正在选地…'
      }}
    </div>
    <div
      v-for="(name, id) in names"
      :key="name"
      class="bidder"
      :data-owner="id"
      :class="{ active: sale && !sale.done && sale.turn === id }"
    >
      <i
        v-if="raised?.id === id"
        :key="raised.lot + raised.price"
        class="paddle"
        aria-hidden="true"
        @animationend.self="raised = undefined"
        >{{ money(raised.price) }}</i
      >
      <b>{{ id === 0 ? '你 · ' : '' }}{{ name }}</b>
      <span :key="holding(id)">{{ holding(id) }}</span>
    </div>
    <div class="lots">
      <button
        v-for="(lot, i) in lots"
        :key="i"
        class="lot"
        :style="regions[i].style"
        :data-owner="lot.owner"
        :disabled="!lot.enabled"
        @click="$emit('choose', i)"
      >
        <span v-if="sale?.done && lot.owner >= 0" class="seal" aria-hidden="true">成交</span>
        <span class="survey" :style="regions[i].label">
          <span class="title"
            >油田 {{ lot.name }} <small>{{ '★'.repeat(lot.stars) }}</small></span
          >
          <span class="geology"
            >{{ ['低', '中', '高'][lot.difficulty] }}难度 · 约 {{ lot.low }}～{{
              lot.high
            }}
            桶</span
          >
          <span v-if="lot.owner >= 0" class="flag" :key="lot.price"
            >{{ lot.owner === 0 ? '你' : names[lot.owner] }}　{{ money(lot.price) }}</span
          >
          <span v-if="lot.enabled || lot.owner < 0 || mine" class="offer"
            >{{ lot.action }}
            {{
              lot.enabled ? money(lot.offer) : lot.owner < 0 && !sale?.done ? money(lot.price) : ''
            }}</span
          >
        </span>
      </button>
      <svg class="borders" viewBox="0 0 1672 941" aria-hidden="true">
        <polygon v-for="r in regions" :key="r.points" :points="r.points" />
      </svg>
    </div>
    <div class="railbar">
      <template v-if="!sale">
        <button @click="$emit('back')">回到小镇</button>
        <span
          >难度越高，起拍价越低 · 抢地加 {{ money(increment) }} · 参拍后本轮不能升级<br />保留
          $2,000 开采资金，预算不足自动租用 $100 保底地。</span
        >
        <button ref="focusTarget" class="gold" @click="$emit('join')">确认参拍</button>
      </template>
      <template v-else>
        <button @click="log?.showModal()">竞拍记录</button>
        <span v-if="sale.done" class="result"
          >你租下了 {{ sale.leases[0]?.name }}　地租 {{ money(sale.leases[0]?.rent ?? 0) }}</span
        >
        <span v-else :key="sale.trace.length" class="latest">{{
          sale.trace.at(-1) ?? '每家限租一块 · 地块被抢后可以回抢或换地'
        }}</span>
        <button v-if="sale.done" ref="focusTarget" class="gold" @click="$emit('drill')">
          开始开采 · 07:00
        </button>
        <span v-else>抢地 +{{ money(increment) }}</span>
      </template>
    </div>
    <dialog ref="log" aria-label="竞拍记录" @click.self="log?.close()">
      <button @click="log?.close()">关闭</button>
      <h2>第 {{ round }} 轮 · 第 {{ attempt }} 次竞拍</h2>
      <p v-if="!sale?.trace.length">还没有人出价</p>
      <p v-for="(entry, i) in sale?.trace.slice().reverse()" :key="i">{{ entry }}</p>
    </dialog>
  </section>
</template>
<style scoped lang="scss">
.hall {
  position: relative;
  width: min(100vw, 177.77778dvh);
  aspect-ratio: 16/9;
  container-type: inline-size;
  background: #40221a url('../auction.webp') center / 100% 100% no-repeat;
  user-select: none;
  font-size: 1.15cqw;
  button {
    font-size: 1.12cqw;
    padding: 0.45cqw 0.85cqw;
    border-radius: 0.4cqw;
  }
  [data-owner='0'] {
    --team: #066357;
  }
  [data-owner='1'] {
    --team: #233f77;
  }
  [data-owner='2'] {
    --team: #972824;
  }
  [data-owner='3'] {
    --team: #693675;
  }
  .funds,
  .tools,
  .call,
  .bidder,
  .railbar,
  [role='alert'] {
    position: absolute;
    background: linear-gradient(#48271af5, #271510f5);
    border: 0.12cqw solid #e1ae62;
    border-radius: 0.5cqw;
    box-shadow: 0 0.25cqw 0.55cqw #180b07a8;
    text-align: center;
    color: #ffecc4;
  }
  .tools,
  .funds {
    top: 1.4%;
    display: flex;
    gap: 0.45cqw;
    align-items: center;
  }
  .tools {
    right: 16%;
    padding: 0.38cqw;
    z-index: 4;
    font-size: 1.13cqw;
  }
  .funds {
    left: 15%;
    padding: 0.65cqw 1cqw;
    flex-direction: column;
  }
  h1 {
    font:
      900 1.53cqw 'STZhongsong',
      'Songti SC',
      'SimSun',
      serif;
    letter-spacing: 0.06em;
    color: #ffdb88;
    margin: 0;
  }
  [role='alert'] {
    left: 50%;
    top: 14%;
    translate: -50% 0;
    padding: 0.4cqw;
    z-index: 3;
  }
  .call {
    left: 50%;
    top: 27.35%;
    translate: -50% -50%;
    padding: 0.55cqw 2cqw;
    font-weight: 800;
    font-size: 1.42cqw;
    white-space: nowrap;
  }
  .mine {
    background: linear-gradient(#166856, #0e4236);
    color: #ffefa5;
  }
  .bidder {
    width: 12.6%;
    padding: 0.5cqw 0;
    font-size: 1.15cqw;
    border-top: 0.36cqw solid var(--team);
    b {
      display: block;
      margin-bottom: 0.18cqw;
    }
    span {
      display: block;
      font-size: 1.05cqw;
      color: #ffda87;
    }
    &[data-owner='1'],
    &[data-owner='0'] {
      left: 1.45%;
    }
    &[data-owner='2'],
    &[data-owner='3'] {
      right: 1.45%;
    }
    &[data-owner='1'],
    &[data-owner='2'] {
      top: 28%;
    }
    &[data-owner='0'],
    &[data-owner='3'] {
      top: 72%;
    }
    &.active {
      background: var(--team);
      outline: 0.2cqw solid #ffdf86;
      box-shadow: 0 0 1.2cqw #ffc558;
    }
  }
  .borders {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
    fill: none;
    stroke: #65321bd4;
    stroke-width: 3.5;
    stroke-dasharray: 9 6;
  }
  button.lot {
    position: absolute;
    border: 0;
    border-radius: 0;
    box-shadow: none;
    background: color-mix(in srgb, var(--team, #fff5bb) 24%, transparent);
    color: #3c1f0e;
    opacity: 1;
    padding: 0;
    transition: background 0.16s;
    &:active {
      transform: none;
    }
    &:enabled:hover,
    &:focus-visible {
      background: #ffea808c;
      filter: none;
    }
    &:enabled:hover .offer,
    &:focus-visible .offer {
      background: #125947;
      color: #fff1b9;
      scale: 1.08;
    }
    &:focus-visible .offer {
      outline: 2px solid white;
    }
    .survey {
      position: absolute;
      translate: -50% -50%;
      display: flex;
      align-items: center;
      flex-direction: column;
      gap: 0.26cqw;
      white-space: nowrap;
      text-shadow:
        0 1px 2px #ffebaf,
        0 0 0.4cqw #ffeeb4,
        0 0 0.7cqw #ffe7a4;
    }
    .title {
      font-size: 1.42cqw;
      font-weight: 900;
    }
    small {
      color: #8f460f;
      font-size: 1.2cqw;
    }
    .geology {
      font-size: 1.1cqw;
    }
    .flag,
    .offer {
      padding: 0.22cqw 1.05cqw;
      color: #fff2cf;
      background: #482717;
      text-shadow: 0 0.1cqw #32160a;
      border-radius: 0.3cqw;
      font-size: 1.16cqw;
    }
    .flag {
      background: var(--team);
      border-left: 0.24cqw solid #452818;
      clip-path: polygon(0 0, 100% 0, 93% 50%, 100% 100%, 0 100%);
      padding-right: 1.65cqw;
      border-radius: 0;
      transform-origin: 0 50%;
    }
    &:enabled .offer {
      background: #ffe5a1;
      text-shadow: none;
      color: #502714;
      box-shadow:
        0 0 0 0.12cqw #874115,
        0 0.18cqw #703514;
      margin-top: 0.1cqw;
    }
  }
  .railbar {
    bottom: 1.4%;
    left: 50%;
    translate: -50% 0;
    width: 78%;
    min-height: 9%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1cqw;
    padding: 0.45cqw 1cqw;
    font-weight: bold;
    line-height: 1.45;
    .gold {
      font-size: 1.35cqw;
      padding: 0.48cqw 1.25cqw;
    }
    .latest,
    .result {
      font-size: 1.35cqw;
      color: #ffda85;
    }
  }
  dialog {
    background: #351e17;
    color: #ffdfac;
    border: 3px double #deae6c;
    border-radius: 0.7cqw;
    width: 42cqw;
    max-height: 64%;
    padding: 1.6cqw;
  }
  dialog::backdrop {
    background: #180c0699;
  }
  dialog button {
    float: right;
  }
  dialog h2 {
    font-size: 1.55cqw;
    margin: 0 0 1.5cqw;
  }
  .paddle {
    display: none;
  }
  .lot:nth-child(4) .seal {
    right: 25%;
    bottom: 14%;
  }
  .seal {
    position: absolute;
    bottom: 21%;
    right: 14%;
    font:
      900 1.3cqw 'SimSun',
      serif;
    color: #83220d;
    background: #ffda958c;
    border: 0.3cqw double;
    padding: 0.25cqw 0.38cqw;
    transform: rotate(-14deg);
    opacity: 0.88;
    pointer-events: none;
  }
  @media (prefers-reduced-motion: no-preference) {
    .paddle {
      display: grid;
      place-items: center;
      position: absolute;
      pointer-events: none;
      bottom: 160%;
      left: 70%;
      width: 5.1cqw;
      height: 4.1cqw;
      border-radius: 50%;
      color: #fff2c9;
      font:
        bold 1.26cqw Georgia,
        serif;
      background: var(--team);
      border: 0.28cqw solid #ffd47d;
      box-shadow:
        0 0 0 0.15cqw #48271a,
        0 0.3cqw 0.5cqw #2a140b99;
      transform-origin: center 165%;
      animation: raise-bid 0.83s ease-out both;
      &::after {
        content: '';
        position: absolute;
        top: 106%;
        width: 0.65cqw;
        height: 2.7cqw;
        background: linear-gradient(90deg, #4a210d, #e99548, #693416);
        border: 0.1cqw solid #4a210d;
        border-radius: 0.15cqw;
      }
    }
    .bidder[data-owner='2'] .paddle,
    .bidder[data-owner='3'] .paddle {
      left: -11%;
    }
    .seal {
      animation: mark 0.46s 0.12s ease-out backwards;
    }
    .mine {
      animation: turn-glow 1.5s ease-in-out infinite alternate;
    }
    .flag {
      animation: unfurl 0.36s ease-out;
    }
    @keyframes unfurl {
      from {
        transform: scaleX(0.12);
        opacity: 0.4;
      }
      70% {
        transform: scaleX(1.08);
      }
    }
    @keyframes turn-glow {
      to {
        box-shadow: 0 0 1cqw #ffd067;
      }
    }
    @keyframes raise-bid {
      0%,
      100% {
        transform: translateY(4cqw) rotate(-20deg);
        opacity: 0;
      }
      23% {
        transform: translateY(-0.45cqw) rotate(6deg);
        opacity: 1;
      }
      38%,
      78% {
        transform: none;
        opacity: 1;
      }
    }
    @keyframes mark {
      0% {
        transform: rotate(-23deg) scale(2.3);
        opacity: 0;
      }
      60% {
        transform: rotate(-14deg) scale(0.9);
        opacity: 1;
      }
    }
    .latest,
    .bidder span {
      animation: stamp 0.32s ease-out;
    }
    @keyframes stamp {
      from {
        opacity: 0.2;
        scale: 0.75;
        transform: translateY(-0.6cqw);
      }
      to {
        opacity: 1;
        scale: 1;
        transform: translateY(0);
      }
    }
  }
}
</style>
