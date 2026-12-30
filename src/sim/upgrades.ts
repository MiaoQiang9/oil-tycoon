import type { FieldConfig } from './model'

export const tech = [
  ['勘探范围', 'radius', [55, 65, 75], [200, 350], '米'],
  ['钻探速度', 'drillSpeed', [5, 6, 7.5], [300, 500], '米/秒'],
  ['管网流量', 'flow', [8000, 10000, 12000], [400, 650], '桶/秒'],
  ['马车载重', 'capacity', [40000, 50000, 60000], [350, 550], '桶'],
  ['装卸效率', 'transferMs', [1000, 800, 600], [200, 350], '秒'],
  ['储油容量', 'tankSize', [400000, 500000, 650000], [200, 350], '桶'],
  ['商业合同', 'bonus', [20, 25, 30], [250, 450], '美分/桶'],
  ['岩石钻头', 'bit', [0, 1], [600], ''],
] as const

export function config(cash: number, levels: number[]): FieldConfig {
  const values = Object.fromEntries(tech.map(([, key, values], i) => [key, values[levels[i]]]))
  return Object.freeze({ ...values, cash, bit: !!values.bit }) as FieldConfig
}

export function preview(i: number, levels: number[], cash: number) {
  const [name, key, values, prices, unit] = tech[i]
  const level = levels[i]
  const cost = (prices[level] ?? 0) * 100
  const reason = !cost
    ? '已满级'
    : key === 'bit' && !levels[1]
      ? '需钻速一级'
      : cash - cost < 210000
        ? '需保留 $2,100'
        : ''
  const format = (v: number) =>
    key === 'bit'
      ? v
        ? '可穿岩'
        : '遇岩停止'
      : v / ([2, 3, 4, 5].includes(i) ? 1000 : 1) + ' ' + unit
  return {
    name,
    level,
    cost,
    reason,
    after: cash - cost,
    current: format(values[level]),
    next: cost ? format(values[level + 1]) : '',
  }
}
