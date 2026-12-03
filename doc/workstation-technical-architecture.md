# 四个仓库的技术架构

配套文档：[产品设计](workstation-product-design.md)。

## 仓库与部署

| 仓库 | 技术栈 | 运行边界 |
| --- | --- | --- |
| `HelloJocelyn/LearnTogether` | React + Vite + TypeScript，Go `net/http` + SQLite | 私人工作站。应用和 API 由同一私有入口保护，数据库留在服务端 |
| `HelloJocelyn/video-player` | React + Vite + TypeScript，Go `net/http` + SQLite 起步 | 独立公开站。上传和发布 API 受保护，视频放对象存储或托管视频平台 |
| `HelloJocelyn/mini-games` | 云影修仙现有网页版，新共享逻辑优先 TypeScript | 网页独立公开发布，小程序独立发版，Go 服务按联网功能需要再加 |
| `HelloJocelyn/auth-center` | Rust + Axum + Tokio，使用成熟的 OIDC 实现 | 独立登录域名和数据库，为已注册应用提供统一登录 |

```mermaid
flowchart LR
    Owner["本人"] --> Workstation["私人工作站：React + Go"]
    Workstation --> Notebook["Notion：学习大纲与笔记"]
    Workstation --> PrivateDB["工作站 SQLite：项目与账本"]
    Workstation --> Video["公开视频站"]
    Workstation --> Game["公开小游戏"]
    Video --> Media["对象存储 / 托管视频"]
    Workstation -. "后续统一登录" .-> Auth["认证中心：OIDC"]
    Video -. "发布后台登录" .-> Auth
    Game -. "按需接入账号" .-> Auth
```

GitHub 可见性与运行环境的访问权限分别管理。现有 LearnTogether 是公开源码仓库，推送工作站分支前确认源码可公开。Notion 密钥、实际学习内容、账本和数据库文件留在私有环境。当前 Go 服务仅供本机开发，无内置登录，正式部署前须保护工作站页面和 API。

## 个人工作站实现

- `frontend/` 沿用 Vite 和 React Router。后端版项目管理在 `/workstation/projects`，静态设计原型在 `/personal-preview.html`。原型内部的示例数据与浏览器存储独立于后端。
- `workstation-backend/` 是新 Go 服务，使用独立的 SQLite 文件。已实现健康检查、项目列表与更新。Notion、账本和投资学习尚未迁入。
- `backend/` 为原共享自习室的 Python/FastAPI 服务。Go 服务不会读取或迁移旧版 SQLite。旧部署继续使用 `v1.0.0`，新旧服务可同时本机运行。
- 已实现的 API 为 `GET /api/workstation/health`、`GET /api/workstation/projects`、`PUT /api/workstation/projects/{id}`。更新字段为 `status`、`next`、`repo`。
- Notion 计划由后端读取已授权的主题页面并缓存。用对象 ID 去重，记录原文链接、更新时间和上次成功同步时间。同步失败时保留上次结果，优先实现一个主题的单向读取，写回保持待定。
- 账本按最小货币单位存整数，按币种统计，定期备份私有数据库。投资外部资讯以后由独立定时任务采集，优先官方 API 或 RSS，保留出处和发布时间。

## 其他仓库实现

- 视频 API 管作品、剧集、上传授权和发布状态。采用对象存储时，后端发短期上传地址，浏览器直传，后端确认对象后才允许发布。数据库保存对象标识及元数据。公开播放器首先从存储或 CDN 取支持 Range 的 MP4，转码和 HLS 后置。
- 游戏网页和小程序各自交付。实际做第二端时再提取共享 TypeScript 规则与数据格式。接入账号后，存档仍归游戏服务。
- 认证使用 OIDC 授权码流程与 PKCE。各应用注册独立客户端和回调地址，由应用管理会话和资源权限。练习环境验证退出、账号恢复、凭证撤销和密钥轮换后，再评估接入真实私人数据。

## 本地启动

两个终端分别运行。需要 Node.js、前端依赖和 Go 1.26。

```powershell
Set-Location workstation-backend
go test ./...
go run .
```

```powershell
Set-Location frontend
npm ci
npm run dev -- --host 127.0.0.1 --port 5174
```

Go API 监听 `127.0.0.1:8001`，默认使用 `workstation-backend/workstation.sqlite`，可通过 `WORKSTATION_DB_PATH` 指定文件。Vite 在本地模式下将 `/api/workstation` 转给 Go，旧版 API 仍走 `8000`。打开 [项目管理](http://127.0.0.1:5174/workstation/projects) 或 [静态原型](http://127.0.0.1:5174/personal-preview.html)。本地服务仅供回环地址访问。
