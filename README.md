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
首次点击或按键后启用声音。点击油田或小镇顶栏的扬声器，可以分别调整背景音乐和环境音效，或一键静音。音量偏好保存在当前浏览器。

游戏存档保存在当前浏览器的本地存储中，不随 Git 仓库同步。

## 跨电脑开发

换电脑前提交改动并运行 `git push`。在已经克隆过的电脑上，先运行 `git pull --ff-only`，再运行 `pnpm install --frozen-lockfile`。

## 验证

```sh
pnpm type-check
pnpm test
pnpm build
pnpm test:browser
pnpm perf
```

性能测试会检查空场与暂停重绘、暂停时预览操作、双井三车模拟和生产包按需加载，并打印 JS 体积。

### 桌面浏览器兼容性

只覆盖最近 12 个月发布的 Chrome、Edge 和 macOS Safari 主版本。当前测试窗口、实测版本和限制见 [M5 验收记录](GAME_PLAN.md#M5-browser)。先运行 pnpm build。浏览器回归默认使用本机 Chrome，截图保存在 .playwright/ 下。指定其他浏览器时，截图按浏览器和版本分目录。

Windows PowerShell 可按以下顺序复测。WebKit 引擎检查与 Safari 真机验收分开记录。

```powershell
$env:BROWSER_CHANNEL = 'chrome'
pnpm test:browser
$env:BROWSER_CHANNEL = 'msedge'
pnpm test:browser
$env:PLAYWRIGHT_BROWSERS_PATH = "$PWD/.playwright/engines"
pnpm exec playwright-core install webkit
$env:BROWSER_CHANNEL = 'webkit'
pnpm test:browser
Remove-Item Env:BROWSER_CHANNEL, Env:PLAYWRIGHT_BROWSERS_PATH
```

复测历史版 Chrome 或 Edge 时，可将 BROWSER_EXECUTABLE_PATH 设为独立测试浏览器的可执行文件绝对路径，结束后清除此环境变量。WebKit 应使用匹配的 Playwright 版本。

macOS 上按 [Apple 的说明](https://developer.apple.com/documentation/safari-developer-tools/macos-enabling-webdriver) 启用 Safari 远程自动化后，在已安装依赖的项目下运行以下命令。脚本只监听本机，使用系统 Safari 测试生产包，输出浏览器版本和结果。

```sh
pnpm build
pnpm test:safari
```

## 开发进度

查看 [开发方案与验收记录](GAME_PLAN.md) 和 [M4 任务清单](openspec/changes/add-five-round-campaign/tasks.md)。M5 美术与体验优化进行中，已完成油田美术、动画、声音、首轮数值平衡与性能优化（8/10）。Chrome、Edge 和 WebKit 回归通过，待 macOS Safari 真机验收。

新局扫描 $60、建罐 $120，马车每秒 50 米。建议先买一辆，井口经常满仓时再扩充车队。有储罐时，自动模式在最后 60 秒忽略最低价，优先清仓。旧存档继续使用创建时的经济规则。
