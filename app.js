"use strict";
/* ژورنال کیا — نسخه‌ی سبک. همه‌چیز روی همین دستگاه (IndexedDB) می‌ماند. آموزشی؛ نه سیگنال و نه توصیه‌ی مالی. */
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const fa = n => String(n).replace(/\d/g, d => "۰۱۲۳۴۵۶۷۸۹"[d]);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ERR = { early: "ورود زود", stop: "حد ضرر جابه‌جا شد", bias: "خلاف بایاس", fomo: "ترس از دست دادن (FOMO)", revenge: "ورود انتقامی", size: "حجم بیشتر از قانون", news: "ورود نزدیک خبر", other: "دیگر" };
const RES = { win: "برد", loss: "باخت", be: "سربه‌سر", open: "باز", skip: "اسکیپ" };
const TPL = ["Turtle Soup", "Sweep + FVG", "Order Block", "FVG", "Breaker", "Silver Bullet"];
const MIN_N = 5, OFF = 12600000;                         // تهران ثابت UTC+3:30 (ایران ساعت تابستانی ندارد)
const rfmt = v => v == null ? "—" : "\u200e" + (v > 0 ? "+" : "") + (Math.round(v * 100) / 100) + "\u200e";
const now = () => Math.floor(Date.now() / 1000);

/* ---------------------------------------------------------------- ذخیره‌سازی */
let db = null, MEM = [], E = [];
function openDB() {
  return new Promise(res => {
    try {
      const r = indexedDB.open("kia_journal_lite", 1);
      r.onupgradeneeded = () => { r.result.createObjectStore("entries", { keyPath: "id" }); r.result.createObjectStore("meta"); };
      r.onsuccess = () => { db = r.result; res(true); };
      r.onerror = () => res(false); r.onblocked = () => res(false);
    } catch (e) { res(false); }
  });
}
const st = (n, m) => db.transaction(n, m).objectStore(n);
const rq = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const dbAll = async () => db ? await rq(st("entries", "readonly").getAll()) : MEM.slice();
async function dbPut(e) { if (db) await rq(st("entries", "readwrite").put(e)); else { const i = MEM.findIndex(x => x.id === e.id); i < 0 ? MEM.push(e) : MEM[i] = e; } }
async function dbDel(id) { if (db) await rq(st("entries", "readwrite").delete(id)); else MEM = MEM.filter(x => x.id !== id); }
const metaGet = async k => db ? await rq(st("meta", "readonly").get(k)) : (MEM._m || {})[k];
async function metaSet(k, v) { if (db) await rq(st("meta", "readwrite").put(v, k)); else { MEM._m = MEM._m || {}; MEM._m[k] = v; } }
const uid = () => { const a = new Uint8Array(6); (crypto || msCrypto).getRandomValues(a); return [...a].map(b => b.toString(16).padStart(2, "0")).join(""); };

/* ---------------------------------------------------------------- زمان */
const tday = ts => new Date(ts * 1000 + OFF).toISOString().slice(0, 10);
const thm = ts => new Date(ts * 1000 + OFF).toISOString().slice(11, 16);
const dayStart = d => { const [y, m, dd] = d.split("-").map(Number); return Date.UTC(y, m - 1, dd) / 1000 - OFF / 1000; };
function weekBounds(offset, t) {
  const wd = (new Date(t * 1000 + OFF).getUTCDay() + 6) % 7;
  const d0 = dayStart(tday(t)) - wd * 86400 - 7 * 86400 * Math.max(0, offset | 0);
  return [d0, d0 + 7 * 86400];
}
function loc(tz, ts) {
  const p = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour12: false, weekday: "short", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(ts * 1000));
  const g = t => p.find(x => x.type === t).value; let h = +g("hour"); if (h === 24) h = 0;
  return { wd: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(g("weekday")), h: h + (+g("minute")) / 60 };
}
const SESS = [["سیدنی", "Australia/Sydney", 8, 17], ["توکیو", "Asia/Tokyo", 9, 18], ["لندن", "Europe/London", 8, 17], ["نیویورک", "America/New_York", 8, 17]];
const KZ = [["لندن", "Europe/London", 7], ["نیویورک", "America/New_York", 7]];
const SB = [["لندن (۰۳–۰۴ نیویورک)", 3], ["صبح نیویورک (۱۰–۱۱)", 10], ["بعدازظهر نیویورک (۱۴–۱۵)", 14]];
function ctxNow(t) {          // زمینه‌ی خودکار؛ برداشت رایج، فقط برچسب
  t = t || now();
  const c = { teh: tday(t) + " " + thm(t), sess: "", kz: "", sb: "" };
  try {
    c.sess = SESS.filter(([, z, o, e]) => { const l = loc(z, t); return l.wd < 5 && l.h >= o && l.h < e; }).map(x => x[0]).join("، ");
    c.kz = KZ.filter(([, z, o]) => { const l = loc(z, t); return l.wd < 5 && l.h >= o && l.h < o + 3; }).map(x => x[0]).join("، ");
    const ny = loc("America/New_York", t);
    c.sb = ny.wd < 5 ? SB.filter(([, h]) => ny.h >= h && ny.h < h + 1).map(x => x[0]).join("، ") : "";
  } catch (e) { }
  return c;
}

/* ---------------------------------------------------------------- آمار (ساده و با حداقل نمونه) */
const num = v => { const s = String(v ?? "").trim().replace("٫", ".").replace(/[,٬]/g, "."); if (!s) return null; const x = Number(s); return isFinite(x) && Math.abs(x) < 1000 ? Math.round(x * 100) / 100 : null; };
const pct = rows => rows.length ? Math.round(100 * rows.filter(e => e.rules).length / rows.length) : null;
function core(rows) {
  const tr = rows.filter(e => e.result !== "skip"), rs = tr.filter(e => typeof e.r === "number").map(e => e.r);
  return { n: tr.length, win: tr.filter(e => e.result === "win").length, loss: tr.filter(e => e.result === "loss").length, be: tr.filter(e => e.result === "be").length,
    open: tr.filter(e => e.result === "open").length, skip: rows.filter(e => e.result === "skip").length, rules: tr.length ? pct(tr) : null,
    r_sum: rs.length ? Math.round(rs.reduce((a, b) => a + b, 0) * 100) / 100 : null, r_n: rs.length };
}
function groupBy(rows, kf) { const m = {}; rows.forEach(e => { const k = kf(e); if (k) (m[k] = m[k] || []).push(e); }); return m; }
function calendar(y, mo) {
  const days = {};
  E.forEach(e => {
    const d = tday(e.ts); if (+d.slice(0, 4) !== y || +d.slice(5, 7) !== mo) return;
    const x = days[d] = days[d] || { n: 0, win: 0, loss: 0, be: 0, open: 0, skip: 0, rules: 0, r: [] };
    if (e.result === "skip") { x.skip++; return; }
    x.n++; x[["win", "loss", "be", "open"].includes(e.result) ? e.result : "open"]++; if (e.rules) x.rules++; if (typeof e.r === "number") x.r.push(e.r);
  });
  const out = {};
  for (const k in days) {
    const x = days[k], rs = x.r; delete x.r;
    x.r_sum = rs.length ? Math.round(rs.reduce((a, b) => a + b, 0) * 100) / 100 : null; x.r_n = rs.length;
    x.from = dayStart(k); x.to = x.from + 86400;
    x.tone = x.n === 0 ? "skip" : x.r_sum != null ? (x.r_sum > 0 ? "win" : x.r_sum < 0 ? "loss" : "be") : (x.win > x.loss ? "win" : x.loss > x.win ? "loss" : "be");
    x.all_rules = x.n > 0 && x.rules === x.n; out[k] = x;
  }
  const act = Object.values(out).filter(x => x.n), rsm = act.filter(x => x.r_sum != null).map(x => x.r_sum);
  const S = { days: act.length, n: act.reduce((a, x) => a + x.n, 0), win: act.reduce((a, x) => a + x.win, 0), loss: act.reduce((a, x) => a + x.loss, 0), be: act.reduce((a, x) => a + x.be, 0),
    skip: Object.values(out).reduce((a, x) => a + x.skip, 0), r_sum: rsm.length ? Math.round(rsm.reduce((a, b) => a + b, 0) * 100) / 100 : null, r_n: act.reduce((a, x) => a + x.r_n, 0),
    green: act.filter(x => x.tone === "win").length, red: act.filter(x => x.tone === "loss").length };
  const a = act.filter(x => x.all_rules && x.r_sum != null).map(x => x.r_sum), b = act.filter(x => !x.all_rules && x.r_sum != null).map(x => x.r_sum), av = l => Math.round(100 * l.reduce((p, q) => p + q, 0) / l.length) / 100;
  S.cmp = a.length >= 3 && b.length >= 3 ? { ra: av(a), na: a.length, ro: av(b), no: b.length } : null;
  const ks = Object.keys(out).filter(k => out[k].r_sum != null);
  if (ks.length) { const best = ks.reduce((p, q) => out[q].r_sum > out[p].r_sum ? q : p), worst = ks.reduce((p, q) => out[q].r_sum < out[p].r_sum ? q : p); S.best = [best, out[best].r_sum]; S.worst = [worst, out[worst].r_sum]; }
  return { days: out, sum: S };
}
function weekly(offset) {
  const [t0, t1] = weekBounds(offset, now()), rows = E.filter(e => e.ts >= t0 && e.ts < t1), c = core(rows), tr = rows.filter(e => e.result !== "skip");
  const pc = core(E.filter(e => e.ts >= t0 - 604800 && e.ts < t0)), prev = pc.n >= MIN_N ? pc.rules : null;
  const o = { from: tday(t0), to: tday(t1 - 1), core: c, lines: [], setups: [], errs: [], focus: "", days: [] };
  const byd = groupBy(tr, e => tday(e.ts)); Object.keys(byd).sort().forEach(k => { const q = core(byd[k]); o.days.push({ day: k, n: q.n, r_sum: q.r_sum, rules: q.rules }); });
  const sb = groupBy(tr, e => (e.setup || "").trim().toLowerCase());
  o.setups = Object.entries(sb).sort((a, b) => b[1].length - a[1].length).slice(0, 6).map(([k, v]) => { const q = core(v); return { setup: k, n: q.n, r_sum: q.r_sum }; });
  const ec = {}; tr.forEach(e => (e.err || []).forEach(k => ec[k] = (ec[k] || 0) + 1));
  o.errs = Object.entries(ec).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => [ERR[k] || k, v]);
  const L = o.lines;
  if (!c.n) { L.push("در این هفته معامله‌ای ثبت نشده" + (c.skip ? `؛ ${fa(c.skip)} بار آگاهانه وارد نشدی.` : ".")); return o; }
  L.push(`${fa(c.n)} معامله: ${fa(c.win)} برد، ${fa(c.loss)} باخت، ${fa(c.be)} سربه‌سر` + (c.open ? `، ${fa(c.open)} هنوز باز` : "") + (c.skip ? `؛ ${fa(c.skip)} اسکیپ آگاهانه.` : "."));
  if (c.r_sum != null) L.push(`جمع R ${rfmt(c.r_sum)} (از ${fa(c.r_n)} معامله‌ی دارای R).`);
  if (c.rules != null) { let s = `طبق قوانین: ${fa(c.rules)}٪ از معامله‌ها.`; if (prev != null && c.n >= MIN_N) { const d = c.rules - prev; s += ` هفته‌ی قبل ${fa(prev)}٪ بود (${d > 0 ? "+" : ""}${fa(d)} واحد).`; } L.push(s); }
  const gd = o.days.filter(d => d.r_sum != null);
  if (gd.length >= 2) { const bd = gd.reduce((p, q) => q.r_sum > p.r_sum ? q : p), wd = gd.reduce((p, q) => q.r_sum < p.r_sum ? q : p); L.push(`بهترین روز ${fa(bd.day.slice(5))} (${rfmt(bd.r_sum)}R) و سخت‌ترین روز ${fa(wd.day.slice(5))} (${rfmt(wd.r_sum)}R).`); }
  if (c.n < MIN_N) { L.push(`با ${fa(c.n)} معامله الگو نمی‌گویم؛ دست‌کم ${fa(MIN_N)} معامله لازم است.`); return o; }
  if (o.errs.length && o.errs[0][1] >= 3) o.focus = `تمرکز پیشنهادی هفته‌ی بعد: «${o.errs[0][0]}» — ${fa(o.errs[0][1])} بار در این هفته برچسب خورد.`;
  else { const low = o.days.filter(d => d.rules != null && d.n >= 2); if (low.length) { const w = low.reduce((p, q) => q.rules < p.rules ? q : p); if (w.rules < 100) o.focus = `تمرکز پیشنهادی هفته‌ی بعد: روز ${fa(w.day.slice(5))} فقط ${fa(w.rules)}٪ طبق قوانین بود؛ ببین آن روز چه چیزی فرق داشت.`; } }
  return o;
}

/* ---------------------------------------------------------------- عکس */
function toDataURL(file) {
  return new Promise((ok, no) => {
    if (!file || !/^image\//.test(file.type)) return no(new Error("فقط تصویر"));
    const r = new FileReader();
    r.onerror = () => no(new Error("خواندن فایل ممکن نشد"));
    r.onload = () => {
      const im = new Image();
      im.onerror = () => no(new Error("این تصویر باز نشد"));
      im.onload = () => {
        let w = im.width, h = im.height; const m = 1100; if (Math.max(w, h) > m) { const k = m / Math.max(w, h); w = Math.round(w * k); h = Math.round(h * k); }
        const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, w, h); x.drawImage(im, 0, 0, w, h);
        ok(c.toDataURL("image/jpeg", 0.72));
      };
      im.src = r.result;
    };
    r.readAsDataURL(file);
  });
}

/* ---------------------------------------------------------------- نمایش */
let toastT; function toast(t) { const b = $("#toast"); b.textContent = t; b.style.display = "block"; clearTimeout(toastT); toastT = setTimeout(() => b.style.display = "none", 2600); }
function entryHtml(e) {
  const meta = [e.ctx && e.ctx.teh, e.ctx && e.ctx.sess, e.ctx && e.ctx.kz ? "کیل‌زون " + e.ctx.kz : "", e.ctx && e.ctx.sb ? "SB: " + e.ctx.sb : ""].filter(Boolean).map(esc).join(" · ");
  const ph = (w, im) => im ? `<figure><img src="${im}" data-big="1" alt=""><figcaption>${w === "b" ? "قبل" : "بعد"}</figcaption></figure>` : `<figure><div class="ph" data-img="${e.id}|${w}">＋ عکس ${w === "b" ? "قبل" : "بعد"}</div></figure>`;
  return `<div class="je" data-id="${e.id}"><div><b>${esc(e.sym)}</b> ${e.dir ? `<span class="chip">${e.dir === "Long" ? "▲ Long" : "▼ Short"}</span>` : ""}<span class="chip ${e.result}">${RES[e.result] || e.result}</span>${e.rules ? '<span class="chip rule">طبق قوانین</span>' : ""}${typeof e.r === "number" ? `<span class="chip ${e.r > 0 ? "win" : e.r < 0 ? "loss" : ""}" dir="ltr">${rfmt(e.r)}R</span>` : ""}</div>
  <div class="meta">${meta}</div>${e.setup ? `<div>${esc(e.setup)}</div>` : ""}${e.note ? `<div style="white-space:pre-wrap;color:var(--mut)">${esc(e.note)}</div>` : ""}
  ${(e.err || []).map(k => `<span class="chip loss">${esc(ERR[k] || k)}</span>`).join("")}
  ${e.lesson ? `<div style="margin-top:4px"><b style="color:var(--gold2)">نتیجه و درس:</b> <span style="white-space:pre-wrap">${esc(e.lesson)}</span></div>` : ""}
  <div class="pair">${ph("b", e.img)}${ph("a", e.img2)}</div>
  <details><summary>ویرایش</summary>
   <div class="row"><select data-act="res">${Object.keys(RES).map(k => `<option value="${k}" ${e.result === k ? "selected" : ""}>${RES[k]}</option>`).join("")}</select><input data-f="r" placeholder="R" value="${typeof e.r === "number" ? e.r : ""}" inputmode="decimal" dir="ltr" style="max-width:90px"><button data-act="rsave">ثبت R</button></div>
   <label class="ck"><input type="checkbox" data-act="rules" ${e.rules ? "checked" : ""}> طبق قوانین بود</label>
   <div>${Object.keys(ERR).map(k => `<button class="chip ${(e.err || []).includes(k) ? "on" : ""}" data-act="err" data-k="${k}">${ERR[k]}</button>`).join("")}</div>
   <textarea data-f="lesson" maxlength="1500" placeholder="نتیجه و درس">${esc(e.lesson || "")}</textarea>
   <div class="row"><button data-act="lsave">ذخیره‌ی درس</button><button class="dang" data-act="del">حذف</button></div></details></div>`;
}
const listHtml = rows => rows.length ? rows.map(entryHtml).join("") : "";

function renderToday() {
  const t0 = dayStart(tday(now())), rows = E.filter(e => e.ts >= t0 && e.ts < t0 + 86400), c = core(rows);
  $("#today").innerHTML = rows.length ? `<div class="stat"><div><b>${fa(c.n)}</b><small>معامله</small></div><div><b class="up">${fa(c.win)}</b><small>برد</small></div><div><b class="dn">${fa(c.loss)}</b><small>باخت</small></div><div><b>${c.r_sum == null ? "—" : rfmt(c.r_sum)}</b><small>جمع R</small></div><div><b>${c.rules == null ? "—" : fa(c.rules) + "٪"}</b><small>طبق قوانین</small></div></div>` : '<div class="empty">امروز هنوز چیزی ثبت نشده.</div>';
}
function renderJ() {
  const rows = E.slice().sort((a, b) => b.ts - a.ts);
  $("#jl").innerHTML = rows.length ? listHtml(rows.slice(0, 8)) : '<div class="empty">اسکرین‌شات یا چند خط توضیح بنویس و ذخیره کن؛ همین‌جا روی همین دستگاه می‌ماند.</div>';
  renderToday(); jchips();
  const c = ctxNow(); $("#jctx").textContent = c.kz ? "🔥 کیل‌زون " + c.kz : c.sess || "خارج از سشن";
}
let jdir = "", jimg = "", jimg2 = "", jerr = [];
function errChips(box, sel) { box.innerHTML = Object.keys(ERR).map(k => `<button class="chip ${sel.includes(k) ? "on" : ""}" data-k="${k}">${ERR[k]}</button>`).join(""); }
function jchips() {
  const cnt = {}; E.forEach(x => { if (x.setup) cnt[x.setup] = (cnt[x.setup] || 0) + 1; });
  const names = [...new Set([...Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a]).slice(0, 6), ...TPL])].slice(0, 10), last = E.slice().sort((a, b) => b.ts - a.ts)[0];
  $("#j_chips").innerHTML = (last ? '<button class="chip" data-last="1">↻ مثل قبلی</button>' : "") + names.map(n => `<button class="chip" data-n="${esc(n)}">${esc(n)}</button>`).join("");
}
function applyFilter() {
  const g = id => $(id).value, q = g("#f_q").trim().toLowerCase(), t = (id, end) => g(id) ? dayStart(g(id)) + (end ? 86399 : 0) : 0;
  const fr = t("#f_from"), to = t("#f_to", 1);
  let r = E.filter(e => (!q || ((e.note || "") + " " + (e.setup || "") + " " + (e.lesson || "")).toLowerCase().includes(q)) && (!g("#f_res") || e.result === g("#f_res")) &&
    (!g("#f_rules") || (g("#f_rules") === "1") === !!e.rules) && (!g("#f_set") || (e.setup || "").trim().toLowerCase() === g("#f_set")) && (!g("#f_err") || (e.err || []).includes(g("#f_err"))) && (!fr || e.ts >= fr) && (!to || e.ts <= to));
  return r.sort((a, b) => g("#f_sort") === "old" ? a.ts - b.ts : b.ts - a.ts);
}
let aShown = 20;
function renderA(reset) {
  if (reset) aShown = 20;
  { const sv = $("#f_set").value, ev = $("#f_err").value, ss = [...new Set(E.map(e => (e.setup || "").trim().toLowerCase()).filter(Boolean))].sort();
    $("#f_set").innerHTML = '<option value="">همه‌ی ستاپ‌ها</option>' + ss.map(s => `<option ${s === sv ? "selected" : ""}>${esc(s)}</option>`).join("");
    $("#f_err").innerHTML = '<option value="">همه‌ی خطاها</option>' + Object.keys(ERR).map(k => `<option value="${k}" ${k === ev ? "selected" : ""}>${ERR[k]}</option>`).join(""); }
  const r = applyFilter(); $("#al_n").textContent = fa(r.length) + " از " + fa(E.length) + " مورد";
  $("#al").innerHTML = r.length ? listHtml(r.slice(0, aShown)) : `<div class="empty">${E.length ? "موردی با این فیلتر نیست." : "هنوز چیزی ثبت نشده."}</div>`;
  $("#al_more").style.display = r.length > aShown ? "inline-block" : "none"; renderProfile();
}
function renderProfile() {
  if (!E.length) { $("#pf").innerHTML = '<div class="empty">هنوز داده‌ای نیست.</div>'; $("#pf_sub").textContent = ""; return; }
  const c = core(E), days = new Set(E.filter(e => e.result !== "skip").map(e => tday(e.ts))).size, cl = c.win + c.loss;
  const ts = E.map(e => e.ts); $("#pf_sub").textContent = fa(tday(Math.min(...ts))) + " تا " + fa(tday(Math.max(...ts)));
  const cell = (b, s) => `<div><b>${b}</b><small>${s}</small></div>`, ec = {}; E.forEach(e => (e.err || []).forEach(k => ec[k] = (ec[k] || 0) + 1));
  const topE = Object.entries(ec).sort((a, b) => b[1] - a[1])[0], sg = Object.entries(groupBy(E.filter(e => e.result !== "skip"), e => (e.setup || "").trim().toLowerCase())).sort((a, b) => b[1].length - a[1].length).slice(0, 5);
  $("#pf").innerHTML = `<div class="stat">${cell(fa(c.n), "معامله (" + fa(days) + " روز فعال)")}${cell(c.rules == null ? "—" : fa(c.rules) + "٪", "طبق قوانین")}${cell(fa(c.win) + "/" + fa(c.loss) + "/" + fa(c.be), "برد/باخت/سربه‌سر")}${cell(fa(c.skip), "اسکیپ آگاهانه")}${cell(c.r_sum == null ? "—" : rfmt(c.r_sum), "جمع R (" + fa(c.r_n) + " معامله)")}${cell(c.r_n >= MIN_N ? rfmt(Math.round(100 * c.r_sum / c.r_n) / 100) : "—", "میانگین R")}${cell(cl >= 20 ? fa(Math.round(100 * c.win / cl)) + "٪" : "—", "درصد برد")}</div>
  <div class="note">درصد برد زیر ۲۰ معامله‌ی بسته و میانگین R زیر ۵ معامله‌ی دارای R گفته نمی‌شود؛ نمونه‌ی کم گمراه می‌کند. معیار اصلی کیفیت تصمیم است، نه سود.${topE ? ` خطای شماره‌ی یک: «${esc(ERR[topE[0]] || topE[0])}» (${fa(topE[1])} بار).` : ""}</div>
  ${sg.length ? `<div class="note">ستاپ‌ها: ${sg.map(([k, v]) => { const q = core(v); return esc(k) + " (" + fa(q.n) + (q.n >= MIN_N && q.r_sum != null ? "، " + rfmt(q.r_sum) + "R" : "") + ")"; }).join(" · ")}</div>` : ""}`;
}
/* ---------- تقویم و مرور هفتگی */
let CAL_Y = 0, CAL_M = 0, CAL_SEL = "", CAL_D = null, WK_O = 0;
function renderW() {
  const d = weekly(WK_O); $("#wk_m").textContent = fa(d.from.slice(5)) + " تا " + fa(d.to.slice(5)); $("#wk_next").disabled = WK_O <= 0;
  let h = d.lines.map(x => `<div class="note" style="color:var(--txt);font-size:14px">${esc(x)}</div>`).join("");
  if (d.setups.length) h += `<div class="note">ستاپ: ${d.setups.map(s => esc(s.setup) + " (" + fa(s.n) + (s.r_sum != null ? "، " + rfmt(s.r_sum) : "") + ")").join(" · ")}</div>`;
  if (d.errs.length) h += `<div class="note">خطا: ${d.errs.map(e => esc(e[0]) + " ×" + fa(e[1])).join(" · ")}</div>`;
  if (d.focus) h += `<div class="good">${esc(d.focus)}</div>`;
  $("#wk_b").innerHTML = h;
}
function renderC() {
  if (!CAL_Y) { const t = tday(now()); CAL_Y = +t.slice(0, 4); CAL_M = +t.slice(5, 7); }
  const d = calendar(CAL_Y, CAL_M); CAL_D = d; const S = d.sum, first = new Date(Date.UTC(CAL_Y, CAL_M - 1, 1)), dim = new Date(Date.UTC(CAL_Y, CAL_M, 0)).getUTCDate();
  let mt = CAL_Y + "/" + CAL_M; try { mt = first.toLocaleDateString("fa-IR", { timeZone: "UTC", month: "long", year: "numeric", calendar: "gregory" }); } catch (e) { }
  $("#cal_m").textContent = mt; const c = (b, s) => `<div><b>${b}</b><small>${s}</small></div>`;
  $("#cal_stat").innerHTML = S.n ? `<div class="stat">${c(rfmt(S.r_sum), "جمع R ماه (" + fa(S.r_n) + " معامله)")}${c(fa(S.n), "معامله در " + fa(S.days) + " روز")}${c(fa(S.win) + "/" + fa(S.loss) + "/" + fa(S.be), "برد/باخت/سربه‌سر")}${c(fa(S.green) + " / " + fa(S.red), "روز سبز / قرمز")}</div>` : '<div class="empty">در این ماه چیزی ثبت نشده.</div>';
  const wd = (first.getUTCDay() + 6) % 7; let h = ""; ["دو", "سه", "چهار", "پنج", "جمعه", "شنبه", "یک"].forEach(x => h += `<div class="h">${x}</div>`); h += '<div class="h">هفته</div>';
  let wr = 0, wn = 0, wrn = 0, cells = 0;
  const flush = () => { h += `<div class="w">${wn ? `<b>${wrn ? rfmt(wr) : "—"}</b>${fa(wn)} معامله` : ""}</div>`; wr = 0; wn = 0; wrn = 0; cells = 0; };
  for (let i = 0; i < wd; i++) { h += '<div class="d empty"></div>'; cells++; }
  for (let day = 1; day <= dim; day++) {
    const k = CAL_Y + "-" + String(CAL_M).padStart(2, "0") + "-" + String(day).padStart(2, "0"), x = d.days[k];
    if (x && x.n) { wn += x.n; if (x.r_sum != null) { wr += x.r_sum; wrn++; } }
    h += `<div class="d ${x ? x.tone : ""} ${CAL_SEL === k ? "sel" : ""}" data-k="${k}"><span class="n">${fa(day)}${x && x.all_rules ? " ✓" : ""}</span>${x ? `<b>${x.n ? (x.r_sum != null ? rfmt(x.r_sum) : fa(x.n) + "×") : "اسکیپ"}</b>` : ""}</div>`;
    cells++; if (cells === 7) flush();
  }
  if (cells > 0) { while (cells < 7) { h += '<div class="d empty"></div>'; cells++; } flush(); }
  $("#cal_g").innerHTML = h;
  const cm = S.cmp; $("#cal_note").innerHTML = (cm ? `روزهای کاملاً طبق قوانین: میانگین ${rfmt(cm.ra)}R (${fa(cm.na)} روز) · بقیه: ${rfmt(cm.ro)}R (${fa(cm.no)} روز). نمونه‌ی کوچک است و فقط آگاهی می‌دهد.<br>` : "") + (S.best ? `بهترین روز: ${fa(S.best[0].slice(5))} (${rfmt(S.best[1])}R)، سخت‌ترین: ${fa(S.worst[0].slice(5))} (${rfmt(S.worst[1])}R).<br>` : "") + "رنگ از جمع R همان روز می‌آید؛ اگر R ننوشته باشی از برد و باخت. ✓ یعنی همه‌ی معامله‌های آن روز طبق قوانین بودند.";
  if (CAL_SEL) showDay();
}
function showDay() {
  const x = CAL_D && CAL_D.days[CAL_SEL]; $("#cal_dayc").style.display = "block"; $("#cal_dh").textContent = CAL_SEL;
  if (!x) { $("#cal_day").innerHTML = '<div class="empty">در این روز چیزی ثبت نشده.</div>'; return; }
  const r = E.filter(e => e.ts >= x.from && e.ts < x.to).sort((a, b) => a.ts - b.ts); $("#cal_day").innerHTML = listHtml(r) || '<div class="empty">موردی نیست.</div>';
}
function renderAll() { const p = (document.querySelector("nav .on") || {}).dataset; renderBn(); ({ j: renderJ, r: () => renderA(true), c: () => { renderW(); renderC(); }, b: renderB }[p ? p.p : "j"])(); schedBackup(); }

/* ---------------------------------------------------------------- پشتیبان */
let SERVER = false;
function bundle(withImg) { const es = E.slice().sort((a, b) => a.ts - b.ts).map(e => withImg ? e : Object.assign({}, e, { img: "", img2: "" })); return { app: "kia-journal-lite", v: 1, exported: now(), entries: es }; }
async function bkFull() {
  const name = "kia_journal_" + tday(now()).replace(/-/g, "") + ".json", blob = new Blob([JSON.stringify(bundle(true))], { type: "application/json" });
  let done = false;
  try { const f = new File([blob], name, { type: "application/json" }); if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: "پشتیبان ژورنال کیا" }); done = true; } } catch (e) { if (e && e.name === "AbortError") return; }
  if (!done) { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); }
  await metaSet("lastBackup", now()); renderBn(); renderB(); $("#bk_msg").textContent = "پشتیبان ساخته شد. فایل را جایی امن نگه دار (iCloud Drive، ایمیل به خودت و…).";
}
async function bkTxt() {
  const s = JSON.stringify(bundle(false));
  try { await navigator.clipboard.writeText(s); $("#bk_msg").textContent = "متن پشتیبان (بدون عکس) کپی شد؛ در یادداشت‌ها یا پیام به خودت بچسبان."; await metaSet("lastBackup", now()); renderBn(); renderB(); }
  catch (e) { const t = document.createElement("textarea"); t.value = s; t.style.cssText = "width:100%;height:120px"; $("#bk_msg").textContent = "کپی خودکار ممکن نشد؛ متن را دستی کپی کن:"; $("#bk_msg").appendChild(t); t.select(); }
}
function bkCsv() {
  const q = v => '"' + String(v ?? "").replace(/"/g, '""') + '"', rows = [["زمان (تهران)", "نماد", "جهت", "ستاپ", "نتیجه", "R", "طبق قوانین", "خطاها", "یادداشت", "درس", "سشن", "کیل‌زون"]];
  E.slice().sort((a, b) => a.ts - b.ts).forEach(e => rows.push([tday(e.ts) + " " + thm(e.ts), e.sym, e.dir, e.setup, RES[e.result] || e.result, e.r ?? "", e.rules ? "بله" : "خیر", (e.err || []).map(k => ERR[k] || k).join("؛"), e.note, e.lesson, e.ctx && e.ctx.sess, e.ctx && e.ctx.kz]));
  const blob = new Blob(["\ufeff" + rows.map(r => r.map(q).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" }), a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = "kia_journal_" + tday(now()).replace(/-/g, "") + ".csv"; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}
function clean(x) {         // ورودی نامطمئن (فایل پشتیبان) → رکورد تمیز یا null
  if (!x || typeof x !== "object" || typeof x.id !== "string" || !/^[0-9a-zA-Z_-]{4,40}$/.test(x.id) || !Number.isFinite(x.ts) || x.ts < 1e9 || x.ts > 4e9) return null;
  const s = (v, n) => String(v ?? "").slice(0, n), im = v => typeof v === "string" && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v) && v.length < 2.5e6 ? v : "";
  const c = x.ctx && typeof x.ctx === "object" ? { teh: s(x.ctx.teh, 20), sess: s(x.ctx.sess, 80), kz: s(x.ctx.kz, 80), sb: s(x.ctx.sb, 80) } : {};
  return { id: x.id, ts: Math.floor(x.ts), sym: s(x.sym || "XAUUSD", 12).toUpperCase().replace(/[^A-Z0-9/._ -]/g, "") || "XAUUSD", dir: x.dir === "Long" || x.dir === "Short" ? x.dir : "",
    result: RES[x.result] ? x.result : "open", rules: !!x.rules, setup: s(x.setup, 80), note: s(x.note, 1500), lesson: s(x.lesson, 1500), r: typeof x.r === "number" && Math.abs(x.r) < 1000 ? x.r : null,
    err: Array.isArray(x.err) ? x.err.filter(k => ERR[k]).slice(0, 4) : [], img: im(x.img), img2: im(x.img2), ctx: c };
}
async function importText(txt) {
  let d; try { d = JSON.parse(txt); } catch (e) { return "فایل JSON معتبر نیست."; }
  const arr = Array.isArray(d) ? d : d && Array.isArray(d.entries) ? d.entries : null; if (!arr) return "ساختار فایل شناخته نشد.";
  const have = new Set(E.map(e => e.id)); let add = 0, bad = 0, dup = 0;
  for (const x of arr) { const c = clean(x); if (!c) { bad++; continue; } if (have.has(c.id)) { dup++; continue; } await dbPut(c); E.push(c); have.add(c.id); add++; }
  return `${fa(add)} مورد اضافه شد` + (dup ? `، ${fa(dup)} تکراری رد شد` : "") + (bad ? `، ${fa(bad)} نامعتبر نادیده گرفته شد` : "") + ".";
}
function renderBn() {
  getLast().then(lb => {
    const el = $("#bn"), d = lb ? Math.floor((now() - lb) / 86400) : null; let h = "";
    if (!ST.ok) h += '<div class="warn">ذخیره‌سازی پایدار مرورگر در دسترس نیست (حالت خصوصی؟). داده‌ها فقط تا بستن صفحه می‌مانند؛ پشتیبان بگیر.</div>';
    if (E.length && (d == null || d >= 7)) h += `<div class="warn">${d == null ? "هنوز پشتیبان نگرفته‌ای." : "آخرین پشتیبان " + fa(d) + " روز پیش بود."} تب «پشتیبان» ▸ پشتیبان کامل.</div>`;
    if (ST.restore) h += `<div class="good">پشتیبان خودکار روی لپ‌تاپ پیدا شد (${fa(ST.restore.n)} مورد، ${esc(ST.restore.when)}). <button class="pri" id="rst">بازیابی</button> <button id="rst_no">فعلاً نه</button></div>`;
    el.innerHTML = h; const nb = $("#rst_no"); if (nb) nb.onclick = () => { ST.restore = null; renderBn(); schedBackup(); }; const b = $("#rst"); if (b) b.onclick = async () => { const r = await fetch("/__kia_latest").then(x => x.text()); toast(await importText(r)); ST.restore = null; await loadAll(); };
  });
}
const ST = { ok: true, restore: null }; let LB = null;
async function getLast() { LB = (await metaGet("lastBackup")) || null; return LB; }
function renderB() {
  getLast().then(lb => { $("#bk_sub").textContent = lb ? "آخرین: " + fa(tday(lb)) : "هنوز پشتیبانی نگرفته‌ای"; });
  $("#bk_auto").innerHTML = SERVER ? '<div class="good">پشتیبان خودکار روشن است: هر تغییر روی همین لپ‌تاپ در پوشه‌ی KiaJournalLite (کنار پوشه‌ی کاربری‌ات) ذخیره می‌شود.</div>' : '<div class="note">پشتیبان خودکار فقط وقتی هست که برنامه با فایل پایتون روی لپ‌تاپ اجرا شود.</div>';
}
let bkT; function schedBackup() { if (!SERVER || ST.restore) return; clearTimeout(bkT); bkT = setTimeout(() => fetch("/__kia_backup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(bundle(true)) }).catch(() => { }), 1500); }

/* ---------------------------------------------------------------- رویدادها */
async function loadAll() { E = await dbAll(); renderAll(); }
async function save(e) { await dbPut(e); const i = E.findIndex(x => x.id === e.id); i < 0 ? E.push(e) : E[i] = e; renderAll(); }
let imgTarget = null;
document.addEventListener("click", async ev => {
  const t = ev.target, p = t.closest("nav button");
  if (p) { $$("nav button").forEach(b => b.classList.toggle("on", b === p)); $$(".pg").forEach(g => g.classList.toggle("on", g.id === "p" + p.dataset.p)); renderAll(); scrollTo(0, 0); return; }
  if (t.dataset.big) { $("#bigimg").src = t.src; $("#big").classList.add("on"); return; }
  if (t.closest("#big")) { $("#big").classList.remove("on"); return; }
  const ph = t.closest("[data-img]"); if (ph) { const [id, w] = ph.dataset.img.split("|"); imgTarget = { id, w }; $("#imgin").value = ""; $("#imgin").click(); return; }
  if (t.id === "d1" || t.id === "d2") { imgTarget = { id: "", w: t.id === "d1" ? "b" : "a" }; $("#imgin").value = ""; $("#imgin").click(); return; }
  const row = t.closest(".je"), id = row && row.dataset.id, act = t.dataset.act;
  if (act && id) {
    const e = E.find(x => x.id === id); if (!e) return;
    if (act === "err") { const k = t.dataset.k, s = new Set(e.err || []); s.has(k) ? s.delete(k) : s.add(k); await save(Object.assign({}, e, { err: [...s].slice(0, 4) })); }
    else if (act === "rsave") { await save(Object.assign({}, e, { r: num(row.querySelector('[data-f="r"]').value) })); toast("R ثبت شد"); }
    else if (act === "lsave") { await save(Object.assign({}, e, { lesson: row.querySelector('[data-f="lesson"]').value.slice(0, 1500) })); toast("درس ذخیره شد"); }
    else if (act === "del") { if (confirm("این مورد حذف شود؟ بدون پشتیبان قابل بازگشت نیست.")) { await dbDel(id); E = E.filter(x => x.id !== id); renderAll(); toast("حذف شد"); } }
    return;
  }
  if (t.closest("#j_dir button")) { const b = t.closest("#j_dir button"); jdir = jdir === b.dataset.v ? "" : b.dataset.v; $$("#j_dir button").forEach(x => x.classList.toggle("on", x.dataset.v === jdir)); return; }
  if (t.closest("#j_err button")) { const k = t.closest("button").dataset.k, i = jerr.indexOf(k); i < 0 ? jerr.push(k) : jerr.splice(i, 1); errChips($("#j_err"), jerr); return; }
  const ch = t.closest("#j_chips button");
  if (ch) { if (ch.dataset.last) { const l = E.slice().sort((a, b) => b.ts - a.ts)[0]; if (l) { $("#j_setup").value = l.setup || ""; $("#j_sym").value = l.sym || "XAUUSD"; jdir = l.dir || ""; $$("#j_dir button").forEach(x => x.classList.toggle("on", x.dataset.v === jdir)); } } else $("#j_setup").value = ch.dataset.n; $("#j_res").focus(); return; }
  const cd = t.closest(".calg .d[data-k]"); if (cd) { CAL_SEL = cd.dataset.k; renderC(); $("#cal_dayc").scrollIntoView({ block: "nearest" }); return; }
  switch (t.id) {
    case "jsave": return jsave();
    case "al_more": aShown += 20; return renderA();
    case "f_clr": ["#f_q", "#f_res", "#f_rules", "#f_set", "#f_err", "#f_from", "#f_to"].forEach(i => $(i).value = ""); return renderA(true);
    case "wk_prev": WK_O++; return renderW();
    case "wk_next": if (WK_O > 0) { WK_O--; renderW(); } return;
    case "cal_prev": CAL_M--; if (CAL_M < 1) { CAL_M = 12; CAL_Y--; } CAL_SEL = ""; $("#cal_dayc").style.display = "none"; return renderC();
    case "cal_next": CAL_M++; if (CAL_M > 12) { CAL_M = 1; CAL_Y++; } CAL_SEL = ""; $("#cal_dayc").style.display = "none"; return renderC();
    case "bk_full": return bkFull();
    case "bk_txt": return bkTxt();
    case "bk_csv": return bkCsv();
    case "bk_imp": return $("#bk_file").click();
  }
});
document.addEventListener("change", async ev => {
  const t = ev.target, row = t.closest && t.closest(".je"), id = row && row.dataset.id;
  if (t.dataset.act === "res" && id) { const e = E.find(x => x.id === id); if (e) await save(Object.assign({}, e, { result: RES[t.value] ? t.value : "open" })); return; }
  if (t.dataset.act === "rules" && id) { const e = E.find(x => x.id === id); if (e) await save(Object.assign({}, e, { rules: t.checked })); return; }
  if (t.id === "imgin") {
    const f = t.files && t.files[0]; if (!f || !imgTarget) return;
    try {
      const url = await toDataURL(f);
      if (imgTarget.id) { const e = E.find(x => x.id === imgTarget.id); if (e) await save(Object.assign({}, e, imgTarget.w === "b" ? { img: url } : { img2: url })); toast("عکس اضافه شد"); }
      else { if (imgTarget.w === "b") jimg = url; else jimg2 = url; $("#pv").innerHTML = (jimg ? `<figure><img src="${jimg}" alt=""><figcaption>قبل</figcaption></figure>` : "<span></span>") + (jimg2 ? `<figure><img src="${jimg2}" alt=""><figcaption>بعد</figcaption></figure>` : ""); }
    } catch (e) { toast(e.message || "عکس اضافه نشد"); }
    return;
  }
  if (t.id === "bk_file") { const f = t.files && t.files[0]; if (!f) return; if (f.size > 120e6) { $("#bk_msg").textContent = "فایل خیلی بزرگ است."; return; } const m = await importText(await f.text()); $("#bk_msg").textContent = m; toast(m); t.value = ""; await loadAll(); return; }
  if (["f_res", "f_rules", "f_set", "f_err", "f_from", "f_to", "f_sort"].includes(t.id)) renderA(true);
});
let fto; $("#f_q").addEventListener("input", () => { clearTimeout(fto); fto = setTimeout(() => renderA(true), 250); });
async function jsave() {
  const note = $("#j_note").value.trim(), setup = $("#j_setup").value.trim(), lesson = $("#j_lesson").value.trim();
  if (!(note || setup || lesson || jimg || jimg2)) { $("#jmsg").textContent = "حداقل یک توضیح، ستاپ یا عکس لازم است."; return; }
  const res = $("#j_res").value, mx = E.reduce((m, x) => Math.max(m, x.ts), 0), e = { id: uid(), ts: Math.max(now(), mx + 1), sym: ($("#j_sym").value.replace(/[^A-Za-z0-9/._ -]/g, "") || "XAUUSD").slice(0, 12).toUpperCase(), dir: jdir, setup: setup.slice(0, 80), result: RES[res] ? res : "open",
    rules: $("#j_rules").checked, note: note.slice(0, 1500), lesson: lesson.slice(0, 1500), r: num($("#j_r").value), err: jerr.slice(0, 4), img: jimg, img2: jimg2, ctx: ctxNow() };
  try { await save(e); } catch (x) { $("#jmsg").textContent = "ذخیره نشد: " + (x && x.message || x); return; }
  $("#jmsg").textContent = "ثبت شد ✅"; setTimeout(() => $("#jmsg").textContent = "", 2500);
  jerr = []; jimg = jimg2 = ""; jdir = ""; errChips($("#j_err"), jerr); $("#pv").innerHTML = ""; ["#j_note", "#j_lesson", "#j_setup", "#j_r"].forEach(i => $(i).value = ""); $("#j_rules").checked = false; $("#j_res").value = "open"; $$("#j_dir button").forEach(x => x.classList.remove("on"));
}
document.addEventListener("keydown", e => { if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && $("#pj").classList.contains("on")) { e.preventDefault(); jsave(); } });

/* ---------------------------------------------------------------- شروع */
(async function init() {
  ST.ok = await openDB(); errChips($("#j_err"), jerr);
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { }
  E = await dbAll();
  try {
    const r = await fetch("/__kia_ping", { cache: "no-store" }); SERVER = r.ok && (await r.text()).trim() === "kia-lite-server";
    if (SERVER && !E.length) { const l = await fetch("/__kia_latest", { cache: "no-store" }); if (l.status === 200) { const j = await l.json(); if (j && Array.isArray(j.entries) && j.entries.length) ST.restore = { n: j.entries.length, when: tday(j.exported || 0) }; } }
  } catch (e) { SERVER = false; }
  $("#env").textContent = SERVER ? "نسخه‌ی لپ‌تاپ" : "";
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) navigator.serviceWorker.register("sw.js").catch(() => { });
  renderAll();
})();
