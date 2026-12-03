# Domain Docs

engineering skills 探索代码库时如何使用本仓库的领域文档。

## 探索前先读

- 仓库根的 `GLOSSARY.md`，或
- 若存在 `GLOSSARY-MAP.md`：它指向每个上下文各自的 `GLOSSARY.md`，按主题读相关的那几份
- `docs/adr/`：读与你即将改动的区域相关的 ADR

这些文件不存在就**安静地继续**：不提示缺失、不建议提前创建。`/domain-modeling` 会在术语或决策真正落定时按需生成。

## 目录结构

单上下文（本仓库）：

```
/
├── GLOSSARY.md
├── docs/adr/
├── index.js
└── client.js
```

## 使用词汇表

输出里出现领域概念（issue 标题、重构提案、假设、测试名）时，用 `GLOSSARY.md` 里的说法，不要漂移到它明确避免的同义词。概念不在表里时，要么是你在发明项目不用的语言（重新考虑），要么是真缺口（记下，交给 `/domain-modeling`）。

## 标记 ADR 冲突

如果输出与既有 ADR 矛盾，明确指出来，不要静默覆盖：

> _与 ADR-0007（……）矛盾，但值得重新讨论，因为……_