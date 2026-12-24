# GoNote ✨

一个本地优先的**二次元星空风个人记账与私密笔记应用**，支持 **Android / Web** 端完全离线运行。所有账单与笔记默认保存在本机 **SQLite** 数据库中，AI 助手支持端侧直连各大模型厂商 API，开箱即用、无需登录注册、无需部署数据库或后端服务器。

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript)
![Vite](https://img.shields.io/badge/Vite-7-646CFF?logo=vite)
![Capacitor](https://img.shields.io/badge/Capacitor-8-119EFF?logo=capacitor)
![SQLite](https://img.shields.io/badge/SQLite-Local--First-003B57?logo=sqlite)

---

## 📱 界面预览

| 记账明细（三段滑屏） | 今日手账工作台 | 3D 玻璃文件夹 | 极简悬浮 AI 对话 | 设置与安全备份 |
|---|---|---|---|---|
| ![mobile ledger](docs/screenshots/mobile-ledger.png) | ![today hub](docs/screenshots/mobile-dashboard-zh.png) | ![glass folders](docs/screenshots/mobile-folders.png) | ![mobile ai](docs/screenshots/mobile-ai.png) | ![settings zh](docs/screenshots/mobile-settings-zh.png) |

---

## ✨ 功能特性

### 💰 记账与账单分析
- **三段滑屏清爽分层**：拆分为「明细 / 统计 / 管理」三大视图并支持左右滑屏切换——明细页专注流水，统计页专注趋势/扇形图/日历热力与 AI 复盘，管理页集中处理预算、账户分类与导入导出
- **月度预算与超支预警**：支持设置本月总预算与支出分类上限，消费超 80% 预警、超 100% 红条提示，首页工作台实时同步剩余额度
- **一键常用账 & 定期自动入账**：内置高频消费快捷芯片，支持自定义固定收支模板并按月指定日期自动入账
- **手机端左滑删除与撤销**：流水列表支持原生手感左滑删除，并附带即时「撤销」回滚余额
- **多格式账单导入与导出**：支持 `.xlsx` / `.xls` / `.csv` / `.json` / `.txt`（兼容微信、支付宝账单）及 Android 系统「打开方式」直接导入

### 📝 今日工作台、玻璃文件夹与手账日历
- **今日手账工作台（Today Hub）**：首页将日期（点击直达手账日历）、实时天气、一行式「随手速记」胶囊（一键存闪念笔记或交由 AI 记账）、本月收支预算卡、今日待办与置顶最近精简排布
- **手账日历与消费热力图**：按月以热力色块展示每日支出与笔记圆点，点击任意一天查看当日全部账单、笔记与天气
- **3D 磨砂玻璃文件夹与全屏飞出动效**：点击文件夹后笔记卡片错峰飞出铺满全屏，按系统返回键或关闭按钮时优雅飞回；从文件夹内新建笔记默认归属当前文件夹
- **交互式待办清单与定时提醒**：笔记支持 `- [ ]` 复选框预览态直接点击勾选持久化；备忘录到点触发手机通知栏提醒

### 🤖 AI 智能助手（端侧直连）
- **极简悬浮星空对话界面**：无框悬浮对话流 + 一体化液态玻璃输入胶囊 + 呼吸星灵球，支持长按拖动并自动磁吸贴边、静止轻收不挡视野
- **随角色动态变化的开场白与人设**：内置「星灵小管家 · 傲娇元气」「毒舌损友」「赛博搭子」「深夜树洞」及自定义人设，开场白与回复风格随人设同步切换
- **主流厂商 API 预设与模型检测**：内置 DeepSeek、OpenAI、Anthropic (Claude)、Google Gemini、Kimi、Qwen、GLM、SiliconFlow、OpenRouter、OpenCode Go，支持获取模型列表与一键测速
- **实时思考过程、识图记账与 AI 月度复盘**：紧跟消息展示实时推理与工具进度；支持上传小票/账单截图自动记账、生成本月手账复盘卡片及对话内安全渲染交互式 HTML/SVG 看板
- **细粒度工具权限控制**：支持逐项开关 10 个内置本地 Agent 工具与「只读 / 手动确认 / 自动执行」三档策略

### 🔒 隐私安全、备份与原生安卓体验
- **原生安卓返回栈与全站滑屏**：侧滑/按返回键优先逐层关闭弹窗、抽屉与全屏文件夹，主 Tab 根目录双击防误退；支持全站主 Tab（记账 ↔ 首页 ↔ 文件夹 ↔ 设置）流畅左右滑屏
- **全站统一聚焦搜索**：顶部一键搜索所有笔记正文、账单商户/金额与文件夹
- **本地 PIN 隐私锁 & `.gonote` 加密全量备份**：支持 4~6 位数字启动锁屏；支持整库导出（含账单、笔记、文件夹、标签、预算、模板与提醒）与去重合并恢复，可选 **AES-256-GCM + PBKDF2** 密码加密
- **Liquid Glass 视觉 + 触觉反馈 + 离线图标**：液态玻璃导航栏与顶部胶囊、接入 `@capacitor/haptics` 轻震动反馈、图标字体完全内置离线打包，零外网依赖也能稳定显示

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

# 代码检查与单元测试（45 个测试用例，基于 node:sqlite 真实 SQLite 引擎）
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
