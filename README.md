# 旷野油商

Vue 3、TypeScript 和 Phaser 3 开发的单人石油经营游戏。当前版本 v0.5.0 支持教学、独立油田和五轮战役。

## 在新电脑上启动

建议使用 Node.js 22.22.3 和 pnpm 10.32.1。在终端运行以下命令。

```sh
git clone https://github.com/MiaoQiang9/oil-tycoon.git
cd oil-tycoon
pnpm install --frozen-lockfile
pnpm dev
```

打开 Vite 输出的本地地址。从教学弹窗或独立局顶栏选择「五轮战役」即可进入小镇。
游戏存档保存在当前浏览器的本地存储中，不随 Git 仓库同步。

## 跨电脑开发

换电脑前提交改动并运行 `git push`。在已经克隆过的电脑上，先运行 `git pull --ff-only`，再运行 `pnpm install --frozen-lockfile`。

## 验证

```sh
pnpm type-check
pnpm test
pnpm build
pnpm test:browser
```

浏览器测试默认使用本机安装的 Chrome，需先完成构建。测试截图保存在本地 `.playwright/` 目录。

## 开发进度

查看 [开发方案与验收记录](GAME_PLAN.md) 和 [M4 任务清单](openspec/changes/add-five-round-campaign/tasks.md)。下一阶段为 M5 美术与体验优化。
