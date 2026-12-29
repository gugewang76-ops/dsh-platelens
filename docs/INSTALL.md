# PlateLens 安装图解

## 在 DSH 插件市场安装

已收录至 [dshmarket 公共目录](https://awesome-dsh-plugin.com/zh/p/gugewang76-ops/dsh-platelens/)，**无需添加作者索引**。以下步骤已在 Windows 版 DeepSeek Harness 0.3.0-rc.5 的独立测试配置中使用插件市场 1.88.8 和 1.89.1 验证。

1. 打开「插件 → 插件市场」。保持默认来源，输入 **酶标仪** 或 **PlateLens**。普通搜索即可。
2. 在 `gugewang76-ops` 发布的 `dsh-platelens` 卡片上点击 **安装**。展开弹窗里的「安装命令」可查看来源，0.1.0 对应 [GitHub Release 预构建包](https://github.com/gugewang76-ops/dsh-platelens/releases/download/v0.1.0/dsh-platelens-0.1.0.tgz)。核对后点 **确认安装**。
3. 显示「已安装」后，从左栏打开「酶标仪数据分析助手」。如提示刷新，请先保存当前工作。如果安装窗口显示「立即启用」，请点击它。

![在默认市场搜索酶标仪，结果卡片右上角显示安装按钮](images/public-market.png)

首次打开会显示 96 孔 BCA 模拟项目。选择 S01，结果应为 **2.5 mg/mL**。进入「实验库」可以切换示例，点击「导入数据」可以加载自己的表格。退出或刷新前请使用「保存项目」下载项目文件。

### 如何理解安装窗口的扫描提示

安装前请核实发布者和下载来源。市场的静态扫描可能标出 `http://schemas.openxmlformats.org`。PlateLens 0.1.0 在生成 Excel 工作簿时用这些字符串标识 XML 命名空间和文件内部关系。该版本的离线导出测试覆盖 12 个示例，浏览器未向外部发起请求。在线安装需要下载插件，可选 DSH 模型会在确认后接收预览中的材料。详见[数据与隐私](../PRIVACY.md)。

### 搜索没有结果时

先清除筛选，回到「插件市场 → 发现」，刷新后重新搜索。可在[中文详情页](https://awesome-dsh-plugin.com/zh/p/gugewang76-ops/dsh-platelens/)核对作者和名称。网络无法访问 GitHub 时，使用下方的本地安装方式。若当前环境只有 DSH 自带的「发现」，使用下一节的方法。

只有在需要备用来源时，才需打开「插件 → 已安装 → 插件市场」卡片，展开「查看插件市场版本与设置 → 高级 → 插件目录 → 添加目录」。粘贴下方作者索引地址并选择「添加」，再回到「插件市场」选择「全部来源」并搜索。

```text
https://raw.githubusercontent.com/gugewang76-ops/dsh-platelens/main/index.json
```

![在插件市场的高级设置中添加备用作者目录](images/catalog-directory.png)

![使用备用目录时插件卡片会注明作者索引](images/catalog-results.png)

## 使用 DSH 自带的「发现」

1. 打开 DSH 的「插件」。如果没有「发现」，在「实验性插件」中启用「自定义插件索引」。
2. 进入「发现」，选择「添加索引源」。粘贴下面这行，点击「添加」。

```text
https://raw.githubusercontent.com/gugewang76-ops/dsh-platelens/main/index.json
```

3. 回到搜索框输入 `酶标仪` 或 `PlateLens`。也能用 `BCA`、`ELISA`、`CCK8`、`CCK-8`、`IC50` 等关键词查找。

![输入酶标仪后出现的 PlateLens 条目](images/market-search.png)

### 在「发现」中安装并启用

展开条目核对发布者 `gugewang76-ops`、包名 `dsh-platelens` 和版本 `0.1.0`。选择「安装」，在确认窗口复核仓库和版本。0.1.0 的固定提交为 [9f3a57b](https://github.com/gugewang76-ops/dsh-platelens/commit/9f3a57ba12511bde221f3fc200061f962d39c908)。

安装完成后，在成功窗口点击 **立即启用**。如宿主需要刷新，先保存其他工作。

![安装成功后点击立即启用](images/market-get.png)

左栏出现「酶标仪数据分析助手」后，点击它打开工作台。若之前关闭了安装成功窗口，回到「插件 → 已安装」确认已启用，必要时重载该配置。

![已启用时，左栏会显示酶标仪数据分析助手](images/market-installed.png)

## 用模拟数据验收

初次打开会显示 BCA 的模拟 96 孔板。选择 S01，应看到 2.5 mg/mL。进入「实验库」打开 CCK-8 示例，切换到「图表」，勾选「显示单孔」。选择「导出图表」后下载 SVG，可以检查文件中是否保留空心单孔点和两种中点标记。

![Windows 隔离配置打开的 CCK-8 模拟图](images/dose.png)

## 网络或环境受限时

**索引无法读取**　先确认地址没有空格，必要时改用下列同一文件的 CDN 地址。两者选一个即可。CDN 可能有缓存，核对版本后再安装。

```text
https://cdn.jsdelivr.net/gh/gugewang76-ops/dsh-platelens@main/index.json
```

**能检索但安装时无法连接 GitHub**　索引负责检索，下载固定版本还需访问 GitHub。可在能访问 GitHub 的设备下载 [0.1.0 插件包](https://github.com/gugewang76-ops/dsh-platelens/releases/download/v0.1.0/dsh-platelens-0.1.0.tgz)和[校验文件](https://github.com/gugewang76-ops/dsh-platelens/releases/download/v0.1.0/SHA256SUMS)，将原文件拷到仪器电脑。插件安装包不用解压。

在 Windows PowerShell 中切到下载目录，检查文件哈希。

```powershell
Get-FileHash -Algorithm SHA256 -LiteralPath .\dsh-platelens-0.1.0.tgz
```

0.1.0 插件包的 SHA-256 如下。

```text
ead0256060f526b0a16e8731e270558ee9000094df7ff7cd6f21d564f00096f2
```

### 直接在界面中安装本地文件

核对后打开 **插件 → 添加插件**，粘贴 `dsh-platelens-0.1.0.tgz` 文件的完整路径，保留扩展名。Windows 可先在文件管理器中复制文件地址，粘贴后检查首尾是否带有多余的引号。点击「安装」，确认名称和版本后点「立即启用」。从左栏打开即可。此操作已经在 Windows DSH 0.3.0-rc.5 使用含中文和空格的路径验证。

`.tgz` 是单个 DSH 插件包。「插件市场 → 导入离线包」用于包含目录清单的市场专用压缩包，格式不同。若下载了完整使用包 ZIP，先解压 ZIP，再选择其中「发布」文件夹内的 `.tgz`。

### 也可以使用命令行

选择实际使用的 DSH 配置。示例中的 `desktop` 代表桌面配置。命令行安装需能调用 DSH 和其包管理工具。Windows 和 Linux 都已使用隔离配置验证相对路径安装。

```sh
dsh plugin --profile desktop add ./dsh-platelens-0.1.0.tgz
```

**希望直接使用**　可下载 [PlateLens.html](https://github.com/gugewang76-ops/dsh-platelens/releases/download/v0.1.0/PlateLens.html)，带到目标设备，以新版 Chromium 浏览器打开。具备工作台与离线分析功能，不能调用 DSH 模型。切记在关闭页面前保存项目 JSON。

[练习数据与模板](https://github.com/gugewang76-ops/dsh-platelens/releases/download/v0.1.0/PlateLens-Examples-0.1.0.zip) · [操作手册](GUIDE.md) · [公式和限制](../METHODS.md) · [隐私说明](../PRIVACY.md) · [中文市场详情页](https://awesome-dsh-plugin.com/zh/p/gugewang76-ops/dsh-platelens/)
