<script setup lang="ts">
import SceneLoading from './SceneLoading.vue'
import SoundControls from './SoundControls.vue'
import CashBalance from './CashBalance.vue'
import { effectsKey } from '../../runtime/effects'
import { inject, ref, onMounted, onBeforeUnmount, computed } from 'vue'
import { money, barrels, rules, economy } from '../../sim/field'
import { routes } from '../../sim/transport'
import type { Route, Setup } from '../../sim/field'
import type { Tool } from '../../runtime/FieldController'
import { useHud } from '../../stores/hud'
import { GameSession } from '../../runtime/GameSession'
import { browserSaves, type Recovered } from '../../runtime/Saves'
import { parseSeed, generate } from '../../sim/geology'
import { bonus } from '../../sim/rail'
import { formatTime } from '../../runtime/GameClock'

import type { CampaignBridge } from '../../runtime/GameSession'
const props = defineProps<{
  resume?: boolean
  setup?: Setup
  bridge?: CampaignBridge
  label?: string
  noticeText?: string
}>()
const emit = defineEmits<{ menu: []; town: []; home: [] }>()
const effects = inject(effectsKey, undefined)
const config = props.setup?.config ?? rules
function home() {
  session?.checkpoint()
  emit('home')
}
function town() {
  session?.checkpoint()
  emit('town')
}
function menu() {
  session?.checkpoint()
  emit('menu')
}
const review = ref(false)
const host = ref<HTMLElement>()
const hud = useHud()
const run = ref(0)
const fieldReady = ref(false)
const time = computed(() => formatTime(Math.ceil(hud.left / 20) * 1000))
let session: GameSession | undefined
const saves = props.setup ? undefined : browserSaves()
const candidate = saves?.candidate
const start = ref(!!candidate || !!saves?.locked)
const replacing = ref(false)
const seedText = ref('')
const message = ref('')
const notice = ref('')
const saved = () => {
  notice.value =
    saves?.warning ||
    (saves?.stamp
      ? '已保存 ' + new Date(saves.stamp).toLocaleTimeString('zh-CN', { hour12: false })
      : '')
}
const randomSeed = () => Math.floor(Math.random() * 4294967296)
let current: Setup = props.setup ??
  candidate?.field.setup ?? {
    m3: true,
    economy: economy.version,
    polygon: true,
    strata: true,
    random: !!saves?.guided,
    seed: saves?.guided ? randomSeed() : rules.seed,
  }
function launch(setup: Setup, restore?: Recovered) {
  session?.destroy()
  run.value++
  fieldReady.value = false
  current = setup
  start.value = replacing.value = review.value = false
  seedText.value = message.value = ''
  session = new GameSession(
    host.value!,
    (data) => hud.$patch(data),
    setup,
    saves,
    restore,
    saved,
    props.bridge,
    () => {
      fieldReady.value = true
    },
    effects,
  )
  saved()
}
function openMap() {
  message.value = ''
  session?.choose('新局')
}
function openDispatch() {
  session?.close()
  session?.choose('调度')
}
function randomMap() {
  seedText.value = ''
  newMap()
}
function restart() {
  launch(current)
}
function newMap() {
  try {
    let seed = seedText.value.trim() ? parseSeed(seedText.value.trim()) : randomSeed()
    if (!seedText.value.trim() && seed === current.seed) seed = (seed + 1) >>> 0
    const map = generate(seed)
    if (
      !seedText.value.trim() &&
      current.random &&
      JSON.stringify(map) === JSON.stringify(generate(current.seed!))
    )
      throw Error('地图重复，请更换种子')
    saves?.complete()
    launch({ m3: true, random: true, seed, economy: economy.version, polygon: true, strata: true })
  } catch (e) {
    message.value = (e as Error).message
  }
}
async function copySeed() {
  try {
    await navigator.clipboard.writeText(String(hud.seed))
    message.value = '已复制地图种子'
  } catch {
    message.value = '请手动复制种子 ' + hud.seed
  }
}
onMounted(() => {
  if (props.resume && candidate && !saves?.backup) launch(current, candidate)
  else if (!start.value) restart()
})
const tips = computed(() => [
  hud.survey ? '黑色是原油，浅蓝色是抽油后留下的空腔。' : '选择「探测」，点击地图正中央的地表。',
  '选择「建井」，点击油藏正上方地表。',
  '从井口亮点拖到油藏，松开钻探。钻空可从末端续钻。',
  '点击「买车」，马车会自动前往井口。',
  '等待马车完成卸载。可以点击 2× 加速。',
  '首笔油款已到账。',
])
const order = computed(() => hud.order)
const seconds = computed(() =>
  order.value
    ? Math.max(0, Math.ceil(((order.value.deadline || order.value.expires) - hud.step) / 20))
    : 0,
)
const activeTank = computed(() => hud.tanks[hud.tank])
const chart = computed(() =>
  hud.history
    .map((v, i) => [120 - (hud.history.length - 1 - i) * 10, 29 - ((v - 60) / 180) * 28].join(','))
    .join(' '),
)
const closing = computed(() => {
  const orders = hud.fleet.filter((v) => v.eta !== null)
  const total = hud.fleet.reduce((s, v) => s + v.cargo, 0)
  const late = orders.filter((v) => v.eta! > hud.left).length
  return orders.length
    ? '车载 ' + barrels(total) + ' 桶 · ' + (late ? late + ' 辆来不及卸货' : '售油车辆可按时卸货')
    : '车载 ' + barrels(total) + ' 桶 · 即将到期，请尽快清仓'
})
function assign(i: number, key: 'mode' | 'tank' | 'threshold', e: Event) {
  const v = hud.fleet[i],
    el = e.target as HTMLInputElement
  const price = key === 'threshold' ? Math.round(Number(el.value) * 100) : v.threshold
  const mode = key === 'mode' ? (el.value as Route) : v.mode
  session?.route(i, mode, key === 'tank' ? Number(el.value) : v.tank, price)
  if (key === 'threshold') el.value = (hud.fleet[i].threshold / 100).toFixed(2)
  else if (key === 'mode') el.value = hud.fleet[i].mode
}
onBeforeUnmount(() => session?.destroy())

const prices = computed<Record<string, string>>(() => ({
  探测: money(hud.scanCost),
  建罐: money(hud.tankCost),
  建井: money(rules.rig),
  铺管: money(rules.pipe) + '/米',
  买车: money(rules.wagon),
}))
const tools = [
  [
    '探测',
    'M3 19a13 13 0 0 1 26 0M8 19a8 8 0 0 1 16 0M13 19a3 3 0 0 1 6 0M16 19 25 5M6 25h20M10 29h12',
  ],
  ['建井', 'M5 29h22M8 29 15 3h2l7 26M11 19l12 8M21 19 9 27M12 18l8-7M20 18l-8-7M9 11h14M13 3h6'],
  ['铺管', 'M3 8h12q10 0 10 10v10h-8V18q0-2-2-2H3zM6 6v12M13 6v12M15 21h12M15 26h12'],
  [
    '买车',
    'M3 9h24l-3 11H6zM4 14h21M26 11l4-5M13 25a4 4 0 1 1-8 0 4 4 0 1 1 8 0M26 25a4 4 0 1 1-8 0 4 4 0 1 1 8 0M13 25h5',
  ],
  ['建罐', 'M5 10Q16-2 27 10v16Q16 30 5 26zM5 10h22M5 23h22M11 11v12M21 11v12M14 4V2h4v2'],
  ['调度', 'M3 8h26M3 16h26M3 24h26M11 5h4v6h-4zM21 13h4v6h-4zM8 21h4v6H8z'],
  ['撤场', 'M8 29V4M8 6q5-4 10-1t10 0v13q-5 3-10 0t-10 1M4 29h8'],
]
</script>

<template>
  <main :aria-label="label || '赤岩盆地油田'">
    <div ref="host" class="field"></div>
    <div v-if="fieldReady && bridge && !hud.panel" class="effects">
      探测 ±{{ config.radius }}m · 钻速 {{ config.drillSpeed }}m/s · {{ config.flow / 1000 }}桶/s ·
      载重 {{ config.capacity / 1000 }}桶 · 装卸 {{ config.transferMs / 1000 }}s · 罐
      {{ config.tankSize / 1000 }}桶 · 奖 {{ money(config.bonus) }}/桶
      {{ setup?.config?.bit ? '· 可穿岩' : '' }}
    </div>
    <section v-if="start" class="shade launch">
      <article role="dialog" aria-label="本地存档">
        <h2>旷野油商 <small>本地存档</small></h2>
        <button @click="home">返回首页</button>　
        <button class="town-entry" @click="town">进入小镇</button>　竞拍油田 · 升级工具
        <p v-if="saves?.warning">{{ saves.warning }}</p>
        <template v-if="candidate">
          <h3>
            {{ current.random ? '油田 #' + current.seed : '教学油田' }} ·
            {{ new Date(candidate.record.time).toLocaleString() }}
          </h3>
          <p>
            剩余 {{ formatTime(Math.ceil(candidate.field.left / 20) * 1000) }}　资金
            {{ money(candidate.field.cash) }}
          </p>
          <p v-if="candidate.field.order">
            铁路合同 · {{ candidate.field.order.status }}　{{
              barrels(candidate.field.order.delivered)
            }}
            / {{ barrels(candidate.field.order.quantity) }} 桶
          </p>
          <footer v-if="!replacing">
            <button @click="replacing = true">开始新局</button>
            <button @click="launch(current, candidate)">
              {{ saves?.backup ? '恢复备份' : '继续游戏' }}
            </button>
          </footer>
          <template v-else
            ><p>新局将替换当前保存的进度。</p>
            <footer>
              <button @click="replacing = false">取消</button
              ><button @click="newMap">确认换图</button>
            </footer>
          </template>
        </template>
        <template v-else
          ><p>不会覆盖原有数据，本次试玩无法保存。</p>
          <footer><button @click="restart">不保存，开始试玩</button></footer></template
        >
      </article>
    </section>
    <SceneLoading v-else-if="!fieldReady" scene="油田" />
    <template v-else>
      <header :inert="!!hud.panel || !!hud.result">
        <button class="brand" aria-label="返回首页" title="返回首页" @click="home">
          <svg viewBox="0 0 32 32" aria-hidden="true">
            <path
              fill="currentColor"
              d="M16 1C14 8 5 13 5 20a11 11 0 0 0 22 0C27 13 18 8 16 1M9 19q2 6 8 7-9 2-8-7"
            />
          </svg>
          旷野油商
        </button>
        <CashBalance :key="run" :cash="hud.cash" :revenue="hud.revenue" />
        <div class="location">
          <button v-if="!bridge" @click="openMap">
            {{ hud.random ? '#' + hud.seed : '教学油田' }} ▾
          </button>
          <button v-if="saves" class="town-entry" @click="town">进入小镇</button>
          <button v-if="bridge" @click="menu">{{ label }} · 返回</button>
          <button @click="session?.choose('帮助')">帮助</button>
          <SoundControls />
          <button v-if="bridge" class="stamp" @click="session?.checkpoint()">
            {{ noticeText }}
          </button>
          <button v-if="saves" class="stamp" @click="session?.choose('存档')">
            {{ saves.locked ? '未保存' : notice }}
          </button>
        </div>
        <div class="time" :class="{ urgent: hud.left <= 600 }" title="剩余租期">
          <svg viewBox="0 0 32 32" aria-hidden="true">
            <circle cx="16" cy="16" r="12" />
            <path d="M16 8v9l6 3" />
          </svg>
          {{ time }}
        </div>
        <div class="controls">
          <button
            :aria-label="hud.paused ? '继续' : '暂停'"
            :title="hud.paused ? '继续 (空格)' : '暂停 (空格)'"
            @mousedown.prevent
            @click="session?.toggle()"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                stroke="none"
                :d="hud.paused ? 'M6 3v18l15-9z' : 'M5 4h5v16H5zM14 4h5v16h-5z'"
              />
            </svg>
          </button>
          <button
            v-for="s in [1, 2] as const"
            :key="s"
            :aria-pressed="hud.speed === s"
            @mousedown.prevent
            @click="session?.speed(s)"
          >
            {{ s }}×
          </button>
        </div>
      </header>
      <div v-if="hud.paused && !hud.result" role="status">已暂停</div>
      <div class="quote">
        <span>收购站　${{ (hud.price / 100).toFixed(2) }}/桶</span>
        <svg viewBox="0 0 124 30" aria-label="近一分钟油价">
          <path d="M0 15H122" stroke="#ac9076" stroke-width="1" stroke-dasharray="3 4" />
          <polyline :points="chart" />
          <circle cx="120" :cy="29 - ((hud.price - 60) / 180) * 28" r="2" />
        </svg>
      </div>
      <button
        class="rail"
        :class="{ ready: order }"
        :disabled="!!hud.panel || !!hud.result"
        @click="session?.choose('合同')"
      >
        铁路货站　{{
          order ? (order.status === '报价' ? '可接单' : '履约中') + ' · ' + seconds + 's' : '合同'
        }}
      </button>
      <div class="tip" v-if="hud.guide && !hud.result && !hud.panel">
        <b>入门 {{ Math.min(hud.guideStep + 1, 5) }} / 5</b> {{ tips[hud.guideStep] }}
        <button @click="session?.completeGuide()">跳过</button>
      </div>
      <div class="hint" v-if="!hud.result">{{ hud.hint }}</div>
      <div v-if="hud.receipt && !hud.result" class="receipt">{{ hud.receipt }}</div>
      <div class="closing" v-if="hud.left <= 600 && !hud.result">{{ closing }}</div>
      <aside v-if="activeTank" class="well">
        <b
          >{{ hud.tank + 1 }} 号罐 · {{ barrels(activeTank.oil) }} /
          {{ barrels(config.tankSize) }} 桶</b
        >
        <div>
          预留出 {{ barrels(activeTank.reserved) }} · 预留入 {{ barrels(activeTank.incoming) }} 桶
        </div>
      </aside>
      <aside v-else-if="hud.well" class="well">
        <b>{{ hud.selected + 1 }} 号井 · {{ hud.status }}</b>
        <div>{{ hud.well }}</div>
      </aside>
      <aside v-if="hud.vehicles" class="fleet">
        <b>马车 {{ hud.vehicles }} 辆 · 已售 {{ barrels(hud.sold) }} 桶</b>
        <div>{{ hud.fleet.map((v) => v.reason || v.phase).join(' · ') }}</div>
      </aside>
      <nav v-if="!hud.result" :inert="!!hud.panel" aria-label="油田工具">
        <button
          v-for="[name, d] in tools"
          :key="name"
          :title="prices[name] || name"
          :disabled="name === '探测' && !!hud.survey"
          :aria-pressed="hud.tool === name"
          :aria-label="name"
          @mousedown.prevent
          @click="session?.choose(name as Tool | '调度' | '撤场')"
        >
          <svg viewBox="0 0 32 32" aria-hidden="true"><path :d="d" /></svg>
          <span
            >{{ name }} <small v-if="prices[name]">{{ prices[name] }}</small></span
          >
        </button>
      </nav>
      <div v-if="hud.pending.length && !hud.panel" class="rock-choice">
        <div v-for="p in hud.pending" :key="p.id">
          {{ p.id + 1 }} 号井遇岩 · 预计还需 {{ p.seconds.toFixed(1) }} 秒
          <button :disabled="hud.cash < p.fee" @click="session?.resolveRock(p.id, true)">
            补款 {{ money(p.fee) }} 穿岩
          </button>
          <button @click="session?.resolveRock(p.id, false)">停钻退款</button>
        </div>
      </div>
      <button v-if="hud.blocked && !hud.panel" class="retry" @click="session?.choose('撤场')">
        无法继续经营 · {{ bridge ? '撤场结算' : '重试或撤场' }}
      </button>
      <button v-if="review" class="retry" @click="review = false">返回账单</button>
      <section v-if="hud.panel || (hud.result && !review)" class="shade" @keydown.space.stop>
        <article role="dialog" aria-modal="true" :aria-label="hud.panel || '经营结算'">
          <template v-if="hud.panel === '调度'">
            <h2>
              马车调度 <small>现价 ${{ (hud.price / 100).toFixed(2) }} / 桶</small>
            </h2>
            <p v-if="!hud.vehicles">请先买车，再为每辆马车指定运输路线。</p>
            <template v-else>
              <p>
                自动模式低价入罐，达到最低价时优先卖出库存。改派从下一趟生效。
                <template v-if="hud.economy === economy.version">
                  有储罐时，最后 {{ economy.clearanceSeconds }} 秒自动车不限价清仓。
                </template>
              </p>
              <div class="dispatch list">
                <div v-for="(v, i) in hud.fleet" :key="i" class="route">
                  <div>
                    <strong>{{ i + 1 }} 号车</strong> · {{ v.reason || v.phase }}
                    <div v-if="v.eta !== null">
                      {{ (v.eta * 0.05).toFixed(1) }} 秒后卸完 ·
                      {{
                        v.eta <= (v.contract && order ? order.deadline - hud.step : hud.left)
                          ? '可按时交付'
                          : '来不及交付'
                      }}
                    </div>
                    <div v-else-if="v.destination >= 0 && v.phase !== '等待'">
                      送往 {{ v.destination + 1 }} 号罐
                    </div>
                  </div>
                  <select aria-label="路线" :value="v.mode" @change="assign(i, 'mode', $event)">
                    <option v-for="m in routes" :key="m">{{ m }}</option>
                  </select>
                  <select
                    v-if="v.mode === '入罐' || v.mode === '出罐'"
                    aria-label="目标罐"
                    :value="v.tank"
                    @change="assign(i, 'tank', $event)"
                  >
                    <option v-for="(t, j) in hud.tanks" :key="j" :value="j">
                      {{ j + 1 }} 号罐 · {{ barrels(t.oil) }} 桶
                    </option>
                  </select>
                  <label v-else-if="v.mode === '自动'"
                    >最低价 $
                    <input
                      type="number"
                      min="0.60"
                      max="2.40"
                      step="0.01"
                      :value="(v.threshold / 100).toFixed(2)"
                      @change="assign(i, 'threshold', $event)"
                  /></label>
                  <span v-else>{{
                    v.mode === '履约' ? '井 / 罐 → 铁路货站' : '井口 → 收购站'
                  }}</span>
                </div>
              </div>
              <p>
                {{ hud.actionNote ? hud.hint : '手动直售和出罐不受最低价限制。' }}
              </p>
            </template>
            <footer><button @click="session?.close()">完成</button></footer>
          </template>
          <template v-else-if="hud.panel === '撤场'">
            <h2>提前结束租约？</h2>
            <p>
              尚有 {{ barrels(hud.inventory) }} 桶原油未售，按现价约值
              {{ money(Math.round((hud.inventory * hud.price) / 1000)) }}。
            </p>
            <p v-if="hud.fine">提前撤场将扣除违约金 {{ money(hud.fine) }}。</p>
            <p>撤场后库存和在途原油无收入，设备与未完工管费不退款。</p>
            <footer>
              <button @click="session?.close()">取消</button
              ><button v-if="hud.blocked && !bridge" @click="restart">确认重试</button
              ><button @click="session?.withdraw()">确认撤场</button>
            </footer>
          </template>
          <template v-else-if="hud.panel === '入门' || hud.panel === '帮助'">
            <h2>
              {{ hud.panel === '入门' ? '开采第一桶油' : '油田手册' }}<small>租期 7 分钟</small>
            </h2>
            <template v-if="hud.panel === '入门'">
              <p>
                选择「探测」，花 {{ money(hud.scanCost) }} 在地表中央放置探测员。6
                秒后查看结果，再建井、铺管、买车。
              </p>
              <p>想竞拍油田、升级工具？进入小镇开始长期经营。独立局单独保存。</p>
              <footer>
                <button @click="home">返回首页</button>
                <button class="town-entry" @click="town">进入小镇</button
                ><button @click="session?.completeGuide()">跳过教学</button
                ><button @click="session?.close()">开始教学</button>
              </footer>
            </template>
            <template v-else>
              <p>
                在地表放置探测员，6
                秒后显示范围内的油藏。黑色是原油，浅蓝是空腔。建井后从井口亮点向下拖管。
              </p>
              <p>
                红褐色岩块为硬层，每米 $8、每秒 {{ config.drillSpeed / 2 }} 米。{{
                  setup?.config?.bit
                    ? '灰岩每米 $12，未知岩段需确认补款。'
                    : '遇灰岩停钻，从亮点绕行。'
                }}
              </p>
              <p>买车后自动售油，卸完才收款。先买一辆，井口经常满仓时再增购。</p>
              <p>首单后查看铁路货站。接单后在调度里指定履约车，缺交会扣款。</p>
              <p>空格暂停，Esc 取消。<span v-if="!bridge">点击顶栏油田名换图或指定种子。</span></p>
              <footer>
                <button @click="home">返回首页</button
                ><button @click="session?.close()">返回油田</button>
              </footer>
            </template>
          </template>
          <template v-else-if="hud.panel === '首单'">
            <h2>
              首笔油款到账 <small>+{{ money(hud.first) }}</small>
            </h2>
            <p>右侧铁路货站会根据当前运力发单。你可以跳过，也可以接单后分配履约车。</p>
            <footer><button @click="session?.completeGuide()">完成教学</button></footer>
          </template>
          <template v-else-if="hud.panel === '存档'">
            <h2>本地存档</h2>
            <p>{{ notice }}</p>
            <p>每 15 秒及关键操作后自动保存。请在相同浏览器和站点地址继续游戏。</p>
            <footer><button @click="session?.close()">返回油田</button></footer>
          </template>
          <template v-else-if="hud.panel === '新局'">
            <h2>
              选择油田 <small>{{ hud.random ? '种子 ' + hud.seed : '教学油田' }}</small>
            </h2>
            <p v-if="hud.fallback">{{ hud.fallback }}，使用保底地图。</p>
            <label
              >新地图种子　<input
                class="seed"
                v-model="seedText"
                placeholder="留空随机生成"
                inputmode="numeric"
            /></label>
            <p>换图会替换本局进度。可输入 0～4294967295 的整数。</p>
            <p v-if="message">{{ message }}</p>
            <footer>
              <button @click="session?.close()">取消</button
              ><button v-if="hud.random" @click="copySeed">复制当前种子</button
              ><button @click="newMap">确认换图</button>
            </footer>
          </template>
          <template v-else-if="hud.panel === '合同'">
            <h2>铁路货站 <small>固定报价 · 分批收款</small></h2>
            <template v-if="order">
              <h3>
                订单 #{{ order.id }} · {{ order.status }}　{{ seconds }} 秒后{{
                  order.deadline ? '截止' : '失效'
                }}
              </h3>
              <p>
                {{ barrels(order.quantity) }} 桶 × {{ money(order.price) }} / 桶　完成奖励
                {{ money(bonus(order)) }}　缺交每桶罚 $0.40
              </p>
              <template v-if="order.deadline">
                <p>
                  已交 {{ barrels(order.delivered) }} 桶　预留
                  {{ barrels(order.reserved) }} 桶　未分配
                  {{ barrels(order.quantity - order.delivered - order.reserved) }} 桶
                </p>
                <progress :value="order.delivered" :max="order.quantity"></progress>
                <p>
                  已收 {{ money(order.receipts) }} ·
                  {{ hud.fleet.filter((v) => v.mode === '履约').length }} 辆履约车
                </p>
                <footer>
                  <button @click="openDispatch">分配履约车</button>
                </footer>
              </template>
              <template v-else>
                <p>
                  接单后 90 秒内交付。按发单时全部车辆履约估算，可交
                  {{ barrels(order.capacity) }} 桶。
                </p>
                <p>接单后需手动分配车辆。{{ hud.actionNote }}</p>
                <footer>
                  <button @click="session?.decide(order.id, false)">拒绝</button
                  ><button @click="session?.decide(order.id, true)">接受合同</button>
                </footer>
              </template>
            </template>
            <p v-else>暂无报价。首次售油后，运力充足且租期至少剩 90 秒时可获得订单。</p>
            <div v-if="hud.closed.length || hud.trips.length" class="journal list">
              <div v-for="o in hud.closed" :key="o.id">
                #{{ o.id }} {{ o.status }} · {{ barrels(o.delivered) }} /
                {{ barrels(o.quantity) }} 桶 · 货款 {{ money(o.receipts) }} · 奖罚
                {{ money(o.adjustment) }}
              </div>
              <div v-for="(e, i) in hud.trips.slice().reverse()" :key="i">
                #{{ e.contract }} · 第 {{ e.step / 20 }} 秒 · {{ (e.vehicle ?? 0) + 1 }} 号车 ·
                {{ barrels(e.volume ?? 0) }} 桶 × {{ money(e.price ?? 0) }} · {{ money(e.amount) }}
              </div>
            </div>
            <footer><button @click="session?.close()">返回油田</button></footer>
          </template>
          <template v-else-if="hud.result">
            <h2>
              经营结算
              <small
                >{{ hud.left ? '提前撤场' : '租期届满' }} ·
                {{ hud.random ? '#' + hud.seed : '教学油田' }}</small
              >
            </h2>
            <div class="profit">
              本局净利润
              <strong
                >{{ hud.result.profit < 0 ? '−' : '+'
                }}{{ money(Math.abs(hud.result.profit)) }}</strong
              >
            </div>
            <div class="account">
              <section>
                <h3>现金流水</h3>
                <div>
                  开局资金 <b>{{ money(config.cash) }}</b>
                </div>
                <div>
                  现货收入 <b>+{{ money(hud.result.spot) }}</b>
                </div>
                <div>
                  铁路收入 <b>+{{ money(hud.result.rail) }}</b>
                </div>
                <div>
                  履约奖励 <b>+{{ money(hud.result.reward) }}</b>
                </div>
                <div v-for="(v, k) in hud.result.costs" :key="k">
                  {{ k === '扫描' ? '探测' : k }} <b>−{{ money(v) }}</b>
                </div>
                <div>
                  期末现金 <b>{{ money(hud.cash) }}</b>
                </div>
              </section>
              <section>
                <h3>原油去向 · 桶</h3>
                <div>
                  已售 <b>{{ barrels(hud.sold) }}</b>
                </div>
                <div>
                  井口 <b>{{ barrels(hud.result.wells) }}</b>
                </div>
                <div>
                  储油罐 <b>{{ barrels(hud.result.tanks) }}</b>
                </div>
                <div>
                  在途 <b>{{ barrels(hud.result.cargo) }}</b>
                </div>
                <div>
                  未售合计 <b>{{ barrels(hud.result.unsold) }}</b>
                </div>
                <div>
                  地下剩余 <b>{{ barrels(hud.remaining) }}</b>
                </div>
              </section>
            </div>
            <div class="journal bills" v-if="hud.closed.length">
              <div v-for="o in hud.closed" :key="o.id">
                #{{ o.id }} {{ o.status }} · 已交 {{ barrels(o.delivered) }} 桶 · 缺
                {{ barrels(o.quantity - o.delivered) }} 桶 · 货款 {{ money(o.receipts) }} · 奖罚
                {{ money(o.adjustment) }}
              </div>
            </div>
            <footer>
              <button v-if="saves" @click="home">返回首页</button>
              <button v-if="!bridge" @click="randomMap">换图新局</button>
              <button @click="review = true">查看油田</button
              ><button v-if="!bridge" @click="restart">重新开始</button>
            </footer>
          </template>
        </article>
      </section>
    </template>
  </main>
</template>
