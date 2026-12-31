<script setup lang="ts">
import {
  nextTick,
  watch,
  computed,
  shallowRef,
  triggerRef,
  ref,
  watchEffect,
} from 'vue'
import { provideSound } from '../runtime/sound'
import TitleScreen from './components/TitleScreen.vue'
import TownStreet from './components/TownStreet.vue'
import SoundControls from './components/SoundControls.vue'
import { regionAt, regionIndex, roundsPerRegion, totalRounds, regions } from '../sim/regions'
import { Campaign } from '../sim/campaign'
import AuctionHall from './components/AuctionHall.vue'
import { names, threshold, LotAuction } from '../sim/auction'
import Workshop from './components/Workshop.vue'
import { barrels, money } from '../sim/model'
import { parseSeed } from '../sim/geology'
import { browserSaves } from '../runtime/Saves'
import { CampaignSaves } from '../runtime/CampaignSaves'
import type { CampaignBridge } from '../runtime/GameSession'
import { formatTime, STEP } from '../runtime/GameClock'

import SceneLoading from './components/SceneLoading.vue'
import { anticipate, art, imageFor, prepare } from '../runtime/art'

const GameCanvas = shallowRef<typeof import('./components/GameCanvas.vue')['default']>()
const saves = new CampaignSaves()
const mode = ref<'首页' | '独立局' | '入口' | '战役'>('首页')
const resumeSingle = ref(false)
const single = shallowRef(browserSaves().candidate)
const c = shallowRef(saves.candidate?.campaign)
const region = computed(() => regionAt(c.value?.round ?? 1))
const destination = computed(() => {
  const round = c.value?.round
  return round && round < totalRounds && round % roundsPerRegion === 0
    ? regionAt(round + 1)
    : undefined
})
const bridge = shallowRef<CampaignBridge>()
const effects = provideSound(computed(() => mode.value === '独立局' || (mode.value === '战役' && !!bridge.value)))
const clock = shallowRef(saves.candidate?.clock)
const seed = ref(''),
  warning = ref(saves.warning),
  stamp = ref(saves.candidate?.time)
const notice = computed(() =>
  warning.value
    ? '未保存 · 重试'
    : stamp.value
      ? '已存 ' + new Date(stamp.value).toLocaleTimeString('zh-CN', { hour12: false })
      : '保存',
)
const page = ref(''),
  confirm = ref(''),
  error = ref('')
const a = computed(() => c.value?.auction)
const inTown = computed(() => mode.value === '战役' && c.value?.phase === '小镇')
const street = ref<InstanceType<typeof TownStreet>>()
const exitDoor = ref<HTMLButtonElement>()
function backToStreet() {
  const place = page.value
  page.value = confirm.value = ''
  nextTick(() => street.value?.focusPlace(place))
}
watchEffect((cleanup) => {
  if (!inTown.value || !page.value) return
  nextTick(() => exitDoor.value?.focus({ preventScroll: true }))
  function escape(e: KeyboardEvent) {
    if (e.key === 'Escape') backToStreet()
  }
  window.addEventListener('keydown', escape)
  cleanup(() => window.removeEventListener('keydown', escape))
})
const cash = computed(() => c.value?.balances[0] ?? 0)
const bills = computed(() =>
  c.value?.pending.length ? [...c.value.history, c.value.pending] : (c.value?.history ?? []),
)
function menu() {
  resumeSingle.value = false
  mode.value = '入口'
  single.value = browserSaves().candidate
  page.value = confirm.value = error.value = ''
}
function openSingle() {
  resumeSingle.value = !!single.value
  mode.value = '独立局'
}
function home() {
  menu()
  mode.value = '首页'
}
function play() {
  if (!c.value || saves.locked || saves.fromBackup) return town()
  enter(false)
  if (error.value) mode.value = '入口'
}
function town() {
  menu()
  if (c.value?.phase === '小镇') enter(false)
  else if (!c.value && !saves.locked) {
    seed.value = ''
    enter(true)
  }
}
function save() {
  if (!c.value) return
  saves.write(c.value, clock.value)
  warning.value = saves.warning
  stamp.value = saves.stamp
}
function connect() {
  const campaign = c.value!,
    field = campaign.field
  if (!field) return
  const revision = campaign.revision
  bridge.value = {
    field,
    tint: region.value.tint,
    clock: clock.value,
    persist(t) {
      if (c.value !== campaign || campaign.revision !== revision || campaign.field !== field) return
      clock.value = t
      if (field.result) act({ kind: '结算' })
      else save()
    },
  }
}
function enter(fresh: boolean) {
  try {
    if (fresh) {
      if ((c.value || saves.locked) && confirm.value !== '替换') {
        confirm.value = '替换'
        return
      }
      c.value = new Campaign(
        seed.value.trim() ? parseSeed(seed.value.trim()) : Math.floor(Math.random() * 4294967296),
        undefined,
        2,
        true,
      )
      clock.value = undefined
    }
    saves.begin(c.value!, fresh)
    mode.value = '战役'
    confirm.value = page.value = error.value = ''
    if (fresh || saves.fromBackup) save()
    connect()
  } catch (e) {
    error.value = (e as Error).message
  }
}
function act(cmd: Parameters<Campaign['act']>[0]) {
  const campaign = c.value!
  try {
    campaign.act(cmd, campaign.revision)
    if (cmd.kind === '购买') effects.play('ratchet')
    if (cmd.kind === '选地') {
      effects.play(campaign.phase === '成交' ? 'gavel' : cmd.id ? 'bid' : 'stamp')
    }
    if (cmd.kind === '确认') effects.play('reward')
    if (cmd.kind !== '购买') page.value = ''
    confirm.value = error.value = ''
    clock.value = undefined
    if (cmd.kind === '开采') connect()
    else bridge.value = undefined
    triggerRef(c)
    save()
  } catch (e) {
    error.value = (e as Error).message
  }
}
const atAuction = computed(
  () =>
    mode.value === '战役' &&
    (page.value === '拍卖行' ||
      ((c.value?.phase === '竞拍' || c.value?.phase === '成交') &&
        c.value.auction instanceof LotAuction)),
)
const scene = computed<keyof typeof art>(() => {
  if (mode.value === '首页') return '首页'
  if (mode.value === '独立局' || (mode.value === '战役' && bridge.value)) return '油田'
  if (atAuction.value) return '拍卖行'
  if (inTown.value && page.value === '科技工坊') return '科技工坊'
  if (inTown.value) return '小镇'
  return '账本'
})
watch(() => page.value === '公告栏' ? '公告栏' : scene.value, () => effects.play('page'))
const loading = ref(false)
const failed = ref(false)
const retry = ref(0)
let engineFailed = false
function retryScene() {
  // Failed dynamic imports can stay rejected for the lifetime of the document.
  if (engineFailed) window.location.reload()
  else retry.value++
}
watch([scene, retry], async ([target], _, cleanup) => {
  let active = true
  cleanup(() => {
    active = false
  })
  failed.value = false
  loading.value = !art[target].every(imageFor) || (target === '油田' && !GameCanvas.value)
  if (loading.value) {
    try {
      const engine =
        target === '油田' && !GameCanvas.value
          ? import('./components/GameCanvas.vue').catch((error) => {
              engineFailed = true
              throw error
            })
          : undefined
      const [, module] = await Promise.all([prepare(target), engine])
      if (!active) return
      if (module) GameCanvas.value = module.default
      loading.value = false
    } catch {
      if (active) failed.value = true
      return
    }
  }
  if (target === '首页' || target === '账本') anticipate('小镇')
  if (target === '小镇') {
    anticipate('科技工坊')
    anticipate('拍卖行')
  }
  if (target === '拍卖行') anticipate('油田')
}, { immediate: true })

const sale = computed(() => {
  const auction = c.value?.auction
  if (!(auction instanceof LotAuction)) return undefined
  return { ...auction, offers: auction.claims.map((_, i) => auction.priceFor(i)) }
})
watchEffect((cleanup) => {
  const campaign = c.value
  const game = campaign?.auction
  if (
    loading.value ||
    mode.value !== '战役' ||
    campaign?.phase !== '竞拍' ||
    !(game instanceof LotAuction) ||
    !game.turn
  )
    return
  const revision = campaign.revision
  const timer = window.setTimeout(() => {
    if (mode.value === '战役' && c.value === campaign && campaign.revision === revision)
      act({ kind: '选地', id: game.turn, index: game.automatic })
  }, 850)
  cleanup(() => window.clearTimeout(timer))
})
</script>
<template>
  <SceneLoading v-if="loading" :scene="scene" :failed="failed" @retry="retryScene" />
  <TitleScreen
    v-else-if="mode === '首页'"
    :campaign="c ? region.name + ' · 第 ' + c.round + ' 轮 · ' + c.phase : ''"
    :single="!!single"
    @play="play"
    @single="openSingle"
    @menu="menu"
  />
  <GameCanvas
    v-else-if="mode === '独立局'"
    :resume="resumeSingle"
    @home="home"
    @menu="menu"
    @town="town"
  />
  <GameCanvas
    v-else-if="mode === '战役' && bridge && c && a"
    :bridge="bridge"
    :setup="bridge.field.setup"
    :notice-text="notice"
    :label="region.name + ' ' + a.leases[0]!.name + ' 租' + money(a.leases[0]!.rent)"
    @menu="menu"
    @home="home"
  />
  <section
    v-else
    class="town"
    :class="{ 'in-town': inTown || atAuction, visiting: inTown && page === '公告栏' }"
  >
    <div v-if="!inTown && !atAuction" class="ridge"></div>
    <TownStreet
      ref="street"
      v-if="inTown && c && !page"
      :round="c.round"
      :cash="cash"
      :rank="c.ranking.find((r) => r.id === 0)!.rank"
      :notice="notice"
      :warning="error || warning"
      @visit="page = $event"
      @home="home"
      @save="save"
      @menu="menu"
    />
    <Workshop
      v-else-if="inTown && c && page === '科技工坊'"
      :cash="cash"
      :levels="c.levels"
      :round="c.round"
      :modern="!!c.economy"
      :notice="notice"
      :warning="error || warning"
      @save="save"
      @back="backToStreet"
      @buy="(index, level) => act({ kind: '购买', index, level })"
    />
    <AuctionHall
      v-else-if="atAuction && c"
      :seed="c.seed"
      :round="c.round"
      :attempt="c.attempt"
      :cash="cash"
      :sale="sale"
      :notice="notice"
      :warning="error || warning"
      @save="save"
      @back="backToStreet"
      @home="home"
      @menu="menu"
      @join="act({ kind: '自由选地' })"
      @choose="(index) => act({ kind: '选地', id: 0, index })"
      @drill="act({ kind: '开采', strata: true })"
    />
    <div v-else class="book">
      <div class="line">
        <strong>◆　旷野油商　/　{{ region.name }}</strong>
        <SoundControls />
        <button @click="home">返回首页</button>
        <template v-if="mode === '战役'">
          <button @click="save">{{ notice }}</button>
          <button @click="menu">模式选择</button>
        </template>
      </div>
      <p v-if="error || warning" role="alert">{{ error || warning }}</p>
      <ol
        v-if="mode === '入口' || page === '公告栏' || c?.phase === '结算' || c?.phase === '终局'"
        class="itinerary"
        aria-label="经营路线"
      >
        <li
          v-for="(r, i) in regions"
          :key="r.name"
          :aria-current="region === r ? 'step' : undefined"
          :class="{ passed: i < regionIndex(c?.round ?? 1) }"
        >
          <b>{{ i < regionIndex(c?.round ?? 1) ? '✓ ' : '' }}{{ r.name }}</b>
          <small>第 {{ i * roundsPerRegion + 1 }}–{{ (i + 1) * roundsPerRegion }} 轮</small>
        </li>
      </ol>
      <template v-if="mode === '入口'">
        <h1>长期经营 · {{ totalRounds }} 轮</h1>
        <p>每 {{ roundsPerRegion }} 轮解锁下一个地区。资金和科技全部继承，最后按公司余额排名。</p>
        <div class="card" v-if="c">
          第 {{ c.round }} 轮 · {{ c.phase }} ·
          {{ money(c.field?.cash ?? c.pending[0]?.cash ?? a?.balances[0] ?? cash) }}
          <span v-if="c.field">
            · 剩余 {{ formatTime(c.field.left * STEP) }} · 合同
            {{ c.field.order?.status ?? '无' }}
            <template v-if="c.field.order"
              >{{ barrels(c.field.order.delivered) }} /
              {{ barrels(c.field.order.quantity) }} 桶</template
            ></span
          >
          <p>{{ stamp ? new Date(stamp).toLocaleString() : '尚未保存' }}</p>
          <button class="gold" @click="enter(false)">
            {{ saves.fromBackup ? '恢复战役备份' : '继续战役' }}
          </button>
        </div>
        <div class="line">
          <input
            placeholder="战役种子（留空随机）"
            aria-label="战役种子"
            v-model="seed"
            inputmode="numeric"
          />
          <button @click="enter(true)">
            {{ confirm === '替换' ? '确认替换战役' : '新建战役' }}
          </button>
          <button v-if="confirm" @click="confirm = ''">取消</button>
        </div>
        <p v-if="confirm">新战役会替换旧战役及其备份，独立局不受影响。</p>
        <hr />
        <div class="line">
          <span v-if="single"
            >独立局 · {{ formatTime(single.field.left * STEP) }} · {{ money(single.field.cash) }} ·
            {{ new Date(single.record.time).toLocaleString() }}
            <template v-if="single.field.order">
              · 合同 {{ single.field.order.status }} {{ barrels(single.field.order.delivered) }} /
              {{ barrels(single.field.order.quantity) }} 桶</template
            ></span
          >
          <button @click="mode = '独立局'">{{ single ? '继续独立局' : '独立局与教学' }}</button>
        </div>
      </template>
      <template v-else-if="c">
        <h1>
          第 {{ c.round }} / {{ totalRounds }} 轮　{{
            c.phase === '终局' ? '最终排名 · ' + c.outcome : page || c.phase
          }}
        </h1>
        <template v-if="c.phase === '小镇'">
          <p>
            现金 {{ money(cash) }}　可投资 {{ money(Math.max(0, cash - threshold)) }}　当前第
            {{ c.ranking.find((r) => !r.id)?.rank }} 名　上轮利润
            {{ money(c.history.at(-1)?.[0].profit ?? 0) }}
          </p>
          <button v-if="page" ref="exitDoor" @click="backToStreet">回到小镇</button>
        </template>
        <template v-if="a && (c.phase === '竞拍' || c.phase === '成交')">
          <template v-if="!a.done">
            <p>这场旧版拍卖尚未结束。重新选地将清除本轮报价，保留升级和参拍前资金。</p>
            <button class="gold" @click="act({ kind: '自由选地' })">重新选地</button>
          </template>
          <template v-if="a.done">
            <template v-for="(l, i) in a.leases" :key="i">
              <p>{{ names[i] }}　{{ l ? l.name + ' · 地租 ' + money(l.rent) : '停业' }}</p>
            </template>
            <button class="gold" @click="act({ kind: '开采', strata: true })">开始开采 · 07:00</button>
          </template>
          <div class="trace" v-if="a.trace.length > 1">
            <div v-for="(line, i) in [...a.trace].reverse()" :key="i">
              {{ line }}
            </div>
          </div>
        </template>
        <template v-if="page === '公告栏' || c.phase === '终局' || c.phase === '结算'">
          <p v-if="page === '公告栏'">
            守成石油偏好空地，烈日能源更愿意加价抢地，岩脉勘探更看重开采难度。每家只租一块地。
          </p>
          <h2>{{ c.pending.length ? '待确认排名' : '已确认排名' }}</h2>
          <div v-for="r in c.ranking" :key="r.id" class="row">
            <b>{{ r.rank }}　{{ r.name }}</b
            ><span>净收益 {{ money(r.net) }}</span
            ><span>余额 {{ money(r.cash) }} {{ r.id && r.cash < threshold ? '· 停业' : '' }}</span>
          </div>
          <p>
            科技累计 {{ money(c.purchases.reduce((s, p) => s + p.cost, 0)) }} · 对手采用模拟经营
          </p>
          <div v-if="c.phase === '结算'" class="line">
            <template v-if="c.short">
              <span>不足 $2,100，无法续营</span>
              <button @click="act({ kind: '重新选地' })">回到本轮拍卖前</button>
              <button @click="confirm === '结束' ? act({ kind: '放弃' }) : (confirm = '结束')">
                {{ confirm === '结束' ? '确认提前结束' : '提前结束' }}
              </button>
              <button v-if="confirm" @click="confirm = ''">取消</button>
            </template>
            <template v-else-if="destination">
              <p>下一站 · {{ destination.name }}　{{ destination.hint }}<br/>带入资金 {{ money(c.pending[0].cash) }}，保留全部科技升级。</p>
              <button class="gold" @click="act({ kind: '确认' })">解锁并前往{{ destination.name }}</button>
            </template>
            <button v-else class="gold" @click="act({ kind: '确认' })">确认本轮并回镇</button>
          </div>
          <button v-if="c.phase === '终局'" @click="menu">返回入口 · 新战役</button>
          <p v-for="(p, i) in c.purchases" :key="i">
            第 {{ p.round }} 轮 · {{ p.name }} Lv.{{ p.level }} −{{ money(p.cost) }}
          </p>
          <details v-for="(row, i) in bills" :key="i" :open="i === bills.length - 1">
            <summary>
              {{ regionAt(i + 1).name }} · 第 {{ i + 1 }} 轮 · 利润 {{ money(row[0].profit) }} · 地租 {{ money(row[0].rent) }}
            </summary>
            <div v-for="(b, j) in row" :key="j" class="card">
              <b
                >{{ names[j] }} · {{ b.name }}　利润 {{ money(b.profit) }}　结转
                {{ money(b.cash) }}</b
              >
              <p>
                现货 {{ money(b.spot) }}　铁路 {{ money(b.rail) }}　奖励
                {{ money(b.reward) }}　违约金 {{ money(b.fine) }}　成本 {{ money(b.cost) }}　地租
                {{ money(b.rent) }}
              </p>
              <small v-if="b.ai"
                >模拟经营 · 产能 {{ b.ai.production }} · 运力 {{ b.ai.transport }} · 销量
                {{ b.ai.sold }} 桶 · 均价 {{ money(b.ai.price) }}</small
              >
              <small v-if="b.details"
                >已售 {{ barrels(b.details.sold) }} 桶 · 未售 {{ barrels(b.details.unsold) }} 桶 ·
                <span v-for="(v, k) in b.details.costs" :key="k"
                  >{{ k === '扫描' ? '探测' : k }} {{ money(v) }}　</span
                ></small
              >
            </div>
          </details>
        </template>
      </template>
    </div>
  </section>
</template>
