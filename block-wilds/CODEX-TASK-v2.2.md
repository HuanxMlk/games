# Codex 任务：方块荒野 v2.2 iPhone 主屏幕横屏修改

> 2026-12-06 Claude 编写。来源：用户在 iPhone Safari 上「添加到主屏幕」后横屏打开的截图（`ACCEPTANCE.md` 第 13 节）。
> 用户授权：自主完成，不用中途提问。技术约束同第二版（`file://` 可玩、无模块、无外部资源、全中文、物体 id 只追加）。

## 要改的

### P1-1 画布被压扁（同时导致「字体不对」）
**现象**：主屏幕横屏打开后，整个画布被竖向压扁约一半。树、人物、物品栏格子、小地图都变成扁的。HUD 和标题「方块荒野」是画在画布上的字，也跟着被压扁，看起来像换了一种字体。DOM 上的按钮（背包、暂停、翻滚、捡石子）字体正常。标题页上「Block Wilds」被菜单面板挡住。

**原因**（已在内置浏览器复现）：`render.js:5-13` 的 `resize()` 只在 `resize` 事件和 `devicePixelRatio` 变化时运行（`render.js:20-21`、`render.js:269`）。iOS 主屏幕网页 App 启动或转屏时，`resize` 事件发出时 `canvas.clientHeight` 还是竖屏的旧值（约 870），之后布局变成横屏（约 430）却不会再发事件。于是画布位图按 932×873 画，CSS 却把它塞进 932×430，竖向压扁约 2 倍。截图里物品栏格子宽高比 2:1、小地图 2:1，都对得上。`hud.js:255` 按旧高度判断成非紧凑标题布局，所以「Block Wilds」掉到菜单后面。

**改法**：
1. `G.render` 开头，除了比较 `dpr`，也比较 `canvas.clientWidth/clientHeight` 和 `view.width/height`。不一致就调用 `resize()`。触屏和键鼠都适用（键鼠用的是 `innerWidth/innerHeight`，也一起比较）。每帧读两次 `clientWidth` 的开销可以忽略。
2. `resize()` 末尾同时调用 `G.refreshSettingsLayout?.()`。`settings.js:25` 的紧凑缩放用的是 `innerHeight`，也要跟着刷新。注意不要形成循环：`apply()` 只调 `touchResized`，不调 `resizeGame`。
3. 加监听 `orientationchange` 和 `pageshow`，触发时 `requestAnimationFrame` 后再调用一次 `resize()`，作为保险。

### P2-2 操作说明排版
**现象**（第三张截图）：触屏横屏下面板只有 385px 宽（`style.css` 里 `.instructions` 是 `min(385px,92vw)`，再乘以 0.9 的缩放）。左右两列各占一半，右列长句折成 2–3 行，左列又空出一大片。11 条要滚动才能看完。面板背景半透明，后面画布上的「方块荒野」大字透出来。

**改法**：
1. `.instructions` 宽度改为 `min(720px,95vw)`。
2. 每条改成一张小卡片：`<div class="control-item"><dt>动作</dt><dd>做法</dd></div>`（`dl` 里可以用 `div` 包 `dt`/`dd`）。卡片里动作在上，13px、颜色 `#b9c4d5`；做法在下，14px、金色 `#ffc857`。卡片用 `#151d2c` 底、`1px #3a4560` 边、6px 内边距。
3. `.control-list` 改成 `grid-template-columns:repeat(2,minmax(0,1fr)); gap:6px`。宽度小于 520px 时变成一列。iPhone 横屏（约 932×430）下 11 条要能一屏看完不用滚动（两列 6 行）。键鼠说明也用同样的卡片，8 条两列 4 行。
4. 触屏文案缩短，每条在两列布局里最多两行：

| 动作 | 做法 |
|---|---|
| 移动 | 左下摇杆，或点地面 |
| 采集 / 攻击 | 点目标，或按住右下动作键（白框是目标） |
| 放置 | 选中物品后点地面，或点「放下」 |
| 打开箱子 / 工作台 | 点它 |
| 吃 / 包扎 | 点「吃」「包扎」，或点自己 |
| 拆除建筑 | 长按自己的建筑 |
| 切换物品 | 点物品栏 |
| 切换物品栏行 | 在物品栏上左右滑 |
| 丢弃物品 | 长按物品栏格子 |
| 连续建造 | 长按空地，再拖出一排 |
| 背包 / 地图 / 暂停 | 右上「背包」/ 点小地图 / ⏸ |

5. 底部提示（`ui.js:408`）：已经是主屏幕模式（`navigator.standalone===true` 或 `display-mode: standalone`）时，不显示「添加到主屏幕」那半句，只留静音提示。
6. 画布上的标题 logo（`hud.js:253-262`）只在标题菜单打开时画（`G.panels.mode==='title'`）。打开存档、操作说明、新世界等子面板时不画，避免透出来。

### P2-3 主屏幕图标打开的是调试地址
**现象**：截图里物品栏下面有「帧率 60 · main · 109.1, 117.4 · 世界秒 20」，这一行只在 `?debug=1` 时出现（`hud.js:343`）。说明用户添加到主屏幕时的网址带着 `?debug=1`，主屏幕 App 每次都以调试模式启动。

**改法**：
1. 加 `manifest.webmanifest`：`name` 方块荒野、`short_name` 方块荒野、`start_url` `./index.html`、`display` `standalone`、`background_color` 和 `theme_color` 都是 `#0d1018`。在 `index.html` 里用 `<link rel="manifest">` 引用。`file://` 打开时浏览器会忽略它，不影响本地玩。iOS 16.4 以后会按 `start_url` 打开，以后添加到主屏幕就不会带上调试参数。
2. 加一个 180×180 的 `apple-touch-icon`。用画布在运行时生成不行，iOS 要的是静态文件，所以做一张 PNG：深色底，中间放第一版的草地方块或镐子像素图，放大 8 倍以上，不加文字。生成脚本不要提交，只提交 PNG。
3. `README` / `HANDOFF.md` 写明：已经带调试参数添加的图标要删掉，从不带 `?debug=1` 的网址重新添加。

## 自测
1. 内置浏览器开到 932×430，执行 `G.setTouchMode(true)`。然后手动把 `G.view.height` 和 `canvas.height` 改成竖屏值（873），模拟 iOS 的旧尺寸。下一帧应该自动恢复：`G.view.height===canvas.clientHeight`，画面不扁，标题页「Block Wilds」在菜单上方可见。
2. 视口在 430×932 和 932×430 之间来回切 5 次，每次 `view` 都和 `clientWidth/clientHeight` 一致。键鼠模式改窗口大小也一致。
3. 932×430 触屏模式打开操作说明：两列卡片，11 条不用滚动全部可见，没有一条超过两行，背后看不到「方块荒野」大字。再开 700×400 和 500×400 各截一张，后者应变成一列，也要整齐。
4. 键鼠模式（1280×800）操作说明：8 条两列，好看。
5. `?debug=1` 和不带参数都能正常进入；`file://` 双击 `index.html` 没有因为 manifest 报错。
6. 回归：触屏点树砍树、物品栏滑动、暂停菜单、背包；键鼠砍树 → 合成 → 放置。控制台 0 报错。

## 交付
- 在 `V2-NOTES.md` 末尾加一段「v2.2 iPhone 主屏幕横屏修改」，逐条写结果。
- 单独提交一次：`v2.2 iPhone 主屏幕横屏修改`。**不要推送**，Claude 复验后再推送。
