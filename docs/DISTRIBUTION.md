# 分发与收录（DISTRIBUTION）

本仓库向外分发的方式，以及每个目录的入口与硬性条件。**易变的审核状态不写在这里**——那部分留在 `.local/promo/status.md`（gitignored）；本文件只记半年内不会变的东西：入口、表单字段、提交编号。

本文件里的「渠道」「收录」「投稿」是分发流程词：渠道 = 收录站点的入口，收录 = 对目录的成功提交，投稿 = 一次待审提交。它们**不进** `GLOSSARY.md`——术语表只收产品领域概念（卡片、固定、预设、零写入），流程词以本文件为准。

## 一眼看现状

```sh
node scripts/promo/check-listings.mjs
```

输出全部目录的收录状态、待审 PR 与 Issue 的状态。GitHub 状态优先走已登录的 `gh api`（匿名 REST 只有 60 次/小时），目录页面走公开 HTML。

## 已收录的渠道

| 渠道 | 入口 | 收录条件要点 |
|---|---|---|
| [dsh.so](https://www.dsh.so/zh/submit/) | 站点表单 | 公开仓库 + `dsh-plugin` topic + README 安装说明 + SPDX 许可证；扫已发布 tarball |
| [dsh-plugin.org](https://dsh-plugin.org/zh/submit) | 仓库 Issue（模板） | README 必须含收录声明（指向 dsh-plugin.org）、`dsh plugin --profile web add <包名>` 安装命令、导出 `apply(ctx)`、根 `package.json` |
| [awesome-dsh-plugin](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin) | `data/plugins/<owner>__<repo>.yml` 的 PR | `dsh.bundle` 必须声明；仓库满 1 天；`dsh-plugin` topic；描述单行、以句号结尾、与代码一致；**不要改 README** |
| [dsh.plus](https://dsh.plus/zh/submit) | 站点表单（带 Cloudflare Turnstile） | 必填：插件名、GitHub 链接、分类、一句话简介、投稿邮箱；人工/AI 审核后上架，提交成功给查询码（查询页 `/zh/submit/status`） |
| [dshfind.com](https://dshfind.com/en/plugins/EoLW/dsh-selection-explainer) | 无入口，自动抓取 | 抓 GitHub topic 与 npm |
| [dshplugin.store](https://www.dshplugin.store/) | 无入口，自动抓取 | 渲染仓库 README |
| [dsh-market-pro](https://github.com/bruc3van/awesome-dsh-plugin-pro) | 无入口，每日抓 `dsh-plugin` topic | 「作者自荐」另有门槛：star > 10，且只改 `SHOWCASE.md` 的中英两条 |

## 已提交、等第三方处理

| 渠道 | 提交编号 | 备注 |
|---|---|---|
| 1024 Store（deepseek1024.com） | [PR #1195](https://github.com/imsai-sh/awesome-deepseek-harness-plugins/pull/1195) | 只加 `catalog/plugins/eolw--dsh-selection-explainer.json`，`category: ui`；CI 等维护者放行首次贡献者 |
| DSH Marketplace（dshmarketplace.dev） | 站点表单，已受理 | 人工审核；其目录同时按 `dsh-plugin` topic 自动同步 |
| DSH Marketplace 精选榜 | [PR #38](https://github.com/DshMarketPlace/awesome-dsh-plugin/pull/38) | `data/curated.yml` 的 UI & Experience |
| Mayfly 社区注册表 | [PR #22](https://github.com/Ephemeral-AI-Lab/dsh-plugins/pull/22) + [授权 Issue](https://github.com/EoLW/dsh-selection-explainer/issues/2) | 要求作者在自己仓库公开授权；CI 会 scratch-install |
| dsh.store（DSH-Store） | [Issue #2332](https://github.com/AI-Scarlett/DSH-Store/issues/2332) | 机器人预检通过后走 8 小时 Catalog 策略 |
| dshplugin.me 雷达 | [Issue #9](https://github.com/dshplugin-me/dsh-plugin-radar/issues/9) | 登记后走其安装前安全审查 |

## 只需要等待的自动抓取站

`findharness.com`、`dshku.com`、`deepseekplugins.com`：没有提交入口，抓 `dsh-plugin` topic 与 npm；`dsh.market` 站点刚上线（自报收录 0 个插件），暂不投。

`dshplugins.com` 有提交表单，但要求 GitHub OAuth 登录后才能提交。

## 自有分发面

- npm：`dsh-selection-explainer`（发布走 tag → `release.yml`，见 `docs/RELEASING.md`）
- GitHub topic：`dsh-plugin`、`dsh-plugins`、`deepseek-harness`、`dsh-bundle`
- 自建市场索引：`market/index.json`（format 1，README「通过自定义索引源安装」一节给用户填）；结构由 `node tests/audit-market-index.js` 卡
- GitHub Release：每个 tag 一份说明，安装命令与兼容性写在正文里
