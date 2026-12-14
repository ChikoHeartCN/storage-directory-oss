#!/bin/bash
# 储物目录 · 本地一键部署（单端口：静态页面 + 同步 API + AI 识图）
#
# 用法：
#   ./serve.sh                        # 默认 8899，本地数据存 ./.local-data
#   PORT=9000 ./serve.sh              # 换端口
#   SD_AI_TOKEN=xxx SD_CF_ACCOUNT=yyy ./serve.sh   # 带 AI 识图
#
# 说明：
#   - 单端口同时提供前端页面和 /api/*，前端用同源相对路径，云同步/识图都能用
#   - SD_DEV_AUTH=1：本地无需邮箱验证码，自动用 dev@example.com 身份
#   - 数据存本项目 .local-data，与其它实例互不影响
#   - 手机同 Wi-Fi 可直接访问 http://<局域网IP>:8899/
set -e
cd "$(dirname "$0")" || exit 1

PORT="${PORT:-8899}"
BIND="${BIND:-0.0.0.0}"
DATA_DIR="${DATA_DIR:-$PWD/.local-data}"

LAN=$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || hostname -I 2>/dev/null | awk '{print $1}')

mkdir -p "$DATA_DIR"

# 本地 AI 配置（可选）：优先读取 .local-data/ai.env，已被环境变量覆盖时不生效
AI_ENV_FILE="${AI_ENV_FILE:-$DATA_DIR/ai.env}"
if [ -f "$AI_ENV_FILE" ]; then
  set -a
  # shellcheck disable=SC1090
  . "$AI_ENV_FILE"
  set +a
fi

echo "储物目录 · 本地服务启动"
echo "  本机   http://localhost:$PORT/"
echo "  手机   http://${LAN:-<你的局域网IP>}:$PORT/     （同一 Wi-Fi）"
echo "  数据   $DATA_DIR"
if [ -n "$AI_URL" ] && [ -n "$AI_MODEL" ]; then
  echo "  AI识图 已配置（$AI_MODEL @ $AI_URL）"
elif [ -n "$SD_AI_TOKEN" ] || [ -n "$CF_AI_TOKEN" ]; then
  echo "  AI识图 已配置（Cloudflare Workers AI）"
else
  echo "  AI识图 未配置（可在 $AI_ENV_FILE 写入 AI_URL/AI_KEY/AI_MODEL）"
fi
echo "  按 Ctrl+C 停止"
echo ""

export SD_DEV_AUTH=1
export DATA_DIR
export BIND
export PORT
export CF_AI_TOKEN="${SD_AI_TOKEN:-${CF_AI_TOKEN:-}}"
export CF_ACCOUNT_ID="${SD_CF_ACCOUNT:-${CF_ACCOUNT_ID:-}}"

exec python3 server/app.py
