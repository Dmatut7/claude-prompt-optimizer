#!/usr/bin/env bash
# 把 /优化 斜杠命令安装到用户级 ~/.claude/commands/,使其在任意项目可用。
# 用法: bash scripts/install.sh [--project]
#   (无参)   安装到 ~/.claude/commands/优化.md   —— 全局,所有项目可用
#   --project 安装到 ./.claude/commands/优化.md    —— 仅当前项目
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SRC_DIR="$REPO_ROOT/.claude/commands"
CMDS=("优化.md" "optimize.md")  # 中文命令 + 英文别名,共用同一引擎

# 先确保命令是最新的(从引擎重建)
if command -v node >/dev/null 2>&1; then
  node --experimental-strip-types "$REPO_ROOT/scripts/build-command.ts" || true
fi

if [[ ! -f "$SRC_DIR/优化.md" ]]; then
  echo "找不到 $SRC_DIR/优化.md,请先运行: npm run build:cmd" >&2
  exit 1
fi

if [[ "${1:-}" == "--project" ]]; then
  DEST_DIR="$(pwd)/.claude/commands"
else
  DEST_DIR="$HOME/.claude/commands"
fi

mkdir -p "$DEST_DIR"
for c in "${CMDS[@]}"; do
  cp "$SRC_DIR/$c" "$DEST_DIR/$c"
  echo "✓ 已安装 $DEST_DIR/$c"
done
echo "  在 Claude Code 里输入  /优化 <你的需求>  或  /optimize <your request>  即可使用。"
