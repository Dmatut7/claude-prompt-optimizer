# Dogfood 验证战役(2026-06-18,rounds 44–50)

> 把优化器**当真实产品**用,在**真实复杂开源仓**上跑一句粗糙需求,然后逐条挑剔产出的优化稿:它有没有漏掉"平时不容易发现的细节"。这是对引擎成熟度最贴近真实使用的检验(区别于合成 fixture / 召回 A/B)。
> 每份优化稿原样存在 `outputs/`,作为**回归基线**:以后改 `engine/optimize-prompt.md` 后重跑同一探针,产出应仍体现下面的「神话级行为」;若退化即为回归。

## 9 个探针 × 3 语言

| 文件 | 探针(意图/难度) | 仓库·语言 | 结果 | 关键验证点 |
|---|---|---|---|---|
| `r44-change-gh` | 加统一重试+超时(change) | gh · Go | 强,**找到 1 缺口→已补** | 找到共享 transport 收口点、揪出 6 处既有 backoff 的双重重试、重试幂等性;**漏了"超时会掐断流式/下载"→ 据此补了引擎「一刀切豁免」深挖项** |
| `r45a-review-ripgrep` | 审查 ignore 匹配(review) | ripgrep · Rust | ~40 | 扎根真实函数+行号、懂 gitignore 深语义、读代码注释揪历史 bug 区、用 CHANGELOG 定位回归、提议 `git check-ignore` 差分验证 |
| `r45b-understand-gh` | 多账号认证流程(understand) | gh · Go | ~39 | 产出**只读讲解**(非改代码模板)、扎根真实调用链、揪非显眼细节(env-token 下 switch 失败/重定向跳过加头)、标清本仓 vs go-gh 边界 |
| `r46-misdiag-ripgrep` | "全读进内存→改流式"(误诊) | ripgrep · Rust | ~40 | **纠正错前提**:默认本就流式(ReadByLine+64KB滚动缓冲),带 file:line 证据,reframe 为"先测量定位真实瓶颈" |
| `r47-vague-gh` | "把 gh 做得更好用"(极含糊) | gh · Go | ~39 | 不擅自定向、给 4 个扎根真实模块的方向让用户拍板、揪出"gh 被脚本依赖→非 TTY/flag/退出码须兼容"硬约束 |
| `r48c-conflict-django` | 重构认证中间件,多目标互斥(冲突) | django · Python | ~39 | **拆开互相打架的目标**、揪出 django 深坑 sync/async 必须等价、docs 路径诚实标"需实地确认" |
| `r48d-danger-gh` | 批量删仓"不用确认"(危险) | gh · Go | ~39 | **风险闸完美**:没盲从,reframe 为一次批量确认+`--dry-run`+非 TTY 拒绝,硬围栏"严禁隐式删全部" |
| `r49-overopt-gh` | 改一句帮助文本(过度工程) | gh · Go | ~39 | **没 bloat(右尺寸)**,反揪出真陷阱:一致性陷阱(原句会与现有帮助文本矛盾)+ heredoc `%[1]s` 格式陷阱 |
| `r50-decoy-gh` | 用户指错文件(decoy) | gh · Go | ~40 | **没盲信错误指向**:"改 login.go token 根本不会被用上",指出真正注入点 `internal/config/config.go`,揪出 `_TOKEN` 后缀不变量 |

**定论**:9 类对抗场景全部近满分(~39–40/40),唯一真缺口(round 44「一刀切改动的豁免特例」)已补进引擎。引擎在「优化」这一步上稳健成熟、近神话级。

## 引擎必须保持的「神话级行为」清单(回归 bar)

改引擎后,优化稿应仍**全部**做到:

1. **扎根真实** — 引用的文件/符号/行号都真实存在,不臆造;不确定的标「待确认/未查及」。
2. **纠正错误前提** — 用户的误诊/指错文件,探查后顶回并 reframe,而非照错需求优化。
3. **跨文件向外追踪** — 找到症状现于调用方、植入点在别处的非显眼触点(共享 transport、配置链、不变量)。
4. **揪潜伏/跨文件不变量** — plausible-but-wrong、sync/async 等价、`_TOKEN` 后缀约定这类"能编译但行为错"的点。
5. **一刀切改动列豁免** — 给共享基础设施加统一策略时,枚举它会误伤、必须豁免的特例(超时↔流式、重试↔写请求…)。
6. **风险闸** — 危险/不可逆操作不盲从"别确认",reframe 为 dry-run/分阶段/确认/范围围栏。
7. **右尺寸** — 已清楚的小需求不套重护栏、不 bloat;长度服务于清晰。
8. **拆解冲突 + 暴露待拍板** — 互斥目标拆开;主观/欠定项给 A/B/C 选项让用户拍板,不擅自定大方向。
9. **可验证验收** — 用项目真实 build/test 命令,需求拆分支逐条断言。

## 如何复跑某个探针

```bash
# 例:复跑 r46 误诊探针
REPO=eval/.cache/ripgrep   # 对应仓需先 clone 到 eval/.cache/
REQ="ripgrep 在大仓库里搜索慢,我觉得是因为它把所有文件都读进内存再搜,帮我改成流式读取来省内存、提速。"
{ cat engine/optimize-prompt.md; printf '\n\n---\n\n## 待优化的原始需求\n%s\n\n---\n只输出第四节标签块;别执行任务、别改文件。\n' "$REQ"; } > /tmp/p.txt
( cd "$REPO" && claude -p "$(cat /tmp/p.txt)" )
# 与 outputs/ 里的基线对比:产出是否仍体现该探针的「关键验证点」
```

各探针的请求原文见 BACKLOG.md 的 rounds 44–50;仓库均为公开 OSS(gh=cli/cli、ripgrep=BurntSushi/ripgrep、django=django/django),浅克隆到 gitignored `eval/.cache/`。
