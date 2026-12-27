# 分发与安装测试

普通用户请看[安装图解](INSTALL.md)。本文记录 0.1.0 发布后如何复测。

## 安装渠道

| 渠道 | 需要的文件 | 通过标准 |
| --- | --- | --- |
| DSH「发现」 | `index.json` | 由 DSH 解析为固定提交，输入中文名称可安装 |
| dshmarket 自定义目录 | 同一份 `index.json` | 能添加目录，能搜到包，选择安装后能从左侧栏打开 |
| dshmarket 公开目录 | 由社区更新的 `plugins.json` | 仅启用公开目录时可检索且能安装。在审核同步结束前不能据作者目录的成功推断本项已通过 |
| DSH「添加插件」 | 原样保留的 `dsh-platelens-0.1.0.tgz` | 本地完整文件路径可安装、启用并打开，包含空格和中文时仍可用 |
| 单文件页面 | `PlateLens.html` | 禁用联网后能打开工作台，DSH 模型功能不可用 |

0.1.0 的 Git 目标是 `9f3a57ba12511bde221f3fc200061f962d39c908`。主分支会继续更新图解和检索信息。索引中的固定提交和发布页的标签应保持一致。更新 GitHub 后，原始文件或镜像可能缓存几分钟甚至更久，请检查响应中的内容和版本。

## Windows 回归测试

运行 `node scripts/windows.mjs plate-sandbox` 前，准备完全隔离的临时配置，当前目录切到该测试主目录。不要在日常配置、已装待测插件或存有个人账号的目录运行。

1. 采用 Windows 完整长路径，保持 DSH、包管理器与浏览器一致。若临时目录使用了 8.3 短名，可通过 PowerShell `(Get-Item -LiteralPath $env:TEMP).FullName` 获取长路径。曾在临时配置中遇到 pnpm 将长短两种拼法识别成不同的虚拟存储目录。
2. 目录名以 `isolated-` 加 8 位小写十六进制字符结尾。设置隔离的 `HOME`、`USERPROFILE`、`APPDATA`、`LOCALAPPDATA`、`PNPM_HOME` 和 npm 缓存。`DSH_HOME` 取测试主目录下的 `dsh`。测试配置 `plate-sandbox` 使用 DSH 基础和 Web 层，测试账号使用虚拟数据，禁用遥测。
3. `PL_DSH_EXE`、`PL_DSH_ENTRY` 分别指向 DSH 运行时和内置 CLI。`PL_PLAYWRIGHT`、`PL_CHROMIUM` 分别指向 Playwright Core 与无头 Chromium。验证使用 Windows DSH 0.3.0-rc.5、Chromium 156。
4. `PL_TEST_INSTALL=catalog` 需要在临时配置预装 dshmarket，并能访问 GitHub。脚本在市场卡片添加作者索引，逐一输入 16 个查询和无关对照词，然后安装，检查依赖声明的提交。脚本使用中文界面。
5. `PL_TEST_INSTALL=file` 需要 `PL_INSTALL_SOURCE` 指向原版安装包的完整路径。脚本先检查 SHA-256，随后通过 DSH 的「添加插件」安装并启用。可预先将包管理器设为离线。便携包的实际测试还将首页复制出的路径交给此入口。
6. 未设置 `PL_TEST_INSTALL` 时为已装插件的启动检查，可用于重启复测。三种模式均需通过模拟 96 孔板、样本数值、单孔标记、图表导出和汇总检查。

测试结束后检查 `passed.txt`、`dose.svg`、截图及退出状态。测试输出留在独立目录内。比较 `lib/client.js`、`index.js`、`src/engine.js`、`src/math.js`、`cordis.patch.yml` 和 `skills/platelens/SKILL.md` 与发布版本的哈希。

## 制作完整离线使用包

准备独立项目副本，使用 Node.js 24 和本仓库的开发依赖。将发布页的三个原件与 `SHA256SUMS`、`dsh-platelens-0.1.0.tgz.sha256` 放在 `build`，先核对哈希。使用 `scripts/export-ui.mjs` 在空目录生成内置模拟数据对应的报告。不要混入实际实验资料。

- `PL_HANDOFF` 指向空的交付目录。输出以 `PlateLens-0.1.0` 为根目录，含快速开始、图解、完整说明、六份示例结果和正式安装包。交付压缩包另附 SHA-256。
- `PL_REPORTS` 指向内置模拟报告目录。`PL_MARKED` 指向独立安装的 `marked@18.0.9` 的 `lib/marked.esm.js`。脚本只处理仓库内受信任的文档。
- 运行 `node scripts/handoff.mjs`。脚本验证原始下载、报告、图片和本地链接，生成清单，并重开 ZIP 校验。
- 单独设置 `PL_QA` 为截图目录，`PL_AXE` 为 axe-core 的 `axe.min.js`，`CHROME` 为测试浏览器，执行 `node scripts/handoff-ui.mjs`。检查禁用外部访问、不同屏宽的布局、目录跳转、保存按钮、校验文件、插件路径和工作台。不能用此测试代替完整的辅助功能评估。
- `scripts/dshmarket.py` 仅用于验证另一种市场目录容器。它的输出保存在 `build/qa/dshmarket`，不应当作可安装的发行包。Windows dshmarket 1.88.8 和 1.89.1 的导入后安装检查未通过。
