# 旷野油商

Vue 3、TypeScript 和 Phaser 3 开发的单人石油经营游戏。当前版本 v0.5.0 支持教学、独立油田和长期经营模式。

## 在新电脑上启动

建议使用 Node.js 22.22.3 和 pnpm 10.32.1。在终端运行以下命令。

```sh
git clone https://github.com/MiaoQiang9/oil-tycoon.git
cd oil-tycoon
pnpm install --frozen-lockfile
pnpm dev
```

打开 Vite 输出的本地地址，首页选择「开始游戏」进入赤岩镇，或选择「独立局与教学」学习开采。已有进度可从首页继续。点击油田左上角的游戏名称可返回首页。从教学弹窗、本地存档页或独立局顶栏点击「进入小镇」。首次会自动开始随机种子的长期经营，也可以在「模式选择」指定种子。进入赤岩镇后，点击左侧「科技工坊」升级工具，点击中央「拍卖行」竞拍油田，右侧「公告栏」可以查看排名。按 Esc 可从建筑内回到街道。

在工坊里点击架上的设备，木牌星数表示当前等级。右侧报价单展示改装效果、价格和余款。点击「升级」再确认购买，按 Esc 可取消报价。钻探速度升到一级后解锁岩石钻头。独立局与战役分开保存。

长期经营共 25 轮，每五轮换区，依次为赤岩镇、荒漠盆地（浅层油藏）、峡谷油田（岩石密集）、高原矿区（双层硬土）、极地油田（深层油藏与硬土）。在第 5、10、15、20 轮结算时确认前往下一区。所有公司的余额与玩家的科技等级全部保留，新油田需重新施工。余额不足 $2,100 时可以重试本轮或提前结束。第 25 轮结束按余额排名。旧版第五轮终局档可从结算页继续。

进入拍卖行后，先在地图上比较四块油田的星级、开采难度和储量估算，再点击「确认参拍」。地图旗帜与竞买人名牌同色，显示当前领先者和报价。点击「竞拍记录」可回看每次出价。低、中、高难度油田分别以 $500、$400、$300 起拍，给难开采的地块留出更多钻井预算。轮到你时直接点击空地按起拍价出价，或点击对手的地块加价 $100。被抢地的一方立即重新选地。电脑自动行动，每家选定后统一扣租。资金不足以保留 $2,000 并支付起拍价时，自动租用 $100 保底地。

选择「探测」并点击地表，探测员会来回巡查 6 秒。初始范围为左右各 55 米，按油藏中心位置发现整座油藏。黑色表示原油，浅蓝色表示空腔。油面随开采下降，已接通的管道持续工作到油藏耗尽。
首次点击或按键后启用声音。点击油田或小镇顶栏的扬声器，可以分别调整背景音乐、环境音效和操作音效，或一键静音。音量偏好保存在当前浏览器。操作音效包括按钮、场景切换、竞拍、升级、探测、钻井、抽油、装卸、售油和合同提示。暂停会停止机械声，恢复存档不会重播过去的交易。

游戏存档保存在当前浏览器的本地存储中，不随 Git 仓库同步。

## GitHub Pages 部署

[在线试玩](https://miaoqiang9.github.io/oil-tycoon/) · [部署记录](https://github.com/MiaoQiang9/oil-tycoon/actions/workflows/pages.yml)

仓库 Settings → Pages 的 Source 选择 GitHub Actions。推送到 main 后，[工作流](.github/workflows/pages.yml)按锁文件安装依赖，执行类型检查、单元测试、生产构建和 Chrome 子路径测试。全部通过后，仅发布 dist 目录。只改 Markdown 时跳过发布。需要重新部署时，在 Actions 中选择 Deploy game to GitHub Pages → Run workflow → main。

本地先执行 `pnpm build`，再用 `pnpm test:pages` 在 /oil-tycoon/ 下验证。以下 PowerShell 命令可直接检查线上版本，测试使用独立浏览器上下文，不影响个人存档。

```powershell
$env:PAGES_URL = 'https://miaoqiang9.github.io/oil-tycoon/'
pnpm test:pages
Remove-Item Env:PAGES_URL
```

本地开发地址与线上网站的存档互相独立。回滚时在 main 上用 `git revert` 撤销有问题的提交并推送，等待工作流重新发布。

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

查看 [开发方案与验收记录](GAME_PLAN.md) 和 [M4 任务清单](openspec/changes/add-five-round-campaign/tasks.md)。M5 美术与体验优化进行中，已完成油田美术、动画、声音、首轮数值平衡、性能优化和 GitHub Pages 部署验证（9/10）。Chrome、Edge 和 WebKit 回归通过，待 macOS Safari 真机验收。

新局探测 $60、建罐 $120，马车每秒 50 米。建议先买一辆，井口经常满仓时再扩充车队。有储罐时，自动模式在最后 60 秒忽略最低价，优先清仓。旧存档继续使用创建时的经济规则。
