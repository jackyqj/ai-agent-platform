import { createElement as h, useEffect, useId, useMemo, useState } from 'react'
import {
  badgeCount, catalogItems, filterCatalog, loginCommand, rowAction, stateLabel,
} from '../panel-model.js'

const PANEL_ID = 'bienen-market'
const XB_MARK = '#ef5b2b'
const XB_CREAM = '#fff8f0'
const XB_SUN = '#f5b041'

const CSS = `
.bienen-layer{position:relative;flex:none;display:flex;align-items:center;width:100%;height:42px;margin:8px 0 0}
.bienen-trigger{display:inline-flex;align-items:center;gap:8px;width:calc(100% + 4px);height:42px;margin:0 -2px;padding:0 10px 0 8px;border:none;border-radius:10px;background:var(--dsw-specific-menu,#fff);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;cursor:pointer;overflow:hidden;box-shadow:0 0 0 1px var(--dsw-alias-border-l1,#e5e5e5)}
.bienen-trigger:hover,.bienen-trigger[data-active]{background:#fff7ed;box-shadow:0 0 0 1px #fdba74}
.bienen-trigger:focus-visible{outline:2px solid ${XB_MARK};outline-offset:2px}
.bienen-dotn{width:16px;height:16px;border-radius:999px;background:${XB_MARK};color:#fff;font-size:9px;display:grid;place-items:center;font-weight:700;flex:none}
.bienen-label{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bienen-count{margin-left:auto;min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:${XB_MARK};color:#fff;font-size:11px;line-height:18px;text-align:center}
.bienen-mark{display:grid;place-items:center;border-radius:9px;background:${XB_MARK};color:#fff;font-weight:700;line-height:1;flex:none}
.bienen-name{font-weight:600;font-size:13px;color:var(--dsw-alias-label-primary,#292929)}
.bienen-panel-icon{display:grid;place-items:center;width:100%;height:100%;border-radius:8px;background:${XB_MARK};color:#fff;font-weight:700;line-height:1;font-size:calc(var(--bienen-icon-size,20px) * .52)}

.bienen-page{display:flex;flex-direction:column;height:100%;min-height:0;background:linear-gradient(180deg,${XB_CREAM} 0,${XB_CREAM} 120px,#fafaf9 220px,#fafaf9 100%);color:var(--dsw-alias-label-primary,#1c1917);padding-top:var(--dsh-frame-top-clearance,0)}
.bienen-page-inner{display:flex;flex-direction:column;gap:16px;flex:1;min-height:0;width:min(1080px,100%);margin:0 auto;padding:20px 24px 28px;box-sizing:border-box}
.bienen-hero{display:flex;align-items:flex-start;gap:14px;flex-wrap:wrap}
.bienen-hero-mark{width:44px;height:44px;border-radius:14px;background:${XB_MARK};color:#fff;display:grid;place-items:center;font-size:20px;font-weight:700;flex:none;box-shadow:0 10px 24px rgba(239,91,43,.28)}
.bienen-hero-text{min-width:0;flex:1}
.bienen-hero-text h1{margin:0;font-size:22px;font-weight:650;letter-spacing:.01em;line-height:1.25}
.bienen-hero-text p{margin:4px 0 0;font-size:13px;line-height:1.5;color:var(--dsw-alias-label-secondary,#78716c)}
.bienen-hero-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-left:auto}
.bienen-toolbar{display:flex;flex-direction:column;gap:10px}
.bienen-search{display:flex;align-items:center;gap:10px;padding:0 14px;height:42px;border-radius:12px;background:#fff;box-shadow:inset 0 0 0 1px var(--dsw-alias-border-l1,rgba(28,25,23,.1))}
.bienen-search:focus-within{box-shadow:inset 0 0 0 1.5px ${XB_MARK}}
.bienen-search-ico{flex:none;color:#a8a29e;font-size:14px;line-height:1}
.bienen-search input{flex:1;min-width:0;border:none;outline:none;background:transparent;font:inherit;font-size:14px;color:inherit}
.bienen-search input::placeholder{color:#a8a29e}
.bienen-tabs{display:flex;flex-wrap:wrap;gap:6px}
.bienen-tab{border:none;border-radius:999px;padding:6px 12px;font:inherit;font-size:12px;font-weight:600;cursor:pointer;background:transparent;color:var(--dsw-alias-label-secondary,#78716c)}
.bienen-tab:hover{background:rgba(28,25,23,.05)}
.bienen-tab[data-active]{background:#fff;color:#1c1917;box-shadow:inset 0 0 0 1px rgba(28,25,23,.1)}
.bienen-tab:focus-visible{outline:2px solid ${XB_MARK};outline-offset:1px}
.bienen-meta{margin:0;font-size:12px;color:var(--dsw-alias-label-tertiary,#a8a29e)}
.bienen-scroll{flex:1;min-height:0;overflow:auto;padding-bottom:8px}
.bienen-error{margin:0 0 12px;padding:10px 12px;border-radius:12px;background:#fef2f2;color:#b91c1c;font-size:13px}
.bienen-empty{margin:48px 12px;text-align:center}
.bienen-empty p{margin:0 0 8px;color:var(--dsw-alias-label-secondary,#78716c);line-height:1.55;font-size:14px}
.bienen-pre{margin:12px auto 0;max-width:520px;padding:12px;border-radius:12px;background:#fff;box-shadow:inset 0 0 0 1px rgba(28,25,23,.08);white-space:pre-wrap;font-size:12px;line-height:1.5;user-select:all;text-align:left}
.bienen-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:12px;margin:0;padding:0;list-style:none}
.bienen-card{display:flex;flex-direction:column;gap:10px;min-height:168px;padding:14px;border-radius:16px;background:#fff;box-shadow:inset 0 0 0 1px rgba(28,25,23,.07);transition:box-shadow .15s ease,transform .15s ease}
@media (hover:hover){
  .bienen-card:hover{box-shadow:inset 0 0 0 1px rgba(239,91,43,.28),0 12px 28px rgba(28,25,23,.08);transform:translateY(-1px)}
}
.bienen-card-top{display:flex;align-items:flex-start;gap:10px}
.bienen-card-ico{width:40px;height:40px;border-radius:12px;display:grid;place-items:center;font-size:11px;font-weight:700;letter-spacing:.04em;flex:none}
.bienen-card-ico[data-kind="skill"]{background:#f5f5f4;color:#57534e}
.bienen-card-ico[data-kind="agent"]{background:color-mix(in srgb,${XB_MARK} 14%,#fff);color:${XB_MARK}}
.bienen-card-head{min-width:0;flex:1}
.bienen-card-title{margin:0;font-size:14px;font-weight:650;line-height:1.35;overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.bienen-card-kind{margin:3px 0 0;font-size:11px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:#a8a29e}
.bienen-card-summary{margin:0;flex:1;font-size:12.5px;line-height:1.55;color:var(--dsw-alias-label-secondary,#78716c);overflow:hidden;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical}
.bienen-card-summary[data-empty]{font-style:italic;color:#a8a29e}
.bienen-card-foot{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:auto}
.bienen-ver{font-size:11px;color:#a8a29e;min-width:0}
.bienen-chip{display:inline-flex;align-items:center;height:22px;padding:0 8px;border-radius:999px;font-size:11px;font-weight:650}
.bienen-chip[data-state="missing"]{background:#f5f5f4;color:#57534e}
.bienen-chip[data-state="current"]{background:color-mix(in srgb,${XB_SUN} 18%,#fff);color:#92400e}
.bienen-chip[data-state="update"]{background:#dbeafe;color:#1d4ed8}
.bienen-chip[data-state="conflict"]{background:#ffedd5;color:#c2410c}
.bienen-btn{border:none;border-radius:10px;padding:7px 12px;font:inherit;font-size:12px;font-weight:600;cursor:pointer;background:var(--dsw-alias-interactive-bg-hover-solid,#eee);color:var(--dsw-alias-label-primary,#1c1917)}
.bienen-btn:disabled{opacity:.5;cursor:default}
.bienen-btn:focus-visible{outline:2px solid ${XB_MARK};outline-offset:1px}
.bienen-btn-primary{background:${XB_MARK};color:#fff}
.bienen-btn-primary:hover:not(:disabled){filter:brightness(.96)}
.bienen-btn-ghost{background:#fff;box-shadow:inset 0 0 0 1px var(--dsw-alias-border-l1,rgba(0,0,0,.12))}
.bienen-hint{margin:0;font-size:11px;color:#a8a29e}
.bienen-card-foot .bienen-btn,.bienen-card-foot .bienen-hint{margin-left:auto}
@keyframes bienen-card-in{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
.bienen-card{animation:bienen-card-in .22s ease-out both}
.bienen-card:nth-child(1){animation-delay:.02s}
.bienen-card:nth-child(2){animation-delay:.04s}
.bienen-card:nth-child(3){animation-delay:.06s}
.bienen-card:nth-child(4){animation-delay:.08s}
.bienen-card:nth-child(5){animation-delay:.1s}
.bienen-card:nth-child(6){animation-delay:.12s}
@media (prefers-reduced-motion:reduce){
  .bienen-card{animation:none;transform:none}
}
`

const TABS = [
  { id: 'all', label: '全部' },
  { id: 'skill', label: 'Skill' },
  { id: 'agent', label: 'Agent' },
  { id: 'actionable', label: '待处理' },
]

function ensureCss() {
  if (typeof document === 'undefined') return
  let tag = document.querySelector('style[data-plugin-css="bienen-market"]')
  if (tag === null) {
    tag = document.createElement('style')
    tag.dataset.pluginCss = 'bienen-market'
    document.head.appendChild(tag)
  }
  tag.textContent = CSS
}

async function readStatus() {
  const res = await fetch('/bienen/status')
  return res.json()
}

async function postApply(body) {
  const res = await fetch('/bienen/apply', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body ?? {}),
  })
  return res.json()
}

function versionLine(row) {
  return `${row.localVersion ?? '—'} → ${row.remoteVersion}`
}

function kindLabel(kind) {
  return kind === 'agent' ? 'Agent' : 'Skill'
}

function MarketCard({ row, busy, onApply }) {
  const action = rowAction(row.state)
  const summary = (row.summary ?? '').trim()
  return h('li', {
    className: 'bienen-card',
    'data-bienen-row': row.key,
    'data-state': row.state,
    'data-kind': row.kind,
  },
  h('div', { className: 'bienen-card-top' },
    h('span', { className: 'bienen-card-ico', 'data-kind': row.kind, 'aria-hidden': true },
      row.kind === 'agent' ? 'AGENT' : 'SKILL'),
    h('div', { className: 'bienen-card-head' },
      h('h2', { className: 'bienen-card-title' }, row.title ?? row.key),
      h('p', { className: 'bienen-card-kind' }, kindLabel(row.kind)),
    ),
  ),
  h('p', {
    className: 'bienen-card-summary',
    'data-empty': summary === '' || undefined,
  }, summary === '' ? '暂无摘要' : summary),
  h('div', { className: 'bienen-card-foot' },
    h('span', { className: 'bienen-chip', 'data-state': row.state }, stateLabel(row.state)),
    h('span', { className: 'bienen-ver' }, versionLine(row)),
    action === null
      ? (row.state === 'conflict'
        ? h('span', { className: 'bienen-hint' }, '终端 sync --force')
        : null)
      : h('button', {
        type: 'button',
        className: action === 'update' ? 'bienen-btn bienen-btn-primary' : 'bienen-btn bienen-btn-ghost',
        disabled: busy,
        onClick: () => {
          void onApply(row.kind === 'skill' ? { skill: row.slug } : { agent: row.id })
        },
      }, action === 'update' ? '更新' : '应用'),
  ),
  )
}

function MarketPage() {
  const titleId = useId()
  const searchId = useId()
  const [snap, setSnap] = useState(null)
  const [busy, setBusy] = useState(false)
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState('all')

  useEffect(() => { ensureCss() }, [])
  useEffect(() => { void readStatus().then(setSnap) }, [])

  const items = useMemo(() => catalogItems(snap), [snap])
  const visible = useMemo(() => filterCatalog(items, { kind, query }), [items, kind, query])
  const signedOut = snap?.loggedIn === false
  const pending = badgeCount(snap ?? {})

  const runApply = async (body) => {
    setBusy(true)
    try { setSnap(await postApply(body)) } finally { setBusy(false) }
  }

  return h('div', { className: 'bienen-page', 'data-bienen-page': '', 'aria-labelledby': titleId },
    h('div', { className: 'bienen-page-inner' },
      h('header', { className: 'bienen-hero' },
        h('span', { className: 'bienen-hero-mark', 'aria-hidden': true }, '彼'),
        h('div', { className: 'bienen-hero-text' },
          h('h1', { id: titleId }, '小彼恩能力市场'),
          h('p', null, '浏览公司已发布的 Skill / Agent，搜索摘要后一键应用到本机'),
        ),
        signedOut
          ? null
          : h('div', { className: 'bienen-hero-actions' },
            h('button', {
              type: 'button',
              className: 'bienen-btn bienen-btn-ghost',
              disabled: busy,
              onClick: () => { void readStatus().then(setSnap) },
            }, '刷新'),
            h('button', {
              type: 'button',
              className: 'bienen-btn bienen-btn-primary',
              disabled: busy,
              onClick: () => { void runApply({}) },
            }, busy ? '处理中…' : '全部应用'),
          ),
      ),
      signedOut
        ? null
        : h('div', { className: 'bienen-toolbar' },
          h('div', { className: 'bienen-search' },
            h('span', { className: 'bienen-search-ico', 'aria-hidden': true }, '⌕'),
            h('input', {
              id: searchId,
              type: 'search',
              role: 'searchbox',
              'aria-label': '搜索能力',
              placeholder: '搜索名称、摘要、标签…',
              value: query,
              onChange: (event) => { setQuery(event.target.value) },
            }),
          ),
          h('div', { className: 'bienen-tabs', role: 'tablist', 'aria-label': '分类' },
            TABS.map((tab) => h('button', {
              key: tab.id,
              type: 'button',
              role: 'tab',
              className: 'bienen-tab',
              'data-active': kind === tab.id || undefined,
              'aria-selected': kind === tab.id,
              onClick: () => { setKind(tab.id) },
            }, tab.id === 'actionable' && pending > 0 ? `${tab.label} ${pending}` : tab.label)),
          ),
          h('p', { className: 'bienen-meta' },
            visible.length === items.length
              ? `共 ${items.length} 项`
              : `显示 ${visible.length} / ${items.length} 项`),
        ),
      h('div', { className: 'bienen-scroll', 'aria-live': 'polite' },
        snap?.error && !signedOut
          ? h('p', { className: 'bienen-error', role: 'alert' }, snap.error.message)
          : null,
        signedOut
          ? h('div', { className: 'bienen-empty' },
            h('p', null, '登录后即可浏览与应用小彼恩能力。'),
            h('p', null, '请在终端运行：'),
            h('pre', { className: 'bienen-pre' }, loginCommand(snap?.serverUrl)),
          )
          : visible.length === 0
            ? h('div', { className: 'bienen-empty' },
              h('p', null, items.length === 0 ? '没有可见的已发布项' : '没有匹配的结果，试试别的关键词'),
            )
            : h('ul', { className: 'bienen-grid' },
              visible.map((row) => h(MarketCard, {
                key: `${row.kind}:${row.key}`,
                row,
                busy,
                onApply: runApply,
              })),
            ),
      ),
    ),
  )
}

function BienenPanel({ wide, usePanelInfo, openMarket }) {
  const [snap, setSnap] = useState(null)

  useEffect(() => { ensureCss() }, [])
  useEffect(() => { void readStatus().then(setSnap) }, [])

  const active = typeof usePanelInfo === 'function'
    ? usePanelInfo((info) => info.activePanelId === PANEL_ID)
    : false
  const badge = snap ? badgeCount(snap) : 0

  return h('div', { className: 'bienen-layer' },
    h('button', {
      type: 'button',
      className: 'bienen-trigger',
      'data-active': active || undefined,
      'aria-label': '小彼恩',
      'aria-current': active ? 'page' : undefined,
      onClick: () => {
        if (typeof openMarket === 'function') openMarket()
      },
    },
    h('span', { className: 'bienen-dotn', 'aria-hidden': true }, '彼'),
    wide ? h('span', { className: 'bienen-label' }, '小彼恩') : null,
    badge > 0 ? h('span', { className: 'bienen-count' }, String(badge)) : null,
    ),
  )
}

function XiaobienMark({ size = 24 }) {
  const edge = typeof size === 'number' ? size : 24
  return h('span', {
    className: 'bienen-mark',
    style: { width: edge, height: edge, fontSize: Math.round(edge * 0.52) },
    'aria-hidden': true,
  }, '彼')
}

function XiaobienName() {
  return h('span', { className: 'bienen-name' }, '小彼恩dsh')
}

function BienenPanelIcon({ size = 20 }) {
  const edge = typeof size === 'number' ? size : 20
  return h('span', {
    className: 'bienen-panel-icon',
    style: { '--bienen-icon-size': `${edge}px`, width: edge, height: edge },
    'aria-hidden': true,
  }, '彼')
}

export const inject = ['slots', 'layout']

export function apply(ctx) {
  ensureCss()
  if (typeof document !== 'undefined' && document.title !== '小彼恩dsh') {
    document.title = '小彼恩dsh'
  }
  ctx.slots.inject('sidebar.brand.mark', () =>
    ctx.slots.inject('sidebar.brand.name', function* () {
      yield ctx.slots.register({ name: 'sidebar.brand.mark', priority: 20 }, XiaobienMark)
      yield ctx.slots.register({ name: 'sidebar.brand.name', priority: 20 }, XiaobienName)
    }))
  ctx.slots.inject('main', () => ctx.slots.register({
    name: 'main',
    key: PANEL_ID,
  }, MarketPage))
  ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
    name: 'sidebar.panellist',
    id: PANEL_ID,
    order: 12,
    label: '小彼恩',
  }, BienenPanelIcon))
  ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({
    name: 'sidebar.footer.action',
    id: 'bienen-market',
    order: 10,
    label: '小彼恩',
    inject: () => ({
      openMarket: () => { ctx.layout.selectPanel(PANEL_ID) },
    }),
  }, BienenPanel))
}
