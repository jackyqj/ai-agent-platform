import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { ChatActivityDock, RunSummaryCard } from './ChatActivity';
import { extractArtifacts, extractCitations, mergeCitations } from './chat-extract';
import { buildChatTimeline, liveStripText, suggestionChips } from './chat-timeline';
import { resolveSessionTitle } from './chat-utils';
import CopyTextButton from './CopyTextButton';
import MarkdownBody from './MarkdownBody';
import MarkdownViewer from './MarkdownViewer';
import type { Actions } from './useApp';
import type { AppState, ChatItem, TaskInquiry } from './types';
import { workspaceRelativePath } from './workspace-path';

type WorkspaceFileView = {
  path: string;
  name: string;
  content: string;
  bytes: number;
  truncated: boolean;
};

export default function ChatView({ state, act }: { state: AppState; act: Actions }) {
  const chat = state.chat;
  const [draft, setDraft] = useState('');
  const [railOpen, setRailOpen] = useState(false);
  const [fileView, setFileView] = useState<WorkspaceFileView | null>(null);
  const [fileLoading, setFileLoading] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const messages = chat?.messages ?? [];
  const parsedCitations = useMemo(
    () => mergeCitations(chat?.citations ?? [], messages.filter((m) => m.role === 'assistant').flatMap((m) => extractCitations(m.text))),
    [chat?.citations, messages],
  );
  const artifacts = useMemo(
    () => messages.filter((m) => m.role === 'assistant').flatMap((m) => extractArtifacts(m.text)),
    [messages],
  );
  const contextCount = parsedCitations.length + artifacts.length + (fileView ? 1 : 0);
  const pending = state.myApprovals.filter((a) => a.status === 'pending');
  const timeline = useMemo(
    () => buildChatTimeline({
      messages,
      sending: chat?.sending,
      awaitingApproval: chat?.awaitingApproval,
      pendingApprovals: pending,
      runPhase: chat?.runPhase,
      runDraft: chat?.runDraft,
      inquiry: chat?.inquiry,
    }),
    [messages, chat?.sending, chat?.awaitingApproval, pending, chat?.runPhase, chat?.runDraft, chat?.inquiry],
  );
  const live = liveStripText({
    error: chat?.error,
    sending: chat?.sending,
    awaitingApproval: chat?.awaitingApproval,
    pendingCount: pending.length,
    runPhase: chat?.runPhase,
    runLabel: chat?.runLabel,
    inquiry: !!chat?.inquiry,
    queueCount: chat?.messageQueue?.length ?? 0,
  });
  const showActivityDock = !!(
    chat?.sending
    && !chat.error
    && !chat.inquiry
    && !chat.awaitingApproval
    && chat.runPhase !== 'queued'
    && pending.length === 0
  );
  const streamRef = useRef<HTMLDivElement>(null);
  const [stickBottom, setStickBottom] = useState(true);
  const [showJump, setShowJump] = useState(false);
  useEffect(() => {
    const el = streamRef.current;
    if (!el || !stickBottom) return;
    el.scrollTop = el.scrollHeight;
  }, [timeline, chat?.runDraft, stickBottom, chat?.inquiry?.requestId]);
  useEffect(() => {
    const el = streamRef.current;
    if (!el) return;
    function onScroll() {
      const node = streamRef.current;
      if (!node) return;
      const slack = node.scrollHeight - node.scrollTop - node.clientHeight;
      const near = slack < 96;
      setStickBottom(near);
      setShowJump(!near);
    }
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, []);

  if (!chat) return null;
  const activeChat = chat;

  const agentId = activeChat.agentId;
  const agent = state.agents.find((a) => a.id === agentId);
  const name = agent?.name ?? agentId;
  const sending = activeChat.sending ?? false;
  const title = resolveSessionTitle(name, activeChat.sessionId, state.sessionTitles, messages);

  async function openWorkspaceHref(href: string) {
    const sessionId = activeChat.sessionId;
    if (!sessionId) {
      act.notify('当前对话还没有会话，无法打开工作区文件', true);
      return;
    }
    const path = workspaceRelativePath(href, sessionId);
    if (!path) {
      act.notify('无法识别该文件路径', true);
      return;
    }
    setRailOpen(true);
    setFileLoading(true);
    setFileError(null);
    try {
      const file = await act.fetchWorkspaceFile(sessionId, path);
      setFileView(file);
    } catch (e) {
      setFileView(null);
      setFileError((e as Error).message || '打开失败');
      act.notify('打开文件失败：' + ((e as Error).message || '未知错误'), true);
    } finally {
      setFileLoading(false);
    }
  }

  async function send() {
    const text = draft.trim();
    if (!text) return;
    setDraft('');
    setStickBottom(true);
    await act.sendMessage(agentId, text);
  }

  function onComposerKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void send();
    }
  }

  const chips = useMemo(
    () => suggestionChips(name, agent?.description),
    [name, agent?.description],
  );

  return (
    <div className={'chat-workbench' + (railOpen ? ' chat-workbench--rail' : '')}>
      <div className="chat">
        <header className="chat-head chat-head--compact">
          <div className="chat-head-main">
            <button className="ghost small" onClick={() => act.closeChat()} aria-label="回市集">←</button>
            <div className="chat-head-title">
              <h1>{title}</h1>
              <p className="sub">{agent?.description || '市集 Agent'}</p>
            </div>
          </div>
          <div className="chat-head-actions">
            {chat.sessionId ? (
              <button
                className="ghost small"
                aria-label="删除对话"
                onClick={() => void act.deleteSession(chat.sessionId!)}
              >
                删除
              </button>
            ) : null}
            <button
              type="button"
              className="ghost small chat-rail-toggle"
              aria-pressed={railOpen}
              aria-controls={railOpen ? 'chat-context-rail' : undefined}
              onClick={() => setRailOpen((open) => !open)}
            >
              {railOpen ? '收起' : '上下文'}
              {!railOpen && contextCount > 0 ? <span className="nav-badge">{contextCount}</span> : null}
            </button>
          </div>
        </header>

        {chat.error ? (
          <div className="banner warn">
            {chat.error}
            <button className="ghost small" onClick={() => void act.startChat(chat.agentId)}>重试</button>
          </div>
        ) : chat.historyLoading ? (
          <div className="banner ok">正在加载历史记录…</div>
        ) : null}

        <div className="transcript" ref={streamRef} aria-label="对话时间线">
          {!chat.historyLoading && timeline.length === 0 ? (
            <div className="empty chat-empty">
              <p>直接输入问题。需要审批的助手会先挂起任务。</p>
              <div className="chat-chips" role="list">
                {chips.map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    className="chat-chip"
                    role="listitem"
                    onClick={() => { setDraft(chip); }}
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            timeline.map((item, i) => (
              <TimelineRow
                key={`${item.kind}-${i}`}
                item={item}
                agentName={name}
                inquiry={chat.inquiry}
                onCancelApproval={(id) => void act.cancelApproval(id)}
                onAnswerInquiry={(body) => void act.answerInquiry(body)}
                onWorkspaceLink={(href) => void openWorkspaceHref(href)}
                onEditUser={(text) => setDraft(text)}
                onRetryUser={(text) => { setDraft(''); void act.sendMessage(agentId, text); }}
              />
            ))
          )}
        </div>

        {showJump ? (
          <button
            type="button"
            className="chat-jump"
            onClick={() => {
              const el = streamRef.current;
              if (el) el.scrollTop = el.scrollHeight;
              setStickBottom(true);
              setShowJump(false);
            }}
          >
            回到底部
          </button>
        ) : null}

        {showActivityDock ? (
          <ChatActivityDock
            label={chat.runLabel}
            steps={chat.runSteps ?? []}
            agents={chat.runAgents}
          />
        ) : (
          <div className="chat-live" role="status">{live}</div>
        )}

        <form
          className="composer"
          aria-label="发送消息"
          onSubmit={(e) => { e.preventDefault(); void send(); }}
        >
          <textarea
            value={draft}
            placeholder={
              chat.inquiry
                ? '可写补充说明，或排队下一句（回车发送）…'
                : sending
                  ? '运行中也可输入，将排队发送…'
                  : '跟森米说点什么…'
            }
            disabled={!!chat.error}
            rows={3}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onComposerKey}
          />
          {sending ? (
            <div className="composer-actions">
              {(chat.messageQueue?.length ?? 0) > 0 ? (
                <span className="composer-queue">已排队 {chat.messageQueue!.length}</span>
              ) : null}
              <button type="button" className="danger" onClick={() => void act.cancelRun()}>停止</button>
              <button type="submit" className="ghost" disabled={!!chat.error || !draft.trim()}>排队</button>
            </div>
          ) : (
            <button type="submit" disabled={!!chat.error || !draft.trim()}>发送</button>
          )}
        </form>
      </div>

      {railOpen ? (
        <aside
          id="chat-context-rail"
          className={'chat-rail' + (fileView || fileLoading || fileError ? ' chat-rail--file' : '')}
          aria-label="对话侧栏"
        >
          {fileLoading || fileView || fileError ? (
            <MarkdownViewer
              file={fileView}
              loading={fileLoading}
              error={fileError}
              onClose={() => { setFileView(null); setFileError(null); }}
              onWorkspaceLink={(href) => void openWorkspaceHref(href)}
              onCopy={(text) => void navigator.clipboard.writeText(text)}
              onDownload={downloadText}
            />
          ) : null}
          <section className="mini">
            <h5>当前 Agent</h5>
            <p>{name}</p>
          </section>
          {parsedCitations.length > 0 ? (
            <section className="mini">
              <h5>引用</h5>
              <ul className="rail-cite">
                {parsedCitations.slice(0, 8).map((h) => (
                  <li key={h.source}>
                    <strong>{h.heading || h.source}</strong>
                    {h.snippet ? <span>{h.snippet.slice(0, 80)}</span> : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : agent?.knowledge ? (
            <section className="mini">
              <h5>引用</h5>
              <p>知识库出处会在回答后出现在这里。</p>
            </section>
          ) : null}
          {artifacts.length > 0 ? (
            <section className="mini">
              <h5>工件</h5>
              <ul className="rail-cite">
                {artifacts.map((art) => (
                  <li key={art.title}>
                    <strong>{art.title}</strong>
                    <span className="row" style={{ gap: 6, marginTop: 4 }}>
                      <button className="ghost small" onClick={() => void navigator.clipboard.writeText(art.body)}>复制</button>
                      <button className="ghost small" onClick={() => downloadText(art.title, art.body)}>导出</button>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {!fileView && !fileLoading && !fileError && parsedCitations.length === 0 && artifacts.length === 0 && !agent?.knowledge ? (
            <section className="mini">
              <h5>上下文</h5>
              <p>引用、工件与生成文件出现后会列在这里。Markdown 可预览、目录跳转并最大化阅读。</p>
            </section>
          ) : null}
        </aside>
      ) : null}
    </div>
  );
}

function TimelineRow({
  item,
  agentName,
  inquiry,
  onCancelApproval,
  onAnswerInquiry,
  onWorkspaceLink,
  onEditUser,
  onRetryUser,
}: {
  item: ChatItem;
  agentName: string;
  inquiry?: TaskInquiry;
  onCancelApproval: (id: string) => void;
  onAnswerInquiry: (body: { cancelled?: boolean; answers?: { id: string; selected: string[]; custom?: string }[] }) => void;
  onWorkspaceLink: (href: string) => void;
  onEditUser: (text: string) => void;
  onRetryUser: (text: string) => void;
}) {
  switch (item.kind) {
    case 'user':
      return (
        <div className="bubble user">
          <div className="bubble-toolbar">
            <div className="bubble-role">我</div>
            <div className="bubble-actions">
              <button type="button" className="ghost small" onClick={() => onEditUser(item.text)}>编辑</button>
              <button type="button" className="ghost small" onClick={() => onRetryUser(item.text)}>重试</button>
            </div>
          </div>
          <div className="bubble-text">{item.text}</div>
        </div>
      );
    case 'assistant':
      return (
        <div className="bubble assistant">
          <div className="bubble-toolbar">
            <div className="bubble-role">{agentName}</div>
            <CopyTextButton text={item.text} label="复制原文" />
          </div>
          <MarkdownBody text={item.text} onWorkspaceLink={onWorkspaceLink} />
          {item.runSummary ? <RunSummaryCard summary={item.runSummary} /> : null}
        </div>
      );
    case 'draft':
      return (
        <div className="bubble assistant bubble--draft" aria-label="正在生成">
          <div className="bubble-toolbar">
            <div className="bubble-role">{agentName}</div>
            <span className="bubble-streaming">生成中</span>
          </div>
          <MarkdownBody text={item.text} onWorkspaceLink={onWorkspaceLink} />
        </div>
      );
    case 'status':
      return (
        <ol className="chat-status" aria-label="本回合步骤">
          <li className={'chat-step' + (item.phase === 'running' ? ' chat-step--live' : '')}>
            <span>{item.label}</span>
          </li>
        </ol>
      );
    case 'approval':
      return (
        <section className="chat-gate" aria-label="审批闸门">
          <div className="chat-gate-kicker">需要审批</div>
          <p>{item.action}</p>
          <p className="chat-gate-meta">{item.level}</p>
          {item.status === 'pending' ? (
            <button className="danger small" onClick={() => onCancelApproval(item.approvalId)}>撤销</button>
          ) : null}
        </section>
      );
    case 'inquiry':
      return inquiry ? (
        <InquiryCard inquiry={inquiry} onAnswer={onAnswerInquiry} />
      ) : (
        <section className="chat-gate" aria-label="问询">
          <div className="chat-gate-kicker">需要你拍板</div>
          <p>{item.prompt}</p>
        </section>
      );
    case 'notice':
      return <div className={'chat-notice chat-notice--' + item.tone}>{item.text}</div>;
    default: {
      const _never: never = item;
      return _never;
    }
  }
}

function InquiryCard({
  inquiry,
  onAnswer,
}: {
  inquiry: TaskInquiry;
  onAnswer: (body: { cancelled?: boolean; answers?: { id: string; selected: string[]; custom?: string }[] }) => void;
}) {
  const [picked, setPicked] = useState<Record<string, string[]>>({});
  const [extra, setExtra] = useState('');
  useEffect(() => {
    setPicked({});
    setExtra('');
  }, [inquiry.requestId]);

  function toggle(questionId: string, optionId: string, multi: boolean) {
    setPicked((prev) => {
      const current = prev[questionId] ?? [];
      if (multi) {
        const next = current.includes(optionId) ? current.filter((id) => id !== optionId) : [...current, optionId];
        return { ...prev, [questionId]: next };
      }
      return { ...prev, [questionId]: [optionId] };
    });
  }

  const ready = inquiry.questions.every((question) => (
    question.options.length === 0 || (picked[question.id] ?? []).length > 0
  ));

  function submit() {
    if (!ready) return;
    onAnswer({
      answers: inquiry.questions.map((question, index) => ({
        id: question.id,
        selected: picked[question.id] ?? [],
        ...(index === 0 && extra.trim() ? { custom: extra.trim() } : {}),
      })),
    });
  }

  return (
    <section className="chat-gate" aria-label="问询">
      <div className="chat-gate-kicker">需要你拍板</div>
      {inquiry.questions.map((question) => {
        const selected = picked[question.id] ?? [];
        const title = question.header ? `${question.header} · ${question.prompt}` : question.prompt;
        return (
          <div key={question.id} className="chat-inquiry-q">
            <p>{title}</p>
            {question.detail ? <p className="chat-gate-meta">{question.detail}</p> : null}
            {question.options.length > 0 ? (
              <div className="chat-choices" role="group" aria-label={title}>
                {question.options.map((option) => {
                  const on = selected.includes(option.id);
                  return (
                    <button
                      key={option.id}
                      type="button"
                      className={'chat-choice' + (on ? ' is-on' : '')}
                      aria-pressed={on}
                      onClick={() => toggle(question.id, option.id, !!question.multiSelect)}
                    >
                      {option.label}
                      {option.hint ? <span>{option.hint}</span> : null}
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>
        );
      })}
      <textarea
        rows={2}
        value={extra}
        placeholder="补充一句（可选）"
        aria-label="补充说明"
        onChange={(e) => setExtra(e.target.value)}
      />
      <div className="row">
        <button type="button" onClick={submit} disabled={!ready}>提交</button>
        <button type="button" className="ghost" onClick={() => onAnswer({ cancelled: true })}>跳过</button>
      </div>
    </section>
  );
}

function downloadText(title: string, body: string) {
  const blob = new Blob([body], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = title.replace(/\s+/g, '-');
  a.click();
  URL.revokeObjectURL(url);
}
