import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react';
import { AGENT_SCENES, sceneLabel } from './agent-scenes';
import { type Actions } from './useApp';
import { Badge, Empty } from './ui';
import type { Agent, AppState, GraphProduct, GraphRunView, QuotaUsage, SessionRow } from './types';

export default function StoreView({ state, act }: { state: AppState; act: Actions }) {
  const [runGraphId, setRunGraphId] = useState<string | null>(null);
  const scene = state.storeScene;
  const q = state.storeQuery.trim().toLowerCase();
  const filtered = state.agents.filter((a) => {
    if (scene && (a.scene ?? 'general') !== scene) return false;
    if (!q) return true;
    const blob = `${a.name} ${a.description} ${(a.tags ?? []).join(' ')}`.toLowerCase();
    return blob.includes(q);
  });
  const recommended = recommend(state.agents, state.favorites, state.mySessions);
  const presentScenes = new Set(state.agents.map((a) => a.scene ?? 'general'));
  const detail = state.detailAgentId ? state.agents.find((a) => a.id === state.detailAgentId) : undefined;
  const runGraph = runGraphId ? state.graphs.find((g) => g.id === runGraphId) : undefined;

  return (
    <div className="store">
      <header className="store-hero store-hero--compact">
        <h1>今天想让森米帮你做什么？</h1>
      </header>

      <div className="store-toolbar" role="search">
        <div className="scene-chips" role="tablist" aria-label="场景">
          <button
            type="button"
            className={'scene-chip' + (!scene ? ' active' : '')}
            onClick={() => act.update({ storeScene: '' })}
          >
            全部
          </button>
          {AGENT_SCENES.filter((s) => presentScenes.has(s.id)).map((s) => (
            <button
              key={s.id}
              type="button"
              className={'scene-chip' + (scene === s.id ? ' active' : '')}
              onClick={() => act.update({ storeScene: scene === s.id ? '' : s.id })}
            >
              {s.label}
            </button>
          ))}
        </div>
        <input
          className="store-search"
          placeholder="搜名称、标签…"
          value={state.storeQuery}
          onChange={(e) => act.update({ storeQuery: e.target.value })}
        />
        <QuotaChip quota={state.quota} />
      </div>

      <div className="store-main">
        {recommended.length > 0 && !scene && !q ? (
          <section className="section section--recommend">
            <SectionTitle title="为你推荐" meta={`${recommended.length} 个`} />
            <ul className="recommend-strip">
              {recommended.map((a) => (
                <li key={a.id}>
                  <button type="button" className="recommend-chip" onClick={() => act.update({ detailAgentId: a.id })}>
                    <span aria-hidden="true">{a.avatar || '✨'}</span>
                    {a.name}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section className="section">
          <SectionTitle title="可用 Agent" meta={filtered.length ? `${filtered.length} 个` : undefined} />
          {filtered.length === 0 ? (
            <Empty>没有符合筛选的 Agent。换个场景，或请管理员开通可见范围。</Empty>
          ) : (
            <div className="agents">
              {filtered.map((a, i) => <AgentCard key={a.id} a={a} index={i} state={state} act={act} />)}
            </div>
          )}
        </section>

        <section className="section">
          <SectionTitle title="组合产品" meta={state.graphs.length ? `${state.graphs.length} 个` : undefined} />
          {state.graphs.length === 0 ? (
            <Empty>暂无已上架的多智能体组合。由管理员在配置里编排并发布。</Empty>
          ) : (
            <div className="agents">
              {state.graphs.map((g, i) => (
                <GraphCard key={g.id} g={g} index={i} onOpen={() => setRunGraphId(g.id)} />
              ))}
            </div>
          )}
          {state.lastGraphRun && state.lastGraphRun.graphId !== runGraphId ? (
            <div className="msg" style={{ marginTop: 12 }}>
              最近运行 {state.lastGraphRun.status}
              {state.lastGraphRun.error ? `：${state.lastGraphRun.error}` : ''}
              {state.lastGraphRun.result ? ` → ${state.lastGraphRun.result.slice(0, 240)}` : ''}
            </div>
          ) : null}
        </section>
      </div>

      {detail ? <AgentDetail a={detail} state={state} act={act} /> : null}
      {runGraph ? (
        <GraphRunPanel
          g={runGraph}
          state={state}
          act={act}
          onClose={() => setRunGraphId(null)}
        />
      ) : null}
    </div>
  );
}

function recommend(agents: Agent[], favorites: string[], sessions: SessionRow[]): Agent[] {
  const fav = new Set(favorites);
  const recent = sessions.map((s) => s.agentPresetId);
  return agents
    .map((a) => {
      let score = 0;
      if (fav.has(a.id)) score += 100;
      score += a.favoriteCount ?? 0;
      const ri = recent.indexOf(a.id);
      if (ri >= 0) score += Math.max(0, 16 - ri);
      return { a, score };
    })
    .filter((x) => x.score > 0)
    .sort((x, y) => y.score - x.score)
    .slice(0, 4)
    .map((x) => x.a);
}

function QuotaChip({ quota }: { quota: QuotaUsage | null }) {
  if (!quota || quota.unlimited || quota.budget <= 0) return null;
  const pct = Math.min(100, Math.round((quota.used / quota.budget) * 100));
  const tight = quota.remaining <= Math.max(1, Math.floor(quota.budget * 0.15));
  const period = quota.period === 'month' ? '本月' : '今日';
  return (
    <div
      className={'quota-chip' + (tight ? ' quota-chip--tight' : '')}
      role="meter"
      aria-valuenow={quota.used}
      aria-valuemax={quota.budget}
      aria-label={`${period}额度`}
      title={`${period}额度 ${quota.used} / ${quota.budget} · 剩余 ${quota.remaining}`}
    >
      <span className="quota-chip-copy">
        <strong>{period}</strong>
        <span>{quota.used} / {quota.budget} 次</span>
      </span>
      <span className="quota-chip-track" aria-hidden="true">
        <i style={{ width: `${pct}%` }} />
      </span>
    </div>
  );
}

function SectionTitle({ title, meta }: { title: string; meta?: string }) {
  return (
    <div className="section-title">
      <h2>{title}</h2>
      {meta ? <span className="section-meta">{meta}</span> : null}
    </div>
  );
}

function cardHint(a: Agent): { tone: string; label: string } | null {
  if (a.approvalLevel !== 'none') return { tone: 'b-self', label: '需要审批' };
  if ((a.skillUpdates ?? []).length > 0) return { tone: 'b-warn', label: '可更新' };
  return null;
}

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function useDialogChrome(
  panelRef: RefObject<HTMLElement | null>,
  initialFocusRef: RefObject<HTMLElement | null>,
  onClose: () => void,
) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const prev = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const preferred = initialFocusRef.current;
    const preferredDisabled = !!preferred && (
      preferred.hasAttribute('disabled')
      || ('disabled' in preferred && Boolean((preferred as HTMLButtonElement | HTMLTextAreaElement | HTMLInputElement).disabled))
    );
    const focusTarget = preferred && !preferredDisabled
      ? preferred
      : panelRef.current?.querySelector<HTMLElement>(FOCUSABLE) ?? null;
    focusTarget?.focus();

    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab' || !panelRef.current) return;
      const list = [...panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
      if (list.length === 0) return;
      const first = list[0]!;
      const last = list[list.length - 1]!;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      prev?.focus?.();
    };
  }, [panelRef, initialFocusRef]);
}

function ModalScrim({
  titleId,
  labelledBy,
  onClose,
  initialFocusRef,
  children,
}: {
  titleId: string;
  labelledBy?: string;
  onClose: () => void;
  initialFocusRef: RefObject<HTMLElement | null>;
  children: ReactNode;
}) {
  const panelRef = useRef<HTMLElement>(null);
  useDialogChrome(panelRef, initialFocusRef, onClose);
  return (
    <div className="agent-detail-scrim" onClick={onClose}>
      <aside
        ref={panelRef}
        className="agent-detail"
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy ?? titleId}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </aside>
    </div>
  );
}

function GraphCard({ g, index, onOpen }: { g: GraphProduct; index: number; onOpen: () => void }) {
  return (
    <article className="agent agent--compact motion-item" style={{ animationDelay: `${Math.min(index, 8) * 0.06}s` }}>
      <div className="agent-avatar" aria-hidden="true">🔗</div>
      <header className="agent-head">
        <h3>
          <button type="button" className="agent-name-btn" onClick={onOpen}>{g.name}</button>
        </h3>
        <div className="meta">
          <Badge tone="b-cloud">组合</Badge>
        </div>
      </header>
      <p className="desc">{g.description || '管理员编排的多智能体流程'}</p>
      <div className="foot">
        <button type="button" className="use" onClick={onOpen}>打开运行</button>
      </div>
    </article>
  );
}

function GraphRunResult({ run }: { run: GraphRunView }) {
  return (
    <div className="graph-run-result" role="status" aria-live="polite">
      <strong>运行结果 · {run.status}</strong>
      {run.error ? <p className="graph-run-result-err">{run.error}</p> : null}
      {run.result ? <p className="graph-run-result-body">{run.result.slice(0, 480)}</p> : null}
      {!run.error && !run.result ? <p className="muted">暂无文本输出</p> : null}
    </div>
  );
}

function GraphRunPanel({
  g,
  state,
  act,
  onClose,
}: {
  g: GraphProduct;
  state: AppState;
  act: Actions;
  onClose: () => void;
}) {
  const titleId = useId();
  const taskRef = useRef<HTMLTextAreaElement>(null);
  const busy = state.graphBusy[g.id];
  const task = state.graphTask[g.id] ?? '';
  const run = state.lastGraphRun?.graphId === g.id ? state.lastGraphRun : null;

  return (
    <ModalScrim titleId={titleId} onClose={onClose} initialFocusRef={taskRef}>
      <div className="agent-detail-head">
        <div className="agent-avatar" aria-hidden="true">🔗</div>
        <div>
          <p className="eyebrow">组合产品</p>
          <h2 id={titleId}>{g.name}</h2>
        </div>
        <button className="ghost small" onClick={onClose}>关闭</button>
      </div>
      <p className="lead">{g.description || '管理员编排的多智能体流程'}</p>
      <label className="graph-run-label">
        任务
        <textarea
          ref={taskRef}
          rows={4}
          placeholder="输入任务…"
          value={task}
          onChange={(e) => act.update({ graphTask: { ...state.graphTask, [g.id]: e.target.value } })}
        />
      </label>
      {run ? <GraphRunResult run={run} /> : null}
      <div className="foot">
        <button disabled={!!busy || !task.trim()} onClick={() => void act.runGraph(g.id)}>
          {busy ? '运行中…' : '运行'}
        </button>
        <button className="ghost" onClick={onClose}>取消</button>
      </div>
    </ModalScrim>
  );
}

function AgentCard({ a, index, state, act }: { a: Agent; index: number; state: AppState; act: Actions }) {
  const busy = state.agentBusy[a.id];
  const hint = cardHint(a);
  const starred = state.favorites.includes(a.id);
  return (
    <article className="agent agent--compact motion-item" style={{ animationDelay: `${Math.min(index, 8) * 0.06}s` }}>
      <div className="agent-avatar" aria-hidden="true">{a.avatar || '✨'}</div>
      <header className="agent-head">
        <h3>
          <button
            type="button"
            className="agent-name-btn"
            aria-label={starred ? `${a.name}（已收藏）` : undefined}
            onClick={() => act.update({ detailAgentId: a.id })}
          >
            {a.name}
            {starred ? <span className="agent-starred" aria-hidden="true">★</span> : null}
          </button>
        </h3>
        {hint ? (
          <div className="meta">
            <Badge tone={hint.tone}>{hint.label}</Badge>
          </div>
        ) : null}
      </header>
      <p className="desc">{a.description}</p>
      <div className="foot">
        <button className="use" disabled={!!busy} onClick={() => void act.startChat(a.id)}>{busy ? '正在打开…' : '开始使用'}</button>
        <button type="button" className="ghost small" onClick={() => act.update({ detailAgentId: a.id })}>详情</button>
      </div>
    </article>
  );
}

function AgentDetail({ a, state, act }: { a: Agent; state: AppState; act: Actions }) {
  const titleId = useId();
  const primaryRef = useRef<HTMLButtonElement>(null);
  const busy = state.agentBusy[a.id];
  const starred = state.favorites.includes(a.id);
  const close = () => act.update({ detailAgentId: null });

  return (
    <ModalScrim titleId={titleId} onClose={close} initialFocusRef={primaryRef}>
      <div className="agent-detail-head">
        <div className="agent-avatar" aria-hidden="true">{a.avatar || '✨'}</div>
        <div>
          <p className="eyebrow">{sceneLabel(a.scene)}</p>
          <h2 id={titleId}>{a.name}</h2>
        </div>
        <button className="ghost small" onClick={close}>关闭</button>
      </div>
      <p className="lead">{a.description}</p>
      <ul className="agent-detail-facts">
        <li>模型 {a.modelRoute?.pinned ? '私有' : '云端'}</li>
        <li>{a.approvalLevel === 'none' ? '无需审批' : '需要审批'}</li>
        {a.knowledge ? <li>会检索知识库并标注出处</li> : null}
        {(a.skillUpdates ?? []).length > 0 ? <li>有可更新的技能</li> : null}
      </ul>
      {(a.tags ?? []).length > 0 ? (
        <p className="agent-tags">{(a.tags ?? []).map((t) => <span key={t}>{t}</span>)}</p>
      ) : null}
      <div className="foot">
        <button
          ref={primaryRef}
          className="use"
          disabled={!!busy}
          onClick={() => { close(); void act.startChat(a.id); }}
        >
          {busy ? '正在打开…' : '开始使用'}
        </button>
        <button
          className="ghost"
          aria-label={starred ? `取消收藏 ${a.name}` : `收藏 ${a.name}`}
          onClick={() => void act.toggleFavorite(a.id)}
        >
          {starred ? '取消收藏' : '收藏'}
        </button>
      </div>
    </ModalScrim>
  );
}
