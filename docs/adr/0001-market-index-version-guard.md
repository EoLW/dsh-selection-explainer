# 自建市场索引手工维护，并在 `npm test` 里锁定版本

`market/index.json` 是一份 format 1 的自建市场索引，README 用它给用户提供「添加索引源」的安装路径。索引里的版本号与 `publishTimestamp` 在发版时手工更新；因为这是唯一一份手工维护、又能让用户装错版本的对外文件，`tests/audit-market-index.js` 断言它的 `versions[0].version` 与 `dist-tags.latest` 必须等于 `package.json` 的版本，漂移即让 `npm test` 失败。

**Considered Options**
- 发版时用脚本生成索引：`publishTimestamp` 只有发布完成后才知道，生成器会多出一个发布后步骤，并在索引里复制一份 `title` / `description`，等于第二个事实来源。
- 删掉索引、只依赖内置市场：内置市场已经通过 awesome 目录收录本插件，但那条链路要经过第三方审核；自建索引不需要任何人批准，留着这条路径的成本只是一个 JSON 文件。

**Consequences**
每次发版都要顺手改 `market/index.json`；忘了改不会被静默放过，`npm test` 会红。
