/**
 * S30-1: builds the ONE review page for Dhruv from
 *   - the workbook's card definitions (what the sheet expected)   -> plan/Acceptance tests - Book Buddha (2 Dec 2026).html
 *   - what the app actually returned                               -> acceptance/results/<area>.json
 *   - Claude's side-by-side comparison                             -> acceptance/compare/<area>.json
 * Output (always the same file; each finished area is added to it):
 *   plan/Acceptance results - Book Buddha.html
 * Run from book-buddha/:  node acceptance/build-report.cjs
 */
"use strict";
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..", "..");
const WORKBOOK = path.join(ROOT, "plan", "Acceptance tests - Book Buddha (2 Dec 2026).html");
const OUT = path.join(ROOT, "plan", "Acceptance results - Book Buddha.html");
const RESULTS = path.join(__dirname, "results");
const COMPARE = path.join(__dirname, "compare");

/** His order (S30-2): biggest area first. */
const ORDER = ["open", "rep", "batchA", "dates", "in", "oct", "mast", "sales", "bank", "out"];

function loadWorkbook() {
  const html = fs.readFileSync(WORKBOOK, "utf8");
  const start = html.indexOf("var SECTIONS=");
  const end = html.indexOf("/* ============================ ENGINE");
  const src = html.slice(start, end);
  return new Function(src + ";return {SECTIONS:SECTIONS,CARDS:CARDS};")();
}
const readJson = (p) => (fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, "utf8")) : null);
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

const NAMES = { OPENING_BALANCE_EQUITY: "Opening Balance Equity", CUSTOMER_CREDITS: "Customer Credits", SUPPLIER_CREDITS: "Supplier Credits", RECEIVABLES: "Receivables (debtors)", PAYABLES: "Payables (creditors)", CASH: "Cash", SALES: "Sales", PURCHASES: "Purchases", INVENTORY: "Stock (inventory)", GST_OUTPUT: "GST Output", GST_INPUT: "GST Input" };
const acct = (code) => NAMES[code] || (/^[A-Z0-9_]+$/.test(code) && code.includes("_") ? code.toLowerCase().split("_").map((w) => w[0].toUpperCase() + w.slice(1)).join(" ") : code);
const prettyType = (t) => (/^[A-Z_]+$/.test(t) ? t.toLowerCase().replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()) : t);

const VERDICT = {
  same: ["Matches the sheet", "v-same"],
  different: ["Differs from the sheet", "v-diff"],
  partly: ["Partly differs", "v-diff"],
  "no-figure": ["Sheet has no figure: give yours", "v-none"],
  "not-checked": ["Not compared yet", "v-none"],
};

const clip = (t) => (t.length > 1200 ? t.slice(0, 1200) + " … (shortened)" : t);

function stepsHtml(steps) {
  const setup = [], main = [];
  let inSetup = true;
  for (const s of steps) {
    if (inSetup && /^Create (company|business|customer|supplier|item|bank account)/.test(s.text)) setup.push(s);
    else { inSetup = false; main.push(s); }
  }
  const one = (s) => {
    const o = s.outcome;
    const mark = o === "refused" ? `<span class="o-ref">Refused</span>` : o === "error" ? `<span class="o-err">App error</span>` : s.method === "GET" ? `<span class="o-read">Read</span>` : o === "done" ? `<span class="o-ok">Done</span>` : `<span class="o-read">Note</span>`;
    const msg = s.message ? `<div class="msg">App said: &ldquo;${esc(s.message)}&rdquo;</div>` : "";
    const tech = s.method ? `<details class="tech"><summary>technical</summary><code>${esc(s.method)} ${esc(s.url)}</code>${s.sent ? `<pre>${esc(clip(JSON.stringify(s.sent, (k, v) => (typeof v === "string" && v.length > 120 ? v.slice(0, 60) + "… (" + v.length + " characters)" : v), 1)))}</pre>` : ""}<code>answer ${esc(s.status)}</code></details>` : "";
    return `<li>${mark} ${esc(s.text)}${msg}${tech}</li>`;
  };
  return (setup.length ? `<p class="setup">Set-up: ${setup.map((s) => esc(s.text.replace(/^Create /, ""))).join(" · ")}</p>` : "") + `<ol class="steps">${main.map(one).join("")}</ol>`;
}

function gotHtml(r) {
  let h = "";
  if (r.got.length) h += `<table class="kv"><tbody>${r.got.map((g) => `<tr><th>${esc(g.label)}</th><td>${esc(g.value)}</td></tr>`).join("")}</tbody></table>`;
  for (const t of r.tables) {
    const typeCol = t.columns.findIndex((c) => /type/i.test(c));
    h += `<h4>${esc(t.title)}</h4><table class="grid"><thead><tr>${t.columns.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${
      t.rows.length ? t.rows.map((row) => `<tr>${row.map((c, i) => `<td${/^-?Rs |^—$/.test(c) ? ' class="n"' : ""}>${esc(i === typeCol ? prettyType(c) : c)}</td>`).join("")}</tr>`).join("") : `<tr><td colspan="${t.columns.length}" class="empty">(no rows)</td></tr>`
    }</tbody></table>`;
  }
  if (r.journals.length) {
    h += `<h4>Journal entries the app posted</h4>`;
    for (const j of r.journals) {
      h += `<div class="je"><div class="je-h">${esc(j.label)}${j.date ? ` <span>· dated ${esc(fmtDate(j.date))}</span>` : ""}</div>${
        j.lines.length ? `<table class="grid je-t"><thead><tr><th>Account</th><th>Debit</th><th>Credit</th></tr></thead><tbody>${j.lines.map((l) => `<tr><td>${esc(acct(l.account))}</td><td class="n">${esc(l.dr)}</td><td class="n">${esc(l.cr)}</td></tr>`).join("")}</tbody></table>` : ""
      }</div>`;
    }
  }
  if (r.files && r.files.length) h += `<h4>Files the app produced (open them to check)</h4><ul class="files">${r.files.map((f) => `<li><a href="../book-buddha/acceptance/results/${esc(f.path)}" target="_blank" rel="noopener">${esc(f.label)}</a></li>`).join("")}</ul>`;
  if (r.notes.length) h += `<ul class="notes">${r.notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>`;
  if (r.error) h += `<div class="err">The run stopped with an error: <pre>${esc(r.error.split("\n").slice(0, 4).join("\n"))}</pre></div>`;
  return h;
}
function fmtDate(iso) {
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${Number(d)} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(m) - 1]} ${y}`;
}

function cardHtml(card, r, cmp) {
  const v = VERDICT[(cmp && cmp.verdict) || "not-checked"];
  const checks = cmp && cmp.checks && cmp.checks.length
    ? `<table class="grid cmp"><thead><tr><th>The sheet expected</th><th>The app gave</th><th></th></tr></thead><tbody>${cmp.checks.map((c) => `<tr class="c-${esc(c.result)}"><td>${esc(c.sheet)}</td><td>${esc(c.app)}</td><td class="res">${c.result === "same" ? "Same" : c.result === "different" ? "DIFFERENT" : "Your figure"}</td></tr>`).join("")}</tbody></table>`
    : "";
  return `<article class="card" id="${esc(card.id)}" data-id="${esc(card.id)}">
  <header class="ch"><span class="cid">${esc(card.id)}</span><span class="ctt">${esc(card.t)}</span><span class="vb ${v[1]}">${esc(v[0])}</span><span class="yb" data-yb></span></header>
  <p class="purpose">${esc(card.p)}</p>
  <div class="cols">
    <section><h3>What I entered in the app</h3>${stepsHtml(r.steps)}</section>
    <section><h3>What the app gave</h3>${gotHtml(r)}</section>
  </div>
  <section class="sheet"><h3>What the sheet expected</h3><ul>${card.ex.map((e) => `<li>${esc(e)}</li>`).join("")}</ul>${card.j ? `<p class="jx">${card.j.map(esc).join("<br>")}</p>` : ""}<p class="src">Source: ${esc(card.src)}</p>${card.n ? `<p class="flag">${esc(card.n)}</p>` : ""}</section>
  <section class="cmpw"><h3>Side by side</h3>${checks}${cmp && cmp.comment ? `<p class="comment">${esc(cmp.comment).split(String.fromCharCode(10)).join("<br>")}</p>` : ""}${cmp && cmp.extra ? `<div class="extra"><b>Extra finding (not on the sheet):</b> ${esc(cmp.extra)}</div>` : ""}</section>
  <section class="you"><h3>Your verdict</h3>
    <div class="vbtn" role="radiogroup" aria-label="Your verdict on ${esc(card.id)}">
      <label><input type="radio" name="v-${esc(card.id)}" value="agree"><span>Agree, figures are right</span></label>
      <label><input type="radio" name="v-${esc(card.id)}" value="disagree"><span>Disagree</span></label>
      <label><input type="radio" name="v-${esc(card.id)}" value="question"><span>I have a question</span></label>
    </div>
    <label class="nl" for="n-${esc(card.id)}">Your figure or note (needed if you disagree)</label>
    <textarea id="n-${esc(card.id)}" data-note="${esc(card.id)}" rows="2"></textarea>
  </section>
  <p class="how">How it was run: ${esc(r.how)} · app's &ldquo;today&rdquo; ${esc(fmtDate(r.today || "2026-01-01"))} · run ${esc(r.ranAt.slice(0, 16).replace("T", " "))} UTC</p>
</article>`;
}

function build() {
  const { SECTIONS, CARDS } = loadWorkbook();
  const secTitle = (k) => (SECTIONS.find((s) => s.k === k) || { t: k }).t;
  const runnable = (k) => CARDS.filter((c) => c.s === k && c.r === "a");
  let body = "", summary = "", done = 0, totalRun = 0, same = 0, diff = 0, nofig = 0, extra = 0;
  const nav = [];
  for (const k of ORDER) {
    const res = readJson(path.join(RESULTS, `${k}.json`));
    const cmp = readJson(path.join(COMPARE, `${k}.json`)) || {};
    const cards = runnable(k);
    if (!res) { summary += `<tr class="pending"><td>${esc(secTitle(k))}</td><td class="n">${cards.length}</td><td colspan="4">Not run yet</td></tr>`; continue; }
    done++;
    let s = 0, df = 0, nf = 0;
    const html = cards.map((c) => {
      const r = res.cards.find((x) => x.id === c.id);
      if (!r) return `<article class="card"><header class="ch"><span class="cid">${esc(c.id)}</span><span class="ctt">${esc(c.t)}</span><span class="vb v-none">Not run</span></header></article>`;
      totalRun++;
      const v = cmp[c.id] && cmp[c.id].verdict;
      if (cmp[c.id] && cmp[c.id].extra) extra++;
      if (v === "same") s++; else if (v === "different" || v === "partly") df++; else nf++;
      return cardHtml(c, r, cmp[c.id]);
    }).join("\n");
    same += s; diff += df; nofig += nf;
    nav.push(`<a href="#sec-${k}">${esc(secTitle(k))}</a>`);
    summary += `<tr><td><a href="#sec-${k}">${esc(secTitle(k))}</a></td><td class="n">${cards.length}</td><td class="n">${s}</td><td class="n">${df}</td><td class="n">${nf}</td><td class="n" data-agree="${k}">0 / ${cards.length}</td></tr>`;
    body += `<section class="area" id="sec-${k}" data-area="${k}"><h2>${esc(secTitle(k))} <span>${cards.length} cards · run ${esc(res.ranAt.slice(0, 10))}</span></h2>\n${html}\n</section>`;
  }
  const waiting = CARDS.filter((c) => c.r !== "a").length;
  const page = TEMPLATE
    .replace("%SUMMARY%", summary)
    .replace("%BODY%", body)
    .replace("%NAV%", nav.join(" "))
    .replace("%COUNTS%", `${totalRun} cards run · ${same} match the sheet · ${diff} differ · ${nofig} need your figure · ${extra} extra finding${extra === 1 ? "" : "s"} · ${waiting} cards wait for screens or fixes and are not in this page`)
    .replace("%BUILT%", new Date().toISOString().slice(0, 16).replace("T", " "));
  fs.writeFileSync(OUT, page);
  console.log(`Wrote ${OUT}\n  areas done ${done}/${ORDER.length}; cards run ${totalRun}; same ${same}; differ ${diff}; need figure ${nofig}`);
}

const TEMPLATE = `<!doctype html>
<html lang="en-IN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Book Buddha: acceptance results</title>
<style>
:root{--paper:#fbfaf6;--card:#fff;--ink:#1c2530;--muted:#545e6b;--rule:#d9d5c7;--rule2:#a9a392;--accent:#1f4d5c;--soft:#e6eef0;--ok:#1d6b3a;--okbg:#e4f2e8;--bad:#a3262a;--badbg:#f8e3e3;--amb:#8a5a00;--ambbg:#fbefd2;--focus:#0b57d0}
*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:15px/1.5 "Segoe UI",system-ui,Arial,sans-serif}
.wrap{max-width:1180px;margin:0 auto;padding:20px 16px 80px}
h1{font-size:24px;font-weight:700;margin:0}.sub{color:var(--muted);margin:2px 0 12px}
.rule{border-left:4px solid var(--accent);background:var(--soft);padding:8px 12px;margin:10px 0}
table{border-collapse:collapse}.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.sum{width:100%;max-width:760px;margin:8px 0 4px;background:#fff}.sum th,.sum td{border:1px solid var(--rule);padding:4px 10px;text-align:left}.sum th{background:#f3f1ea;font-weight:600}.sum tr.pending td{color:var(--muted)}
.bar{position:sticky;top:0;z-index:5;background:var(--paper);border-bottom:2px solid var(--rule2);padding:8px 0;display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center}
.bar a{margin-right:6px}.bar .sp{flex:1}button{font:inherit;padding:5px 10px;border:1px solid var(--rule2);background:#fff;border-radius:3px;cursor:pointer}button:hover{background:var(--soft)}
.area>h2{font-size:20px;border-bottom:2px solid var(--ink);padding-bottom:4px;margin:30px 0 6px}.area>h2 span{font-size:13px;color:var(--muted);font-weight:400}
.card{background:var(--card);border:1px solid var(--rule);border-left:6px solid var(--rule2);margin:16px 0;padding:0 16px 10px;border-radius:2px}
.card.st-agree{border-left-color:var(--ok)}.card.st-disagree{border-left-color:var(--bad)}.card.st-question{border-left-color:var(--amb)}
.ch{display:flex;flex-wrap:wrap;gap:6px 12px;align-items:baseline;padding:12px 0 2px}.cid{font:700 14px Consolas,monospace;color:var(--accent)}.ctt{font-weight:700;font-size:17px;flex:1 1 300px}
.vb,.yb:not(:empty){font-size:12.5px;border-radius:10px;padding:1px 9px;border:1px solid currentColor;white-space:nowrap}
.v-same{color:var(--ok);background:var(--okbg)}.v-diff{color:var(--bad);background:var(--badbg)}.v-none{color:var(--amb);background:var(--ambbg)}
.yb.y-agree{color:#fff;background:var(--ok)}.yb.y-disagree{color:#fff;background:var(--bad)}.yb.y-question{color:#fff;background:var(--amb)}
.purpose{color:var(--muted);margin:2px 0 8px}
.cols{display:grid;grid-template-columns:1fr 1fr;gap:18px}@media(max-width:860px){.cols{grid-template-columns:1fr}}
h3{font-size:12px;text-transform:uppercase;letter-spacing:.07em;color:var(--muted);margin:12px 0 6px}h4{font-size:14px;margin:12px 0 4px}
.setup{font-size:13px;color:var(--muted);margin:0 0 6px}.steps{margin:0;padding-left:1.3rem}.steps li{margin:4px 0}
.o-ok,.o-ref,.o-err,.o-read{font-size:11.5px;font-weight:700;border-radius:3px;padding:0 5px;margin-right:3px}.o-ok{background:var(--okbg);color:var(--ok)}.o-ref{background:var(--ambbg);color:var(--amb)}.o-err{background:var(--badbg);color:var(--bad)}.o-read{background:#eee;color:var(--muted)}
.msg{font-size:13.5px;color:var(--amb);margin:2px 0 0}
details.tech{display:inline;font-size:12px;color:var(--muted)}details.tech summary{display:inline;cursor:pointer;margin-left:6px}details.tech[open]{display:block;background:#f6f4ec;padding:4px 8px;margin:3px 0}details.tech pre{margin:2px 0;white-space:pre-wrap}
.kv{width:100%}.kv th{text-align:left;font-weight:400;color:var(--muted);padding:3px 10px 3px 0;border-bottom:1px solid var(--rule);width:58%}.kv td{padding:3px 0;border-bottom:1px solid var(--rule);font-weight:600}
.grid{width:100%;background:#fcfbf7;font-size:13.5px;margin:2px 0}.grid th,.grid td{border:1px solid var(--rule);padding:3px 8px;text-align:left}.grid th{background:#f3f1ea;font-weight:600}.grid td.n{text-align:right}.grid .empty{color:var(--muted);text-align:center}
.je{margin:6px 0}.je-h{font-weight:600;font-size:13.5px}.je-h span{font-weight:400;color:var(--muted)}.je-t{max-width:520px}
.notes{background:var(--ambbg);padding:6px 10px 6px 26px;margin:8px 0;font-size:14px}.err{background:var(--badbg);padding:6px 10px}.err pre{white-space:pre-wrap;font-size:12px}
.sheet{background:#f8f7f1;border:1px dashed var(--rule2);padding:2px 12px 6px;margin-top:12px}.sheet ul{margin:0;padding-left:1.2rem}.jx{font:13px Consolas,monospace;margin:6px 0}.src{font-size:12px;color:var(--muted);margin:4px 0}.flag{border-left:4px solid var(--amb);background:var(--ambbg);padding:4px 8px;font-size:13.5px}
.cmp tr.c-different td{background:var(--badbg)}.cmp tr.c-same .res{color:var(--ok);font-weight:700}.cmp tr.c-different .res{color:var(--bad);font-weight:700}.cmp tr.c-nofigure .res,.cmp tr.c-no-figure .res{color:var(--amb);font-weight:700}.cmp td.res{white-space:nowrap;width:1%}
.comment{margin:6px 0;font-size:14px}.extra{border-left:4px solid var(--bad);background:var(--badbg);padding:6px 10px;margin:8px 0;font-size:14px}.warn{background:var(--badbg);border:2px solid var(--bad);padding:8px 12px;margin:10px 0;font-weight:600}
.you{border-top:1px solid var(--rule);margin-top:12px}.vbtn{display:flex;flex-wrap:wrap;gap:0}.vbtn label{position:relative}.vbtn input{position:absolute;opacity:0;inset:0;margin:0;cursor:pointer}
.vbtn span{display:inline-block;border:1px solid var(--rule2);padding:6px 14px;background:#fff;margin-left:-1px;cursor:pointer}.vbtn label:first-child span{border-radius:3px 0 0 3px;margin-left:0}.vbtn label:last-child span{border-radius:0 3px 3px 0}
.vbtn input:focus-visible+span{outline:3px solid var(--focus);position:relative;z-index:2}.vbtn input:checked+span{color:#fff;font-weight:700}
.vbtn input[value=agree]:checked+span{background:var(--ok);border-color:var(--ok)}.vbtn input[value=disagree]:checked+span{background:var(--bad);border-color:var(--bad)}.vbtn input[value=question]:checked+span{background:var(--amb);border-color:var(--amb)}
.nl{display:block;font-size:12.5px;color:var(--muted);margin:8px 0 2px}textarea{width:100%;font:inherit;border:1px solid var(--rule2);border-radius:3px;padding:5px}
.how{font-size:12px;color:var(--muted);margin:8px 0 0}
dialog{max-width:720px;width:92vw;border:2px solid var(--ink);background:var(--paper)}dialog textarea{min-height:260px;font:12.5px Consolas,monospace}
@media print{.bar,details.tech,button{display:none!important}.card{break-inside:avoid}}
</style></head><body><div class="wrap">
<h1>Book Buddha: acceptance results</h1>
<p class="sub">For Dhruv · I ran each card on the app; you check the figures · page rebuilt %BUILT% UTC · one file, a new area is added as each one is done</p>
<p class="rule"><b>How to read a card:</b> <i>What I entered</i> is what I typed into the app. <i>What the app gave</i> is what it really answered (statements, balances, journal entries, refusals). <i>What the sheet expected</i> is our written figure. <i>Side by side</i> is my comparison of the two. <b>Only your Agree passes a card.</b> If you disagree, write your figure.</p>
<p class="sub"><b>%COUNTS%</b>. Tested on the app's real backend routes, the same ones the screens will call, in a throwaway copy of the books (sign-in switched off for the test). Your real data is never touched.</p>
<table class="sum"><thead><tr><th>Area (biggest first)</th><th>Cards</th><th>Match sheet</th><th>Differ</th><th>Need your figure</th><th>You agreed</th></tr></thead><tbody>%SUMMARY%</tbody></table>
<div class="bar"><span>Go to: %NAV%</span><span class="sp"></span><span id="mine"></span><button type="button" id="exp">Export my answers</button><button type="button" id="imp">Import answers</button><input type="file" id="impf" accept=".json" hidden></div>
<p class="warn" id="nostore" hidden>This browser window cannot save your answers. Open this file in Edge or Chrome (double-click it in File Explorer), or press "Export my answers" before you close it.</p>
%BODY%
<dialog id="dlg"><h2 style="margin-top:0">Your answers</h2><p>A file has been downloaded. The same as text, to paste into the chat:</p><textarea id="dlgt" readonly></textarea><p><button type="button" id="dlgc">Copy</button> <button type="button" id="dlgx">Close</button></p></dialog>
</div>
<script>
"use strict";
var KEY="bb-acceptance-results-v2";var st={};try{st=JSON.parse(localStorage.getItem(KEY)||"{}")||{};}catch(e){st={};}
var canStore=true;try{localStorage.setItem(KEY+"-t","1");localStorage.removeItem(KEY+"-t");}catch(e){canStore=false;}if(!canStore)document.getElementById("nostore").hidden=false;
function save(){try{localStorage.setItem(KEY,JSON.stringify(st));}catch(e){document.getElementById("nostore").hidden=false;}}
function paint(){var n={agree:0,disagree:0,question:0};document.querySelectorAll(".card[data-id]").forEach(function(c){var id=c.dataset.id,a=st[id]||{};c.classList.remove("st-agree","st-disagree","st-question");if(a.v){c.classList.add("st-"+a.v);n[a.v]++;}var yb=c.querySelector("[data-yb]");yb.className="yb"+(a.v?" y-"+a.v:"");yb.textContent=a.v==="agree"?"You: agree":a.v==="disagree"?"You: disagree":a.v==="question"?"You: question":"";});
document.querySelectorAll("[data-agree]").forEach(function(td){var k=td.dataset.agree,sec=document.getElementById("sec-"+k),tot=sec.querySelectorAll(".card[data-id]").length,ag=0;sec.querySelectorAll(".card[data-id]").forEach(function(c){if((st[c.dataset.id]||{}).v==="agree")ag++;});td.textContent=ag+" / "+tot;});
document.getElementById("mine").textContent="You: "+n.agree+" agree · "+n.disagree+" disagree · "+n.question+" questions";}
document.querySelectorAll(".card[data-id]").forEach(function(c){var id=c.dataset.id,a=st[id]||{};c.querySelectorAll("input[type=radio]").forEach(function(r){if(r.value===a.v)r.checked=true;r.addEventListener("change",function(){st[id]=st[id]||{};st[id].v=r.value;st[id].at=new Date().toISOString();save();paint();});});var t=c.querySelector("textarea");t.value=a.note||"";t.addEventListener("input",function(){st[id]=st[id]||{};st[id].note=t.value;save();});});
function text(){var out=[];document.querySelectorAll(".card[data-id]").forEach(function(c){var a=st[c.dataset.id];if(a&&(a.v||a.note))out.push(c.dataset.id+": "+(a.v||"no verdict")+(a.note?" | "+a.note:""));});return out.join("\\n")||"(no answers yet)";}
document.getElementById("exp").addEventListener("click",function(){var b=new Blob([JSON.stringify({app:"bb-acceptance-results",exportedAt:new Date().toISOString(),answers:st},null,2)],{type:"application/json"});var u=URL.createObjectURL(b),l=document.createElement("a");l.href=u;l.download="bb-acceptance-answers-"+new Date().toISOString().slice(0,10)+".json";document.body.appendChild(l);l.click();l.remove();document.getElementById("dlgt").value=text();document.getElementById("dlg").showModal();});
document.getElementById("dlgc").addEventListener("click",function(){var t=document.getElementById("dlgt");t.select();try{navigator.clipboard.writeText(t.value);}catch(e){document.execCommand("copy");}});
document.getElementById("dlgx").addEventListener("click",function(){document.getElementById("dlg").close();});
document.getElementById("imp").addEventListener("click",function(){document.getElementById("impf").click();});
document.getElementById("impf").addEventListener("change",function(e){var f=e.target.files[0];if(!f)return;f.text().then(function(t){var o=JSON.parse(t);if(o&&o.answers){st=o.answers;save();location.reload();}});});
paint();
</script></body></html>`;

// `node acceptance/build-report.cjs --dump-cards` writes the workbook's cards to acceptance/cards.json for worker briefs.
if (process.argv.includes("--dump-cards")) {
  const out = path.join(__dirname, "cards.json");
  fs.writeFileSync(out, JSON.stringify(loadWorkbook(), null, 1));
  console.log(`Wrote ${out}`);
} else {
  build();
}
