#!/usr/bin/env bash
set -euo pipefail

# ==== 配置区，按你实际情况改 ====
REPO_DIR="/opt/learntogether"          # 项目在服务器上的实际路径
FRONTEND_DIR="$REPO_DIR/frontend"      # 前端项目路径
FRONTEND_BUILD_OUTPUT="$FRONTEND_DIR/out"   # next export 产物目录，按实际改（也可能是 build/dist）
NGINX_WEB_ROOT="/var/www/benkyo.online"     # nginx root 指向的目录，要跟 nginx 配置一致
DOMAIN="benkyo.online"
COMPOSE_FILE="$REPO_DIR/docker-compose.yml"

echo "==> [1/7] 拉取最新代码"
cd "$REPO_DIR"
git pull

echo "==> [2/7] 构建前端静态文件"
cd "$FRONTEND_DIR"
npm ci
npm run build
# 如果你的项目是 next export 生成静态站点，取消下一行注释；
# 如果 next build 本身就直接产出静态文件（output: 'export'），可以跳过
# npm run export

echo "==> [3/7] 同步前端产物到 nginx 目录"
sudo rsync -a --delete "$FRONTEND_BUILD_OUTPUT"/ "$NGINX_WEB_ROOT"/

echo "==> [4/7] 构建并启动容器 (redis / livekit / backend)"
cd "$REPO_DIR"
docker compose -f "$COMPOSE_FILE" up -d --build

echo "==> [5/7] 等待服务启动..."
sleep 5

echo "==> [6/7] 检查容器状态与端口"
docker compose -f "$COMPOSE_FILE" ps

FAILED=0
for c in learntogether-redis learntogether-livekit learntogether-backend; do
  status=$(docker inspect -f '{{.State.Status}}' "$c" 2>/dev/null || echo "missing")
  if [ "$status" != "running" ]; then
    echo "  ✗ $c 状态异常: $status"
    FAILED=1
  else
    echo "  ✓ $c 运行中"
  fi
done

check_port() {
  local name=$1 url=$2
  if curl -sf -o /dev/null --max-time 5 "$url"; then
    echo "  ✓ $name ($url) 响应正常"
  else
    echo "  ✗ $name ($url) 无响应"
    FAILED=1
  fi
}
check_port "后端"    "http://127.0.0.1:8000/docs"
check_port "LiveKit" "http://127.0.0.1:7880"

if [ -f "$NGINX_WEB_ROOT/index.html" ]; then
  echo "  ✓ 前端静态文件已就位 ($NGINX_WEB_ROOT/index.html 存在)"
else
  echo "  ✗ 前端静态文件缺失，检查 $NGINX_WEB_ROOT"
  FAILED=1
fi

echo "==> [7/7] 检查 nginx 配置并重载"
if sudo nginx -t; then
  sudo systemctl reload nginx
  echo "  ✓ nginx 配置有效，已重载"
else
  echo "  ✗ nginx 配置有语法错误，请看上面的报错"
  FAILED=1
fi

echo ""
if [ "$FAILED" -eq 0 ]; then
  echo "✅ 全部检查通过，https://$DOMAIN 应该可以正常访问了"
else
  echo "⚠️  有检查项失败，请看上面标 ✗ 的部分"
  exit 1
fi