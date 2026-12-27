# PlateLens 安装图解

选择下面任意一个入口即可。图解使用 Windows 版 DeepSeek Harness 0.3.0-rc.5 的独立测试配置。截图中的 **作者索引** 由插件作者维护。社区公开目录的内容由该社区管理，[查看收录进度](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/pull/27270)。

## 已有「插件市场」页签

1. 先在「插件 → 插件市场」搜索 `酶标仪` 或 `PlateLens`。如果已有来自 `gugewang76-ops` 的 `dsh-platelens`，直接进入第 3 步。
2. 搜不到时，切到「插件 → 已安装」，打开「插件市场」卡片。在插件详情下方展开「查看插件市场版本与设置」和「高级」，找到「插件目录 → 添加目录」。粘贴以下地址，点击「添加」。第一次添加会显示读取到 1 个插件。

```text
https://raw.githubusercontent.com/gugewang76-ops/dsh-platelens/main/index.json
```

![在插件市场的高级设置里粘贴作者目录地址](images/catalog-directory.png)

3. 回到「插件市场」，选择「全部来源」或该作者目录。输入 `酶标仪`，核对包名、作者与版本，点击「安装 → 确认安装」。显示「已安装」后从左侧栏打开。若宿主提示刷新，先保存工作。

![在 dshmarket 中以中文查到 dsh-platelens，标签显示作者索引](images/catalog-results.png)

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

[练习数据与模板](https://github.com/gugewang76-ops/dsh-platelens/releases/download/v0.1.0/PlateLens-Examples-0.1.0.zip) · [操作手册](GUIDE.md) · [公式和限制](../METHODS.md) · [隐私说明](../PRIVACY.md) · [社区收录进度](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/pull/27270)
