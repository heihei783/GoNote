# GoNote 📝✨

一个本地优先的**二次元星空风个人记账与私密笔记应用**，支持 **Android / Web** 端离线运行，前端使用 **React 19 / Vite / TailwindCSS v4 / Capacitor 8**，并可选搭配 **Go / Gin / Eino** 后端。

![License](https://img.shields.io/badge/license-MIT-blue.svg)
![Go](https://img.shields.io/badge/Go-1.21+-00ADD8?logo=go)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-15+-336791?logo=postgresql)

## ✨ 功能特性

### 笔记
- 📝 使用**富文本编辑器**（Quill）创建、编辑、删除笔记
- 📌 置顶 / 取消置顶重要笔记
- 🏷️ 用标签归类（一篇笔记可挂多个标签）
- 📁 按文件夹分组
- 🔍 全文搜索
- 📄 支持 Markdown

### 文件夹与标签
- 创建、编辑、删除文件夹，可自定义图标与颜色
- 创建、编辑、删除标签，带取色器
- 查看某个文件夹内的全部笔记

### 记账与账单分析
- 💰 **多账户与自定义分类**：支持自定义资产账户、支出/收入分类，内置结余统计与明细流水
- 📊 **可视化收支趋势**：按周 / 月 / 年展示收入与支出对比柱状图与明细
- 📥 **多格式账单导入**：支持 `.xlsx` / `.xls` / `.csv` / `.json` / `.txt`（兼容微信/支付宝导出账单），自动识别转账收入并过滤余额宝/零钱通/提现等内部资金划转；Android 端支持通过系统「打开方式」直接导入账单
- 📤 **数据导出**：支持本地账单与笔记数据导出备份

### AI 智能助手（端侧直连）
- 🤖 **悬浮星灵小球**：支持长按自由拖动，随时呼出 AI 财务与生活洞察助手
- 🔌 **多厂商 API 预设**：内置 DeepSeek、OpenAI、Anthropic (Claude)、Google Gemini、Kimi (Moonshot)、通义千问 (Qwen)、智谱 GLM、硅基流动 (SiliconFlow)、OpenRouter、OpenCode Go 及自定义参数
- 🧪 **模型列表与连通性检测**：支持一键获取厂商可用模型列表，并支持检测指定模型是否可用及响应耗时
- 🧠 **实时思考过程框**：展示模型推理过程（`reasoning_content` / `thinking`）、工具调用与返回状态；支持失败消息一键重发
- 🛠️ **工具调用与权限控制**：支持自然语言记账、删账、新建/润色笔记，提供「完全限制（只读）/ 手动确认 / 自动执行」三档写入权限与 4 套二次元人设预设

### 使用体验
- ✨ **二次元星空动态主题**：支持日间 / 夜间模式切换、星空粒子动画、毛玻璃卡片与统一自定义下拉菜单
- 🔔 所有操作都有 Toast 提示与二次确认弹窗
- 📱 响应式布局（桌面侧边栏 + 移动端底部导航）
- 🌐 中英文一键切换（点击切换，默认跟随系统语言，选择持久化在本机）

### 认证
- 基于 JWT 的认证
- 用户注册与登录
- 个人资料管理，支持头像

---

## 🏗️ 技术栈

### 后端（`apps/backend`）
| 技术 | 用途 |
|------------|---------|
| Go 1.21+ | 语言 |
| Gin | HTTP 框架 |
| GORM | ORM |
| PostgreSQL | 数据库 |
| JWT | 认证 |
| MinIO | 对象存储（头像、图片） |
| Zap | 结构化日志 |

### 前端（`apps/frontend`）
| 技术 | 用途 |
|------------|---------|
| React 19 | UI 库 |
| Vite | 构建工具 |
| TypeScript | 类型安全 |
| TailwindCSS v4 | 样式 |
| ReactQuill | 富文本编辑器 |
| react-markdown | Markdown 渲染 |
| react-hot-toast | 消息提示 |
| Axios | HTTP 客户端（`remote` 模式） |
| `xlsx` (SheetJS) | `.xlsx` / `.xls` 表格账单解析 |
| Capacitor 8 | 原生壳：同一份 Web 代码打包成 Android / iOS 应用（含 `CapacitorHttp` 绕过跨域） |
| SQLite（端上） | 本地数据库：真机 `@capacitor-community/sqlite`，浏览器 `sql.js` |

---

## 📁 项目结构

```
simple-note-app/
├── apps/
│   ├── backend/                 # Go API 服务
│   │   ├── cmd/api/            # 入口
│   │   ├── config/             # 配置加载
│   │   ├── internal/
│   │   │   ├── dto/            # 数据传输对象
│   │   │   ├── handlers/       # HTTP 处理器
│   │   │   ├── middleware/     # 认证、CORS、限流
│   │   │   ├── models/         # GORM 模型
│   │   │   ├── repository/     # 数据库层
│   │   │   └── services/       # 业务逻辑
│   │   ├── migrations/         # SQL 迁移脚本
│   │   └── pkg/                # 工具（jwt、password、logger）
│   │
│   └── frontend/               # React 应用（同时是 Android / iOS 应用）
│       ├── src/
│       │   ├── components/     # React 组件（含 BottomNav 移动端导航）
│       │   ├── context/        # 认证与通知 Context
│       │   ├── data/           # 本地数据层：schema.sql、vault、drivers、media、seed
│       │   ├── hooks/          # 自定义 Hook
│       │   ├── lib/            # Axios 配置、离线头像、富文本摘要
│       │   ├── mobile/         # 原生壳初始化（状态栏/键盘/返回键）
│       │   ├── services/       # local（SQLite）与 remote（Go API）双实现 + 门面
│       │   └── types/          # TypeScript 类型
│       ├── tests/              # 数据层契约测试（真实 SQLite）
│       ├── capacitor.config.ts # 原生壳配置
│       └── index.html
│
├── package.json                # monorepo 配置
└── README.md
```

---

## 📱 移动端（本地优先）

现在这套前端**不依赖后端也能跑**：数据默认写进手机本机的 SQLite 文件，账户是本机账户（PBKDF2 加盐哈希），附件存在 app 私有目录。同一份代码用 Capacitor 打包成 Android / iOS 应用。

```bash
cd apps/frontend
npm install

# 浏览器里跑（数据存在 IndexedDB 承载的 SQLite 里，刷新不丢）
npm run dev
npm run test        # 35 个单元测试（含 SQLite 数据层契约测试、账单导入与 AI 客户端测试）

# 打包成原生应用（需 Android Studio / Xcode）
npx cap add android && npm run cap:android
npx cap add ios     && npm run cap:ios
```

- 演示账号：`demo@gonote.app` / `demo123`（首次启动自动创建，`VITE_SEED_DEMO=0` 关闭）
- 想回到「调 Go 后端」的老模式：`VITE_STORAGE_MODE=remote` + `VITE_API_URL=...`
- 架构、数据库 schema、与后端的行为差异、真机打包步骤、已知限制：见 **[docs/MOBILE.md](docs/MOBILE.md)**

| 记账与收支趋势 | AI 助手与思考过程 | 笔记总览 | 设置与模型配置 |
|---|---|---|---|
| ![mobile ledger](docs/screenshots/mobile-ledger.png) | ![mobile ai](docs/screenshots/mobile-ai.png) | ![mobile dashboard zh](docs/screenshots/mobile-dashboard-zh.png) | ![settings zh](docs/screenshots/mobile-settings-zh.png) |

---

## 🚀 快速开始

### 前置要求
- Go 1.21+
- Node.js 18+
- PostgreSQL 15+
- （可选）MinIO，用于图片上传

### 1. 克隆并安装依赖

```bash
git clone <repository-url>
cd simple-note-app

# 安装前端依赖
npm install
```

### 2. 初始化数据库

```bash
# 创建数据库
createdb gonote

# 执行迁移
psql -d gonote -f apps/backend/migrations/001_create_users.sql
psql -d gonote -f apps/backend/migrations/002_create_folders.sql
psql -d gonote -f apps/backend/migrations/003_create_tags.sql
psql -d gonote -f apps/backend/migrations/004_create_notes.sql
psql -d gonote -f apps/backend/migrations/005_create_note_tags.sql
psql -d gonote -f apps/backend/migrations/006_create_note_images.sql
```

### 如果报错

```bash
connection to server on socket "/var/run/postgresql/.s.PGSQL.5432" failed
```

### 试试下面这些命令（确认 postgres 用户存在）

```bash
psql -h localhost -U postgres -d gonote -f 001_create_users.sql
psql -h localhost -U postgres -d gonote -f 002_create_folders.sql
psql -h localhost -U postgres -d gonote -f 003_create_tags.sql
psql -h localhost -U postgres -d gonote -f 004_create_notes.sql
psql -h localhost -U postgres -d gonote -f 005_create_note_tags.sql
psql -h localhost -U postgres -d gonote -f 006_create_note_images.sql
```

### 3. 配置环境变量

```bash
cd apps/backend
cp .env.example .env
# 按实际情况修改 .env
```

**`.env` 配置说明：**
```env
# 服务
PORT=8080
GIN_MODE=debug

# 数据库
DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=yourpassword
DB_NAME=gonote

# JWT
JWT_SECRET=your-super-secret-key-here
JWT_EXPIRY_MINUTES=4320

# MinIO（可选）
MINIO_ENDPOINT=localhost:9000
MINIO_ACCESS_KEY=minioadmin
MINIO_SECRET_KEY=minioadmin
MINIO_BUCKET=gonote
MINIO_USE_SSL=false

# CORS
CORS_ORIGIN=http://localhost:5173
```

> ⚠️ **注意变量名**：代码实际读取的是 `JWT_EXPIRY_MINUTES`（不是 `HOURS`）和 `CORS_ORIGIN`（不是 `CORS_ALLOWED_ORIGINS`）。
> 变量名写错不会报错，程序会静默回落到默认值（JWT 60 分钟、CORS 仅 `http://localhost:5173`），排查起来非常费劲。
> 以 `apps/backend/.env.example` 为准。另外数据库的 `sslmode` 在代码里是写死的 `disable`，没有对应环境变量。

### 灌入演示数据（可选）

往数据库里填充一批示例数据，方便测试：

```bash
cd apps/backend
go run cmd/seed/seed.go
```

会创建：
- **演示用户**：`demo@gonote.app` / `demo123`
- 6 个不同分类的文件夹
- 8 个不同颜色的标签
- 15 篇以上的示例笔记（会议纪要、代码片段、菜谱等）

### 4. 启动应用

**终端 1 —— 后端：**
```bash
cd apps/backend
go run ./cmd/api/main.go
# 服务运行在 http://localhost:8080
```

**终端 2 —— 前端：**
```bash
cd apps/frontend
npm run dev
# 界面运行在 http://localhost:5173
```

---

## 📡 API 接口

> 注：以下路径以 `apps/backend/cmd/api/main.go` 实际注册的路由为准。原英文文档里有几处路径写错了，这里已修正。

### 认证
| 方法 | 路径 | 说明 |
|--------|----------|-------------|
| POST | `/api/v1/auth/register` | 注册新用户 |
| POST | `/api/v1/auth/login` | 登录 |
| GET | `/api/v1/user/profile` | 获取个人资料（需认证） |
| PUT | `/api/v1/user/profile` | 更新个人资料（需认证） |

### 笔记
| 方法 | 路径 | 说明 |
|--------|----------|-------------|
| GET | `/api/v1/notes` | 笔记列表（支持分页、搜索、筛选） |
| POST | `/api/v1/notes` | 创建笔记 |
| GET | `/api/v1/notes/:id` | 获取单篇笔记 |
| PUT | `/api/v1/notes/:id` | 更新笔记 |
| DELETE | `/api/v1/notes/:id` | 删除笔记 |

**`GET /notes` 的查询参数：**
- `page` - 页码（默认 1）
- `page_size` - 每页条数（默认 10）
- `search` - 在标题和正文中搜索
- `folder_id` - 按文件夹筛选
- `tag_id` - 按标签筛选
- `is_pinned` - 筛选置顶笔记

### 文件夹
| 方法 | 路径 | 说明 |
|--------|----------|-------------|
| GET | `/api/v1/folders` | 文件夹列表 |
| POST | `/api/v1/folders` | 创建文件夹 |
| GET | `/api/v1/folders/:id` | 获取单个文件夹 |
| PUT | `/api/v1/folders/:id` | 更新文件夹 |
| DELETE | `/api/v1/folders/:id` | 删除文件夹 |

### 标签
| 方法 | 路径 | 说明 |
|--------|----------|-------------|
| GET | `/api/v1/tags` | 标签列表 |
| POST | `/api/v1/tags` | 创建标签 |
| DELETE | `/api/v1/tags/:id` | 删除标签 |

### 上传
| 方法 | 路径 | 说明 |
|--------|----------|-------------|
| POST | `/api/v1/notes/:note_id/images` | 上传笔记图片 |
| POST | `/api/v1/user/avatar` | 上传用户头像 |

> 上传接口只有配置了 `MINIO_ENDPOINT` 和 `MINIO_ACCESS_KEY` 时才会注册，否则这两条路由不存在。

---

## 🔐 认证

API 使用 JWT。请求时把 token 放在请求头里：

```
Authorization: Bearer <your-jwt-token>
```

登录示例：
```bash
curl -X POST http://localhost:8080/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email": "user@example.com", "password": "password123"}'
```

---

## 🐳 Docker

用 Docker 构建和运行：

```bash
cd apps/backend
docker build -t gonote-api .
docker run -p 8080:8080 --env-file .env gonote-api
```

---

## 📝 开发

### 后端开发
```bash
cd apps/backend
go mod tidy          # 安装依赖
go run ./cmd/api/main.go  # 启动服务
go build -o gonote ./cmd/api  # 编译二进制
```

### 前端开发
```bash
cd apps/frontend
npm run dev          # 带 HMR 的开发服务器
npm run build        # 生产构建
npm run preview      # 预览生产构建
```

---

## 📄 许可证

MIT License —— 详见 [LICENSE](LICENSE)。

---

## 🙏 致谢

- [Gin Web Framework](https://github.com/gin-gonic/gin)
- [GORM](https://gorm.io/)
- [React](https://react.dev/)
- [Vite](https://vitejs.dev/)
- [TailwindCSS](https://tailwindcss.com/)
- [ReactQuill](https://github.com/zenoamaro/react-quill)
