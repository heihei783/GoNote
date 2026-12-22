# 移动端改造说明（Capacitor + 本地 SQLite）

> 结论：`apps/frontend` 现在同时是 **Web 应用** 和 **Android / iOS 原生应用** 的代码库。
> 默认数据模式从「调 Go API」改成「写本机 SQLite」，后端不再是运行前提；
> 当前 `apps/backend` 已精简为独立的无状态 Go / Eino AI Advisor 服务，不再提供 `VITE_STORAGE_MODE=remote` 所需的旧版 CRUD/Auth 接口。
>
> *注：本文主要记录早期 Capacitor + SQLite 改造设计；当前 Schema 已演进至 v3（13 张表，新增记账与 AI 记忆模块），编辑器已改为纯文本/Markdown（`react-markdown`）。*

---

## 1. 形态与取舍

| 决策 | 选择 | 为什么 |
|---|---|---|
| 移动端方案 | **Capacitor 8**（复用现有 React 代码，生成原生壳） | 已有 14 个组件、Quill 富文本编辑器、路由；重写成 React Native/Flutter 等于从零再来，且富文本编辑器在 RN 里最麻烦 |
| 本地存储 | **SQLite**（本机文件，非 JSON 文件） | 笔记/文件夹/标签是关系模型，需要排序、分页、条件过滤、事务；JSON 整文件重写在移动端会崩溃丢数据（见 `docs/` 讨论） |
| 二进制数据 | **文件系统**（附件、头像），DB 只存 key | 图片进 DB 会拖慢备份/VACUUM，8MB 照片不该躺在行里 |
| 账户 | **本机账户**（PBKDF2 加盐哈希），不联网 | 单机应用不需要服务端鉴权；但仍保留 `users` 表 + `user_id` 外键，为多账户和未来同步留结构 |
| 后端关系 | **可选**：`VITE_STORAGE_MODE=remote` 走原 Go API | 老项目没有被推翻，两种模式共用同一套组件与 DTO |

---

## 2. 数据流

```
                       React 组件（一行未改）
                              │  noteService.getAll({...})   ← 签名与以前完全一致
                              ▼
                    src/services/{note,folder,tag,auth}Service.ts   ← 门面：按 STORAGE_MODE 二选一
                    ┌─────────┴──────────┐
                    ▼                    ▼
        services/local/*.ts      services/remote/*.ts
        （默认，本机）            （axios → apps/backend）
                    │
                    ▼
            src/data/vault.ts  (LocalVault：所有 SQL + 业务规则)
                    │  SqliteLike 接口（exec / all / run）
        ┌───────────┼─────────────────────┐
        ▼           ▼                     ▼
 drivers/native  drivers/wasm        tests/support/nodeDriver
 (Capacitor 插件, (sql.js + IndexedDB, (node:sqlite,
  Android/iOS)    浏览器开发/PWA)      仅测试用)
        │
        ▼
   SQLite 文件（app 私有目录）

 附件/头像：services/local/* → src/data/media.ts → Capacitor Filesystem（原生）/ IndexedDB Blob（浏览器）
             DB 里只保存 storage_key，读的时候 resolve 成可加载的 URL
```

关键点：**SQL 只有一份**（`src/data/schema.sql` + `vault.ts` 里的语句字符串），三个 driver 只是执行器。
所以「手机上的行为」可以用 Node 的真实 SQLite 引擎跑单元测试，也可以在浏览器里跑真机以外最接近的路径。

---

## 3. 新增文件与职责

| 文件 | 作用 |
|---|---|
| `src/data/schema.sql` | 唯一 DDL。5 张业务表 + `meta`，字段与后端 `migrations/*.sql` 同构 |
| `src/data/sql.ts` | `SqliteLike` 接口、UUID、ISO 时间、`LIKE` 转义、HTML→纯文本、串行队列 |
| `src/data/drivers/native.ts` | `@capacitor-community/sqlite` 驱动（真机） |
| `src/data/drivers/wasm.ts` | `sql.js` 驱动 + IndexedDB 持久化（浏览器） |
| `src/data/vault.ts` | **本地数据层核心**：账户、文件夹、标签、笔记、附件、统计、事务、归属校验 |
| `src/data/media.ts` | 附件/头像存储：原生用 Filesystem，浏览器用 Blob + object URL |
| `src/data/crypto.ts` | PBKDF2-SHA256（210k 次）密码哈希、常量时间比较、会话令牌 |
| `src/data/session.ts` | 复用原有 `localStorage` 的 `token`/`user`，给服务层取 `userId` |
| `src/data/seed.ts` | 首次启动的演示数据（6 文件夹 / 8 标签 / 15 笔记，对齐后端 seeder） |
| `src/data/store.ts` | 单例启动：按平台选 driver → 打开 vault → 首次灌数据 |
| `src/services/local/*` | 本地服务实现（含 `mappers.ts`：行 → DTO，与后端 JSON 字段一一对应） |
| `src/services/remote/*` | 原来的 axios 实现（迁移到该目录，行为不变） |
| `src/services/*Service.ts` | 门面，`STORAGE_MODE` 二选一；组件 import 路径未变 |
| `src/mobile/nativeShell.ts` | 原生壳初始化：状态栏、键盘 resize、Android 返回键 |
| `src/lib/avatar.ts` | 离线头像（本地 SVG data URI），替掉 `ui-avatars.com` |
| `src/lib/preview.ts` | 富文本→单行摘要（修复段落粘连） |
| `src/components/BottomNav.tsx` | 移动端底部导航（桌面端不渲染侧栏，反之亦然） |
| `src/i18n/messages.ts` | 中英文案表：扁平 key，`zh` 用 `Record<MessageKey, string>` 约束，漏翻即编译报错 |
| `src/i18n/I18nContext.tsx` | 语言上下文：`t()` 插值、日期/相对时间/数量格式化、数据层错误→文案映射 |
| `src/components/LanguageSwitch.tsx` | 语言切换控件（设置页整版；登录/注册页与落地页紧凑版） |
| `tests/vault.test.ts` | 26 个契约测试，跑在真实 SQLite 上 |

---

## 4. 数据库设计

```sql
users(id, email UNIQUE, password_hash, password_salt, password_iter,
      first_name, last_name, bio, avatar_url, created_at, updated_at)

folders(id, user_id→users, name, description, icon, color,
        created_at, updated_at, deleted_at, dirty, version)

tags(id, user_id→users, name, color, created_at, deleted_at, dirty, version)
  UNIQUE INDEX (user_id, name COLLATE NOCASE) WHERE deleted_at IS NULL

notes(id, user_id→users, folder_id→folders, title, content, content_text,
      is_pinned, created_at, updated_at, deleted_at, dirty, version)
  INDEX (user_id, deleted_at, is_pinned DESC, updated_at DESC)

note_tags(note_id→notes, tag_id→tags, PRIMARY KEY(note_id, tag_id))
note_images(id, note_id→notes, storage_key, mime, byte_size, created_at)
meta(key, value)   -- schema_version / demo_seeded / last_user_id
```

相对后端的三处**有意增强**：

1. `deleted_at` 软删除 —— 后端是硬 `DELETE`，本地必须能区分「已删除」和「还没同步下来」。
2. `dirty` / `version` —— 为同步预留（乐观锁 + 待推送标记），现在写入时已维护。
3. `content_text` —— HTML 剥离后的纯文本，搜索用它。后端 `content ILIKE '%x%'` 会搜到标签名（比如搜 `div` 命中所有笔记），本地不会。

索引与查询一一对应：列表页那条 SQL 的 `WHERE + ORDER BY` 正好被 `idx_notes_list` 覆盖。

---

## 5. 与后端的行为对齐（以及有意不同）

| 行为 | 后端 | 本地实现 |
|---|---|---|
| 归属校验 | `WHERE id = ? AND user_id = ?` | 同左，所有语句都带 `user_id` |
| 分页上限 | 100 | 同上（有测试） |
| 排序 | `is_pinned DESC, updated_at DESC` | 同左 + `rowid DESC` 兜底，避免同毫秒创建时顺序不稳 |
| 标签全量替换 | `Association("Tags").Replace` | 事务内 `DELETE` + 校验归属后 `INSERT` |
| 删除文件夹 | `ON DELETE SET NULL` | 软删 + 同事务内把笔记 `folder_id` 置空 |
| 文件夹不存在 | 静默忽略 | **抛错**（`Folder not found`），不再隐藏拼写错误 |
| 标签重命名 | 没有接口，前端用「删除+新建」 | 真正的原地 `UPDATE`，**笔记关联不会丢** |
| 文件夹笔记数 | 每个文件夹一条 `COUNT(*)`（N+1） | 一条 `LEFT JOIN + GROUP BY` |
| 列表正文 | 全量返回 | 同样全量（本地读无网络成本），摘要由前端裁 |

---

## 6. 移动端交互改动清单

- **导航**：`< md` 显示底部 Tab（Home / Pinned / Folders / Tags / Settings），`≥ md` 显示原侧边栏；两者互斥，不是叠加。
- **安全区**：底部导航带 `env(safe-area-inset-bottom)`；`viewport-fit=cover`。
- **可见性**：卡片上的置顶/删除按钮、文件夹与标签的操作按钮原本是 `opacity-0 group-hover:opacity-100`（触屏上等于不存在），改为触屏常显、桌面端悬停显示。
- **点击手感**：`-webkit-tap-highlight-color: transparent`、`touch-action: manipulation`（去掉 300ms 双击延迟）。
- **键盘**：Capacitor Keyboard `resize: native`；iOS 输入框字号强制 16px（否则聚焦自动放大）。
- **返回键**：Android 硬件返回走路由历史，到底再退出 App。
- **编辑器**：手机上 Quill 工具栏 `sticky`，滚动长笔记时不会跑丢。
- **附件**：笔记详情页新增「Add image」入口（本地文件选择 → 存文件 → 落库）。
- **离线资源**：头像改成本地生成 SVG，不再依赖 `ui-avatars.com`；字体仍走 Google Fonts（可选优化，见第 10 节）。
- **设置页**：显示本机存储用量（笔记/文件夹/标签/附件 + 引擎），并新增「Sign out」（原来只有侧栏有，手机上没有出口）。

截图见 `docs/screenshots/`：

| 文件 | 内容 |
|---|---|
| `mobile-dashboard.png` | 390×844 首页（English）：底部导航、标签筛选、置顶区、卡片操作按钮常显 |
| `mobile-dashboard-zh.png` | 同一首页切到中文：`下午好，demo`、`新建笔记`、相对时间 `1 小时前`、底部导航 `首页/置顶/文件夹/标签/设置` |
| `mobile-note-detail.png` | 笔记详情：本地解析的文件夹/标签、时间、附件区 |
| `mobile-settings-en.png` | 设置页（English）：语言卡片选中 English，其余文案全英文 |
| `mobile-settings-zh.png` | 设置页（中文）：语言卡片选中 中文，本机存储说明与退出登录文案已本地化 |

---

## 7. 多语言（中文 / English）

### 设计

没有引入 i18next 之类的运行时——两种语言用「一张表 + 一个 Context」就够，还能少一个依赖：

```
src/i18n/messages.ts       en（as const，作为 key 的真相源）+ zh（Record<MessageKey, string>）
src/i18n/I18nContext.tsx   I18nProvider / useI18n：t、formatDate、relativeTime、noteCount、errorText
src/components/LanguageSwitch.tsx   切换控件（设置页 / 登录页 / 落地页）
```

三个关键点：

1. **类型即校验**。`MessageKey` 从 `en` 推导，`zh` 声明为 `Record<MessageKey, string>`——少写一条翻译是编译错误，不会在运行时看到空白标签。
2. **本地化不只有字符串**。日期走 `Intl.DateTimeFormat(tag)`，相对时间（`Just now / 3h ago / Yesterday` ↔ `刚刚 / 3 小时前 / 昨天`）和数量（`1 note / 3 notes` ↔ `1 条笔记 / 3 条笔记`）都从同一上下文输出，切换语言时整屏一起变。
3. **数据层不感知 i18n**。`vault.ts` 抛的仍是英文消息（它同时是日志和测试断言），UI 层用 `ERROR_MESSAGE_KEYS` 把已知消息映射回 key，再由 `errorText(error)` 输出当前语言。这样存储层保持纯粹，用户也不会看到 `Note not found` 这种英文。

### 行为

| 项 | 行为 |
|---|---|
| 默认语言 | 先读 `localStorage.gonote.locale`；没有则默认 `'zh'`（中文） |
| 切换位置 | 设置页「语言」卡片；登录 / 注册页卡片右上角；落地页导航栏 |
| 生效方式 | 立即重渲染（Context），同时同步 `<html lang>`（影响输入法与读屏） |
| 持久化 | 写入 `localStorage.gonote.locale`，重装/清数据后回到跟随系统 |
| 不翻译的内容 | 用户数据：笔记正文、文件夹名、标签名 |

### 加第三种语言

1. 在 `messages.ts` 里 `export type Locale = 'en' | 'zh' | 'ja'`；
2. 加一个 `const ja: Record<MessageKey, string> = { ... }`；
3. 加入 `messages` 与 `LOCALE_META`（`label` 用母语书写，`tag` 用 BCP-47）。

`LanguageSwitch` 与所有 `t()` 调用自动适配，无需改任何组件。

---

## 8. 运行与打包

### 浏览器（开发/验收）

```bash
cd apps/frontend
npm install
npm run dev          # http://localhost:5173，手机连同一局域网可用 --host 暴露的地址
npm run test         # 26 个契约测试（node:sqlite）
npm run build        # tsc -b + vite build
```

演示账号：`demo@gonote.app` / `demo123`（首次启动自动创建，`VITE_SEED_DEMO=0` 可关闭）。

### Android

前置：Android Studio + SDK（含 platform-tools、build-tools）、JDK 21。

```bash
cd apps/frontend
npx cap add android          # 首次：生成 android/ 原生工程
npm run cap:android          # = build + cap sync android + open（在 Studio 里运行/打包）
# 或纯命令行跑真机/模拟器
npx cap run android
```

### iOS（需 macOS + Xcode）

```bash
cd apps/frontend
npx cap add ios
npm run cap:ios              # build + cap sync ios + open（Xcode）
npx cap run ios
```

每次改完 Web 代码都要 `npm run cap:sync`（或上面的 `cap:android` / `cap:ios`），否则原生工程里还是旧产物。

### 环境变量

`apps/frontend/.env.example`：

```env
# local（默认，本机 SQLite）| remote（调 apps/backend）
VITE_STORAGE_MODE=local
# 首次启动是否创建演示账号与示例笔记
VITE_SEED_DEMO=1
# 仅 remote 模式使用
VITE_API_URL=http://localhost:8080/api/v1
```

---

## 9. 测试与验收记录

| 层次 | 手段 | 结果 |
|---|---|---|
| SQL / 业务规则 | `npm run test`（26 例，真实 SQLite） | ✅ 全部通过（约 0.9s） |
| 类型 | `npx tsc -b` | ✅ 0 错误 |
| 打包 | `npx vite build` | ✅ 通过；sql.js 与 wasm 独立分块，原生包不加载 |
| 浏览器 E2E | 390×844 视口实操 | ✅ 登录 → 15 条演示笔记 → 新建第 16 条 → **整页刷新后仍在**（持久化） → 搜索 `SQLite` 命中 2 条 → 设置页显示 `Notes 16 / Folders 6 / Tags 8 / Engine: SQLite (wasm)` |
| 多语言 | 390×844 视口实操 | ✅ 默认跟随系统（本机 `navigator.language=zh-CN` → 打开即中文）；设置页切到 English 后 `<html lang>` 变为 `en-US`、底部导航 `首页→Home`、文案全量切换；**刷新后保持**（`localStorage.gonote.locale=en`）；确认弹窗（`删除笔记 / 确定删除「…」吗？`）、Toast（`已取消置顶`）、相对时间（`1 小时前`）、日期格式均随语言变化 |
| 原生（真机） | — | ⚠️ 未在本机执行：缺 Android SDK/iOS 工具链。`drivers/native.ts` 按插件 v8 文档 API 编写，需 `cap run android` 冒烟一次 |

测试覆盖的具体行为：注册/登录/密码哈希边界、文件夹计数、删除文件夹不删笔记、标签大小写唯一、标签重命名保留关联、标签删除解除关联、越权访问（跨账户读写全部被拒）、搜索忽略 HTML 标记、`%` 通配符按字面处理、分页与上限、`''` 解除文件夹、`tag_ids: []` 清空标签、省略字段不动数据、软删除可见性、`version` 递增、附件元数据与统计。

---

## 10. 这次改造顺带修掉的两个真实缺陷

1. **演示账号建不起来**：`demo123` 只有 7 位，而注册接口要求 ≥8 位。后端的 `cmd/seed` 是直接插 bcrypt 哈希所以没暴露。修复：`vault.seedAccount()` 走「种子通道」，不套用交互式密码策略（与后端语义一致），并加了回归测试。
2. **重命名标签会丢关联**：桌面版因为后端没有 `PUT /tags/:id`，用「删除 + 新建」模拟更新，结果所有笔记上的该标签被解绑。修复：本地实现真正的 `UPDATE`，`Tags.tsx` 改为调用 `noteService/tagService.update`。

---

## 11. 已知限制与下一步

1. **真机冒烟**：跑一次 `npm run cap:android`；`vault.all()` 若拿到位置型行数组会抛出明确错误（`SQLite plugin returned positional rows`），便于立刻定位插件版本差异。
2. **同步引擎未实现**：结构已就绪（`deleted_at` / `dirty` / `version` / 客户端 UUID 主键）。后端还需要补：`GET /notes?updated_since=`、批量 upsert、软删除字段、`version` 乐观锁。冲突策略建议 LWW + 把败方存进 `note_conflicts` 表。
3. **加密**：当前数据库是明文（受系统沙箱 + iOS Data Protection 默认保护）。要更强的可以换 SQLCipher（`@capacitor-community/sqlite` 支持 `encryption` 模式），密钥放 Keystore/Keychain。
4. **搜索**：`LIKE` 全表扫在几千条内是毫秒级；上万条后建议 FTS5 + bigram 分词（中文必需），或 `tokenize='trigram'`。
5. **字体**：`index.html` 仍从 Google Fonts 拉 Inter 与 Material Symbols，离线时字体降级为系统字体。要完全离线可把这两个字体子集打包进 `public/`。
6. **备份**：Android 建议在 `AndroidManifest.xml` 关掉 `allowBackup` 或用 `dataExtractionRules` 排除数据库与附件（取决于是否希望用户换机带走笔记）。
7. **图片上传之外的附件类型**（PDF/音频）只需放开 `accept` 与 `media.ts` 的 mime 映射，表结构不用改。
