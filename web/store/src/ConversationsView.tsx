import { useMemo, useState } from 'react';
import type { Actions } from './useApp';
import { Empty } from './ui';
import type { AppState } from './types';

export default function ConversationsView({ state, act }: { state: AppState; act: Actions }) {
  const [q, setQ] = useState('');
  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return state.mySessions.filter((s) => {
      if (!needle) return true;
      const name = state.agents.find((a) => a.id === s.agentPresetId)?.name ?? s.agentPresetId;
      const title = state.sessionTitles[s.id] ?? name;
      return `${title} ${name} ${s.status}`.toLowerCase().includes(needle);
    });
  }, [q, state.mySessions, state.agents, state.sessionTitles]);

  return (
    <div className="page-stack">
      <header className="page-head page-head--compact">
        <h1>我的对话</h1>
        <p className="sub">点一条继续，或去市集开新对话。</p>
      </header>
      <div className="store-filters">
        <input className="store-search" placeholder="搜对话标题…" value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="ghost" onClick={() => { act.update({ route: 'store' }); history.replaceState(null, '', '#store'); }}>去市集</button>
      </div>
      {rows.length === 0 ? (
        <Empty>{state.mySessions.length === 0 ? '还没有对话。去市集挑一个 Agent 开始。' : '没有匹配的对话。'}</Empty>
      ) : (
        <ul className="queue-list convo-list">
          {rows.map((s) => {
            const name = state.agents.find((a) => a.id === s.agentPresetId)?.name ?? s.agentPresetId;
            const label = state.sessionTitles[s.id] ?? name;
            return (
              <li key={s.id} className="queue-item convo-item">
                <button
                  type="button"
                  className="convo-open"
                  aria-label={`打开 ${label}（${name} · ${s.status === 'active' ? '进行中' : s.status}）`}
                  onClick={() => void act.openChat(s.id, s.agentPresetId)}
                >
                  <span className="queue-label" aria-hidden="true">{label}</span>
                  <span className="queue-meta" aria-hidden="true">{name} · {s.status === 'active' ? '进行中' : s.status}</span>
                </button>
                <button className="danger small" aria-label={`删除 ${label}`} onClick={() => void act.deleteSession(s.id)}>删除</button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
