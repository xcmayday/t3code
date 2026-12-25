# Fork 开发流程

本文件只约束这个 fork 的开发。官方仓库说明仍以 [AGENTS.md](AGENTS.md) 为准。

## 分支

- 在 `dev` 上开发、提交。
- `main` 只同步官方 `upstream/main`，再把 `main` 合进 `dev`。
- 不要把功能提交直接落到 `main`。

## 计划迭代模式

改代码前先按 [PLAN_ITERATION.md](PLAN_ITERATION.md) 判断是否进入计划迭代驱动模式。进入后必须先读并遵守该文件。

## 做完后更新功能单

新增、完成或调整用户可感知的功能后，同时更新 [FEATURES.md](FEATURES.md) 和 [FEATURES.html](FEATURES.html)，并写上对应的 Git 提交。只记功能，不记琐碎修补。

## 本地运行

- 用项目里的 Dev / Dev Desktop 动作启动，走隔离数据目录。
- 不要动本机已安装的官方 T3 Code 数据。
