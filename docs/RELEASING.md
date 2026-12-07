# 发布链路（维护者）

> 一句话：**bump 版本 → 打 tag → CI 跑测试并用 OIDC 发布**。没有 token，没有 OTP，没有手动 `npm publish`。

## 0. 一次性配置（已经做过，换账号或换仓库才需要重复）

在 `npmjs.com/package/dsh-selection-explainer/settings` → **Trusted Publisher** 里：

| 字段 | 值 |
|---|---|
| Provider | GitHub Actions |
| Organization or user | `EoLW` |
| Repository | `dsh-selection-explainer` |
| Workflow filename | `release.yml` |
| Environment | 留空 |
| Allowed actions | **Allow npm publish** 勾上；**Allow npm dist-tag** 不勾 |

不勾 `Allow npm publish` 的话，npm 只接受 staged publishing（版本先进待审队列，要人工批准），CI 会失败。不勾 `dist-tag` 是最小权限——workflow 不动标签，`publish` 自己会把新版本设为 `latest`。

## 1. 日常发版

```powershell
# 1) 定版本：改行为用 minor，修 bug 用 patch
npm version patch --no-git-tag-version

# 2) 写 CHANGELOG.md（版本号与 package.json 一致）
#    然后提交
git add package.json CHANGELOG.md
git commit -m "chore: release <version>"

# 3) 打 tag 并推送——这一步触发发布
git tag v<version>
git push origin main --tags
```

展示面在发布时冻结：npm 页面与已装用户的插件卡片渲染的是发布那一刻的 `README.md`、`locale/*.json` 和 `screenshots.json`。只改这些展示文本，也要走一次发版才会出现在 npm 页和已装用户的卡片上。

## 2. CI 做了什么

`.github/workflows/release.yml` 由 `v*` tag 触发：

1. `npm install -g npm@latest`（trusted publishing 需要较新的 npm）
2. **校验 tag 与 `package.json` 版本相等**，不等直接失败
3. 跑 `npm test`（与本地同一入口，顺序为 `audit-repo` → `smoke-render` → `verify-spec` → `explain-host` → `audit-cascade`）
4. `npm publish --provenance --access public`

第 4 步没有任何 `NODE_AUTH_TOKEN`：npm 拿 GitHub Actions 的 OIDC 令牌换一个短期凭据，同时签 SLSA provenance 并推到 sigstore 透明日志。

## 3. 发布后核对

```powershell
npm view dsh-selection-explainer version dist-tags --json --registry=https://registry.npmjs.org
npm view dsh-selection-explainer@<version> dist.attestations --json --registry=https://registry.npmjs.org
npm install dsh-selection-explainer@latest --prefix .\tmp-install
```

要看到：`dist-tags.latest` 指向新版本、`dist.attestations.provenance.predicateType` 是 `https://slsa.dev/provenance/v1`、安装后的 `package.json` 里 `dsh.bundle` 存在。

## 4. 状态机与坑

| 现象 | 含义 | 处理 |
|---|---|---|
| **Validating** | npm 自动审核（供应链扫描）未完成，版本暂不可安装 | 等；几十分钟内通常转 Published。超过几小时再找 support |
| `EPUBLISHCONFLICT` | 版本号已存在 | **不能覆盖**。bump 一个新版本重发 |
| `E403 … 2FA required` | 走的是手动发布，且账号无 2FA | 账号已开 2FA；手动发要 `--otp=`。优先用 CI |
| `EOTP` | 手动操作要一次性验证码 | 加 `--otp=(Read-Host "OTP")` 重跑 |
| 首发只落了 `0.0.0-stage` | npm 先占名、版本上传失败 | 补发真实版本；占位壳可 `npm unpublish` 掉 |

## 5. 本地应急发布

只在 CI 不可用时用。`provenance` 只能在受支持的 CI 里生成，所以必须显式关掉：

```powershell
npm publish --provenance=false --registry=https://registry.npmjs.org --otp=(Read-Host "OTP")
```

仍然要先 bump 版本。发完把 `dist-tags` 核对一遍，避免 `latest` 停在旧版本。

## 6. 版本号约定

- `package.json`、git tag（`vX.Y.Z`）、`CHANGELOG.md` 三者必须一致：workflow 卡 tag 与前两者，第三腿由 `node tests/audit-repo.js` 卡——CHANGELOG 缺当前版本条目、或 `## Unreleased` 不在最前，审计即失败。
- 已发布版本不可修改、不可覆盖，也不能复用被删掉的版本号（如 `0.0.0-stage`）。
- 行为变更走 delta spec（见 `AGENTS.md`），发版前确认 spec 与实现同步。
