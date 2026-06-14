# NOTES — 研究与灵感

记录联网研究、提示工程最佳实践、竞品做法。供每轮迭代取用。

---

## 2026-06-15 · 竞品 & 提示优化最佳实践(round 1 调研)

### 竞品怎么做"优化/改进提示词"
| 工具 | 转换什么 | 怎么做 |
|---|---|---|
| **Cursor** | 按保存的 `.mdc` 规则就地重写选中文本 | 模板驱动,**不**扎根代码库——这是要超越的弱版本 |
| **v0 (Vercel)** | 把模糊需求扩成完整 spec | 加 5 层:技术栈 / 功能边界 / UI·UX / **错误处理** / 设计方向。inline opt-in |
| **Qoder Quest** | 执行前先生成技术 **Spec 文档** + 持续同步的 **Repo Wiki** | spec-first + 索引化仓库模型——和我们目标最接近 |
| **GitHub Copilot** | 不重写提示,而是组装**上下文包**(打开的文件+周边代码+`copilot-instructions.md`) | 仓库级持久指令 |
| **Continue.dev** | slash 模板 + 规则拼进 system message;可从 agent 模式**自动生成规则** | "设计工作流,而非提示" |
| **Aider** | 不重写,而是用 **repo map** 给每个请求**扎根** | 见下 |

**结论**:最强模式是 *spec 生成*(Qoder+v0),但我们的差异化是把 spec **扎根到真实符号/路径**——只有 Qoder 尝试。v0 的"opt-in 提议增强" UX + 5 层 spec 清单可直接复用。

### 大型代码库里的提示工程
- **Repo map / 符号图扎根 (Aider)**:随请求发一份紧凑 map——关键类/函数的**类型与调用签名**(非全文)。构建依赖图(文件=节点,引用=边),用 **personalized PageRank** 排出与当前文件最相关的符号,塞进 token 预算(`--map-tokens` 默认 1000)。**这是"扎根真实代码而不爆上下文"的核心机制。**
- **显式界定范围 (Claude Code)**:点名*哪个文件、什么场景、测试偏好*;指出**可参照的现有范式**("照着 HotDogWidget.php 写""只用库里已有的依赖");描述 症状+可能位置+"修好"长什么样。
- **用 `@` 引用真实文件**而非散文——agent 会先读文件再答,锚定事实而非记忆。
- **降幻觉**:让模型当"路由/格式化器"而非事实来源;要求**可验证的引用**(找到支撑出处,无法支撑就撤回);定义拒答/越界模式。

### explore-first / plan-first + 验收标准
- **Explore → Plan → Code → Commit**:直接跳去写代码"会解决错的问题"。Plan 模式=只读不改;探索+计划阶段"token 最便宜、产出最值钱"。只有当 diff 一句话能说清才跳过计划。
- **让 agent 反问用户**(AskUserQuestion 式)收集实现/UI·UX/边界/取舍,再写**自包含 spec**:点名涉及的文件/接口、写明 out-of-scope、以端到端验证步骤收尾。
- **验收标准 = 可运行的检查**:直接嵌入示例测试("validateEmail: a@b.com→true, a@.com→false;改完跑测试")。没有可运行检查,"看起来好了"就是唯一信号。加**对抗性审查**提示:"对照 PLAN.md 审 diff,确认每条需求都实现、列出的边界都测了、**范围外的没动**"。

### 歧义检测 & 暴露"只有人能定"的决策
- **核心失败**:SOTA 模型通常*不*反问——它假设意图就开干。所以歧义检测必须是显式步骤。
- **Intent-Sim(何时反问的具体规则)**:对用户意图估**熵**——生成一个候选澄清问题,自模拟多种用户回答,用 NLI 把等价回答归组,算分组意图的熵。**高熵→问;低熵→继续。**
- **歧义分类维度**:对请求按 *意图清晰度 / 约束完整度 / 风险等级* 打分 + 自然语言理由;生成映射到歧义分类法(词义、范围欠定、缺约束)的**选项 chips**。

### 提示/指令质量的评分卡
- **保持 3–6 个维度,别搞巨型卡**。每条评一个**独立**维度、彼此不矛盾、**可验证**(拆成具体组件而非笼统)。1–5 Likert 是 LLM-as-judge 标准。
- 常见维度:Correctness / Relevance / Clarity / Consistency / Completeness。
- **建议把能确定性计算的就别交给裁判**(如 groundedness = 命中索引的符号占比),减少裁判噪声。

### Top 10 可落地点(按价值排序)
1. **验证式扎根作为硬保证** — 输出提示里每个 文件/符号/类型/路径 都必须在索引(tree-sitter/ctags)里能确认;确认不了就拒绝/标红。**这是护城河。**
2. **Aider 式 repo map + PageRank 相关性**挑选注入哪些真实符号,受 token 预算约束。
3. **永远输出 explore-first 指令**:"读 <真实文件>,确认理解,计划,再改"。
4. **嵌入可机检的验收标准**(示例测试 / build·lint 命令)。
5. **显式范围围栏**("改 X;**别动** Y"),由依赖图推导。
6. **Intent-Sim-lite 歧义闸**:生成 N 种解读,在目标文件/行为上看分歧,高熵才弹决策。
7. **人类专属决策的 decision chips**(产品/UX、业务规则、命名、破坏性变更容忍度)。
8. **5 轴清晰度卡**(specificity / scope / groundedness / verifiability / decidedness),部分确定性计算。
9. **v0 式 5 层 spec 清单**:栈 / 功能边界 / UI·UX / 错误处理 / 设计约束。
10. **opt-in 预览 + 对抗自检**:展示"提示 diff",并用全新上下文核查重写没加任何代码库不支持的东西。

### round 1 已采纳 / 待办映射
- ✅ 已进 engine v1:explore-first、范围围栏、验收标准、歧义标注、禁止编造路径。
- ⏭ 高价值待办(进 BACKLOG):#1 验证式扎根(路径真实性校验,且可做成 eval 确定性指标)、#2 repo map 相关性、#6 Intent-Sim-lite、独立裁判(eval 去偏)、#9 v0 五层清单融入引擎。

来源:Cursor(egghead)、v0 docs、Qoder changelog、Copilot custom-instructions、Continue docs、Aider repomap、Claude Code best-practices、Intent-Sim/AmbiSQL/Clarify-When-Necessary(NAACL/arXiv)、Evidently/Twine(rubric)。
