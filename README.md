# GoNote ✨

一个本地优先的**二次元星空风个人记账与私密笔记应用**，支持 **Android / Web** 端完全离线运行。所有账单与笔记默认保存在本机 **SQLite** 数据库中，AI 助手支持端侧直连各大模型厂商 API，开箱即用、无需登录注册、无需部署数据库或后端服务器。

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript)
![Vite](https://img.shields.io/badge/Vite-7-646CFF?logo=vite)
![Capacitor](https://img.shields.io/badge/Capacitor-8-119EFF?logo=capacitor)
![SQLite](https://img.shields.io/badge/SQLite-Local--First-003B57?logo=sqlite)

---

## 📱 界面预览

| 记账与收支趋势 | AI 助手与思考过程 | 笔记总览 | 设置与模型配置 |
|---|---|---|---|
| ![mobile ledger](docs/screenshots/mobile-ledger.png) | ![mobile ai](docs/screenshots/mobile-ai.png) | ![mobile dashboard zh](docs/screenshots/mobile-dashboard-zh.png) | ![settings zh](docs/screenshots/mobile-settings-zh.png) |

---

## ✨ 功能特性

### 💰 记账与账单分析
- **多账户与自定义分类**：支持自定义资产账户、支出/收入分类，内置结余统计与明细流水
- **可视化趋势与分类扇形图**：支持按**周 / 月 / 年**查看收支柱状图，并内置**支出分类去处**与**收入分类来源**双扇形饼图
- **多格式账单导入**：支持 `.xlsx` / `.xls` / `.csv` / `.json` / `.txt`（兼容微信、支付宝导出账单），自动识别转账收入并过滤余额宝、零钱通、提现等内部资金划转
- **系统「打开方式」导入**：Android 端支持从微信/文件管理器中选择账单文件直接用 GoNote 打开导入
- **数据导出**：支持将本地账单与笔记导出备份

### 📝 笔记与备忘录提醒
- **紧凑高密度排版**：双列/多列卡片网格，支持置顶、文件夹分组、自定义标签与全文搜索
- **轻量 Markdown 与纯文本**：支持纯文本与 Markdown 编写、实时渲染及历史内容兼容
- **备忘录定时提醒**：新建笔记时可选择「普通笔记」或「⏰ 备忘录提醒」并设置提醒时间，到点自动触发手机通知栏提醒与应用右上角铃铛通知
- **实时定位与天气记录**：支持在写笔记右上角自动附带当前天气与城市，顶部栏点击天气图标可查看定位天气与专属问候语

### 🤖 AI 智能助手（端侧直连）
- **悬浮星灵小球**：支持长按自由拖动，随时点击呼出 AI 助手
- **主流厂商 API 预设**：内置 DeepSeek、OpenAI、Anthropic (Claude)、Google Gemini、Kimi (Moonshot)、通义千问 (Qwen)、智谱 GLM、硅基流动 (SiliconFlow)、OpenRouter、OpenCode Go 及自定义参数
- **模型列表与连通性检测**：支持一键获取厂商可用模型列表，并支持测试当前模型可用性与响应耗时
- **紧跟消息的实时思考框**：在发送消息下方实时刷新推理过程（`reasoning_content` / `thinking`）与工具调用进度；支持失败消息一键重发
- **识图记账与可视化网页渲染**：支持在聊天中上传小票/账单图片自动识别记账；支持调用 `render_visual_view` 在对话中安全渲染交互式 HTML/SVG 图表与消费看板
- **本地工具开关与权限控制**：可在设置页查看并逐项开关 10 个内置 Agent 工具，支持「完全限制（只读）/ 手动确认 / 自动执行」三档权限与长期记忆管理，对话自动注入当前时间与天气环境上下文

### 🎨 使用体验
- **二次元星空动态主题**：内置星空粒子背景、右上角向左下角渐变扩散的日间 / 夜间切换动效、毛玻璃卡片与统一自定义下拉菜单
- **首次启动引导**：新安装首次进入提供 3 步快速配置指引，完成后不再弹出
- **中英文一键切换**：点击即可切换中/英文界面，偏好持久化保存在本机
- **纯本地运行**：打开即用，无登录注册门槛，数据不强制上传云端

---

## 🏗️ 技术栈

| 模块 | 技术选型 | 说明 |
|---|---|---|
| 前端框架 | React 19 + TypeScript + Vite | 单页应用与原生壳 Web 层 |
| 样式与动效 | TailwindCSS v4 | 响应式布局、日夜间主题与星空视觉 |
| Markdown 解析 | `react-markdown` + `xlsx` (SheetJS) | Markdown 渲染与 `.xlsx/.xls` 账单解析 |
| 原生移动壳 | Capacitor 8 | 打包 Android / iOS 应用，使用 `CapacitorHttp` 绕过跨域 |
| 本地存储 | `@capacitor-community/sqlite` / `sql.js` | 真机原生 SQLite，浏览器端 `sql.js` + IndexedDB 持久化 |
| 可选后端（`apps/backend`） | Go + Gin + CloudWeGo Eino | 可选服务端扩展模块（日常移动端与 Web 端无需启动） |

---

## 🚀 快速开始

### 前置要求
- Node.js 18+
- Android Studio / Android SDK（仅打包 Android APK 时需要）

### 本地运行与测试

```bash
cd apps/frontend
npm install

# 启动本地开发服务器
npm run dev

# 代码检查与单元测试（38 个测试用例，覆盖 SQLite 数据层、账单导入、天气与 AI 客户端）
npm run lint
npm test -- --run

# 生产构建
npm run build
```

### 打包 Android APK

```bash
cd apps/frontend
npm run build
npx cap sync android
cd android
./gradlew assembleDebug
```

编译产物位于 `apps/frontend/android/app/build/outputs/apk/debug/app-debug.apk`，也可直接前往 [Releases](https://github.com/heihei783/GoNote/releases) 下载已打包好的安装包。

---

## 📁 项目结构

```text
GoNote/
├── apps/
│   ├── frontend/                # React 前端与 Capacitor 移动端工程
│   │   ├── public/              # 静态资源（含应用图标 app-icon.png）
│   │   ├── src/
│   │   │   ├── components/      # 页面与 UI 组件（Ledger、AiAdvisor、Dashboard、Settings 等）
│   │   │   ├── context/         # 应用上下文
│   │   │   ├── data/            # 本地 SQLite Schema、驱动与数据仓库
│   │   │   ├── i18n/            # 中英文国际化文案
│   │   │   ├── lib/             # 账单导入导出、AI 模型客户端与工具调度
│   │   │   ├── mobile/          # Android/iOS 原生交互与文件打开处理
│   │   │   └── services/        # 本地数据服务封装
│   │   ├── tests/               # Vitest 单元测试
│   │   └── capacitor.config.ts  # Capacitor 配置
│   └── backend/                 # 可选 Go / Gin / Eino 服务端模块
└── docs/
    ├── MOBILE.md                # 移动端架构与打包说明
    └── screenshots/             # 界面展示截图
```
