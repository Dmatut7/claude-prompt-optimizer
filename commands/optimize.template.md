---
description: Codebase-aware prompt optimizer — rewrite a rough request into a clear, specific, executable prompt grounded in this project's real code; preview & confirm before executing
argument-hint: <your rough request, e.g. fix the login bug>
allowed-tools: Read, Grep, Glob, Bash(git status:*), Bash(git log:*), Bash(ls:*), Bash(find:*), Bash(cat:*), Bash(wc:*), Bash(tree:*), Bash(rg:*)
---

# /optimize — codebase-aware prompt optimizer

The user gave a request that may be rough or vague. Your job is **not to do it directly**, but to first rewrite it into a clear, specific, executable prompt that is **grounded in this project's real code**, then execute it after the user confirms.

(This is the English alias of `/优化`; both share the same optimization engine below. The optimized prompt is written in the same language as the user's request.)

## The user's raw request

$ARGUMENTS

> If the above is empty, ask the user in one line what they want to do, then continue this flow.

## Step 1 — Explore the current codebase (critical, do not skip)

In **this project**, actually look for the real code relevant to the request, and arm the optimized prompt with real facts:

- Get the project shape & stack: `ls`, key config files (package.json / pyproject.toml / go.mod / Cargo.toml …), README, `git status`.
- Use `Glob` / `Grep` (or `rg`) on keywords from the request to locate the **real names and paths** of relevant files, dirs, functions/classes/types/routes/config.
- **Large codebase**: do NOT read the whole repo. First locate the *relevant scope* (which dirs/modules), then focus-read the key parts; figure out what to change and what NOT to touch.
- `Read` the few most relevant files to confirm real symbol names and existing conventions (to infer style/constraints).
- **Don't fabricate** — if you can't find something, note "not located" and have the optimized prompt instruct the executor to locate it first.

## Step 2 — Optimize per the engine

Using the optimization engine below, combined with the real code found in Step 1, produce the optimization result.

{{ENGINE}}

## Step 3 — Preview (for the user)

Render the engine output into a **readable preview** rather than dumping raw tags. Suggested layout:

```
## ✨ Optimized prompt
<render OPTIMIZED content, cleanly formatted>

## 📊 Clarity score  before <before_total>/35  →  after <after_total>/35
<optional: list per-dimension before→after, highlight the biggest gains>

## 🔧 What changed
<CHANGES list>

## ⚠️ Needs your decision
<DECISIONS list; omit this section if "无"/none>

## 📌 Assumptions / codebase findings
<ASSUMPTIONS list; omit if none>
```

Then explicitly ask the user: **"✅ Run it / ✏️ I'll tweak the ask / 🔄 Re-optimize"**.

## Step 4 — Act on the user's choice

- **Run it**: treat the `<OPTIMIZED>` prompt as your task and start executing it for real (now you may read/write files and implement). If it says "explore & restate understanding before editing", do that first.
- **Tweak**: take the user's additions, go back to Step 1/2 and re-optimize.
- **Re-optimize**: redo a fresh version from another angle.

> Note: Steps 1–3 **only optimize and explore — never modify any file**; only after the user confirms in Step 4 do you actually start.
