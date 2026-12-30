## Why

M1 能开采和售油，但油藏完全可见、售价固定、租期无限，玩家没有决定何时停止投资或清空库存的压力。M2（v0.3）让玩家独立完成一次 420 秒租约，能核对盈亏、解释未售损失，并用同一张图重试策略。

## What Changes

- 固定教学地图加入地下迷雾、付费扫描和多处油藏，允许从已完工节点向下分支。
- 现货站改用随模拟时间变化的报价，增加储油罐、车辆路线和最低售价。
- 显示租期倒计时，支持提前撤场、到期结算、复盘和同图重开。
- 保留 M0 的输入、暂停与倍速，以及 M1 的首单回归夹具。常规游戏不提供固定价格开关。
- 范围参照[总计划第 10 节](../../../GAME_PLAN.md#10-分阶段任务清单)，预计 5～7 个工作日。随机地图、复杂地层、合同、新手引导、存档、竞拍和战役留给后续阶段。

## Capabilities

### New Capabilities

- `oil-exploration`：[迷雾、扫描与命中揭示](specs/oil-exploration/spec.md)。
- `spot-market`：[独立报价序列、走势与成交价](specs/spot-market/spec.md)。
- `oil-storage`：[储罐建造、容量与预留](specs/oil-storage/spec.md)。
- `oilfield-round`：[租期、撤场、结算和重开](specs/oilfield-round/spec.md)。

### Modified Capabilities

- `oilfield-shell`：[首屏、经营反馈与面板交互](specs/oilfield-shell/spec.md)。
- `oil-extraction`：[多油藏、树形管网与共享流量](specs/oil-extraction/spec.md)。
- `oil-haulage`：[车辆分配、装卸与交付](specs/oil-haulage/spec.md)。
- `oilfield-simulation`：[步进顺序、资源守恒与现金核对](specs/oilfield-simulation/spec.md)。

## Impact

影响 src/sim、GameSession、FieldController、FieldView、OilFieldScene、Pinia HUD、Vue 面板及自动化测试。无需后端或存档迁移。M0 和 M1 尚未归档，修改项以 M1 变更为直接基线，归档必须依次处理 M0、M1、M2。

[设计与验收算例](design.md) · [任务清单](tasks.md)
