# 方块荒野 Block Wilds —— 交接说明

## 背景
- 用户在 `games/` 仓库里收集 Claude 做的小游戏，每个游戏一个文件夹，`games/README.md` 里有总表。用户说中文，喜欢直接动手做出来再看效果。
- 上一个作品 `maze-tanks`（迷宫坦克）用户觉得单调，于是想要一个"平面版方块沙盒"：**俯视角**（从上往下看），不是横版侧视。
- 分工：Claude 负责设计和验收，**Codex 负责写代码**。

## 现在的状态（2026-12-05）
| 文件 | 内容 |
|---|---|
| `DESIGN.md` | 完整设计文档：玩法、数值表、配方、生物、画面、UI、代码架构、存档、里程碑、第 13 节验收清单。**以磁盘上的最新版为准**（可能被用户或 Codex 改过） |
| `index.html`、`style.css`、`js/*.js` | Codex 按设计实现的游戏，纯静态文件，打算双击 `index.html` 直接玩 |
| `ACCEPTANCE.md` | 验收报告：第 1–5 节是第一轮（15 ✅、1 ⚠️），第 6 节是 Codex 修复后的回归验收（全部通过） |
| `../README.md` | 已有方块荒野这一行 |
| `../.claude/launch.json` | 本地静态服务器配置（名字 `block-wilds`，端口 8765，在 `games/` 目录下启动），用内置浏览器测试时要用它 |

## 进度
- 第一轮验收（ACCEPTANCE.md 第 1–5 节）发现的 Bug 已由 Codex 修完。
- **第二轮回归验收已完成（ACCEPTANCE.md 第 6 节）**：9 个 Bug、6 条设计偏差全部修复，回归无新问题，控制台 0 报错。夜晚影团现在会主动来袭。

## 已确认
- 整个 `games/` 文件夹放在 GitHub 公开仓库 **HuanxMlk/games**（main 分支），用户想在手机上也能开发。提交用 GitHub 的 noreply 邮箱署名；仓库公开，不要写进本机绝对路径或个人信息。
- 已开 GitHub Pages（main 分支根目录），推送后约 1 分钟自动更新：在线玩 https://huanxmlk.github.io/games/block-wilds/ ，已实测能进游戏。
- 用户的 Mac **没有装 Chrome**，默认浏览器是 Safari。
- 2026-12-05 用户在 Safari 里直接打开 `index.html`（file://）实测：能正常玩，存档也能用。
- 验收截图 `acceptance-shots/` 已按用户要求删除（移到了废纸篓）。

## 下一步（都是可选的）
- ACCEPTANCE.md 第 4 节和第 6 节末尾的体验优化：第 1 晚难度、面板字号、夜晚亮度、大地图矿点。要做的话交给 Codex。
