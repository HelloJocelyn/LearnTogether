# 四个仓库的技术架构

配套文档：[产品设计](workstation-product-design.md) · [项目管理](workstation-projects.md)。

## 仓库与部署

| 仓库 | 技术栈 | 运行边界 |
| --- | --- | --- |
| `HelloJocelyn/LearnTogether` | Vite，当前前端沿用确认过的 HTML，后续按功能迁入 React + TypeScript；Go `net/http`，业务数据计划用 SQLite | 私人工作站。应用和 API 由同一私有入口保护，数据库留在服务端 |
| `HelloJocelyn/video-player` | React + Vite + TypeScript，Go `net/http` + SQLite 起步 | 独立公开站。上传和发布 API 受保护，视频放对象存储或托管视频平台 |
| `HelloJocelyn/mini-games` | 云影修仙现有网页版，新共享逻辑优先 TypeScript | 网页独立公开发布，小程序独立发版，Go 服务按联网功能需要再加 |
| `HelloJocelyn/auth-center` | Rust + Axum + Tokio，使用成熟的 OIDC 实现 | 独立登录域名和数据库，为已注册应用提供统一登录 |

```mermaid
flowchart LR
    Owner["本人"] --> Workstation["私人工作站：Vite + Go"]
    Workstation --> Notebook["Notion：学习大纲与笔记"]
    Workstation --> PrivateDB["计划中的 SQLite：学习缓存与账本"]
    Workstation --> Video["公开视频站"]
    Workstation --> Game["公开小游戏"]
    Video --> Media["对象存储 / 托管视频"]
    Workstation -. "后续统一登录" .-> Auth["认证中心：OIDC"]
    Video -. "发布后台登录" .-> Auth
    Game -. "按需接入账号" .-> Auth
```

GitHub 可见性与运行环境的访问权限分别管理。现有 LearnTogether 是公开源码仓库，推送工作站分支前确认源码可公开。Notion 密钥、实际学习内容、账本和数据库文件留在私有环境。当前 Go 服务仅供本机开发，无内置登录，正式部署前须保护工作站页面和 API。

## 个人工作站实现

- `frontend/index.html` 是个人站首页，由已确认的原型直接迁入。水面、学习路线、放映游戏和浏览器账本交互沿用原型。原预览入口 `/personal-preview.html` 跳转到首页。接入真实数据时可按功能拆为 React 组件。
- `workstation-backend/` 保留 Go 服务的本地启动基础。Notion、账本和投资学习尚未接入。四个产品的管理放在仓库文档中。
- `backend/` 为原共享自习室的 Python/FastAPI 服务。Go 服务不会读取或迁移旧版 SQLite。旧部署继续使用 `v1.0.0`，新旧服务可同时本机运行。
- 已实现的 Go API 为 `GET /api/workstation/health`。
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

Go API 监听 `127.0.0.1:8001`。Vite 在本地模式下将 `/api/workstation` 转给 Go，旧版 API 仍走 `8000`。打开 [个人站首页](http://127.0.0.1:5174/)。当前首页的示例学习数据和浏览器账本可独立运行，本地 API 仅供回环地址访问。
