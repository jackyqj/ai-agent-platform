window.__ModuleLoader__.load({ id: "@bienen/dsh-plugin-marketplace", factory: (require) => {
var module = { exports: {} }; var exports = module.exports;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/client/index.js
var index_exports = {};
__export(index_exports, {
  apply: () => apply,
  inject: () => inject
});
module.exports = __toCommonJS(index_exports);
var import_react = require("react");

// src/panel-model.js
var STATE_LABEL = {
  missing: "\u672A\u5E94\u7528",
  current: "\u5DF2\u5E94\u7528",
  update: "\u53EF\u66F4\u65B0",
  conflict: "\u51B2\u7A81"
};
function badgeCount(snapshot) {
  const rows = [...snapshot.skills ?? [], ...snapshot.agents ?? []];
  return rows.filter((row) => row.state === "missing" || row.state === "update").length;
}
function loginCommand(serverUrl) {
  const server = serverUrl && serverUrl.trim() !== "" ? serverUrl : "<\u63A7\u5236\u9762URL>/api";
  return `dsh-biene login --server ${server} --token <JWT>`;
}
function rowAction(state) {
  if (state === "missing") return "apply";
  if (state === "update") return "update";
  return null;
}
function stateLabel(state) {
  return STATE_LABEL[state] ?? state;
}
function catalogItems(snapshot) {
  const skills = (snapshot?.skills ?? []).map((row) => ({
    ...row,
    kind: row.kind ?? "skill",
    key: row.slug ?? row.id
  }));
  const agents = (snapshot?.agents ?? []).map((row) => ({
    ...row,
    kind: row.kind ?? "agent",
    key: row.id
  }));
  return [...skills, ...agents];
}
function filterCatalog(items, opts = {}) {
  const kind = opts.kind ?? "all";
  const q = (opts.query ?? "").trim().toLowerCase();
  return items.filter((row) => {
    if (kind === "skill" && row.kind !== "skill") return false;
    if (kind === "agent" && row.kind !== "agent") return false;
    if (kind === "actionable" && row.state !== "missing" && row.state !== "update") return false;
    if (q === "") return true;
    const hay = [
      row.title,
      row.summary,
      row.slug,
      row.id,
      row.key,
      ...Array.isArray(row.tags) ? row.tags : []
    ].filter(Boolean).join("\n").toLowerCase();
    return hay.includes(q);
  });
}

// src/client/index.js
var PANEL_ID = "bienen-market";
var XB_MARK = "#ef5b2b";
var XB_CREAM = "#fff8f0";
var XB_SUN = "#f5b041";
var CSS = `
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
`;
var TABS = [
  { id: "all", label: "\u5168\u90E8" },
  { id: "skill", label: "Skill" },
  { id: "agent", label: "Agent" },
  { id: "actionable", label: "\u5F85\u5904\u7406" }
];
function ensureCss() {
  if (typeof document === "undefined") return;
  let tag = document.querySelector('style[data-plugin-css="bienen-market"]');
  if (tag === null) {
    tag = document.createElement("style");
    tag.dataset.pluginCss = "bienen-market";
    document.head.appendChild(tag);
  }
  tag.textContent = CSS;
}
async function readStatus() {
  const res = await fetch("/bienen/status");
  return res.json();
}
async function postApply(body) {
  const res = await fetch("/bienen/apply", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body ?? {})
  });
  return res.json();
}
function versionLine(row) {
  return `${row.localVersion ?? "\u2014"} \u2192 ${row.remoteVersion}`;
}
function kindLabel(kind) {
  return kind === "agent" ? "Agent" : "Skill";
}
function MarketCard({ row, busy, onApply }) {
  const action = rowAction(row.state);
  const summary = (row.summary ?? "").trim();
  return (0, import_react.createElement)(
    "li",
    {
      className: "bienen-card",
      "data-bienen-row": row.key,
      "data-state": row.state,
      "data-kind": row.kind
    },
    (0, import_react.createElement)(
      "div",
      { className: "bienen-card-top" },
      (0, import_react.createElement)(
        "span",
        { className: "bienen-card-ico", "data-kind": row.kind, "aria-hidden": true },
        row.kind === "agent" ? "AGENT" : "SKILL"
      ),
      (0, import_react.createElement)(
        "div",
        { className: "bienen-card-head" },
        (0, import_react.createElement)("h2", { className: "bienen-card-title" }, row.title ?? row.key),
        (0, import_react.createElement)("p", { className: "bienen-card-kind" }, kindLabel(row.kind))
      )
    ),
    (0, import_react.createElement)("p", {
      className: "bienen-card-summary",
      "data-empty": summary === "" || void 0
    }, summary === "" ? "\u6682\u65E0\u6458\u8981" : summary),
    (0, import_react.createElement)(
      "div",
      { className: "bienen-card-foot" },
      (0, import_react.createElement)("span", { className: "bienen-chip", "data-state": row.state }, stateLabel(row.state)),
      (0, import_react.createElement)("span", { className: "bienen-ver" }, versionLine(row)),
      action === null ? row.state === "conflict" ? (0, import_react.createElement)("span", { className: "bienen-hint" }, "\u7EC8\u7AEF sync --force") : null : (0, import_react.createElement)("button", {
        type: "button",
        className: action === "update" ? "bienen-btn bienen-btn-primary" : "bienen-btn bienen-btn-ghost",
        disabled: busy,
        onClick: () => {
          void onApply(row.kind === "skill" ? { skill: row.slug } : { agent: row.id });
        }
      }, action === "update" ? "\u66F4\u65B0" : "\u5E94\u7528")
    )
  );
}
function MarketPage() {
  const titleId = (0, import_react.useId)();
  const searchId = (0, import_react.useId)();
  const [snap, setSnap] = (0, import_react.useState)(null);
  const [busy, setBusy] = (0, import_react.useState)(false);
  const [query, setQuery] = (0, import_react.useState)("");
  const [kind, setKind] = (0, import_react.useState)("all");
  (0, import_react.useEffect)(() => {
    ensureCss();
  }, []);
  (0, import_react.useEffect)(() => {
    void readStatus().then(setSnap);
  }, []);
  const items = (0, import_react.useMemo)(() => catalogItems(snap), [snap]);
  const visible = (0, import_react.useMemo)(() => filterCatalog(items, { kind, query }), [items, kind, query]);
  const signedOut = snap?.loggedIn === false;
  const pending = badgeCount(snap ?? {});
  const runApply = async (body) => {
    setBusy(true);
    try {
      setSnap(await postApply(body));
    } finally {
      setBusy(false);
    }
  };
  return (0, import_react.createElement)(
    "div",
    { className: "bienen-page", "data-bienen-page": "", "aria-labelledby": titleId },
    (0, import_react.createElement)(
      "div",
      { className: "bienen-page-inner" },
      (0, import_react.createElement)(
        "header",
        { className: "bienen-hero" },
        (0, import_react.createElement)("span", { className: "bienen-hero-mark", "aria-hidden": true }, "\u5F7C"),
        (0, import_react.createElement)(
          "div",
          { className: "bienen-hero-text" },
          (0, import_react.createElement)("h1", { id: titleId }, "\u5C0F\u5F7C\u6069\u80FD\u529B\u5E02\u573A"),
          (0, import_react.createElement)("p", null, "\u6D4F\u89C8\u516C\u53F8\u5DF2\u53D1\u5E03\u7684 Skill / Agent\uFF0C\u641C\u7D22\u6458\u8981\u540E\u4E00\u952E\u5E94\u7528\u5230\u672C\u673A")
        ),
        signedOut ? null : (0, import_react.createElement)(
          "div",
          { className: "bienen-hero-actions" },
          (0, import_react.createElement)("button", {
            type: "button",
            className: "bienen-btn bienen-btn-ghost",
            disabled: busy,
            onClick: () => {
              void readStatus().then(setSnap);
            }
          }, "\u5237\u65B0"),
          (0, import_react.createElement)("button", {
            type: "button",
            className: "bienen-btn bienen-btn-primary",
            disabled: busy,
            onClick: () => {
              void runApply({});
            }
          }, busy ? "\u5904\u7406\u4E2D\u2026" : "\u5168\u90E8\u5E94\u7528")
        )
      ),
      signedOut ? null : (0, import_react.createElement)(
        "div",
        { className: "bienen-toolbar" },
        (0, import_react.createElement)(
          "div",
          { className: "bienen-search" },
          (0, import_react.createElement)("span", { className: "bienen-search-ico", "aria-hidden": true }, "\u2315"),
          (0, import_react.createElement)("input", {
            id: searchId,
            type: "search",
            role: "searchbox",
            "aria-label": "\u641C\u7D22\u80FD\u529B",
            placeholder: "\u641C\u7D22\u540D\u79F0\u3001\u6458\u8981\u3001\u6807\u7B7E\u2026",
            value: query,
            onChange: (event) => {
              setQuery(event.target.value);
            }
          })
        ),
        (0, import_react.createElement)(
          "div",
          { className: "bienen-tabs", role: "tablist", "aria-label": "\u5206\u7C7B" },
          TABS.map((tab) => (0, import_react.createElement)("button", {
            key: tab.id,
            type: "button",
            role: "tab",
            className: "bienen-tab",
            "data-active": kind === tab.id || void 0,
            "aria-selected": kind === tab.id,
            onClick: () => {
              setKind(tab.id);
            }
          }, tab.id === "actionable" && pending > 0 ? `${tab.label} ${pending}` : tab.label))
        ),
        (0, import_react.createElement)(
          "p",
          { className: "bienen-meta" },
          visible.length === items.length ? `\u5171 ${items.length} \u9879` : `\u663E\u793A ${visible.length} / ${items.length} \u9879`
        )
      ),
      (0, import_react.createElement)(
        "div",
        { className: "bienen-scroll", "aria-live": "polite" },
        snap?.error && !signedOut ? (0, import_react.createElement)("p", { className: "bienen-error", role: "alert" }, snap.error.message) : null,
        signedOut ? (0, import_react.createElement)(
          "div",
          { className: "bienen-empty" },
          (0, import_react.createElement)("p", null, "\u767B\u5F55\u540E\u5373\u53EF\u6D4F\u89C8\u4E0E\u5E94\u7528\u5C0F\u5F7C\u6069\u80FD\u529B\u3002"),
          (0, import_react.createElement)("p", null, "\u8BF7\u5728\u7EC8\u7AEF\u8FD0\u884C\uFF1A"),
          (0, import_react.createElement)("pre", { className: "bienen-pre" }, loginCommand(snap?.serverUrl))
        ) : visible.length === 0 ? (0, import_react.createElement)(
          "div",
          { className: "bienen-empty" },
          (0, import_react.createElement)("p", null, items.length === 0 ? "\u6CA1\u6709\u53EF\u89C1\u7684\u5DF2\u53D1\u5E03\u9879" : "\u6CA1\u6709\u5339\u914D\u7684\u7ED3\u679C\uFF0C\u8BD5\u8BD5\u522B\u7684\u5173\u952E\u8BCD")
        ) : (0, import_react.createElement)(
          "ul",
          { className: "bienen-grid" },
          visible.map((row) => (0, import_react.createElement)(MarketCard, {
            key: `${row.kind}:${row.key}`,
            row,
            busy,
            onApply: runApply
          }))
        )
      )
    )
  );
}
function BienenPanel({ wide, usePanelInfo, openMarket }) {
  const [snap, setSnap] = (0, import_react.useState)(null);
  (0, import_react.useEffect)(() => {
    ensureCss();
  }, []);
  (0, import_react.useEffect)(() => {
    void readStatus().then(setSnap);
  }, []);
  const active = typeof usePanelInfo === "function" ? usePanelInfo((info) => info.activePanelId === PANEL_ID) : false;
  const badge = snap ? badgeCount(snap) : 0;
  return (0, import_react.createElement)(
    "div",
    { className: "bienen-layer" },
    (0, import_react.createElement)(
      "button",
      {
        type: "button",
        className: "bienen-trigger",
        "data-active": active || void 0,
        "aria-label": "\u5C0F\u5F7C\u6069",
        "aria-current": active ? "page" : void 0,
        onClick: () => {
          if (typeof openMarket === "function") openMarket();
        }
      },
      (0, import_react.createElement)("span", { className: "bienen-dotn", "aria-hidden": true }, "\u5F7C"),
      wide ? (0, import_react.createElement)("span", { className: "bienen-label" }, "\u5C0F\u5F7C\u6069") : null,
      badge > 0 ? (0, import_react.createElement)("span", { className: "bienen-count" }, String(badge)) : null
    )
  );
}
function XiaobienMark({ size = 24 }) {
  const edge = typeof size === "number" ? size : 24;
  return (0, import_react.createElement)("span", {
    className: "bienen-mark",
    style: { width: edge, height: edge, fontSize: Math.round(edge * 0.52) },
    "aria-hidden": true
  }, "\u5F7C");
}
function XiaobienName() {
  return (0, import_react.createElement)("span", { className: "bienen-name" }, "\u5C0F\u5F7C\u6069dsh");
}
function BienenPanelIcon({ size = 20 }) {
  const edge = typeof size === "number" ? size : 20;
  return (0, import_react.createElement)("span", {
    className: "bienen-panel-icon",
    style: { "--bienen-icon-size": `${edge}px`, width: edge, height: edge },
    "aria-hidden": true
  }, "\u5F7C");
}
var inject = ["slots", "layout"];
function apply(ctx) {
  ensureCss();
  if (typeof document !== "undefined" && document.title !== "\u5C0F\u5F7C\u6069dsh") {
    document.title = "\u5C0F\u5F7C\u6069dsh";
  }
  ctx.slots.inject("sidebar.brand.mark", () => ctx.slots.inject("sidebar.brand.name", function* () {
    yield ctx.slots.register({ name: "sidebar.brand.mark", priority: 20 }, XiaobienMark);
    yield ctx.slots.register({ name: "sidebar.brand.name", priority: 20 }, XiaobienName);
  }));
  ctx.slots.inject("main", () => ctx.slots.register({
    name: "main",
    key: PANEL_ID
  }, MarketPage));
  ctx.slots.inject("sidebar.panellist", () => ctx.slots.register({
    name: "sidebar.panellist",
    id: PANEL_ID,
    order: 12,
    label: "\u5C0F\u5F7C\u6069"
  }, BienenPanelIcon));
  ctx.slots.inject("sidebar.footer.action", () => ctx.slots.register({
    name: "sidebar.footer.action",
    id: "bienen-market",
    order: 10,
    label: "\u5C0F\u5F7C\u6069",
    inject: () => ({
      openMarket: () => {
        ctx.layout.selectPanel(PANEL_ID);
      }
    })
  }, BienenPanel));
}
return module.exports; } });
