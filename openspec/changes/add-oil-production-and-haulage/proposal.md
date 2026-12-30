## Why

M0 已有油田画面和模拟时钟，玩家还不能经营油田。M1（v0.2）要让玩家在一张可见的教学地图上完成从选井位到收到第一笔油款的全过程，并能解释每次扣款、停泵和收款的原因。

## What Changes

- 开放建井、铺管、买车，展示一处固定油藏和一座固定报价的交易站。
- 提供井位预览、拖管报价、逐步钻进、首次命中退款、钻空续钻和自动采油。
- 让马车自动取货、交付、收款、返回。资金和油量均可追溯。
- 复用 M0 的 50 毫秒步进、暂停、倍速和画布适配。更新占位工具测试。
- 以[开发总计划](../../../GAME_PLAN.md)第 10 节为范围，预计 3～5 个工作日。暂缓扫描、迷雾、分支、储罐、手动调度、油价波动、租期结算、存档和战役。

## Capabilities

### New Capabilities

- `oil-extraction`：[建井、钻探和生产](specs/oil-extraction/spec.md)。
- `oil-haulage`：[车辆、交付和销售](specs/oil-haulage/spec.md)。
- `oilfield-simulation`：[经营指令、固定步进和账本](specs/oilfield-simulation/spec.md)。

### Modified Capabilities

- `oilfield-shell`：[油田首屏](specs/oilfield-shell/spec.md)开放三个入口，以扫描替代建井作为禁用工具的回归样例。

## Impact

涉及 GameSession、OilFieldScene、GameCanvas、Pinia HUD、浏览器夹具及新增纯 TypeScript 模拟模块。不需要后端、额外物理引擎或持久化迁移。M0 的时钟契约保持不变。

M0 尚在 changes 目录，首屏变更以[原始需求](../add-game-foundation/specs/oilfield-shell/spec.md)为基线。合并规格时先归档 M0，再归档 M1，避免覆盖首屏要求。本次仅提出变更。

[设计与首单算例](design.md) · [实施与验收清单](tasks.md)
