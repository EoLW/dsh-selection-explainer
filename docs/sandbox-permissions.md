# Windows 沙箱写入权限问题（DSH）

> 适用：Windows 上的 DSH 会话，`workspace-write` 模式。
> 一句话症状：agent 的文件工具能改文件，但 `git` 与 PowerShell 子进程写不进部分目录。
>
> 全文用占位符：`<repo>` 是工作区仓库根，`<user-profile>` 是当前用户目录。
> 不要把绝对路径写进本仓库的任何文件——`tests/audit-repo.js` 的 `walk()` 不读
> `.gitignore`，扫到即 FAIL（`HANDOFF.md` 也因此只用占位符）。

## 1. 现象

在 `workspace-write` 下执行：

```text
git add package.json
fatal: Unable to create '<repo>/.git/index.lock': Permission denied
```

`git commit` / `fetch` / `pull` / `branch` 同样失败；但 `git status`、`git log`、
`git diff`、`git show` 全部正常（读不需要写权限）。

同时，用 PowerShell 在 `tests/`、`.github/` 下 `New-Item` 也会被拒，而在仓库根
与 `.scratch/` 下可以。**但 agent 自己的文件工具（写文件、改文件）对 `.github/`、
`tests/` 完全正常**——这是最重要的一条区分。

## 2. 先分清是谁在写

| 写入方 | 典型操作 | 本次实测 |
|---|---|---|
| agent 文件工具 | 改 `client.js`、改 `.github/workflows/ci.yml` | 全部成功 |
| 子进程 | `git`、`pwsh` 的 `New-Item` / `Set-Content` | 仅部分目录可写 |

报错形态也不同：子进程被拒是裸的 `Access is denied` / `Permission denied`，不是文档
里的 `[sandbox: file access denied under <mode> mode]`。本机会话每步输出都带
`File sandbox enforcement is partial on this host`——在这个模式下，拒绝以普通
Windows 错误的形式出现，容易误判成 NTFS 权限问题。

## 3. 证据

### 3.1 四个目录的 ACL 对比

| 目录 | Authenticated Users | 沙箱授权项（`S-1-4-*`） | 显式 Deny |
|---|---|---|---|
| `<repo>` | Modify | **有**，继承标志 `ContainerInherit, ObjectInherit` | `Everyone: DeleteSubdirectoriesAndFiles` |
| `<repo>/.scratch` | Modify | **有**，同上 | 同上 |
| `<repo>/tests` | Modify | **无** | 无 |
| `<repo>/.github` | Modify | **无** | 无 |
| `<repo>/.git` | Modify | **无** | 无 |

关键点：

1. 四个目录对登录用户都有 `Modify`，`.git` 连一条 Deny 都没有 → **不是普通 NTFS 权限不足**。
2. 差异只在一条授予随机 SID（形如 `S-1-4-<数字>-<数字>`）的 Allow 项，权限为
   `DeleteSubdirectoriesAndFiles, Write, Delete, Synchronize`，且带继承标志。
3. 该 ACE 在仓库根上**是可继承的**，但 `tests` / `.github` / `.git` 并没有继承到它。

### 3.2 写探测矩阵（子进程，受限模式）

| 目标 | 结果 |
|---|---|
| `<repo>/__probe.tmp` | 可写 |
| `<repo>/.scratch/__probe.tmp` | 可写 |
| `<repo>/tests/__probe.tmp` | 拒绝 |
| `<repo>/.github/__probe.tmp` | 拒绝 |
| `<repo>/.git/__probe.tmp` | 拒绝 |

## 4. 机制

沙箱给子进程一个受限令牌：登录用户自己的 SID 在令牌里是 deny-only，所以「ACL 上写着
Modify」并不等于能写。真正的写权限来自那条 `S-1-4-*` 授权项，只有被授予它的路径
才可写。

于是「根可写、子目录不可写」只有一种解释：**授权项加在根上之后，没有重放到已经存在
的子项**。Windows 的继承只对之后新建的子项自动生效；已存在的子目录需要显式重放继承，
而这一步曾在 `grantWrite(<工作区根>)` 时失败（本机历史上报过
`SetNamedSecurityInfoW failed (Win32 5)`）。结果就是根拿到了授权，若干子目录没有。

这也解释了为什么 `git` 必然失败：`.git/index.lock` 需要写 `.git/`，而 `.git/` 恰好
是缺授权项的子目录之一。

## 5. 诊断与修复脚本

DSH 自带技能 `diagnose-windows-sandbox-acl`，一条命令同时诊断与修复：

```powershell
& '<skill-dir>/scripts/diagnose-windows-sandbox-acl.ps1' `
  -Path '<repo>/.git' `
  -AllowRoot '<repo>' `
  -Out '<user-profile>/.dsh/acl-recovery'
```

- `-Path`：失败对象；`-AllowRoot`：允许改动的边界；`-Out`：备份与报告目录。
- 必须在**非受限**（需一次授权 / 完全权限）下跑：脚本要写权限，受限令牌下跑会把沙箱
  自身的限制误报成「缺少权限」。
- 每处改动先备份，产出 `acl-backup-<id>.json` 与配套 `.ps1`，并打印 `ROLLBACK` 命令。

### 本次结果

```text
VERDICT=PRECONDITION      .git 有 WRITE_DAC，缺 WRITE_OWNER
GRANTED=1                 .git 补上当前用户的 FullControl
verification=verified
RECAP ... nextAction=verify_original_confined_operation
```

随后在受限模式重跑原操作：

```text
git add __probe_git.txt
fatal: Unable to create '<repo>/.git/index.lock': Permission denied
```

**结论：脚本修的是「DSH 无法再 provision 授权」的前置条件（写 DAC / 改所有者），
并不直接给子进程写权限。** 子进程要的那条 `S-1-4-*` 授权项，脚本按设计不碰
（技能原文：这类授权项是预期状态，不是冲突）。所以修完后 `git` 仍然需要提权。

## 6. 处置矩阵

| 方案 | 效果 | 代价 |
|---|---|---|
| 单次提权（`workspace-write` → `danger-full-access`，一次性） | 该次命令可写 `.git` | 每次都弹授权；批量操作要合并成一次调用 |
| 会话切「完全权限」(full access) | `git` 与写文件全通，不再弹窗 | 失去沙箱保护，需自行判断命令 |
| 修根目录授权项的重放（DSH 侧） | 一劳永逸 | 目前没有对外的配置开关 |

工程上的取舍：**只要一提交就要写 `.git`**，所以 docs / CI 这类「非代码改动」也会卡在
同一处。把一批改动压成一次提交（squash）能显著减少授权次数。

## 7. 已知坑

1. **仓库内不得出现绝对机器路径**：`tests/audit-repo.js` 会扫所有 `.md`，命中
   Windows 用户目录、本机数据根、macOS / Linux home 路径即 FAIL（精确正则在
   `tests/audit-repo.js` 的 `FORBIDDEN`；本文不在正文里复述这些字面量，否则自己就中招）。
   要留真实路径的证据，放进 `tests/results/`（唯一被审计跳过的目录，且已被
   `.gitignore` 忽略）。
2. **读操作不受影响**：排查时优先用 `git status/log/diff/show` 与 `Get-Acl` 收集事实，
   它们不需要写权限。
3. **不要把命令串成管道**：受限模式下 `| Select-String`、`2>&1` 接原生程序会报
   `\\.\pipe\LOCAL\dotnet_*` 拒绝；改成重定向到文件再读，或让命令直接 `Write-Output`。
4. **退出码不要用 `cmd /c "... & echo %ERRORLEVEL%"`**：`%ERRORLEVEL%` 在解析期
   展开，拿到的是运行前的值。可靠做法：
   `node -e "const{spawnSync}=require('child_process');const r=spawnSync('npm test',{stdio:'inherit',shell:true});console.log(r.status)"`。

## 8. 自检清单

```powershell
# 1) 这个目录有没有沙箱授权项（无输出 = 没有 → 子进程写不了）
(Get-Acl '<repo>/.git').Access |
  Where-Object { $_.IdentityReference -like 'S-1-4-*' } |
  Format-Table IdentityReference, FileSystemRights, InheritanceFlags

# 2) 子进程能不能写（受限模式下跑）
New-Item -ItemType File -Path '<repo>/__probe.tmp' -Force | Out-Null
Test-Path '<repo>/__probe.tmp'; Remove-Item '<repo>/__probe.tmp'

# 3) git 写操作探针（不产生提交）
git add <某个未跟踪文件>; git reset -- <该文件>
```

## 9. 待反馈给 DSH

- `grantWrite(<工作区根>)` 在 `SetNamedSecurityInfoW` 失败后，已存在的子目录不会补到
  授权项；建议失败时重放继承，或至少把失败路径报出来。
- `workspace-write` 的拒绝目前是裸 `Access is denied`，与文档里的
  `[sandbox: ...]` 标记不一致，易被误判为 NTFS 问题。
- `diagnose-windows-sandbox-acl` 覆盖了「缺写 DAC / 改所有者」，但覆盖不到「缺
  `S-1-4-*` 授权项」；是否该给一个显式的「重放工作区授权」入口，值得讨论。


## 10. 补充（2026-12-08 复测，结论修正）

上面第 4 节把原因归到「缺一条沙箱授权项」，**不完整**。拿到完全权限后复测，结论改成下面这样。

### 10.1 真实机制：DACL + 低完整性标签，一次写入

安装的 dsh 里（`app.asar` 内注释）写得很清楚：每次授予都在**同一次**
`SetNamedSecurityInfoW` 里同时写三样东西——

1. 工作区专用 SID 的允许项（`workspaceWriteSid`，**由工作区路径确定性派生**，
   所以每个工作区一个、跨会话稳定）；
2. 对 world 的 `FILE_DELETE_CHILD` 拒绝项；
3. **该目录的低完整性标签**（Low mandatory label）。

并且「授予是 eager 的全树传播」：在目录上 `SetNamedSecurityInfoW` 会立刻走完所有
后代。实现里还有「exact-ACE / exact-deny / exact-label 全对就跳过」的短路。

### 10.2 为什么补 ACL 没用（实测）

把根上的 `S-1-4-*` 允许项原样复制到 `.git`（权限位、继承标志都一致），
`icacls .git` 能看到这条允许项，但受限模式下 `git add` 仍然：

```text
fatal: Unable to create '<repo>/.git/index.lock': Permission denied
```

**DACL 不是瓶颈，完整性级别才是。** 受限子进程是 Low 完整性，往 Medium 完整性的
目录写属于 no-write-up，ACL 允许也会被拒。工作区根有 Low 标签，`.git` / `tests` /
`.github` 没有。

### 10.3 能自己补标签吗：不能

```text
icacls <dir> /setintegritylevel (OI)(CI)Low
.scratch/lab: Access is denied.   (exit 5)
```

写标签属于 SACL 修改，需要 `SeSecurityPrivilege`；普通（非提权）进程没有，读 SACL
也一样被拒（`Get-Acl -Audit` 报同一个缺失权限）。DSH 自己能设，是因为它在授权路径
里走的是带该权限的上下文。**所以这条修复不可能由 workspace 内的普通进程完成。**

### 10.4 外部同类问题（2026-12-08 检索）

| 来源 | 要点 |
|---|---|
| deepseek-harness Discussion #13805 | `grantWrite` 除 DACL 外还写 Low 标签，改标签要 `WRITE_OWNER`；所有者隐式权限只有 `READ_CONTROL + WRITE_DAC`，所以「只有继承 ACE」的目录必挂。修法是加一条显式 `(OI)(CI)F`。 |
| deepseek-harness Discussion #15048 | 非系统盘工作区必现 `SetNamedSecurityInfoW failed (Win32 5): grantWrite(<ws>)`；`takeown` 无效；提出「两步自举」：先只写 DACL（所有者隐式 `WRITE_DAC` 够用），再执行原来的组合调用——说明产品内可以自愈。还指出自带修复脚本加的 ACE 不可继承。 |
| 社区插件（如 dsh-acl-sandbox-patch、dsh-workspace-write-plus） | 声称临时绕过。**不要装**：第三方插件可能依赖 `@deepseek-ai/dsh-*` 核心包而遮蔽客户端，且会改动沙箱行为。 |

与本机的差异：本机不是「沙箱初始化就失败」，而是**根目录授权成功、若干既有子目录没
拿到标签**，表现为「根可写、`.git`/子目录不可写」。属于同一根因的下游形态。

### 10.5 现在的处置

| 方案 | 状态 |
|---|---|
| 完全权限（full access） | **实测可用**：`git add` / `reset` 均 exit 0。本机当前就在这一档。 |
| workspace-write + 每次提权 | 若审批策略允许，可行；若审批被关掉（自动拒绝），`git` 会**永久卡死**，因为没有弹窗可点。 |
| 修标签 | 需要提权进程，workspace 内做不到；只能等上游 |
| 换到系统盘工作区 | 按 #15048 的描述，系统盘默认 ACL 不同，可能不复现（**本机未验证**） |

**结论**：在这台机器上，完全权限不是"偷懒"，而是当前版本下唯一能稳定提交的档位；
切回 `workspace-write` 前先确认审批弹窗可用，否则 git 直接不可用。
