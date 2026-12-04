# GoNote 部署指南（Coolify）

本文介绍如何把 GoNote 部署到一台 VPS 上，使用 Coolify、PostgreSQL 和 MinIO S3。

## 架构总览

```
┌─────────────────────────────────────────────────────────┐
│                     Your VPS (Coolify)                  │
├─────────────────────────────────────────────────────────┤
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────┐  │
│  │  前端       │  │   后端      │  │   PostgreSQL    │  │
│  │  (nginx)    │──│   (Go/Gin)  │──│                 │  │
│  │  端口 80    │  │  端口 8080  │  │   端口 5432     │  │
│  └─────────────┘  └──────┬──────┘  └─────────────────┘  │
│                          │                               │
│                   ┌──────┴──────┐                       │
│                   │    MinIO    │                       │
│                   │  端口 9000  │                       │
│                   └─────────────┘                       │
└─────────────────────────────────────────────────────────┘
```

## 前置条件

- 已安装 Coolify 的 VPS
- PostgreSQL 数据库（可以用 Coolify 内置的 PostgreSQL）
- MinIO S3 存储桶（可以用 Coolify 内置的 MinIO）
- 域名（可选，但强烈建议）

---

## 第 1 步：在 Coolify 里创建 PostgreSQL

1. 进入 Coolify 面板，**Resources** → **New** → **Databases** → **PostgreSQL**
2. 填写：
   - 名称：`gonote-db`
   - 数据库：`gonote`
   - 用户名：`gonote`
   - 密码：`<生成一个强密码>`
3. 点击 **Deploy**
4. 记下连接信息，后面配置后端要用

---

## 第 2 步：在 Coolify 里创建 MinIO（可选）

如果需要上传图片：

1. **Resources** → **New** → **Services** → **MinIO**
2. 填写：
   - 名称：`gonote-storage`
   - Root 用户：`minioadmin`
   - Root 密码：`<你的密钥>`
3. 部署完成后，进入 MinIO 控制台创建一个桶：`gonote`

---

## 第 3 步：部署后端

### 方案 A：从 Git 仓库部署

1. **Resources** → **New** → **Applications** → **Public Repository**
2. 填入你的仓库地址
3. 配置：
   - 分支：`main`
   - Build Pack：**Dockerfile**
   - Dockerfile 位置：`apps/backend/Dockerfile`
   - Docker 构建上下文：`apps/backend`
4. 设置环境变量：

```env
# 服务
PORT=8080
GIN_MODE=release

# 数据库（来自第 1 步）
DB_HOST=<postgresql-internal-host>
DB_PORT=5432
DB_USER=gonote
DB_PASSWORD=<your-password>
DB_NAME=gonote

# JWT（生成一个安全的随机字符串）
JWT_SECRET=your-super-secret-jwt-key-min-32-chars
JWT_EXPIRY_MINUTES=4320

# MinIO（来自第 2 步，可选）
MINIO_ENDPOINT=<minio-internal-host>:9000
MINIO_ACCESS_KEY=minioadmin
MINIO_SECRET_KEY=<your-minio-password>
MINIO_BUCKET=gonote
MINIO_USE_SSL=false

# CORS（填前端域名）
CORS_ORIGIN=https://gonote.yourdomain.com
```

> ⚠️ 变量名必须和 `apps/backend/config/config.go` 里读的完全一致：`JWT_EXPIRY_MINUTES`（单位是分钟，不是小时）、`CORS_ORIGIN`（单数，只接受一个来源）。
> 写错不会报错，只会静默回落默认值。数据库的 `sslmode` 在 DSN 里写死为 `disable`，没有可配变量。

5. 网络：
   - 暴露端口：`8080`
   - 绑定域名：`api.gonote.yourdomain.com`

6. 点击 **Deploy**

### 方案 B：部署预构建的 Docker 镜像

先在本地构建并推送到镜像仓库：

```bash
cd apps/backend
docker build -t your-registry/gonote-backend:latest .
docker push your-registry/gonote-backend:latest
```

然后在 Coolify 里选择 **Docker Image** 而非仓库。

---

## 第 4 步：部署前端

1. **Resources** → **New** → **Applications** → **Public Repository**
2. 填入你的仓库地址
3. 配置：
   - 分支：`main`
   - Build Pack：**Dockerfile**
   - Dockerfile 位置：`apps/frontend/Dockerfile`
   - Docker 构建上下文：`apps/frontend`
4. 设置环境变量（构建参数）：

```env
VITE_API_URL=https://api.gonote.yourdomain.com/api/v1
```

> 这个值是在**构建时**被 Vite 打进 JS 里的，改了必须重新构建镜像才生效，不是运行时读的。

5. 网络：
   - 暴露端口：`80`
   - 绑定域名：`gonote.yourdomain.com`

6. 点击 **Deploy**

---

## 第 5 步：执行数据库迁移

PostgreSQL 起来之后，连上去执行迁移脚本。

> ⚠️ **这一步不能跳过。** 代码里的 `AutoMigrate` 只在 `GIN_MODE != "release"` 时执行（见 `cmd/api/main.go`），生产环境是 `release` 模式，
> 所以表不会被自动创建。不跑迁移的话所有 API 都会返回 500。

### 方案 A：从本地机器执行

```bash
# 按需安装 psql
# 通过 SSH 隧道或直连访问远程 PostgreSQL

cd apps/backend/migrations
psql -h <your-vps-ip> -p <exposed-port> -U gonote -d gonote -f 001_create_users.sql
psql -h <your-vps-ip> -p <exposed-port> -U gonote -d gonote -f 002_create_folders.sql
psql -h <your-vps-ip> -p <exposed-port> -U gonote -d gonote -f 003_create_tags.sql
psql -h <your-vps-ip> -p <exposed-port> -U gonote -d gonote -f 004_create_notes.sql
psql -h <your-vps-ip> -p <exposed-port> -U gonote -d gonote -f 005_create_note_tags.sql
psql -h <your-vps-ip> -p <exposed-port> -U gonote -d gonote -f 006_create_note_images.sql
```

### 方案 B：通过 Coolify 的终端执行

1. 在 Coolify 里打开你的 PostgreSQL 服务
2. 点击 **Terminal**
3. 用 psql 命令执行迁移 SQL

---

## 第 6 步：灌入演示数据（可选）

要填充演示数据，二选一：

### 本地构建并运行 seeder
```bash
cd apps/backend
go run cmd/seed/seed.go
# 确保 .env 指向的是生产数据库
```

### 或者写进部署脚本
修改 Dockerfile 把 seed 命令加进去（不推荐用于生产环境）。

---

## 环境变量参考

### 后端

| 变量 | 说明 | 示例 |
|----------|-------------|---------|
| `PORT` | 服务端口 | `8080` |
| `GIN_MODE` | Gin 模式 | `release` |
| `DB_HOST` | PostgreSQL 主机 | `gonote-db` |
| `DB_PORT` | PostgreSQL 端口 | `5432` |
| `DB_USER` | 数据库用户 | `gonote` |
| `DB_PASSWORD` | 数据库密码 | `secret` |
| `DB_NAME` | 数据库名 | `gonote` |
| `JWT_SECRET` | JWT 签名密钥 | `random-32-char-string` |
| `JWT_EXPIRY_MINUTES` | Token 有效期（分钟） | `4320`（3 天） |
| `MINIO_ENDPOINT` | MinIO 地址 | `minio:9000` |
| `MINIO_ACCESS_KEY` | MinIO Access Key | `minioadmin` |
| `MINIO_SECRET_KEY` | MinIO Secret Key | `secret` |
| `MINIO_BUCKET` | 桶名 | `gonote` |
| `CORS_ORIGIN` | 允许的来源 | `https://gonote.example.com` |
| `MINIO_USE_SSL` | 是否使用 HTTPS | `false` |

### 前端

| 变量 | 说明 | 示例 |
|----------|-------------|---------|
| `VITE_API_URL` | 后端 API 地址（构建时注入） | `https://api.gonote.example.com/api/v1` |

---

## SSL/HTTPS 配置

在 Coolify 里添加域名后，它会自动用 Let's Encrypt 签发证书。

1. 确认域名 DNS 已指向 VPS 的 IP
2. 在每个服务的设置里添加域名
3. 在服务设置中开启 **HTTPS**
4. Coolify 会自动申请并续期证书

---

## 健康检查

- 后端：`GET /health` 返回 `{"status": "ok"}`
- 前端：`GET /health` 返回 `OK`

在 Coolify 的健康检查设置里配上这两个地址。

---

## 故障排查

### 后端连不上数据库
- 确认 PostgreSQL 正在运行
- 检查 `DB_HOST` 是否用了 Docker 内部网络的服务名
- 检查环境变量是否配置正确
- 如果用的是托管数据库（强制 TLS），会连不上：代码里 `sslmode` 写死为 `disable`，需要改源码

### CORS 报错
- 确认 `CORS_ORIGIN` 和前端域名**完全一致**（含 `https://` 前缀、不带结尾斜杠）
- 只支持配置一个来源，`www` 与非 `www` 要二选一，想两个都放行必须改 `internal/middleware/cors.go`

### 图片上传不了
- 确认 MinIO 在运行且可访问
- 确认桶已创建、密钥正确
- 确认 `MINIO_ENDPOINT` 和 `MINIO_ACCESS_KEY` 都非空，否则上传路由根本不会注册

### 限流导致 429 报错
- 默认：每个 IP 每分钟 300 次
- 反向代理后面可能取不到真实客户端 IP，导致所有用户共用一个计数桶，或者 `X-Forwarded-For` 可被伪造
- 高流量场景建议改 `cmd/api/main.go` 里的限流数值，或在 nginx 层再做一层限流

### 时间显示不对
- 数据库连接的 `TimeZone` 在 `config.go` 里写死为 `Asia/Jakarta`（UTC+7）
- 如果用户在其他时区，需要修改源码里的 DSN

---

## 部署检查清单

- [ ] PostgreSQL 已部署，迁移脚本已执行
- [ ] 后端已部署，环境变量正确（尤其是 `CORS_ORIGIN` 和 `JWT_EXPIRY_MINUTES` 的拼写）
- [ ] 前端已部署，`VITE_API_URL` 指向后端
- [ ] 域名已配置，SSL 已生效
- [ ] 健康检查通过
- [ ] （可选）MinIO 已配置，图片上传可用
- [ ] （可选）演示数据已灌入
