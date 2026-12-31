<script setup lang="ts">
import { defineAsyncComponent, computed, shallowRef, triggerRef, ref } from 'vue'
import { provideSound } from '../runtime/sound'
import SoundControls from './components/SoundControls.vue'
import { Campaign } from '../sim/campaign'
import { ceiling, names, threshold } from '../sim/auction'
import { tech, preview } from '../sim/upgrades'
import { barrels, money } from '../sim/model'
import { parseSeed } from '../sim/geology'
import { browserSaves } from '../runtime/Saves'
import { CampaignSaves } from '../runtime/CampaignSaves'
import type { CampaignBridge } from '../runtime/GameSession'
import { formatTime, STEP } from '../runtime/GameClock'

const GameCanvas = defineAsyncComponent(() => import('./components/GameCanvas.vue'))
const saves = new CampaignSaves()
const mode = ref<'独立局' | '入口' | '战役'>(saves.candidate || saves.locked ? '入口' : '独立局')
const single = shallowRef(browserSaves().candidate)
const c = shallowRef(saves.candidate?.campaign)
const bridge = shallowRef<CampaignBridge>()
provideSound(computed(() => mode.value === '独立局' || (mode.value === '战役' && !!bridge.value)))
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
const cash = computed(() => c.value?.balances[0] ?? 0)
const shop = computed(() => tech.map((_, i) => preview(i, c.value!.levels, cash.value)))
const bills = computed(() =>
  c.value?.pending.length ? [...c.value.history, c.value.pending] : (c.value?.history ?? []),
)
function menu() {
  mode.value = '入口'
  single.value = browserSaves().candidate
  page.value = confirm.value = error.value = ''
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
function bid(amount: number) {
  act({ kind: '竞价', amount, id: a.value!.turn })
}
function advance(fast = false) {
  do {
    bid(a.value!.automatic)
  } while (fast && !error.value && a.value!.turn && !a.value!.done)
}
</script>
<template>
  <GameCanvas v-if="mode === '独立局'" @menu="menu" />
  <GameCanvas
    v-else-if="mode === '战役' && bridge && c && a"
    :bridge="bridge"
    :setup="bridge.field.setup"
    :notice-text="notice"
    :label="'第' + c.round + '轮 ' + a.leases[0]!.name + ' 租' + money(a.leases[0]!.rent)"
    @menu="menu"
  />
  <section v-else class="town">
    <div class="ridge"></div>
    <div class="book">
      <div class="line">
        <strong>◆　旷野油商　/　赤岩镇</strong>
        <SoundControls />
        <template v-if="mode === '战役'">
          <button @click="save">{{ notice }}</button>
          <button @click="menu">模式选择</button>
        </template>
      </div>
      <p v-if="error || warning" role="alert">{{ error || warning }}</p>
      <template v-if="mode === '入口'">
        <h1>五轮战役</h1>
        <p>与三家公司竞拍租地，升级设备。五轮后按累计净收益排名。</p>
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
          第 {{ c.round }} / 5 轮　{{
            c.phase === '终局' ? '最终排名 · ' + c.outcome : page || c.phase
          }}
        </h1>
        <template v-if="c.phase === '小镇'">
          <p>
            现金 {{ money(cash) }}　可投资 {{ money(Math.max(0, cash - threshold)) }}　当前第
            {{ c.ranking.find((r) => !r.id)?.rank }} 名　上轮利润
            {{ money(c.history.at(-1)?.[0].profit ?? 0) }}
          </p>
          <div class="street" v-if="!page">
            <button
              v-for="(title, i) in ['拍卖行', '科技工坊', '公告栏']"
              :key="title"
              @click="page = title"
            >
              <svg viewBox="0 0 120 88" aria-hidden="true">
                <path
                  v-if="i === 0"
                  d="M6 32L60 6L114 32Z M9 37H111 M19 40V76M44 40V76M76 40V76M101 40V76M8 80H112"
                />
                <path
                  v-if="i === 1"
                  d="M9 81V43L42 25V43L75 25V43H86V8H101V43H111V81Z M23 55H37V67H23Z M51 55H65V67H51Z M83 81V55H99V81"
                />
                <path
                  v-if="i === 2"
                  d="M13 20H107V66H13Z M5 15L60 4L115 15 M24 66V84M96 66V84M28 33H65M28 43H88M28 53H76"
                /></svg
              >{{ title }}
            </button>
          </div>
          <button v-if="page" @click="page = confirm = ''">回到小镇</button>
          <template v-if="page === '拍卖行'">
            <p>
              四块地依次拍卖，每家限租一块。现金保留 $2,000，最高可报
              {{ money(ceiling(cash)) }}。未中标自动租用 $100 保底地。参拍后本轮不能再购买科技。
            </p>
            <button class="gold" @click="act({ kind: '参拍' })">确认参拍</button>
          </template>
          <div v-if="page === '科技工坊'" class="grid">
            <div v-for="(p, i) in shop" :key="i" class="card">
              <b>{{ p.name }} · Lv.{{ p.level }}</b>
              <p>{{ p.current }} {{ p.next ? '→ ' + p.next : '' }}</p>
              <small v-if="i === 3 && c.economy">井口同步扩容，可暂存两车原油</small>
              <small v-if="i === 7">需钻速一级 · 岩内 $12/米，速度 ¼</small>
              <p v-if="p.cost">{{ money(p.cost) }} · 购后 {{ money(p.after) }}</p>
              <button
                :disabled="!!p.reason"
                @click="
                  confirm === p.name
                    ? act({ kind: '购买', index: i, level: p.level + 1 })
                    : (confirm = p.name)
                "
              >
                {{ p.reason || (confirm === p.name ? '确认购买' : '升级') }}
              </button>
              <button v-if="confirm === p.name" @click="confirm = ''">取消</button>
            </div>
          </div>
        </template>
        <template v-if="a && (c.phase === '竞拍' || c.phase === '成交')">
          <p>
            第 {{ c.attempt }} 次尝试 · 现金 {{ money(a.balances[0]) }} · 保留 $2,000 · 最高报价
            {{ money(ceiling(a.balances[0])) }}
          </p>
          <div class="grid">
            <div
              v-for="(lot, i) in a.reports"
              :key="i"
              class="card"
              :class="{ current: a.index === i }"
            >
              <b>{{ lot.name }}　{{ '★'.repeat(lot.stars) }}</b>
              <p>预计 {{ lot.low }}～{{ lot.high }} 桶</p>
              {{ ['低', '中', '高'][lot.difficulty] }}难度 · 起价 {{ money(lot.start) }}
            </div>
          </div>
          <template v-if="!a.done">
            <h2>
              {{ a.current.name }}　{{
                a.price ? names[a.leader] + ' 领先 ' + money(a.price) : '等待开价'
              }}　轮到{{ names[a.turn] }}
            </h2>
            <div class="line" v-if="!a.turn">
              <button class="gold" @click="bid(a.minimum)">
                {{ a.price ? '加 $100' : '接受起价' }} · {{ money(a.minimum) }}
              </button>
              <button
                v-if="a.price"
                :disabled="a.price + 50000 > ceiling(cash)"
                @click="bid(a.price + 50000)"
              >
                加 $500
              </button>
              <button @click="bid(0)">退出本地块</button>
            </div>
            <div v-else class="line">
              <button @click="advance()">下一手</button>
              <button class="gold" @click="advance(true)">快进至我方或成交</button>
            </div>
          </template>
          <template v-else>
            <p v-for="(l, i) in a.leases" :key="i">
              {{ names[i] }}　{{ l ? l.name + ' · 地租 ' + money(l.rent) : '停业' }}
            </p>
            <button class="gold" @click="act({ kind: '开采' })">开始开采 · 07:00</button>
          </template>
          <div class="trace">
            <div v-for="(line, i) in [...a.trace].reverse()" :key="i">{{ line }}</div>
          </div>
        </template>
        <template v-if="page === '公告栏' || c.phase === '终局' || c.phase === '结算'">
          <p v-if="page === '公告栏'">
            守成石油按预估下限报价，烈日能源看上限，岩脉勘探看中值并加倍计入地层难度成本。每家只租一块地。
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
              <button @click="act({ kind: '重试' })">回到本轮拍卖前</button>
              <button @click="confirm === '结束' ? act({ kind: '放弃' }) : (confirm = '结束')">
                {{ confirm === '结束' ? '确认提前结束' : '提前结束' }}
              </button>
              <button v-if="confirm" @click="confirm = ''">取消</button>
            </template>
            <button v-else class="gold" @click="act({ kind: '确认' })">确认本轮并回镇</button>
          </div>
          <button v-if="c.phase === '终局'" @click="menu">返回入口 · 新战役</button>
          <p v-for="(p, i) in c.purchases" :key="i">
            第 {{ p.round }} 轮 · {{ p.name }} Lv.{{ p.level }} −{{ money(p.cost) }}
          </p>
          <details v-for="(row, i) in bills" :key="i" :open="i === bills.length - 1">
            <summary>
              第 {{ i + 1 }} 轮 · 利润 {{ money(row[0].profit) }} · 地租 {{ money(row[0].rent) }}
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
                  >{{ k }} {{ money(v) }}　</span
                ></small
              >
            </div>
          </details>
        </template>
      </template>
    </div>
  </section>
</template>
