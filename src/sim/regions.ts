import type { Layout } from './geology'

export const roundsPerRegion = 5
export const regions = [
  {
    name: '赤岩镇',
    tint: 'transparent',
    hint: '油藏深浅不一，先探测再下钻',
    accepts: () => true,
  },
  {
    name: '荒漠盆地',
    tint: '#ffc45e40',
    hint: '浅层油藏较多，先开浅井回笼资金',
    accepts: (m: Layout) => m.pools.filter((p) => p.depth <= 95).length >= 2,
  },
  {
    name: '峡谷油田',
    tint: '#bf492d50',
    hint: '岩石密集，铺管时留意绕行路线',
    accepts: (m: Layout) => m.rocks.length === 4,
  },
  {
    name: '高原矿区',
    tint: '#465d855e',
    hint: '双层硬土，预留更多铺管费用',
    accepts: (m: Layout) => m.bands.length === 2,
  },
  {
    name: '极地油田',
    tint: '#99d6ffab',
    hint: '深层油藏多，留足钻井资金',
    accepts: (m: Layout) => m.pools.filter((p) => p.depth >= 120).length >= 2 && m.bands.length === 2,
  },
]
export const totalRounds = regions.length * roundsPerRegion
export const regionIndex = (round: number) => Math.floor((round - 1) / roundsPerRegion)
export const regionAt = (round: number) => regions[regionIndex(round)]
