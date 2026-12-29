# PlateLens 0.1.0 验证记录

## 范围

所有测试均使用合成数据。对照测试检验的是导入、数学和文件行为。没有导入真实实验或用户数据，没有测试特定商业试剂盒批次、真实远程模型的识别准确率或临床决策性能。

| 项目 | 验证内容 |
| --- | --- |
| 自动化测试 | 173 个 Node 测试，覆盖不同模型、背景、参考组、分母、超量程、版式、单位、导出、预览、错误与撤销 |
| 数学对照 | 使用 SciPy 1.17.1 独立拟合 120 条合成曲线，比较 1,680 个预测点，最大绝对差约 1.94 × 10⁻⁹。对数尺度 t 区间对照最大绝对差约 4.01 × 10⁻⁸ |
| 文件与操作 | Chrome 中 21 个导入和编辑场景，含原版 XLS、XLSX、GB18030、UTF-16、长表、转置、AA 以外列、指定字段、批量与双波长、公式无缓存、PDF 证据、384 孔和时间单位 |
| 输出 | 12 个示例、54 个图表视图。每类在浏览器下载 XLSX、CSV、JSON、SVG 和 HTML，并从 HTML 打印 PDF。另检查 PNG 与整板导出。openpyxl 检查 2,400 个孔、391 行样本结果及 1,266 次数值对照 |
| 压力测试 | 128 块 384 孔板，包括 49,152 个孔和 16,256 个样本组。检查取消、再导出、恢复和末行数值。大文件对可用内存和设备性能有要求 |
| 交互 | 触控、键盘、Ctrl 追加、Shift 扩选、框选和蛇形消歧。390、780、962、1,536 像素宽页面检查及明暗主题。14 种页面或对话框状态通过 axe-core 4.11.0 的 WCAG 2.0 / 2.1 A、AA 自动检查。自动扫描不能替代完整人工无障碍评估 |
| 宿主 | Linux DSH 0.3.0-rc.4 和 rc.5，Windows DSH 0.3.0-rc.5 的临时 Web 配置。安装、加载、侧栏、内置工具、导出及卸载。Windows 使用无界面 Chromium 156 访问本地宿主。未改动日常配置 |
| 模型接口 | 回环地址中的合成模型响应测试文字、多轮澄清、图像重新编码、发送确认、提议预览、应用与撤销。独立离线页面在阻止外部连接时运行 |
| 插件市场 | 公开目录已收录。Windows 的独立测试配置只预装 dshmarket，1.88.8 和 1.89.1 均通过检索、下载、启用和重启检查 |
| 发现 | 由 DSH 的索引解析器检查作者索引格式、安装目标和关键词，在隔离配置中测试添加索引和中英文检索 |

## 发布后的复查

- [社区收录申请 #27270](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/pull/27270) 已合并。北京时间 2026 年 12 月 29 日复查[中文详情页](https://awesome-dsh-plugin.com/zh/p/gugewang76-ops/dsh-platelens/)和公共目录。两个版本的插件市场均在未添加任何作者索引的新配置命中 16 个关键词，含中文全名、酶标仪、PlateLens、BCA、ELISA、CCK-8、蛋白定量和细胞存活率。无关对照词均未命中。
- 通过搜索结果卡片选择安装，验证下载目标为 GitHub Release 0.1.0 的 `.tgz`，两份锁文件中包的 SHA-512 均与发布文件一致。核对安装后的六个关键文件。两次均从左栏进入工作台，验证 96 孔 BCA、CCK-8 单孔点、剂量响应、三曲线叠加、汇总和 SVG 导出。退出并重启宿主，重复打开和导出均通过。
- 在从公共目录安装的插件内导入独立生成的模拟原始文件。BCA 识别超量程标记并关联布板，S01 换算为 2.5 mg/mL。ELISA 读取转置参考通道，模拟 PDF 中提取第 2 页，63 个待分配位置阻止确认。按已知布局标注、核对 4PL 及 1/Y² 权重后 P02 为 80 pg/mL。CCK-8 六板长表得到两个时间点和三次独立实验，首条曲线的两个中点约为 4 与 5.164 µM。分别下载 XLSX、CSV、HTML、JSON 和 SVG，重新读回项目复算。文件分析期间未记录到浏览器对外请求。
- 公开目录静态扫描提示的 `http://schemas.openxmlformats.org` 出现在 [Excel 输出模块](https://github.com/gugewang76-ops/dsh-platelens/blob/v0.1.0/src/output.js)和[图表附件模块](https://github.com/gugewang76-ops/dsh-platelens/blob/v0.1.0/src/figures.js)，用于 XML 命名空间及关系类型。重跑发布版 HTML 的 54 个图表视图、60 次下载和 12 份 PDF，未记录到外部请求或页面报错。测试仅覆盖规定场景。
- 匿名下载 7 个发布附件、索引、图标和 6 张市场截图并校验。通过 DSH 公开作者索引实测 14 个中英文检索词，包含完整中文名和 IC50。
- 在 Windows 临时 Web 配置从「发现」选择「安装」和「立即启用」。安装后的客户端与预先验证的客户端逐字节一致。实际打开模拟项目、检查 24 个单孔散点、导出 SVG 并卸载。见[安装图解](https://github.com/gugewang76-ops/dsh-platelens/blob/main/docs/INSTALL.md)。
- 通过公开 Release 直链和本地 tgz 均可安装。Windows 与 Linux 都在关闭联网安装、带中文与空格的目录中测试了相对路径。Linux 测试网络访问 GitHub 偶有超时，CDN 可读取索引，在这种环境下建议下载后本地安装。
- 在 Windows DSH 0.3.0-rc.5 的两份独立配置中，使用 dshmarket 1.88.8 和 1.89.1 添加作者目录，搜索、确认安装并打开。新版目录在 1.89.1 中命中 16 个查询，无关对照词未命中。测试了单孔点、图表、SVG 与独立实验汇总。两次安装都指向 0.1.0 的同一固定提交。该入口与上面的默认公共目录分开测试。
- 「插件 → 添加插件」输入正式 `.tgz` 文件的完整路径，在 Windows 临时配置中关闭包管理器联网后，安装、启用、重启和 SVG 导出通过。路径包含中文及空格。主程序与计算模块核对一致。
- 在 Windows 上还测试了单独生成的 dshmarket 离线目录。1.88.8 和 1.89.1 可导入并搜索，但安装时拒绝本地文件目标。该测试目录不作为发布附件。离线用户可用上一项的普通插件包，也可直接打开单文件版。
- 恢复发布文件请先检出 `v0.1.0` 标签。主分支还包含补充的安装图解与发布后的测试脚本，页面中的版本号指插件版本。

## 重现

基础流程使用 Node.js 24、npm 11。测试环境包含 Google Chrome 143 和 Python 3.11。将 `CHROME` 指向兼容 Chromium 的可执行文件。全部命令在克隆后的仓库根目录执行，推荐使用独立测试目录。

```sh
npm ci --ignore-scripts
npm run packaging
npm run ui
PL_QA=build/qa/inputs node scripts/input-ui.mjs
QA=build/qa/screens node scripts/inspect.mjs
PL_QA=build/qa/exports node scripts/export-ui.mjs
PL_QA=build/qa/bench node scripts/scale.mjs 128
PL_QA=build/qa/bench node scripts/bulk-ui.mjs
```

运行额外文件测试前，在独立 Python 环境安装 `docs/qa-requirements.txt` 中列出的依赖。

```sh
python3 scripts/fixtures.py build/qa/fixtures
PL_QA=build/qa node scripts/files-ui.mjs
python3 scripts/reference.py
python3 scripts/check-exports.py build/qa/exports
```

将 `PL_AXE` 指向 axe-core 的 `axe.min.js`，再运行 `node scripts/a11y.mjs`，查看输出报告。图像和导出文件均写入测试目录。示例压缩包自检会重新打开所有项目、空表和练习表。

### DSH 宿主

`scripts/host.sh` 用于 Linux 隔离验证。先准备独立的 DSH 和 pnpm，`PL_DSH_MODULES` 指向包含 `@deepseek-ai/dsh` 的 node_modules，`PL_TEMP` 指向可写测试目录。已打包的 tgz 须位于 build。脚本建立新的 HOME 和 DSH_HOME，使用临时端口以及合成凭据。不会引用日常会话。

```sh
bash scripts/host.sh
PL_MARKET=staged bash scripts/discovery.sh
```

`scripts/discovery.sh` 默认验证本地模拟源。发布后设置 `PL_MARKET=public` 和固定的 `PL_COMMIT` 可复查公开作者索引，需要访问 GitHub 和联网安装的环境。还可以加上 `PL_SOURCE=cdn` 检查同源的 CDN 索引。`scripts/windows.mjs` 是 Windows 临时配置的测试入口，要求独立的测试主目录和浏览器路径。日常安装请使用[首页说明](../README.md)。

### 可追溯性

发布包包括预构建的 `lib/client.js`，可在全新检出目录重新执行 `npm ci --ignore-scripts` 和 `npm run build` 后比较。插件没有安装生命周期脚本。通过发布页的 `SHA256SUMS` 核对安装包、离线版和练习包。校验值只能检验文件是否一致，安装前仍应确认发布者和来源。
