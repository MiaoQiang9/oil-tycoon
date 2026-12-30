## Why

M2 的固定地图容易被记住，刷新会丢失整局进度，现货站也是唯一收入来源。M3（v0.4）要让玩家能在不同地质条件下决定井位和路线，在现货与铁路合同之间分配车辆，并能中断一局后继续履约。

## What Changes

- 保留固定教学图，普通新局按种子生成油藏、阻挡岩石和硬质地层。提供同图重试和换图新局。
- 新增铁路货站与可跳过的限时订单。分批交货即时收款，完成发放奖励，到期按缺口扣款。
- 新增可跳过、可重看的操作引导，从首次扫描带到第一笔收入。
- 自动保存当前单局，启动时可继续、恢复备份或明确选择新局。无存档时仍直接进入油田。
- 依据[总计划第 10 节](../../../GAME_PLAN.md#10-分阶段任务清单)的六项 M3 目标。沿用 3～5 个工作日的初估，地图验证与存档异常处理是主要工期风险。

## Capabilities

### New Capabilities

- `oilfield-generation`：[地图生成、复现和保底](specs/oilfield-generation/spec.md)。
- `rail-contracts`：[订单生成、履约和违约](specs/rail-contracts/spec.md)。
- `first-run-guide`：[首次教学与回看](specs/first-run-guide/spec.md)。
- `local-save`：[自动保存、恢复与版本保护](specs/local-save/spec.md)。

### Modified Capabilities

- `oilfield-shell`：[启动与经营界面](specs/oilfield-shell/spec.md)。
- `oil-exploration`：[地质信息的可见性](specs/oil-exploration/spec.md)。
- `oil-extraction`：[复杂地层施工](specs/oil-extraction/spec.md)。
- `oil-haulage`：[合同路线和货量预留](specs/oil-haulage/spec.md)。
- `oilfield-simulation`：[步进顺序、守恒与回放](specs/oilfield-simulation/spec.md)。
- `oilfield-round`：[撤场、结算和新局选择](specs/oilfield-round/spec.md)。

## Impact

涉及 src/sim、GameClock、GameSession、FieldController、Phaser 场景、Vue 面板、Pinia 摘要和测试夹具。首次引入本地持久化，不需要服务器。竞拍、AI、小镇、升级、战役、云同步与多设备存档不在本阶段。

当前 M0～M2 仍在 changes 下，M3 以 M2 为直接基线。后续依次归档 M0、M1、M2、M3。本提案不改动历史变更或运行代码。

[设计与算例](design.md) · [任务与验收清单](tasks.md)
