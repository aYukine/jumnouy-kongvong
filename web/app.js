(() => {
"use strict";
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ls = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };

// ------------------------------------------------------------------ state
const Q = new URLSearchParams(location.search); // ?lang=&theme=&palette=&pid= (handy for testing)
const S = {
  lang: Q.get("lang") || ls.get("lang") || "km",
  theme: Q.get("theme") || ls.get("theme") || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"),
  palette: Q.get("palette") || ls.get("palette") || "blue",
  pid: Q.get("pid") || ls.get("pid") || "",       // family / log person
  cpid: "",                         // clinic patient
  dir: null, cases: null,
  cf: { coverage: true, shock: true, identity: true, payment: true },
  filter: "all",
};
const PROGS = ["IDPOOR", "HEF", "NSSF", "FAMILY_PACKAGE"];
const FIELDS = ["coverage", "shock", "identity", "payment"];
const FIELD_ICON = { coverage: "shield", shock: "flood", identity: "card", payment: "pay" };
const EV_ICON = { FLOOD: "flood", JOB_LOSS: "job", RETURNEE: "return", OTHER: "other" };
const ST = { ELIGIBLE: ["check", "teal"], PENDING: ["clock", "amber"], EXPIRED: ["clock", "amber"], NOT_ELIGIBLE: ["x", "grey"], NONE: ["minus", "grey"], UNKNOWN: ["minus", "grey"] };
const HINT_ICON = { idpoor_review: "bulb", idpoor_followup: "clock", family_pkg: "family", hef_link: "clinic", nssf_gap: "job", delivery_gap: "warn", id_fix: "card" };
const PAL = { blue: "#7fb2ec", violet: "#b4a3ee", rose: "#f0a4bf" };

const t = (k, v) => {
  let s = window.I18N[S.lang][k] ?? window.I18N.en[k] ?? k;
  if (v) for (const x in v) s = s.replace("{" + x + "}", v[x]);
  return s;
};
const ic = (n, c = "") => `<svg class="ic ${c}" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const bang = (key, title) => `<button class="bang" data-hint="${esc(key)}" ${title ? `data-title="${esc(title)}"` : ""} aria-label="!">!</button>`;
const pill = (icon, text, tone = "") => `<span class="pill ${tone}">${ic(icon)}<span class="ell">${esc(text)}</span></span>`;
const pname = p => (S.lang === "km" ? (p.name_kh || p.name) : p.name) || p.id;
const avatar = p => `<span class="avatar">${esc([...pname(p)][0] || "?")}</span>`;
const fmtTime = ts => new Date(ts).toLocaleString(S.lang === "km" ? "km-KH" : "en-GB", { dateStyle: "medium", timeStyle: "short" });
const areaName = a => a ? (S.lang === "km" ? (a.kh || a.en) : (a.en || a.kh)) : "";

async function api(path, opts) {
  const r = await fetch(path, opts && opts.body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(opts.body) } : undefined);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || r.status), j, { status: r.status });
  return j;
}
const post = (path, body) => api(path, { body });
async function ensureDir() { if (!S.dir) S.dir = await api("/api/directory"); return S.dir; }
const dirPerson = id => (S.dir || []).find(p => p.id === id) || { id, name: id };

// ------------------------------------------------------------------ chrome: theme, language, tabs
const TABS = [["home", "home"], ["family", "family"], ["clinic", "clinic"], ["cases", "cases"], ["log", "log"]];
function applyStatic() {
  document.documentElement.lang = S.lang;
  document.documentElement.dataset.theme = S.theme;
  document.documentElement.dataset.palette = S.palette;
  $("#langTxt").textContent = S.lang === "km" ? "EN" : "ខ្មែរ";
  $("#themeUse").setAttribute("href", S.theme === "dark" ? "#i-sun" : "#i-moon");
  $('meta[name="theme-color"]').content = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim() || "#ffffff";
  $$("[data-i]").forEach(e => (e.textContent = t(e.dataset.i)));
  const tabs = TABS.map(([r, i]) => `<a class="tab" href="#/${r}" data-route="${r}">${ic(i)}<span>${esc(t("tab." + r))}</span></a>`).join("");
  $("#tabsTop").innerHTML = tabs; $("#tabsBottom").innerHTML = tabs;
  markTabs();
  $(".brand-name").textContent = "ឆ័ត្រ";
}
function markTabs() {
  $$(".tab").forEach(a => (a.dataset.route === curRoute() ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
}
const curRoute = () => (location.hash.replace(/^#\/?/, "") || "home").split("/")[0];

const isApp = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true ||
  new URLSearchParams(location.search).get("app") === "1" || sessionStorage.getItem("app") === "1";
function applyAppMode() {
  if (new URLSearchParams(location.search).get("app") === "1") sessionStorage.setItem("app", "1");
  document.body.classList.toggle("app-mode", isApp());
}

// ------------------------------------------------------------------ sheet + toast
function openSheet(html) {
  $("#sheetBody").innerHTML = html;
  $$("[data-i]", $("#sheetWrap")).forEach(e => (e.textContent = t(e.dataset.i)));
  $("#sheetWrap").hidden = false;
}
const closeSheet = () => ($("#sheetWrap").hidden = true);
let toastT;
function toast(msg) { const el = $("#toast"); el.textContent = msg; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (el.hidden = true), 2400); }

// ------------------------------------------------------------------ shared pieces
const head = (title, line, extra = "") => `<div class="page-head"><div class="row"><h1 class="grow ell">${esc(title)}</h1>${extra}</div><p class="line">${esc(line)}</p></div>`;
const loadingView = () => `<div class="spin" role="status" aria-label="${esc(t("loading"))}"></div>`;
const errView = e => `<div class="empty">${ic("warn")}<p>${esc(t("error"))}${e && e.detail ? " · " + esc(e.detail) : ""}</p><button class="btn btn-ghost" data-act="retry">${esc(t("retry"))}</button></div>`;

function personRow(p, right = "") {
  return `<div class="row">${avatar(p)}<div class="grow"><div class="ell" style="font-weight:700">${esc(pname(p))}</div><div class="small muted ell">${esc(p.id)}</div></div>${right}</div>`;
}

function picker(kind, title, line) {
  const list = (S.dir || []).map(p => `
    <button class="pick-row" data-act="pick" data-kind="${kind}" data-id="${esc(p.id)}" data-q="${esc((p.name + " " + (p.name_kh || "") + " " + p.id).toLowerCase())}">
      ${avatar(p)}<span class="grow"><span class="ell" style="font-weight:700;display:block">${esc(pname(p))}</span><span class="small muted ell" style="display:block">${esc(p.id)}</span></span>
      ${pill(EV_ICON[p.event] || "other", t("ev." + p.event), "grey")}
    </button>`).join("");
  return head(title, line) + `<div class="stack">
    <div class="row">${ic("shield", "lg")}<strong class="grow ell">${esc(kind === "clinic" ? t("patient") : t("signin"))}</strong>${bang("signin.why")}</div>
    <div class="pick"><input type="search" data-search placeholder="${esc(t("search"))}" aria-label="${esc(t("search"))}"><div class="pick-list">${list}</div></div></div>`;
}

function consentCard(kind, p) {
  const clinic = kind === "clinic";
  const fields = clinic ? ["coverage"] : FIELDS;
  const grid = fields.map(f => `<button class="field" data-act="field" data-f="${f}" aria-pressed="${clinic || f === "coverage" || S.cf[f]}" ${clinic || f === "coverage" ? "disabled" : ""}>${ic(FIELD_ICON[f])}<span class="ell">${esc(t("f." + f))}</span><span class="ck">${ic("check")}</span></button>`).join("");
  return head(t("consent"), t("consent.line")) + `<div class="stack">
    <div class="card">${personRow(p, `<button class="ibtn" data-act="switch" data-kind="${kind}" aria-label="${esc(t("switch"))}">${ic("back")}</button>`)}</div>
    <div class="card stack">
      <div class="row">${ic("lock", "lg")}<strong class="grow">${esc(t("consent"))}</strong>${pill("clock", clinic ? t("day1") : t("days", { n: 90 }), "brand")}${bang(clinic ? "consent.clinic.why" : "consent.why", t("consent"))}</div>
      <div class="fields">${grid}</div>
      <button class="btn btn-block" data-act="agree" data-kind="${kind}" data-id="${esc(p.id)}">${ic("check")}${esc(t("agree"))}</button>
    </div></div>`;
}

function progCard(code, d) {
  const [icon, tone] = ST[d.status] || ST.UNKNOWN;
  const meta = d.status === "NONE" ? "" : `${ic(d.scope === "household" ? "family" : "person", "sm")}<span class="ell">${esc(d.valid_until || "")}</span>`;
  return `<div class="prog ${tone}">
    <div class="row"><span class="big">${ic(icon, "lg")}</span><span class="grow"></span><span class="tag">${esc(d.owner)}</span></div>
    <div class="name ell">${esc(t("prog." + code))}</div>
    <div class="st ell">${esc(t("st." + d.status))}</div>
    <div class="meta row" style="gap:4px">${meta}</div></div>`;
}
const progGrid = cov => `<div class="progs">${PROGS.map(c => progCard(c, cov[c])).join("")}</div>`;
function protBar(cov) {
  const segs = PROGS.map(c => `<i class="${cov[c].status === "ELIGIBLE" ? "teal" : cov[c].status === "PENDING" ? "amber" : ""}"></i>`).join("");
  const n = PROGS.filter(c => cov[c].status === "ELIGIBLE").length;
  return `<div class="row"><div class="bar grow" role="img" aria-label="${n}/4">${segs}</div><strong>${n}/4</strong></div>`;
}
function hintCard(h) {
  return `<div class="hint ${h.level}"><span class="hi">${ic(HINT_ICON[h.code] || "bulb")}</span><strong class="grow ell">${esc(t("h." + h.code))}</strong>${h.shock ? pill(EV_ICON[h.shock] || "other", t("ev." + h.shock), "grey") : ""}${bang("h." + h.code + ".why", t("h." + h.code))}</div>`;
}
const section = (icon, title, whyKey) => `<div class="sect">${ic(icon)}<span class="grow ell">${esc(title)}</span>${whyKey ? bang(whyKey) : ""}</div>`;
const lockedRow = f => `<div class="row">${pill("lock", `${t("f." + f)} · ${t("locked")}`, "grey")}</div>`;

function detail(d) {
  const g = new Set(d.granted || []);
  let h = "";
  if (d.coverage) h += protBar(d.coverage) + progGrid(d.coverage);
  if (g.has("shock")) {
    h += section("flood", t("shocks"));
    h += `<div class="row" style="flex-wrap:wrap">${(d.shocks || []).map(s => pill(EV_ICON[s.type] || "other", `${t("ev." + s.type)} · ${s.date}`, "amber")).join("") || pill("check", t("none"), "grey")}</div>`;
  } else h += lockedRow("shock");
  if (g.has("identity") && d.identity) {
    h += section("card", t("idrisk"));
    h += `<div class="row" style="flex-wrap:wrap">${d.identity.docs.map(x => pill(x.status === "VALID" ? "check" : "warn", `${t("doc." + x.type)} · ${t("doc." + x.status)}`, x.status === "VALID" ? "teal" : "amber")).join("")}</div>`;
  } else h += lockedRow("identity");
  if (d.hints && d.hints.length) h += section("bulb", t("suggestions"), "suggest.why") + d.hints.map(hintCard).join("");
  return h;
}

// ------------------------------------------------------------------ views
const view = () => $("#view");
const setView = h => { view().innerHTML = h; };

const V = {};
V.home = () => {
  const tile = (r, icon, why) => `<a class="tile t-${r}" href="#/${r}"><span class="ti">${ic(icon, "lg")}</span><span class="tl ell">${esc(t("tab." + r))}</span>${bang(why)}</a>`;
  setView(`<div class="home">
    <div class="page-head"><h1>ឆ័ត្រ</h1><p class="line">${esc(t("tagline"))}</p></div>
    <div class="scene" aria-hidden="true">${SCENE}</div>
    <div class="tiles">${tile("family", "family", "home.family.why")}${tile("clinic", "clinic", "home.clinic.why")}${tile("cases", "cases", "home.cases.why")}${tile("log", "log", "home.log.why")}</div>
  </div>`);
};

V.family = async () => {
  await ensureDir().catch(() => {});
  if (!S.pid) return setView(picker("family", t("tab.family"), t("family.line")));
  setView(head(t("tab.family"), t("family.line")) + loadingView());
  try {
    const d = await api("/api/me/" + S.pid);
    const p = d.person;
    setView(head(t("tab.family"), t("family.line")) + `<div class="stack">
      <div class="card stack">
        ${personRow({ ...p, name: p.name, name_kh: p.name_kh }, `<button class="ibtn" data-act="switch" data-kind="family" aria-label="${esc(t("switch"))}">${ic("back")}</button>`)}
        <div class="row" style="flex-wrap:wrap">${d.area ? pill("map", areaName(d.area) || d.area.id, "grey") : ""}${pill("shield", t("consent"), "teal")}</div>
      </div>${detail(d)}<button class="btn btn-ghost btn-block" data-act="revoke" data-id="${esc(p.id)}">${ic("x")}${esc(t("revoke"))}</button></div>`);
  } catch (e) {
    if (e.error === "no_consent") return setView(consentCard("family", dirPerson(S.pid)));
    setView(errView(e));
  }
};

V.clinic = async () => {
  await ensureDir().catch(() => {});
  if (!S.cpid) return setView(picker("clinic", t("tab.clinic"), t("clinic.line")));
  setView(head(t("tab.clinic"), t("clinic.line")) + loadingView());
  try {
    const d = await api("/api/clinic/" + S.cpid);
    const hef = d.coverage.HEF, [hi, ht] = ST[hef.status] || ST.UNKNOWN;
    setView(head(t("tab.clinic"), t("clinic.line")) + `<div class="stack">
      <div class="card">${personRow(d.person, `<button class="ibtn" data-act="switch" data-kind="clinic" aria-label="${esc(t("switch"))}">${ic("back")}</button>`)}</div>
      <div class="prog ${ht}" style="min-height:0;flex-direction:row;align-items:center;gap:14px;padding:16px">
        <span class="big" style="width:64px;height:64px">${ic(hi, "xl")}</span>
        <div class="grow"><div class="name">${esc(t("prog.HEF"))}</div><div class="st">${esc(t("st." + hef.status))}</div></div><span class="tag">MOH</span></div>
      <div class="row">${pill("shield", t("official"), "teal")}<span class="grow"></span>${pill("clock", t("day1"), "brand")}</div>
      ${progGrid(d.coverage)}
      ${d.hints.length ? section("bulb", t("suggestion"), "suggest.why") + d.hints.map(hintCard).join("") : ""}
      <button class="btn btn-ghost btn-block" data-act="revoke" data-id="${esc(d.person.id)}" data-kind="clinic">${ic("x")}${esc(t("revoke"))}</button></div>`);
  } catch (e) {
    if (e.error === "no_consent") return setView(consentCard("clinic", dirPerson(S.cpid)));
    setView(errView(e));
  }
};

const FILTERS = [["all", "all", null], ["high", "lv.high", "warn"], ["FLOOD", "ev.FLOOD", "flood"], ["JOB_LOSS", "ev.JOB_LOSS", "job"], ["RETURNEE", "ev.RETURNEE", "return"]];
function hscroll(inner) {
  return `<div class="hscroll"><button class="arrow" data-act="arrow" data-dir="-1" aria-label="←">${ic("left", "sm")}</button><div class="hscroll-box">${inner}</div><button class="arrow" data-act="arrow" data-dir="1" aria-label="→">${ic("right", "sm")}</button></div>`;
}
function caseRow(d, i) {
  const dots = PROGS.map(c => `<i class="${d.coverage[c].status === "ELIGIBLE" ? "teal" : d.coverage[c].status === "PENDING" ? "amber" : ""}"></i>`).join("");
  const sh = (d.shocks || [])[0];
  return `<button class="case" data-act="case" data-id="${esc(d.person.id)}">
    <span class="score ${d.level}" style="--p:${d.score}"><b>${d.score}</b></span>
    <span class="grow"><span class="ell" style="font-weight:700;display:block">${esc(pname(d.person))}</span>
      <span class="row" style="gap:6px;margin-top:2px">${sh ? pill(EV_ICON[sh.type] || "other", t("ev." + sh.type), "grey") : ""}<span class="dots">${dots}</span></span></span>
    ${pill(d.level === "high" ? "warn" : "clock", t("lv." + d.level), d.level === "high" ? "amber" : "grey")}</button>`;
}
function casesBody() {
  const all = S.cases || [];
  const keep = d => S.filter === "all" || (S.filter === "high" ? d.level === "high" : (d.shocks || []).some(s => s.type === S.filter));
  const rows = all.filter(keep);
  const chips = FILTERS.map(([k, lab, icon]) => `<button class="chip" data-act="filter" data-k="${k}" aria-pressed="${S.filter === k}">${icon ? ic(icon, "sm") : ""}${esc(t(lab))}</button>`).join("");
  const n = lv => all.filter(d => d.level === lv).length;
  return `<div class="kpis"><div class="kpi"><b>${all.length}</b><span>${esc(t("total"))}</span></div><div class="kpi amber"><b>${n("high")}</b><span>${esc(t("lv.high"))}</span></div><div class="kpi teal"><b>${n("mid")}</b><span>${esc(t("lv.mid"))}</span></div></div>
    ${hscroll(chips)}<div class="stack">${rows.map(caseRow).join("")}</div>`;
}
V.cases = async () => {
  const enrollBtn = `<button class="chip" data-act="enroll">${ic("plus", "sm")}${esc(t("enroll"))}</button>${bang("enroll.why", t("enroll"))}`;
  setView(head(t("tab.cases"), t("cases.line"), bang("scoring.why", t("priority"))) + loadingView());
  try {
    await ensureDir().catch(() => {});
    S.cases = await api("/api/cases");
    if (!S.cases.length) return setView(head(t("tab.cases"), t("cases.line")) + `<div class="empty">${ic("cases")}<p>${esc(t("cases.empty"))}</p><div class="row">${enrollBtn}</div></div>`);
    setView(head(t("tab.cases"), t("cases.line"), bang("scoring.why", t("priority"))) + `<div class="stack"><div id="casesBody" class="stack">${casesBody()}</div><div class="row" style="justify-content:center">${enrollBtn}</div></div>`);
    bindScroll();
  } catch (e) { setView(errView(e)); }
};

V.log = async () => {
  await ensureDir().catch(() => {});
  if (!S.pid) return setView(picker("log", t("tab.log"), t("log.line")));
  setView(head(t("tab.log"), t("log.line"), bang("log.why")) + loadingView());
  try {
    const d = await api("/api/audit/" + S.pid);
    const p = dirPerson(S.pid);
    const ACT = { citizen: "person", clinic: "clinic", caseworker: "cases" };
    const cons = d.consents.map(c => {
      const st = c.active ? ["check", "teal", t("active")] : c.revoked_at ? ["x", "grey", t("revoked")] : ["clock", "grey", t("expired")];
      return `<div class="card row">${ic("lock")}<div class="grow"><div class="ell" style="font-weight:700">${esc(t("mode." + c.mode))}</div><div class="row" style="gap:6px;margin:2px 0">${c.fields.map(f => `<span title="${esc(t("f." + f))}" style="color:var(--ink-2)">${ic(FIELD_ICON[f], "sm")}</span>`).join("")}</div><div class="small muted ell">${esc(fmtTime(c.created_at))}</div></div>${pill(st[0], st[2], st[1])}</div>`;
    }).join("");
    const ents = d.entries.map(e => `<div class="card row">${ic(ACT[e.actor] || "person", "lg")}
      <div class="grow"><div class="row" style="gap:6px;flex-wrap:wrap"><strong>${esc(t("actor." + e.actor))}</strong>${e.owners.map(o => `<span class="tag" style="font-size:11px;font-weight:700;padding:2px 7px;border-radius:8px;background:var(--bg);color:var(--ink-2)">${esc(o)}</span>`).join("")}</div>
      <div class="small muted ell">${esc(fmtTime(e.ts))}</div></div>
      ${e.decision === "DENIED" ? pill("x", t("denied"), "amber") : pill("log", t("times", { n: e.calls }), "grey")}</div>`).join("");
    setView(head(t("tab.log"), t("log.line"), bang("log.why")) + `<div class="stack">
      <div class="card">${personRow(p, `<button class="ibtn" data-act="switch" data-kind="log" aria-label="${esc(t("switch"))}">${ic("back")}</button>`)}</div>
      ${section("lock", t("history"))}${cons || `<p class="muted">${esc(t("none"))}</p>`}
      ${section("log", t("tab.log"))}${ents || `<div class="empty">${ic("log")}<p>${esc(t("log.empty"))}</p></div>`}</div>`);
  } catch (e) { setView(errView(e)); }
};

// ------------------------------------------------------------------ router
async function route() {
  markTabs();
  const r = curRoute();
  (V[r] || V.home)();
  view().scrollTop = 0;
}

// ------------------------------------------------------------------ events
function bindScroll() {
  $$(".hscroll").forEach(h => {
    const box = $(".hscroll-box", h), [l, r] = $$(".arrow", h);
    const up = () => { l.disabled = box.scrollLeft <= 2; r.disabled = box.scrollLeft + box.clientWidth >= box.scrollWidth - 2; };
    box.addEventListener("scroll", up, { passive: true }); requestAnimationFrame(up);
  });
}
document.addEventListener("click", async e => {
  const el = e.target.closest("[data-hint],[data-act],[data-close]");
  if (!el) return;
  if (el.dataset.close !== undefined) return closeSheet();
  if (el.dataset.hint) {
    e.preventDefault(); e.stopPropagation();
    return openSheet(`${el.dataset.title ? `<h2>${esc(el.dataset.title)}</h2>` : ""}<p>${esc(t(el.dataset.hint))}</p>`);
  }
  const a = el.dataset.act;
  try {
    if (a === "pick") {
      const id = el.dataset.id;
      if (el.dataset.kind === "clinic") S.cpid = id; else { S.pid = id; ls.set("pid", id); }
      return route();
    }
    if (a === "switch") { if (el.dataset.kind === "clinic") S.cpid = ""; else { S.pid = ""; ls.set("pid", ""); } return route(); }
    if (a === "field") { const f = el.dataset.f; S.cf[f] = !S.cf[f]; el.setAttribute("aria-pressed", S.cf[f]); return; }
    if (a === "agree") {
      const kind = el.dataset.kind, fields = kind === "clinic" ? ["coverage"] : FIELDS.filter(f => f === "coverage" || S.cf[f]);
      el.disabled = true;
      await post("/api/consent", { person_id: el.dataset.id, mode: kind === "clinic" ? "clinic" : "self", fields });
      return route();
    }
    if (a === "revoke") {
      await post("/api/consent/revoke", { person_id: el.dataset.id });
      if (el.dataset.kind === "clinic") S.cpid = "";
      return route();
    }
    if (a === "retry") return route();
    if (a === "filter") {
      S.filter = el.dataset.k; const box = $(".hscroll-box"), keep = box ? box.scrollLeft : 0;
      $("#casesBody").innerHTML = casesBody(); bindScroll(); const nb = $(".hscroll-box"); if (nb) nb.scrollLeft = keep; return;
    }
    if (a === "arrow") { const box = $(".hscroll-box", el.closest(".hscroll")); box.scrollBy({ left: 160 * Number(el.dataset.dir), behavior: "smooth" }); return; }
    if (a === "case") {
      const d = (S.cases || []).find(x => x.person.id === el.dataset.id); if (!d) return;
      return openSheet(`<div class="row">${avatar(d.person)}<div class="grow"><h2 class="ell">${esc(pname(d.person))}</h2><div class="small muted">${esc(d.person.id)}${d.area ? " · " + esc(areaName(d.area)) : ""}</div></div><span class="score ${d.level}" style="--p:${d.score}"><b>${d.score}</b></span></div><div class="stack">${detail(d)}</div>`);
    }
    if (a === "enroll") { const r = await post("/api/demo/seed", {}); toast(t("enrolled", { n: r.enrolled })); return route(); }
  } catch (err) { toast(t("error")); if (el.disabled) el.disabled = false; }
});
document.addEventListener("input", e => {
  if (!e.target.matches("[data-search]")) return;
  const q = e.target.value.trim().toLowerCase();
  $$(".pick-row", e.target.closest(".pick")).forEach(r => (r.hidden = q && !r.dataset.q.includes(q)));
});
document.addEventListener("keydown", e => { if (e.key === "Escape") closeSheet(); });

$("#btnLang").onclick = () => { S.lang = S.lang === "km" ? "en" : "km"; ls.set("lang", S.lang); applyStatic(); route(); };
$("#btnTheme").onclick = () => { S.theme = S.theme === "dark" ? "light" : "dark"; ls.set("theme", S.theme); applyStatic(); };
$("#btnPalette").onclick = () => openSheet(`<h2>${esc(t("theme"))}</h2><div class="pal">${Object.keys(PAL).map(k => `<button style="background:${PAL[k]}" data-pal="${k}" aria-label="${esc(t("pal." + k))}" aria-pressed="${S.palette === k}"></button>`).join("")}</div><div class="pal small muted">${Object.keys(PAL).map(k => `<span style="width:52px;text-align:center">${esc(t("pal." + k))}</span>`).join("")}</div>`);
document.addEventListener("click", e => { const b = e.target.closest("[data-pal]"); if (!b) return; S.palette = b.dataset.pal; ls.set("palette", S.palette); applyStatic(); $$("[data-pal]").forEach(x => x.setAttribute("aria-pressed", x === b)); });

// install
let deferred = null;
addEventListener("beforeinstallprompt", e => { e.preventDefault(); deferred = e; });
addEventListener("appinstalled", () => { $("#btnInstall").hidden = true; toast(t("install.done")); });
$("#btnInstall").onclick = async () => {
  if (deferred) { deferred.prompt(); await deferred.userChoice; deferred = null; }
  else openSheet(`<h2>${esc(t("install"))}</h2><p>${esc(t("install.manual"))}</p>`);
};
$("#btnInstall").hidden = isApp();

// ------------------------------------------------------------------ home scene (one SVG, scales to its box)
const SCENE = `<svg viewBox="0 0 360 200" preserveAspectRatio="xMidYMax meet" role="img">
  <rect class="s-sky" x="-600" y="-600" width="1560" height="1400"/>
  <circle class="s-sun" cx="44" cy="40" r="17"/>
  <g class="s-cloud"><ellipse cx="96" cy="36" rx="22" ry="9"/><ellipse cx="112" cy="31" rx="14" ry="8"/><ellipse cx="316" cy="52" rx="20" ry="8"/></g>
  <path class="s-hill2" d="M-600 142H0Q70 100 140 136T290 128T360 140H960V800H-600Z"/>
  <path class="s-hill" d="M-600 152H0Q60 118 124 146T250 142T360 150H960V800H-600Z"/>
  <g><rect class="s-wall s-ink" x="26" y="108" width="66" height="46" rx="7"/><rect class="s-cross" x="54" y="118" width="10" height="26" rx="2"/><rect class="s-cross" x="46" y="126" width="26" height="10" rx="2"/></g>
  <g><path class="s-ink" d="M200 144v30M262 144v30"/><rect class="s-wall s-ink" x="188" y="108" width="86" height="36" rx="4"/><path class="s-roof s-ink" d="M178 110L231 76l53 34z"/><rect class="s-cross" x="222" y="122" width="16" height="22" rx="3" style="fill:var(--brand)"/></g>
  <g><path class="s-can s-ink" d="M168 60A63 40 0 0 1 294 60Q278 52 262 60Q246 52 231 60Q215 52 200 60Q184 52 168 60Z"/><path class="s-ink" d="M231 60V82M231 22V16"/></g>
  <g class="s-rain"><path d="M150 26l-5 12M318 30l-5 12M186 10l-5 12M276 8l-5 12M330 76l-5 12M146 70l-5 12M110 84l-5 12"/></g>
  <path class="s-water" d="M-600 170H0Q22 160 45 170T90 170T135 170T180 170T225 170T270 170T315 170T360 170H960V800H-600Z"/>
  <path class="s-water2" d="M-600 184H0Q22 176 45 184T90 184T135 184T180 184T225 184T270 184T315 184T360 184H960V800H-600Z"/>
</svg>`;

// ------------------------------------------------------------------ boot
applyAppMode();
applyStatic();
addEventListener("hashchange", route);
matchMedia("(display-mode: standalone)").addEventListener?.("change", () => { applyAppMode(); $("#btnInstall").hidden = isApp(); });
if (!location.hash) location.hash = "#/home"; else route();
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("/sw.js").catch(() => {});
})();
