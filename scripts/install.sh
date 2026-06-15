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
  DEST_BASE="$(pwd)/.claude"
else
  DEST_BASE="$HOME/.claude"
fi

# 1) 斜杠命令
mkdir -p "$DEST_BASE/commands"
for c in "${CMDS[@]}"; do
  cp "$SRC_DIR/$c" "$DEST_BASE/commands/$c"
  echo "✓ 已安装 $DEST_BASE/commands/$c"
done

# 2) skill 版(供模型择机调用)
if [[ -f "$REPO_ROOT/.claude/skills/优化/SKILL.md" ]]; then
  mkdir -p "$DEST_BASE/skills/优化"
  cp "$REPO_ROOT/.claude/skills/优化/SKILL.md" "$DEST_BASE/skills/优化/SKILL.md"
  echo "✓ 已安装 $DEST_BASE/skills/优化/SKILL.md"
fi

echo "  在 Claude Code 里输入  /优化 <你的需求>  或  /optimize <your request>  即可使用;"
echo "  或直接描述含糊需求,模型会择机调用「优化」技能。"
