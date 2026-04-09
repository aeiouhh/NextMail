# NextMail

基于 Cloudflare Workers 的临时邮箱服务，自动接收邮件并提取验证码，以 ChatGPT 风格的界面展示。

## 功能特性

- **临时邮箱生成** - 支持多域名，一键创建随机邮箱
- **验证码自动提取** - 智能识别邮件中的验证码并高亮显示
- **邮件实时轮询** - 指数退避策略轮询新邮件（15s -> 30s -> 60s）
- **管理后台** - 域名管理、邮箱标签、消息查看
- **自动清理** - 每日定时清理 7 天前的过期邮件
- **速率限制** - 基于 KV 的 IP 级别限流保护

## 技术栈

| 层级 | 技术 |
|------|------|
| 后端 | Cloudflare Workers, TypeScript |
| 前端 | Vue 3, Vite, Vue Router |
| 数据库 | Cloudflare D1 (SQLite) |
| 缓存 | Cloudflare KV |
| 邮件解析 | Postal MIME |
| 部署 | Wrangler CLI |

## 项目结构

```
packages/
├── frontend/          # Vue 3 + Vite 前端
│   └── src/
│       ├── api/client.ts    # API 调用（单一数据源）
│       ├── router/index.ts  # 路由 + 鉴权守卫
│       └── views/           # 页面组件
│
└── worker/            # Cloudflare Worker 后端
    └── src/
        ├── index.ts        # 入口：fetch/email/scheduled handler
        ├── router.ts       # 路由匹配
        ├── types.ts        # Env 类型定义
        ├── db/schema.sql   # D1 数据库建表语句
        └── modules/
            ├── auth/       # 会话管理（KV-based）
            ├── admin/      # 域名 CRUD
            ├── mailbox/    # 邮箱创建（幂等）
            ├── email/      # 邮件解析、存储
            └── code/       # 验证码提取逻辑
```

## 前置要求

- [Node.js](https://nodejs.org/) >= 18
- [pnpm](https://pnpm.io/)
- [Cloudflare 账号](https://dash.cloudflare.com/)，并开通：
  - Workers & Pages
  - D1 Database
  - KV Namespace
  - Email Routing

## 快速开始

### 1. 克隆项目

```bash
git clone https://github.com/aeiouhh/NextMail.git
cd NextMail
pnpm install
```

### 2. 创建 D1 数据库

```bash
npx wrangler d1 create cf-email-db
```

将返回的 `database_id` 填入 `packages/worker/wrangler.toml`。

### 3. 初始化数据库表

```bash
npx wrangler d1 execute cf-email-db --remote --file=./packages/worker/src/db/schema.sql
```

### 4. 创建 KV 命名空间

```bash
npx wrangler kv namespace create KV
```

将返回的 `id` 填入 `packages/worker/wrangler.toml`。

### 5. 配置环境变量

在 Cloudflare Dashboard 中为 Worker 设置以下秘密变量：

```bash
npx wrangler secret put ADMIN_SECRET
# 输入你的管理员密码
```

### 6. 配置 Email Routing

在 Cloudflare Dashboard 中，为你的域名开启 Email Routing，并将所有邮件转发到你的 Worker：

**Email Routing -> Routing rules -> Catch-all** -> Send to Worker -> 选择 `cf-email-worker`

### 7. 本地开发

```bash
# 启动前端开发服务器
pnpm --filter frontend dev

# 启动 Worker 本地开发（另一个终端）
pnpm --filter worker dev
```

### 8. 部署

```bash
# 构建前端
pnpm --filter frontend build

# 部署 Worker + 静态资源
pnpm --filter worker deploy
```

## API 路由

### 公开接口

| 方法 | 路径 | 说明 |
|------|------|------|
| `GET` | `/api/domains` | 获取已启用的域名列表 |
| `POST` | `/api/mailboxes` | 创建临时邮箱（幂等） |
| `GET` | `/api/mailboxes` | 获取邮箱列表（含未读数） |
| `PATCH` | `/api/mailboxes/:id` | 更新邮箱标签 |
| `GET` | `/api/inboxes/:email` | 获取邮箱的邮件列表 |
| `GET` | `/api/inboxes/:email/latest-code` | 获取最新验证码 |

### 管理接口（需认证）

| 方法 | 路径 | 说明 |
|------|------|------|
| `POST` | `/api/auth/admin/login` | 管理员登录 |
| `GET` | `/api/admin/domains` | 获取所有域名 |
| `POST` | `/api/admin/domains` | 添加域名 |
| `PUT` | `/api/admin/domains/:id` | 更新域名 |
| `DELETE` | `/api/admin/domains/:id` | 删除域名 |

## 数据库结构

- **domains** - 域名管理（启用/禁用）
- **mailboxes** - 邮箱记录（关联域名，支持标签和置顶）
- **messages** - 邮件内容（文本摘要 + HTML 原文，验证码提取结果）
- **admin_sessions** - 管理员会话（基于 token 认证）

## 许可证

MIT
