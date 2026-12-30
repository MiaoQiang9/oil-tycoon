## Why

[开发总计划](../../../GAME_PLAN.md) 将 M0（v0.1）定义为基础工程搭建。项目尚无可运行入口。需要先验证 Vue 界面和 Phaser 场景能共享同一套时间与坐标，避免后续建井时出现落点偏移、重复计时和切后台损失租期。

## What Changes

- 使用 pnpm、Vite、Vue 3、严格模式 TypeScript、Phaser、Pinia、SCSS 和 Vitest 初始化浏览器工程。
- 首屏直接展示油田剖面、顶部信息栏和底部工具栏，采用几何占位图形。
- 实现画布等比缩放、指针坐标转换、会话创建与释放。
- 实现暂停、继续、1×、2× 和切后台保护，让 Vue 控件与场景使用同一时钟。
- 提供类型检查、测试、构建和浏览器验收步骤。工作量预估 1～2 个工作日。

## Capabilities

### New Capabilities

- `oilfield-shell`：工程入口、油田场景、界面布局、指针映射与生命周期。详见[场景规格](specs/oilfield-shell/spec.md)。
- `simulation-clock`：固定步进、时间控制、状态同步与页面可见性。详见[时钟规格](specs/simulation-clock/spec.md)。

### Modified Capabilities

无。当前没有已发布的规格。

## Impact

首次引入前端依赖、构建脚本、测试和应用源码。单页应用运行于桌面浏览器，不依赖后端。M0 仅显示建造与经营工具入口，M1 开始实现建井、铺管、采油和售油。存档、租期结算和战役另行提案。

[技术设计](design.md) · [实施任务](tasks.md)
