# 酶标仪数据分析助手 · PlateLens

在 DeepSeek Harness 的工作台里打开酶标仪 Excel，核对孔位和试剂盒依据，查看标准曲线、逐孔计算和异常原因，再导出工作簿、图和报告。可用模拟数据直接试用。

[DSH 插件市场](https://awesome-dsh-plugin.com/zh/p/gugewang76-ops/dsh-platelens/) · [下载 v0.1.0](https://github.com/gugewang76-ops/dsh-platelens/releases/tag/v0.1.0) · [完整离线包](https://github.com/gugewang76-ops/dsh-platelens/releases/download/v0.1.0/PlateLens-0.1.0-Offline-Kit.zip) · [12 份练习和 6 份空表](https://github.com/gugewang76-ops/dsh-platelens/releases/download/v0.1.0/PlateLens-Examples-0.1.0.zip) · [安装图解](https://github.com/gugewang76-ops/dsh-platelens/blob/main/docs/INSTALL.md) · [详细操作](docs/GUIDE.md) · [公式与限制](METHODS.md) · [数据与隐私](PRIVACY.md) · [验证记录](docs/VERIFICATION.md)

![BCA 标曲、整板布置、异常孔标记与当前样本反算](docs/images/workbench.png)

## 如何使用

### 在「插件市场」安装

1. 在 DSH 打开「插件 → 插件市场」，搜索 **酶标仪** 或 **PlateLens**。已进入[社区公共目录](https://awesome-dsh-plugin.com/zh/p/gugewang76-ops/dsh-platelens/)，无需添加作者索引。
2. 选择 `gugewang76-ops` 的 `dsh-platelens`，点击「安装 → 确认安装」。公共目录从 GitHub Release 下载 0.1.0 预构建包。
3. 从左栏打开「酶标仪数据分析助手」。如果提示刷新，先保存工作。第一次打开会显示 BCA 模拟项目，选择 S01 可核对 2.5 mg/mL。

[查看安装截图和常见问题](docs/INSTALL.md)。已有插件市场的用户完成以上操作即可。下面是其他入口。

### 通过 DSH 的「发现」安装

1. 在 DSH 的插件页启用「实验性插件」中的「自定义插件索引」功能。已经启用时直接进入「发现」。
2. 选择「添加索引源」，粘贴下面的作者索引地址。添加后搜索 `酶标仪`、`PlateLens`、`BCA`、`ELISA`、`CCK-8` 或 `IC50`。
3. 打开「酶标仪数据分析助手 · PlateLens」，确认来源 `gugewang76-ops/dsh-platelens` 并安装。完成后点击「立即启用」。若宿主提示重新加载，请先保存其他工作。从左栏打开插件。

```text
https://raw.githubusercontent.com/gugewang76-ops/dsh-platelens/main/index.json
```

作者索引直接指向固定的 Git 提交，需要能访问 GitHub。读取索引超时时可用[备用索引](https://cdn.jsdelivr.net/gh/gugewang76-ops/dsh-platelens@main/index.json)。若仍无法下载，请使用下方安装包。不同 DSH 配置的索引独立，使用其他社区源时，可检索的内容取决于该源的收录和更新时间。参见 [DSH 插件市场指南](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/user/guide/plugin-market.zh.md)。

### 下载预构建插件包

需要本地安装时，可[下载插件包](https://github.com/gugewang76-ops/dsh-platelens/releases/download/v0.1.0/dsh-platelens-0.1.0.tgz)和[校验文件](https://github.com/gugewang76-ops/dsh-platelens/releases/download/v0.1.0/SHA256SUMS)。Windows DSH 0.3.0-rc.5 可在「插件 → 添加插件」直接粘贴下载的 `.tgz` 文件完整路径，安装后点「立即启用」。无需解压该文件。

也可以在下载目录中运行以下命令。示例使用桌面配置，其他配置请替换 `desktop`。

```sh
dsh plugin --profile desktop add ./dsh-platelens-0.1.0.tgz
```

重载该配置即可看到插件。卸载前先导出正在使用的项目，再到插件页移除，或运行 `dsh plugin --profile desktop remove dsh-platelens`。安装包已包含界面和计算模块，无需自行构建。

### 直接离线使用

需要操作图解、练习表和示范报告时，下载[完整离线包](https://github.com/gugewang76-ops/dsh-platelens/releases/download/v0.1.0/PlateLens-0.1.0-Offline-Kit.zip)和[校验值](https://github.com/gugewang76-ops/dsh-platelens/releases/download/v0.1.0/PlateLens-0.1.0-Offline-Kit.zip.sha256)。完整解压 ZIP 后打开 `快速开始.html`。可以直接打开离线助手，也可以点击「复制插件路径」，粘贴到 Windows DSH「插件 → 添加插件」安装。

[下载 PlateLens.html](https://github.com/gugewang76-ops/dsh-platelens/releases/download/v0.1.0/PlateLens.html) 保存到本机，再用新版 Chromium 浏览器打开。文件内含界面、表格和 PDF 解析、绘图与计算模块。离线版可以使用规则指令和说明书文字提取。调用已配置模型、对话工具和配套技能需要 DSH。

## 先试三个例子

| 进入「实验库」后打开 | 可以验证的结果 | 值得核对的地方 |
| --- | --- | --- |
| BCA 蛋白定量 | 选 S01，板内浓度 500 µg/mL，乘 5 后为 2.5 mg/mL | 选 S11 查看复孔差异，S24 只报告范围 |
| ELISA 定量 | S01 两个稀释倍数均回算至 400 pg/mL | 在分析设置中比较 7 种模型，核对下限、上限和质控品 |
| CCK-8 细胞活力 | 首板 X 系列两平台中点约 4 µM，对照 50% 交点约 5.164 µM | Y 系列未达到对照 50%。在图表页按时间点筛选并叠加独立实验 |

![三次独立实验的剂量响应叠加](docs/images/compare.png)

## 日常分析

- 支持 6、12、24、48、96、384 孔板。可导入 Excel、CSV、TSV、文本和粘贴数据，按实际需要选取多个区域、转置矩阵、映射长表列或匹配主参考通道。
- 以板图、选区、两组示例、批量填充或明确的中文指令整理布局。原始读数、校正值和孔位角色可以切换。每项布板提议先预览再应用。
- 可选 DSH 模型协助阅读描述、说明书选段、布板照片和截图。发送前展示请求，收到提议后仍需核对。数值计算在本地完成。
- 定量支持 BCA、Bradford、ELISA。相对响应支持 CCK-8、MTT、DPPH、LDH。另含双荧光素酶、荧光、化学发光、通用吸光度与时间序列，共 12 类。
- 点击结果定位来源孔，查看背景、参考组、稀释换算和质控原因。可导出带数值单元格及图表快照的 XLSX、CSV、SVG、PNG、可打印的 HTML 报告和可恢复的 JSON 项目。

![实验库和练习表入口](docs/images/library.png)

**保存和复核**　当前项目仅在本次会话内保留。关闭、重载或升级前请保存项目 JSON，并另存原始文件。项目、工作簿及图片可能含敏感标识。示例数据均为模拟。适用于已有常规、低风险、非临床科研读数的整理和分析，未对特定仪器、试剂盒或临床用途做验证。

## 构建

复测 DSH、插件市场或离线包请看[分发与安装测试](docs/DISTRIBUTION.md)。

建议使用 Node.js 24、npm 和 Chromium。若要复现发布包，请检出 `v0.1.0` 标签，在仓库根目录执行以下命令。

```sh
npm ci --ignore-scripts
npm run packaging
```

`lib/client.js` 是 DSH 预构建入口。`build/` 中会生成插件包、单文件离线版和示例压缩包。更多验证方法见[验证记录](docs/VERIFICATION.md)。第三方组件见 [NOTICES.md](NOTICES.md)。

## English

PlateLens is a Chinese-language plate reader analysis workspace for DeepSeek Harness. Load plate matrices or long tables, verify sample assignments, review calibration and response curves, and export spreadsheets, plots and printable reports. The optional DSH assistant shows the request before submission and the proposed changes before applying them. The standalone HTML works locally without a model.

Search for **PlateLens** in the DSH plugin marketplace and select `gugewang76-ops/dsh-platelens`. For a manual install, download the prebuilt `.tgz` from [Releases](https://github.com/gugewang76-ops/dsh-platelens/releases), run the command above for your active profile, then open PlateLens from the sidebar. Save the project JSON before closing the panel. All examples are synthetic. For routine non-clinical data review only.
