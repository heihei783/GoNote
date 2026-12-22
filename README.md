# GoNote ✨

一个本地优先的**二次元星空风个人记账与私密笔记应用**，支持 **Android / Web** 端完全离线运行。所有账单与笔记默认保存在本机 **SQLite** 数据库中，AI 助手支持端侧直连各大模型厂商 API，开箱即用、无需登录注册、无需部署数据库或后端服务器。

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript)
![Vite](https://img.shields.io/badge/Vite-7-646CFF?logo=vite)
![Capacitor](https://img.shields.io/badge/Capacitor-8-119EFF?logo=capacitor)
![SQLite](https://img.shields.io/badge/SQLite-Local--First-003B57?logo=sqlite)

---

## 📱 界面预览

| 今日手账工作台 | 3D 玻璃文件夹与液态导航栏 | 记账总览与收支趋势 | 极简液态玻璃写作 | 设置与模型配置 |
|---|---|---|---|---|
| ![today hub](docs/screenshots/mobile-dashboard-zh.png) | ![glass folders](docs/screenshots/mobile-folders.png) | ![mobile ledger](docs/screenshots/mobile-ledger.png) | ![create note](docs/screenshots/mobile-create.png) | ![settings zh](docs/screenshots/mobile-settings-zh.png) |

---

## ✨ 功能特性

### 💰 记账与账单分析
- **多账户与自定义分类**：支持自定义资产账户、支出/收入分类，内置结余统计与明细流水
- **可视化趋势与分类扇形图**：支持按**周 / 月 / 年**查看收支柱状图，并内置**支出分类去处**与**收入分类来源**双扇形饼图
- **多格式账单导入**：支持 `.xlsx` / `.xls` / `.csv` / `.json` / `.txt`（兼容微信、支付宝导出账单），自动识别转账收入并过滤余额宝、零钱通、提现等内部资金划转
- **系统「打开方式」导入**：Android 端支持从微信/文件管理器中选择账单文件直接用 GoNote 打开导入
- **数据导出**：支持将本地账单与笔记导出备份

### 📝 今日工作台、玻璃文件夹与备忘提醒
- **今日手账工作台（Today Hub）**：首页聚合日期问候、实时天气、快捷记账/写笔记双入口、本月收支迷你总览、今日与近期备忘提醒（支持一键打勾完成）以及置顶/最近笔记
- **3D 磨砂玻璃文件夹与全屏飞出动效**：文件夹采用三层实体玻璃结构与程序化流体艺术背板；点击文件夹后，内部笔记卡片以错峰弹簧轨迹飞出铺满全屏，关闭时优雅飞回文件夹；从文件夹内新建笔记默认归属当前文件夹
- **极简动态写作与纯文本/Markdown**：悬浮液态玻璃操作栏 + 滑动切换「笔记 / 备忘录」模式 + 单行标签/文件夹胶囊，支持实时渲染与历史内容兼容
- **备忘录定时提醒**：设置提醒时间后，到点自动触发手机通知栏提醒与应用右上角铃铛通知
- **实时定位与天气记录**：支持在写笔记右上角自动附带当前天气与城市，顶部栏点击天气图标可查看定位天气与专属问候语

### 🤖 AI 智能助手（端侧直连）
- **悬浮星灵小球**：支持长按自由拖动，随时点击呼出 AI 助手
- **主流厂商 API 预设**：内置 DeepSeek、OpenAI、Anthropic (Claude)、Google Gemini、Kimi (Moonshot)、通义千问 (Qwen)、智谱 GLM、硅基流动 (SiliconFlow)、OpenRouter、OpenCode Go 及自定义参数
- **模型列表与连通性检测**：支持一键获取厂商可用模型列表，并支持测试当前模型可用性与响应耗时
- **紧跟消息的实时思考框**：在发送消息下方实时刷新推理过程（`reasoning_content` / `thinking`）与工具调用进度；支持失败消息一键重发
- **识图记账与可视化网页渲染**：支持在聊天中上传小票/账单图片自动识别记账；支持调用 `render_visual_view` 在对话中安全渲染交互式 HTML/SVG 图表与消费看板
- **本地工具开关与权限控制**：可在设置页查看并逐项开关 10 个内置 Agent 工具，支持「完全限制（只读）/ 手动确认 / 自动执行」三档权限与长期记忆管理，对话自动注入当前时间与天气环境上下文

### 🎨 使用体验
- **Liquid Glass 液态玻璃底部导航栏**：支持弹性拖拽、按压浮起折射与丝滑切换 Tab
- **Nimbus 轻拟物立体视觉 + 二次元星空背景**：融合星空粒子动态背景、斜向光泽总览卡片、聚焦彩虹流光输入框与日间/夜间渐变扩散切换动效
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
| 可选后端（`apps/backend`） | Go 1.24 + Gin + CloudWeGo Eino | 独立的无状态 AI Advisor HTTP/SSE 服务（当前前端默认直连 LLM，不依赖后端；`VITE_STORAGE_MODE=remote` 对应旧版 CRUD 接口，当前后端未提供） |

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

# 代码检查与单元测试（38 个测试用例，基于 node:sqlite 真实 SQLite 引擎）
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
│   └── backend/                 # 独立可选的 Go / Gin / Eino 无状态 AI Advisor 模块（前端当前不直连）
└── docs/
    ├── MOBILE.md                # 移动端架构与打包说明
    └── screenshots/             # 界面展示截图
```
