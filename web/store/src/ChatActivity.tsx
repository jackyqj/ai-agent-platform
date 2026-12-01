import { useEffect, useId, useRef, useState } from 'react';
import type { ProgressAgent, ProgressStep } from './progress-types';

export function ChatActivityDock({
  label,
  steps,
  agents,
}: {
  label?: string;
  steps: ProgressStep[];
  agents?: ProgressAgent[];
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const lines = steps.length > 0
    ? steps
    : [{ id: 'live', label: label?.trim() || '正在处理' } satisfies ProgressStep];

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [lines, label, agents]);

  const roots = (agents ?? []).filter((a) => a.status === 'running' || a.status === 'done' || a.status === 'error');
  const orphanSteps = lines.filter((s) => !s.parentId || !roots.some((a) => a.id === s.parentId));

  return (
    <div className="chat-activity" aria-label="运行进度" role="status">
      <div className="chat-activity-scroll" ref={scrollRef}>
        {roots.length > 0 ? (
          <ul className="chat-activity-tree">
            {roots.map((agent) => (
              <li key={agent.id} className={'chat-activity-agent chat-activity-agent--' + agent.status}>
                <div className="chat-activity-agent-head">
                  <span className="chat-activity-mark" aria-hidden="true">{agent.status === 'done' ? '✓' : agent.status === 'error' ? '!' : '◉'}</span>
                  <span>{agent.name}</span>
                  <span className="chat-activity-agent-status">{agentStatusLabel(agent.status)}</span>
                </div>
                <ol className="chat-activity-list chat-activity-list--nested">
                  {lines.filter((s) => s.parentId === agent.id).map((step, index, arr) => (
                    <ActivityLine key={step.id} step={step} live={index === arr.length - 1 && !step.done && agent.status === 'running'} />
                  ))}
                </ol>
              </li>
            ))}
          </ul>
        ) : null}
        <ol className="chat-activity-list">
          {orphanSteps.map((step, index) => (
            <ActivityLine
              key={step.id}
              step={step}
              live={index === orphanSteps.length - 1 && !step.done}
            />
          ))}
        </ol>
      </div>
    </div>
  );
}

function ActivityLine({ step, live }: { step: ProgressStep; live: boolean }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const expandable = !!step.detail;
  return (
    <li
      className={
        'chat-activity-line'
        + (step.done ? ' chat-activity-line--done' : '')
        + (live ? ' chat-activity-line--live' : '')
      }
    >
      <span className="chat-activity-mark" aria-hidden="true">{step.done ? '✓' : '·'}</span>
      {expandable ? (
        <button
          type="button"
          className="chat-activity-toggle"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((v) => !v)}
        >
          {step.label}
        </button>
      ) : (
        <span>{step.label}</span>
      )}
      {expandable && open ? (
        <pre id={panelId} className="chat-activity-detail">{step.detail}</pre>
      ) : null}
    </li>
  );
}

export function RunSummaryCard({
  summary,
}: {
  summary: NonNullable<import('./types').ChatMessage['runSummary']>;
}) {
  const [open, setOpen] = useState(false);
  const toolCount = summary.steps.filter((s) => s.kind === 'tool' || s.toolName).length;
  const agentCount = summary.agents?.length ?? 0;
  const label = agentCount > 0
    ? `本回合 · ${agentCount} 个子代理` + (toolCount ? ` · ${toolCount} 次工具` : '')
    : toolCount > 0
      ? `本回合 · ${toolCount} 次工具`
      : `本回合 · ${summary.steps.length || 1} 步`;
  return (
    <details className="chat-run-summary" open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
      <summary>{label}</summary>
      <ChatActivityDock label={summary.label} steps={summary.steps} agents={summary.agents} />
    </details>
  );
}

function agentStatusLabel(status: ProgressAgent['status']): string {
  switch (status) {
    case 'running':
      return '进行中';
    case 'done':
      return '完成';
    case 'error':
      return '失败';
    default: {
      const _never: never = status;
      return _never;
    }
  }
}
