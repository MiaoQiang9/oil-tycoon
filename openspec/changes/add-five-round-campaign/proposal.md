## Why

M3 可以完成并恢复一局油田经营，但每次开局都重置资产。M4（v0.5）增加一场五轮战役，让玩家在地租、设备投入和永久升级之间分配资金，并与三名经营风格不同的对手比较五轮净收益。

## What Changes

- 保留原有教学和独立单局。新增可进入的小镇场景，集中展示公司现金、轮次、科技、拍卖、战绩和继续战役入口。
- 每轮顺序拍卖四块油田。玩家和三名 AI 使用同一份公开报告，最多各拿一块，未中标者使用低租金保底地块。
- 经营阶段复用现有 420 秒油田、铁路合同和存档机制。AI 使用独立的简化收益模型，不额外运行三份 Phaser 场景。
- 升级在小镇购买，战役内持续生效。区分单轮利润、累计科技支出和最终净收益。
- 支持拍卖前快照、资金不足重试、跨阶段读档、五轮排名及并列胜负。保留 M3 存档兼容性。

范围对应[总计划第 10 节](../../../GAME_PLAN.md#10-分阶段任务清单)的七个 M4 目标，初估 5～8 个工作日。新增数值为试玩假设。正式美术、音乐、联网和全球榜不在本提案内。

## Capabilities

### New Capabilities

- `campaign-lifecycle`：[小镇、阶段切换与五轮经营](specs/campaign-lifecycle/spec.md)
- `land-auction`：[公开地质报告、轮流加价与保底地块](specs/land-auction/spec.md)
- `campaign-rivals`：[三名对手的报价与经营](specs/campaign-rivals/spec.md)
- `company-upgrades`：[科技购买、参数生效与隔离](specs/company-upgrades/spec.md)
- `campaign-standings`：[跨轮账本、排行榜和胜负判定](specs/campaign-standings/spec.md)

### Modified Capabilities

- `oilfield-shell`：[模式入口与战役油田界面](specs/oilfield-shell/spec.md)
- `oilfield-simulation`：[战役本金、收支和会话隔离](specs/oilfield-simulation/spec.md)
- `oilfield-round`：[单轮结算、重试与终局](specs/oilfield-round/spec.md)
- `local-save`：[战役快照、恢复与旧档兼容](specs/local-save/spec.md)
- `oil-exploration`：[扫描范围](specs/oil-exploration/spec.md)
- `oil-extraction`：[钻速、岩石处理与流量](specs/oil-extraction/spec.md)
- `oil-haulage`：[车队性能与交付时间](specs/oil-haulage/spec.md)
- `oil-storage`：[储量上限](specs/oil-storage/spec.md)
- `rail-contracts`：[升级后的运力和奖励](specs/rail-contracts/spec.md)

## Impact

新增 src/campaign 纯 TypeScript 规则和 Vue 小镇、拍卖、商店及战绩页。调整 Field、GameSession、Saves、场景与 HUD 的参数来源。继续使用本地存储，无需服务器。保留原有种子地图生成器和现货市场规则。

本次仅提交规格。M0～M3 仍在 changes 下，正式合并前须先建立历史基线，尤其注意 [M3 设计中的归档说明](../add-replayable-oilfields/design.md)。[技术设计与账本算例](design.md) · [实施清单](tasks.md)
