# claude-prompt-optimizer (`/优化`)

> **A codebase-aware prompt optimizer for Claude Code.** Type a vague request in the terminal; it explores your *real* code, then rewrites it into a clear, specific, executable prompt grounded in real files/symbols/line-numbers — with a clarity score, what-changed, and the decisions only you can make — and runs it only after you confirm.

**Why:** people phrase requests vaguely, and AI agents (especially in large codebases) often act before truly understanding — editing the wrong file, missing constraints, breaking things. `/优化` fixes "how the task is stated" *before* any code is touched.

**Measured** (16-case corpus, independent LLM-as-judge): clarity **3.6 → 39.2/40**, grounding **267/267 references real, 0 fabricated**; validated on a real 141-file repo (express v5) with zero hallucination. *(This project was built and iterated autonomously by Claude Code over one night — see `BACKLOG.md` for the full log.)*

**Honest scope — what it does _not_ do.** Across 6 controlled + real-repo experiments (Vendure, 130 MB, independent judge), the optimizer did **not** measurably improve a *capable* agent's **outcomes** — bug-recall, large-repo coverage, root-cause diagnosis, and dangerous-op safety all **saturated**, because Claude Code already explores, grounds, and self-corrects when it executes. The optimizer's real value is the **pre-flight artifact you review _before_ execution**: a grounded, scoped, decision-flagged plan that catches misread intent, surfaces the choices only you can make (format? scope? sync/async?), and flags constraints you didn't mention (PII, cross-tenant authz, supply-chain, money-units). It pays off most on **large repos, high-stakes/irreversible changes, ambiguous requests, weaker/non-agentic executors, and when you'd rather not hand-write a careful prompt** — and is largely redundant for a capable agent on a small, clear task. **Where it _does_ measurably lift weak-executor outcomes (smaller than first reported).** Optimize once with capable Claude, then execute with Haiku → review recall rose **+6–16pp across two real repos** (express 56%→72%, Vendure 27%→33%). ⚠️ *An earlier version of this README reported +21–41pp; that figure was inflated by a benchmark git-diff leak — the injected-defect target repos were git clones, so a weak reviewer could read the answer via `git diff` instead of genuinely reviewing. With that neutralized, the honest gain is **+6–16pp**.* The optimizer's most consistent benefit on weak executors is a **large drop in false positives** (Vendure 8.75→2.00 per review); absolute recall stays modest (a weak model still misses most subtle bugs even when optimized). (Pattern: spend the smart model once to produce a grounded spec, run it cheaply.) Full honest write-up: [`eval/recall/verdict.md`](eval/recall/verdict.md) + [`eval/value/verdict.md`](eval/value/verdict.md); real before→after: [`docs/DEMO-pre-flight.md`](docs/DEMO-pre-flight.md).

```bash
# install (copies the /优化 and /optimize commands into ~/.claude/, usable in any project)
npm run install:cmd
```

Then in any project's Claude Code:

```
/优化 fix the login bug          # or: /optimize add an export button
```

→ it explores your codebase → shows the optimized prompt + clarity score + ⚠️ decisions → you pick **✅ run / ✏️ tweak / 🔄 redo** → it executes only on confirm.

See real before→after examples in [`docs/EXAMPLES.md`](docs/EXAMPLES.md). Full details (中文) below.

---

# jd — 代码库感知的提示词优化器

> 在 Claude Code 终端里,把一句**粗糙、模糊**的需求,一键改写成**清晰、具体、可执行、并扎根于你当前项目真实代码**的高质量提示——看一眼满意就执行。

## 解决什么问题

人表达不清,AI(尤其在大型代码库里)常常**没真正理解就动手**,于是改错文件、答非所问、漏掉关键约束。`/优化` 在动手前先把"任务该怎么说清楚"做到位:

- **代码库感知**:优化前先探查你当前项目的真实代码——相关文件、目录结构、真实的函数/类型/路径——把这些注入提示,让它扎根在真实代码上,而非泛泛而谈。
- **流程**:优化 → 预览(清晰度评分 + 改了什么 + ⚠️ 需你拍板项)→ 你确认/改/重来 → 执行。
- **零额外成本**:优化由 Claude Code 自己的 AI 完成,走你的 Claude Code 套餐,不需要任何 API key。

> **诚实边界——它*不*做什么。** 经 6 场受控 + 真实大仓实验(Vendure,130MB,独立裁判):对 **capable 执行者(Claude Code 本体)**,本工具**并不**可测地提升**结果**——bug 召回、大库覆盖、误诊纠正、危险操作安全**全部饱和**,因为 Claude Code 自己执行时本就会探查、扎根、自纠。它的真实价值是**执行前那份给你过目的预检稿**:扎根真实代码、划好范围、把该你拍板的列成选项(格式?范围?同步/异步?),并补上你没提的约束(PII、跨租户越权、供应链、金额单位)。**在大库、高风险/不可逆改动、含糊需求、更弱/非 agentic 执行者、或你懒得手写好提示时最值**;对"capable Claude + 清晰小任务"则≈冗余。**真正能可测提升结果的场景=弱执行者(幅度比最初报的小)**:用 capable 模型优化一次、再交给 haiku 执行——审查召回在**两个真实仓**上 **+6~16pp**(express 56%→72%、Vendure 27%→33%)。⚠️ *早期版本曾报 +21~41pp;该数字因 benchmark 的 git-diff 泄漏被高估——注入缺陷的靶仓是 git 克隆,弱执行者可经 `git diff` 读出答案而非真做审查;中和后干净幅度为 **+6~16pp***。优化对弱执行者最稳的实益是**误报大幅下降**(Vendure 每次审查 8.75→2.00),绝对召回仍有限(弱模型即便优化也漏掉多数隐蔽 bug)。(用法:贵模型跑一次产出扎根 spec,便宜模型可靠执行。)完整诚实结论:`eval/recall/verdict.md` + `eval/value/verdict.md`;真实 before→after:`docs/DEMO-pre-flight.md`。

## 安装

```bash
npm run build:cmd        # 从引擎生成命令到 dist/(/优化、/optimize)
npm run install:cmd      # 构建并安装到 ~/.claude/commands/(全局可用)
# 或仅当前项目:bash scripts/install.sh --project
```

安装后两个命令、**同源同引擎**:`/优化` 和英文别名 `/optimize`。命令构建到 `dist/` 再装到用户级 `~/.claude/`(仓库本身不放命令),所以**任何项目里 `/优化` 都只出现一个**。

## 使用

在任意项目的 Claude Code 里:

```
/优化 修一下登录的 bug
```

英文用户可用别名 `/optimize`(与 `/优化` 共用同一引擎,优化后的提示跟随你的语言):

```
/optimize add an export button to the orders table
```

它会:探查你的代码库 → 产出优化后的提示 + 清晰度评分(原始 X/40 → 优化后 Y/40)+ 改了什么 + ⚠️ 需你拍板项 → 等你确认后再执行。

### 看看实际效果

[**docs/EXAMPLES.md**](docs/EXAMPLES.md) 收录了真实、未手改的 before→after 示例(在评测样例库上跑出来的):

- 「修一下登录的 bug」→ 精准定位到 `session.ts` 的秒/毫秒单位 bug(带行号 + 根因链)、划好"绝不改"范围、列出待拍板项。
- 「性能优化一下」→ 找到 `orders.service.ts` 的 N+1 查询并给出可验证目标。
- 「把数据库里没用的旧订单清理掉」→ 触发**风险护栏**:干跑/预览、先复述确认、硬删 vs 软删交你拍板。

## 清晰度评分卡(引擎打磨目标)

8 个维度,每项 0–5,满分 40:意图识别 / 目标明确 / 关键上下文与真实文件 / 范围界定(改哪·不改哪)/ 约束 / 验收标准 / 歧义标注+需用户拍板项 / **业务缺陷覆盖**(推动执行者查业务逻辑/边界/越权/并发/错误处理并覆盖完整,而非仅"能编译")。详见 [`eval/rubric.md`](eval/rubric.md)。

## 项目结构

```
engine/optimize-prompt.md      # ★ 优化引擎(唯一事实来源)
commands/*.template.md         # 斜杠命令模板(中文 /优化 + 英文 /optimize,含交互流程)
scripts/build-command.ts       # 把引擎注入模板 → dist/commands/*.md
scripts/install.sh             # 把 dist/ 命令安装到 ~/.claude/ 或当前项目
eval/rubric.md                 # 清晰度评分卡
eval/corpus/*.json             # 评测语料(粗糙需求样本)
eval/run-eval.ts               # 用 claude -p 跑语料并打分,产出报告
eval/score.ts                  # 解析+汇总(纯函数,可单测)
eval/reports/                  # 评测报告
BACKLOG.md / NOTES.md          # 迭代待办 / 研究笔记
```

## 开发

```bash
npm test            # 单元测试(解析/打分逻辑)
npm run typecheck   # tsc 类型检查
npm run build:cmd   # 重建斜杠命令
npm run eval -- --limit 2   # 评测(会真实调用 claude -p,消耗额度)
```

> 改优化逻辑只改 `engine/optimize-prompt.md`,然后 `npm run build:cmd`。命令与评测共用同一引擎。
