# 对话区：时间线内的状态与问询

Status: P3 in progress
Type: design
Phase: store ChatView + task-worker + tasks.progress + SSE

## 对标

Cursor 对话窗把「正在做什么」和「需要你拍板」都放进时间线，而不是侧栏或弹窗。森米抄交互模型，不抄 IDE 深色壳；视觉仍走珊瑚 / 奶油。

| Cursor | 森米现状 | 改为 |
|---|---|---|
| 时间线 = 产品 | user/assistant + 闸门卡 | 时间线含 inquiry / approval / 流式 draft；工具步骤在固定 activity dock |
| 当前回合工具流 | 曾撑开 transcript | composer 上方固定高度滚动区；子代理树 + 可展开工具详情 |
| 问询卡：选项 + 提交 | 已接 | 阻塞本回合；composer 仍可补充/排队下一句 |
| 审批卡在线程里 | 已接 | 保持 |
| 运行中可排队 | 曾禁发 | 运行中 Enter/排队按钮进 messageQueue，回合结束后自动续发 |
| 流式出字 | 整轮结束才出 | `tasks.progress.working.draft` + transcript draft 气泡 |
| 推送进度 | 纯轮询 | `GET /api/tasks/:id/events` SSE；失败回退轮询 |
| 回合后摘要 | 无 | assistant 气泡下可折叠 runSummary |
| 回到底部 | 无 | 上翻后显示「回到底部」 |
| 空态建议 | 无 | suggestion chips |
| 顶栏 | page-head 偏重 | compact chat-head |

侧栏只留引用、工件、最近对话。不再承担运行态。

## 进度投影

Worker `ProgressTracker` 观察 harness 通知 → `tasks.progress`：

```ts
{ kind: 'working', label, steps[], agents?, draft? }
```

- `steps`：工具/回合行，可含 `detail`（脱敏）、`parentId`（挂在子代理下）
- `agents`：子代理树状态
- `draft`：assistant/message 与 assistant/attempt 抽出的部分回复

商店通过 SSE（或回退轮询）写入 `runLabel` / `runSteps` / `runAgents` / `runDraft`。

## 布局

```
compact header
stream（气泡 / draft / inquiry / approval）
[回到底部]
activity dock | live strip
composer（发送 | 停止+排队）
rail（引用 / 工件）
```

## 分期核对

1. **壳**：textarea、live strip、status/approval 进时间线 — 已落地
2. **状态**：DSH 事件 → progress；固定 dock；SSE — 已落地
3. **问询**：通道已接；composer 可排队 — 已落地
4. **流式 / 摘要 / 子代理树 / 编辑重试 / chips / 顶栏** — 已落地（见本仓库实现）
5. **已知边界**：DSH `sdk` 配置只通知已落盘的 `session.event`，过程内 `agent/assistant-stream` 的 `text-delta` 出不了进程。因此商店 `draft` 是步骤边界文本，不是打字机逐 token；真·token 流需 SDK 新增 notify（vendor overlay），本期不做。
