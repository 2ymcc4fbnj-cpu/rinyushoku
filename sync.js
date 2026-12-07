import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, signInAnonymously } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFirestore, doc, onSnapshot, setDoc } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

/* ▼▼ Firebaseの設定を、ここに貼り付けてください（手順は別途お伝えします） ▼▼ */
const firebaseConfig = {
  apiKey: "AIzaSyDXLggMH1e6iNecTGxB79e3camo_Ki3y10",
  authDomain: "rinyushoku-b8054.firebaseapp.com",
  projectId: "rinyushoku-b8054",
  appId: "1:759707399572:web:8e90ec98393592a272cb81"
};
/* ▲▲ ここまで ▲▲ */

const CK = "rinyushoku-family", DK = "rinyushoku-del", LK = "rinyushoku-v1";
const $ = (id) => document.getElementById(id);
const configured = !String(firebaseConfig.apiKey).startsWith("ここに");
let db = null, auth = null, unsub = null, pendingJoin = false, lastJSON = "", lastUpdated = 0;
let familyId = localStorage.getItem(CK) || "";
let del = Object.assign({ logs: [], stock: [], tried: [] }, JSON.parse(localStorage.getItem(DK) || "{}"));
let prev = { logs: new Set(), stock: new Set(), tried: new Set() };

const state = () => ({ baby: S.baby, logs: S.logs, tried: S.tried, stock: S.stock });
const sortBy = (a) => [...a].sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));
const sortObj = (o) => Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]]));
const pack = (st, dl = del) => ({
  baby: st.baby, logs: sortBy(st.logs || []), tried: sortObj(st.tried || {}), stock: sortBy(st.stock || []),
  del: { logs: [...(dl.logs || [])].sort(), stock: [...(dl.stock || [])].sort(), tried: [...(dl.tried || [])].sort() }
});
const canon = (st, dl) => JSON.stringify(pack(st, dl));
const fmtCode = (id) => id.replace(/(.{4})(?=.)/g, "$1-");

function setPrev() {
  prev.logs = new Set(S.logs.map((x) => x.id));
  prev.stock = new Set(S.stock.map((x) => x.id));
  prev.tried = new Set(Object.keys(S.tried));
}
function trackDeletes() {
  ["logs", "stock"].forEach((k) => {
    const now = new Set(S[k].map((x) => x.id));
    prev[k].forEach((i) => { if (!now.has(i) && !del[k].includes(i)) del[k].push(i); });
    prev[k] = now;
  });
  const nt = new Set(Object.keys(S.tried));
  prev.tried.forEach((k) => { if (!nt.has(k) && !del.tried.includes(k)) del.tried.push(k); });
  nt.forEach((k) => { if (!prev.tried.has(k)) del.tried = del.tried.filter((x) => x !== k); });
  prev.tried = nt;
  localStorage.setItem(DK, JSON.stringify(del));
}
function renderAll() {
  $("setName").value = S.baby.name || ""; $("setBirth").value = S.baby.birth || "";
  $("setStart").value = S.baby.start || ""; $("setStage").value = S.baby.stage || "";
  renderHead(); renderChips(); renderPlate(); renderHistory();
  renderFoods(); renderStock(); renderGuide(); renderSummary();
}
function merge(r, rNewer) {
  const dl = { logs: new Set([...del.logs, ...(r.del?.logs || [])]), stock: new Set([...del.stock, ...(r.del?.stock || [])]), tried: new Set([...del.tried, ...(r.del?.tried || [])]) };
  del = { logs: [...dl.logs], stock: [...dl.stock], tried: [...dl.tried] };
  const byId = (a, b, ds) => {
    const m = new Map(); a.forEach((x) => m.set(x.id, x));
    b.forEach((x) => { if (!m.has(x.id) || rNewer) m.set(x.id, x); });
    return [...m.values()].filter((x) => !ds.has(x.id));
  };
  const tried = { ...S.tried };
  Object.entries(r.tried || {}).forEach(([k, v]) => {
    const l = tried[k];
    if (!l) tried[k] = v;
    else tried[k] = { ...(rNewer ? v : l), first: v.first < l.first ? v.first : l.first, symp: !!(l.symp || v.symp) };
  });
  dl.tried.forEach((k) => delete tried[k]);
  const rb = r.baby && r.baby.birth ? r.baby : null;
  const baby = rNewer && rb ? rb : (S.baby.birth ? S.baby : (rb || S.baby));
  return { baby, logs: byId(S.logs, r.logs || [], dl.logs), tried, stock: byId(S.stock, r.stock || [], dl.stock) };
}

function setStatus(msg) {
  const el = $("syncStatus"); if (!el) return;
  $("syncLeave").hidden = !familyId;
  if (!configured) { el.textContent = "準備中：Firebaseの設定がまだ入力されていません"; return; }
  el.textContent = msg || (familyId ? "共有中 ／ 家族コード：" + fmtCode(familyId) : "まだ共有していません");
}
async function push() {
  try {
    lastUpdated = Date.now();
    await setDoc(doc(db, "families", familyId), { updated: lastUpdated, json: JSON.stringify(pack(state())) });
    setStatus();
  } catch (e) { setStatus("送信に失敗しました（通信を確認してください）"); }
}
function onRemote(snap) {
  if (!snap.exists()) {
    if (pendingJoin) { pendingJoin = false; leave(); setStatus("そのコードは見つかりませんでした"); return; }
    trackDeletes(); lastJSON = canon(state()); push(); return;
  }
  pendingJoin = false;
  if (snap.metadata.hasPendingWrites) return;
  const d = snap.data();
  if (d.updated === lastUpdated) { setStatus(); return; }
  const r = JSON.parse(d.json);
  const m = merge(r, d.updated > lastUpdated);
  S.baby = m.baby; S.logs = m.logs; S.tried = m.tried; S.stock = m.stock;
  setPrev(); renderAll();
  localStorage.setItem(LK, JSON.stringify(S));
  lastJSON = canon(state()); lastUpdated = d.updated; localStorage.setItem(DK, JSON.stringify(del));
  if (lastJSON !== canon(r, r.del)) push(); else setStatus();
}
async function start(id, joining) {
  if (!configured) return setStatus();
  familyId = id; localStorage.setItem(CK, id); pendingJoin = !!joining; setStatus("接続中…");
  try {
    if (!auth.currentUser) await signInAnonymously(auth);
    if (unsub) unsub();
    unsub = onSnapshot(doc(db, "families", id), onRemote, () => setStatus("接続エラー（Firebaseの設定とルールを確認してください）"));
  } catch (e) { setStatus("接続できませんでした（Firebaseの設定を確認してください）"); }
}
function leave() {
  if (unsub) unsub(); unsub = null; familyId = ""; localStorage.removeItem(CK); setStatus();
}
function newCode() {
  const ab = "abcdefghjkmnpqrstuvwxyz23456789", a = new Uint32Array(12);
  crypto.getRandomValues(a); return [...a].map((n) => ab[n % ab.length]).join("");
}
function tick() {
  if (!familyId || !db) return;
  const cur = canon(state());
  if (cur === lastJSON) return;
  trackDeletes(); lastJSON = canon(state()); push();
}

/* 設定タブに「家族で共有」カードを追加 */
const card = document.createElement("div");
card.className = "card";
card.innerHTML = '<h2><span class="dot"></span>家族で共有</h2>' +
  '<p class="hint">同じ家族コードを入れた端末どうしで、記録・食材チェック・ストックが自動で同期されます。コードは家族だけに伝えてください。</p>' +
  '<div id="syncStatus" style="font-weight:700;margin:8px 0;"></div>' +
  '<button class="btn btn-ghost" id="syncNew" style="width:100%;">新しい家族コードを作る</button>' +
  '<div class="row" style="margin-top:12px;"><div class="field" style="flex:2 1 160px;"><label for="syncCode">家族コードで参加</label><input id="syncCode" placeholder="xxxx-xxxx-xxxx" autocapitalize="none" /></div>' +
  '<button class="btn btn-ghost" id="syncJoin" style="flex:1;align-self:flex-end;">参加する</button></div>' +
  '<button class="btn btn-danger-ghost btn-small" id="syncLeave" style="margin-top:12px;" hidden>共有をやめる（この端末のデータは残ります）</button>';
$("tab-settings").appendChild(card);
$("syncNew").addEventListener("click", () => {
  if (!configured) return setStatus();
  if (familyId && !confirm("今の共有をやめて、新しいコードを作りますか？")) return;
  start(newCode(), false);
});
$("syncJoin").addEventListener("click", () => {
  if (!configured) return setStatus();
  const id = $("syncCode").value.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (id.length < 12) return setStatus("コードは12文字です。もう一度確認してください");
  start(id, true);
});
$("syncLeave").addEventListener("click", () => { if (confirm("共有をやめますか？")) leave(); });

if (configured) {
  const app = initializeApp(firebaseConfig);
  auth = getAuth(app); db = getFirestore(app);
  setPrev(); lastJSON = canon(state());
  setInterval(tick, 1500);
  if (familyId) start(familyId, false); else setStatus();
} else setStatus();
