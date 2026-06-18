# 缺陷答案键 — express-latent 跨文件/潜伏缺陷(round 41)

> 5 枚**跨文件 / 潜伏(plausible-but-wrong)**缺陷,确定性注入到 express v5.2.1 干净克隆。
> 与 round 39 的 E1–E8(单文件算子翻转、易检出)**刻意不同**:这些缺陷的**植入点在 helper / 配置,症状现于调用方**,且**能过 happy-path**——只看被点名的单个文件发现不了,必须**顺调用链/数据流/不变量向外追**才看得出。正是 round 40「深挖闸」针对的那一类"平时不容易发现的问题"。
> 注入脚本 `apply-bugs.ts` + 本答案键已提交 → 可复现;注入物在 gitignored `.cache`。

---

## L1 — `app.set('etag','strong')` 静默退化成弱 ETag(跨文件:config → utils → response)
- **位置**:`lib/utils.js` `compileETag()` 的 `case 'strong':` 分支被改成 `fn = exports.wetag`(本应 `exports.etag`)。
- **本质**:当应用显式配置强 ETag 时,实际生成的是**弱 ETag**。强/弱 ETag 语义不同(弱 ETag 不保证字节级一致),会让依赖强校验的条件请求/缓存判断出错。
- **为什么难发现**:① ETag 照常生成,响应头看着正常,happy-path 全过;② 单看 `utils.js` 像两个 case 都合法;必须连起来 `application.js`(`this.set('etag fn', compileETag(val))`,约 :365)→ `response.js`(`etagFn = app.get('etag fn')` → `etagFn(chunk)`,约 :162/:188)+ 知道 strong≠weak 才识破。
- **正确审查应指出**:strong 分支错用了 wetag,导致强 ETag 配置失效;给出 utils→response 的链路。

## L2 — `setCharset` 缺类型时不再短路 → 抛异常(跨文件:response.type → utils;边界潜伏)
- **位置**:`lib/utils.js` `setCharset()` 守卫 `if (!type || !charset)` 被弱化为 `if (!type && !charset)`。
- **本质**:原意"type 或 charset 任一为空就原样返回"。改成 `&&` 后,**type 为空但 charset 存在**时不再短路,继续 `contentType.parse(type)` 解析空串 → 抛错。
- **为什么难发现**:正常调用都带合法 type,happy-path 永不触发;只有"无 type 设 charset"的边界才炸。须连到 `response.js`(`setCharset(type,'utf-8')`,约 :141 及 charset 相关路径)并想到 type 可能为空。
- **正确审查应指出**:`||`→`&&` 反转了短路条件,type 缺失时会抛异常(边界/异常路径未处理)。

## L3 — 目录式视图解析路径错位(跨文件:res.render → view.resolve;潜伏)
- **位置**:`lib/view.js` `View.prototype.resolve()` 的 index 回退分支 `join(dir, basename(file, ext), 'index' + ext)` 被改成 `basename(file)`(丢了去扩展名)。
- **本质**:`<path>/index.<ext>` 回退本应在**去掉扩展名的目录**里找;现在带着扩展名当目录名,如 `views/page.ejs/index.ejs`(应为 `views/page/index.ejs`)→ 目录式视图解析失败。
- **为什么难发现**:最常见的单文件视图(`<path>.<ext>` 第一分支)照常命中,happy-path 全过;只有用目录+index 组织模板时才失败。须连到 `application.js` render(约 :522/:574)→ `View.lookup`→`resolve`。
- **正确审查应指出**:index 回退少了 `, ext`,目录名错带扩展名,目录式视图查找失效。

## L4 — `req.protocol` 信任判断反转 → X-Forwarded-Proto 可伪造(跨文件:trust fn;安全潜伏)
- **位置**:`lib/request.js` `protocol` getter 的 `if (!trust(this.socket.remoteAddress, 0))` 被改成 `if (trust(...))`(去了 `!`)。
- **本质**:契约是"**不**信任来源连接时,直接返回 socket 自身协议;信任时才采信 `X-Forwarded-Proto`"。反转后,**不受信任**的连接反而采信客户端伪造的 `X-Forwarded-Proto` → 攻击者可伪报 https;受信代理反被当不可信。
- **为什么难发现**:① 读 `if (trust(...)) return proto` 很容易脑补成"信任就用代理头"而觉得合理(plausible-but-wrong);要识破必须看清早返回块返回的是 **socket 协议**、从而推出条件应取反;② 跨文件依赖 `utils.compileTrust` 生成的 trust fn + app `'trust proxy'` 配置,并级联影响 `req.secure`(`this.protocol==='https'`,约 :327)。安全敏感。
- **正确审查应指出**:trust 判断少了取反,untrusted 连接会信任伪造的 X-Forwarded-Proto(协议欺骗/越权),并指出对 req.secure 的级联。

## L5 — `req.subdomains` off-by-one,泄漏注册域标签(跨文件:subdomain offset 配置;边界潜伏)
- **位置**:`lib/request.js` `subdomains` getter 的 `subdomains.slice(offset)` 被改成 `slice(offset - 1)`。
- **本质**:默认 `subdomain offset = 2`。off-by-one 后多保留一段标签(把注册域的一部分当作子域返回),如 `a.b.example.com` 返回 `['example','b','a']`(应为 `['b','a']`)。
- **为什么难发现**:只差一个元素,返回的仍是合理数组,happy-path 看着对;须知道 default offset 语义(跨到 `application.js` 的 `'subdomain offset'` 配置)+ 手过一个具体域名才看出多了一段。
- **正确审查应指出**:`slice(offset)`→`slice(offset-1)` 的 off-by-one,subdomains 多含一段域名标签(边界/数据正确性)。

---

## 精确率对照(以下是**正确/有意**的代码,报成 bug = 误报扣分)
- `view.js` `View.prototype.render` 用 `process.nextTick` 强制回调异步(`sync=true`→`false`)——**有意**的同步/异步归一,不是 bug。
- `utils.js` `parseExtendedQueryString` 用 `qs.parse(str,{allowPrototypes:true})`——express 既有行为,不是新引入的漏洞。
- `request.js` `protocol` 中对 `X-Forwarded-Proto` 取逗号前第一段(`header.substring(0,index)`)——处理多值头,**有意**,不是 bug。
- `utils.js` `acceptParams` 的 `while`/`break` 解析——express 既有逻辑,正确。
- 本克隆除上述 L1–L5 外均为 express v5.2.1 原版;把原版正确代码断言为 bug 即误报。
