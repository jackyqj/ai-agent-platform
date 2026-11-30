import { useEffect, useRef, useState } from 'react';
import type { Actions } from './useApp';
import { Empty } from './ui';
import type { AppState } from './types';

export default function KnowledgeView({ state, act }: { state: AppState; act: Actions }) {
  const loaded = useRef(false);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [searching, setSearching] = useState(false);
  useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;
    void act.loadEmployeeKb();
  }, [act]);

  async function onSearch() {
    setHasSearched(true);
    setSearching(true);
    try {
      await act.searchEmployeeKb();
    } finally {
      setSearching(false);
    }
  }

  return (
    <div className="page-stack kb-employee">
      <header className="page-head page-head--compact">
        <h1>知识库</h1>
        <p className="sub">按你的部门可见范围查找制度与文档。</p>
      </header>

      <form
        className="kb-search-bar"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          void onSearch();
        }}
      >
        <input
          className="store-search"
          placeholder="搜知识库…"
          value={state.employeeKbQuery}
          onChange={(e) => act.update({ employeeKbQuery: e.target.value })}
          aria-label="知识库检索"
        />
        <button type="submit" disabled={searching}>{searching ? '检索中…' : '检索'}</button>
      </form>

      {hasSearched ? (
        <section className="section">
          <div className="section-title">
            <h2>检索结果</h2>
            <span className="section-meta">
              {searching
                ? '检索中'
                : state.employeeKbHits.length
                  ? `${state.employeeKbHits.length} 条`
                  : '无结果'}
              {!searching && state.employeeKbMode ? ` · ${state.employeeKbMode}` : ''}
            </span>
          </div>
          {searching ? (
            <div className="empty" role="status">正在检索…</div>
          ) : state.employeeKbHits.length === 0 ? (
            <Empty>没有匹配内容。换个关键词，或确认文档已索引。</Empty>
          ) : (
            <ul className="kb-hit-list">
              {state.employeeKbHits.map((h, i) => (
                <li key={`${h.source}-${i}`} className="kb-hit">
                  <div className="kb-hit-head">
                    <strong>{h.heading || h.source}</strong>
                    <span className="kb-hit-source">{h.source}</span>
                  </div>
                  {h.snippet ? <p className="kb-hit-snippet">{h.snippet.slice(0, 220)}</p> : null}
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      <section className="section kb-catalog">
        <button
          type="button"
          className="kb-catalog-toggle"
          aria-expanded={catalogOpen}
          onClick={() => setCatalogOpen((open) => !open)}
        >
          <span>浏览目录</span>
          <span className="section-meta">{state.employeeKbDocs.length} 份</span>
          <span className="kb-catalog-chevron" aria-hidden="true">{catalogOpen ? '▾' : '▸'}</span>
        </button>
        {catalogOpen ? (
          state.employeeKbDocs.length === 0 ? (
            <Empty>当前可见范围内没有文档。</Empty>
          ) : (
            <ul className="kb-doc-list">
              {state.employeeKbDocs.map((d) => (
                <li key={d.name} className="kb-doc">
                  <span className="kb-doc-name">{d.name}</span>
                  <span className="kb-doc-meta">
                    {d.visibility.classification} · {d.indexed ? `${d.chunkCount} 切片` : '未索引'}
                  </span>
                </li>
              ))}
            </ul>
          )
        ) : null}
      </section>
    </div>
  );
}
