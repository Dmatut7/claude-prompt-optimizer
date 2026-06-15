# CLAUDE.md — jd 项目工作手册

> 给在本仓工作的 AI / 维护者。先读这页再动手。

## 这是什么

**jd = 代码库感知的提示词优化器**,主要在 Claude Code 终端用。用户写一句粗糙需求,优化器先**探查当前项目真实代码**,再把需求改写成清晰、具体、扎根真实文件、标好范围/约束/验收/待拍板项的高质量提示;预览(清晰度评分 + 改了什么 + ⚠️需用户拍板)→ 用户确认 → 执行。解决"人表达不清 + AI 没真正理解就动手(尤其大代码库)"。

## ★ 单一事实来源(改东西前必读)

**`engine/optimize-prompt.md` 是优化逻辑的唯一事实来源。** 两个命令都由它生成:

```
engine/optimize-prompt.md  ──(scripts/build-command.ts 注入)──▶  dist/commands/优化.md      (/优化)
                                                              └▶  dist/commands/optimize.md   (/optimize,英文别名)
                              scripts/install.sh:dist/commands/* ──▶ ~/.claude/commands/(用户级,全局)
```

- **要改优化行为 → 只改 `engine/optimize-prompt.md`**,然后 `npm run build:cmd` 重新生成。
- `dist/commands/*.md` 是**自动生成物,别手改**(会被覆盖);`dist/` 已 gitignore。
- wrapper(交互流程/语言)在 `commands/*.template.md`,占位符 `{{ENGINE}}`。
- **为什么构建到 `dist/` 而非 `.claude/`**:Claude Code 会扫描仓库里的 `.claude/commands` 与 `.claude/skills`;若把生成命令放那儿,又装到 `~/.claude/`,在本仓里 `/优化` 就会重复出现。故仓库不放命令(`.claude/` 已 gitignore),只装到用户级。**不再提供 skill 形态**(它与 `/优化` 命令同名,会在 `/` 面板里重复)——如需"模型自动唤起",再加一个**改名**的 skill。
- 评测脚本 `eval/run-eval.ts` 也直接读同一引擎 → 改引擎能立刻用评测量化。

## 目录

```
engine/optimize-prompt.md   # ★ 引擎(改这里)
commands/*.template.md       # 命令模板(中/英)
scripts/build-command.ts     # 引擎→dist/commands/*;build-command.test.ts 测纯函数
scripts/make-examples.ts     # 从评测产物生成 docs/EXAMPLES.md
scripts/install.sh           # 把 dist/ 命令装到 ~/.claude/ 或 ./.claude/
dist/commands/*.md           # 构建产物(gitignore);install 的来源
eval/optimize-prompt 的评测:
  rubric.md                  # 8 维清晰度评分卡(满分 40)
  corpus/*.json              # 语料(粗糙需求样本;含 cwd 指向 fixture)
  judge.md                   # 独立裁判提示(看完整产出 + 实地核验扎根)
  run-eval.ts                # claude -p 跑语料;--judge 加独立裁判;--concurrency N
  score.ts (+ .test.ts)      # 解析/打分纯函数 + 单测
  fixtures/sample-app/       # 评测用真实感小仓(植入了真实坑+隐蔽业务缺陷)
  reports/                   # 评测报告(*.raw.json 已 gitignore)
  .cache/                    # gitignore:克隆的真实仓/探针/临时日志
NOTES.md / BACKLOG.md        # 研究笔记 / 迭代进度与待办
docs/EXAMPLES.md             # 真实 before→after 示例(npm run examples 重生)
```

## 常用命令

```bash
npm run build:cmd                  # 引擎 → dist/commands(改引擎后必跑)
npm test                           # 单测(score + build-command 纯函数)
npm run typecheck                  # tsc(已排除 eval/fixtures 与 eval/.cache)
npm run eval -- --judge --concurrency 4   # ★ 标准自测:全量语料 + 独立裁判
npm run eval -- --ids 001,004 --judge     # 只跑指定语料
npm run examples                   # 从最新评测产物刷新 docs/EXAMPLES.md
```

- Node ≥22.6(用 `--experimental-strip-types` 直接跑 .ts,无需编译)。
- `claude -p` 走用户 Claude Code 套餐,**不要引任何 API key / 外部付费模型**。

## 评分卡(引擎打磨目标,满分 40)

意图识别 / 目标明确 / 关键上下文与真实文件 / 范围界定 / 约束 / 验收标准 / 歧义标注 / **业务缺陷覆盖**。详见 `eval/rubric.md`。当前裁判分稳定在 ~39/40,扎根真实率 100%。

## 约定 / 坑

- **只在 `dev` 分支工作,绝不碰 `main`,绝不 `git push`。**
- 评测会真实调用 `claude -p`(费额度);标准是全量+裁判跑,但保留防失控上限(`MAX_CALLS_PER_RUN`)。
- 裁判**必须看到完整产出**(OPTIMIZED + DECISIONS + ASSUMPTIONS),否则会低估 ambiguity(见 round 15 教训)。
- 引擎核心原则:扎根真实代码、**绝不编造路径/符号**(含确认"不存在")、范围围栏、explore-first、风险闸(危险操作强制护栏)、反失败清单、审查意图产出审查型提示。
- 每轮:看 BACKLOG + 最近报告 → 选一件最有价值的 → 写计划 → 实现 → 自测(全量+裁判)→ commit(不 push)→ 更新 BACKLOG。
