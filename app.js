/* Al-Kitaab Vocabulary & Stories — app logic (no editing needed here; text lives in data.js) */
(function () {
"use strict";
const S = window.SITE, CFG = window.SITE_CONFIG || {};
const $ = (s, r = document) => r.querySelector(s);
const el = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const k in attrs) {
    if (k === "class") e.className = attrs[k];
    else if (k === "html") e.innerHTML = attrs[k];
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), attrs[k]);
    else if (attrs[k] !== false && attrs[k] != null) e.setAttribute(k, attrs[k]);
  }
  for (const k of kids.flat()) if (k != null && k !== false) e.append(k.nodeType ? k : document.createTextNode(k));
  return e;
};
const AR = /[؀-ۿ]/;
const isAr = (t) => { for (const ch of String(t)) { if (AR.test(ch)) return true; if (/[A-Za-z]/.test(ch)) return false; } return false; };
const txt = (t, cls = "") => el("span", { class: (isAr(t) ? "ar " : "") + cls, dir: isAr(t) ? "rtl" : "ltr" }, t);
const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const norm = (s) => String(s || "").replace(/[ً-ْٰـ]/g, "").replace(/[أإآٱ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي")
  .replace(/[.,،؛;:!?؟«»"'()\-–—…]/g, " ").replace(/\s+/g, " ").trim();
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};
function toast(m) { const t = el("div", { class: "toast" }, m); document.body.append(t); setTimeout(() => t.remove(), 2200); }

/* ---------------- audio ---------------- */
const AU = new Audio(); let stopTimer = null;
function playSeg(src, a, b) {
  clearTimeout(stopTimer);
  if (!AU.src.endsWith(src)) AU.src = src;
  const go = () => { AU.currentTime = a; AU.play().catch(() => {}); if (b != null) stopTimer = setTimeout(() => AU.pause(), (b - a) * 1000 / (AU.playbackRate || 1)); };
  if (AU.readyState >= 1) go(); else AU.addEventListener("loadedmetadata", go, { once: true });
}
const clipKey = {};
for (const k in S.clipSrc) clipKey[norm(k)] = k;
function clipFor(word) { const k = S.clipSrc[word] ? word : clipKey[norm(word)]; return k ? S.clipSrc[k] : null; }
function playFile(f) {
  clearTimeout(stopTimer); try { speechSynthesis.cancel(); } catch (e) {}
  const r = AU.playbackRate || 1; AU.pause(); AU.src = f; AU.defaultPlaybackRate = r; AU.playbackRate = r; AU.play().catch(() => {});
}
function sayWord(word) {
  if (window.__mute) return false;
  const f = clipFor(word);
  if (f) { playFile(f); return true; }
  return speakTTS(word);
}
function arVoice() { try { return (speechSynthesis.getVoices() || []).find((v) => /^ar/i.test(v.lang)); } catch (e) { return null; } }
try { speechSynthesis.getVoices(); speechSynthesis.onvoiceschanged = () => {}; } catch (e) {}
function speakTTS(word) {
  const v = arVoice(); if (!v) return false;
  try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(word); u.voice = v; u.lang = v.lang; u.rate = 0.8; speechSynthesis.speak(u); return true; } catch (e) { return false; }
}
function hearBtn(word) { return !window.__mute && (clipFor(word) || arVoice()) ? el("button", { class: "btn ghost", title: "Listen", onclick: (e) => { e.stopPropagation(); sayWord(word); } }, "🔊") : null; }
function videoPlayer(src, label) {
  const v = el("video", { controls: true, playsinline: true, preload: "auto", class: "story-video" });
  const note = el("div", { class: "muted", style: "font-size:14px" }, "Loading the video…");
  // Load the whole file first (the files are small) so play, pause and seeking work on every browser, including iPhone/iPad.
  fetch(src).then((r) => (r.ok ? r.blob() : Promise.reject())).then((b) => { v.src = URL.createObjectURL(b); note.textContent = "Press ▶ to watch and listen."; })
    .catch(() => { v.src = src; note.textContent = "Press ▶ to watch and listen."; });
  const sp = el("div", { class: "speed" }, ...[0.8, 1].map((r) => el("button", { class: "btn" + (r === 1 ? " sel" : ""), onclick: (e) => { v.playbackRate = r; [...sp.children].forEach((b) => b.classList.remove("sel")); e.target.classList.add("sel"); } }, r === 1 ? "Normal" : "Slower")));
  v.addEventListener("ratechange", () => {});
  return el("div", { class: "player vplayer" }, el("strong", {}, label), v, note, sp);
}
function player(src, label) {
  const a = el("audio", { controls: true, preload: "none", src });
  const sp = el("div", { class: "speed" }, ...[0.8, 1].map((r) => el("button", { class: "btn" + (r === 1 ? " sel" : ""), onclick: (e) => { a.playbackRate = r; AU.playbackRate = r; [...sp.children].forEach((b) => b.classList.remove("sel")); e.target.classList.add("sel"); } }, r === 1 ? "Normal" : "Slower")));
  return el("div", { class: "player" }, el("strong", {}, "🎧 " + (label || "Listen")), a, sp);
}
function segBtn(act, i) {
  const s = act.audio && act.audio.segs && act.audio.segs[i];
  if (!s) return null;
  return el("button", { class: "play", title: "Play", onclick: () => (act.audio.segFiles ? playFile(act.audio.segFiles[i]) : playSeg(act.audio.src, s[0], s[1])) }, "▶");
}

/* ---------------- progress ---------------- */
const prog = () => store.get("vs_prog", {});
/* ---------- send results to the instructor's Google Sheet ---------- */
function collectAnswers() {
  const out = []; const m = document.querySelector("main"); if (!m) return "";
  let q = 0;
  m.querySelectorAll("[data-pick]").forEach((b) => out.push(`${++q}) ${b.dataset.pick}`));
  m.querySelectorAll("input.ans, select").forEach((x) => { if (!x.value) return; const bc = x.style.borderColor; out.push(`${++q}) ${x.value}${/ok/.test(bc) ? " ✓" : /bad/.test(bc) ? " ✗" : ""}`); });
  m.querySelectorAll(".slot.filled, .slot.ok, .slot.bad, .blank.filled, .blank.ok, .blank.bad").forEach((x) => out.push(`${++q}) ${x.dataset.v || ""}${x.classList.contains("ok") ? " ✓" : x.classList.contains("bad") ? " ✗" : ""}`));
  m.querySelectorAll(".tray").forEach((t) => { const v = [...t.children].map((b) => b.textContent).join(" "); if (v) out.push(`${++q}) ${v}`); });
  m.querySelectorAll("textarea").forEach((t) => { if (t.value.trim()) out.push(t.value.trim()); });
  return out.join("\n").slice(0, 4000);
}
let lastSent = "";
function track(rec) {
  const url = CFG.trackingUrl; if (!url) return;
  const cur = window.__cur || {};
  const row = { k: CFG.accessCode || "", name: studentName() || "(no name)", device: deviceId(), ch: cur.n || "", id: cur.id || "", title: (CFG.sheetTag ? CFG.sheetTag + " · " : "") + (cur.title || ""), type: cur.stage === "game" ? "Game" : cur.stage === "fc" ? "Flashcards" : "Activity", got: "", tot: "", answers: "", ...rec };
  const sig = JSON.stringify([row.id, row.type, row.got, row.tot, row.answers]); if (sig === lastSent) return; lastSent = sig;
  const q = store.get("ak_queue", []); q.push(row); while (q.length > 50) q.shift(); store.set("ak_queue", q);
  flushQueue();
}
let flushing = false;
function flushQueue() {
  const url = CFG.trackingUrl; if (!url || flushing) return;
  const q = store.get("ak_queue", []); if (!q.length) return;
  flushing = true;
  fetch(url, { method: "POST", mode: "no-cors", keepalive: true, headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(q) })
    .then(() => { const now = store.get("ak_queue", []); store.set("ak_queue", now.slice(q.length)); })
    .catch(() => {}).finally(() => { flushing = false; });
}
window.addEventListener("online", flushQueue);
function saveScore(key, got, tot) {
  setTimeout(() => track({ got, tot, answers: collectAnswers() }), 0);
  const p = prog(); const pct = tot ? Math.round(100 * got / tot) : 100;
  if (p[key] == null || pct > p[key]) { p[key] = pct; store.set("vs_prog", p); }
}

/* ---------------- gate ---------------- */
function studentName() { return store.get("ak_name", ""); }
function tidyName(v) { return String(v || "").replace(/\s+/g, " ").trim().split(" ").map((w) => (w ? w[0].toLocaleUpperCase() + w.slice(1).toLocaleLowerCase() : w)).join(" ").replace(/\b([A-Z])$/, "$1.").slice(0, 30); }
function deviceId() { let d = store.get("ak_dev", ""); if (!d) { d = Math.random().toString(36).slice(2, 8); store.set("ak_dev", d); } return d; }
function nameScreen(next) {
  const inp = el("input", { placeholder: "First name", autocomplete: "given-name", maxlength: "30" }); inp.value = studentName();
  const err = el("div", { class: "err" });
  const go = (e) => { e.preventDefault(); const v = tidyName(inp.value); if (v.length < 2) { err.textContent = "Please type your first name."; return; } store.set("ak_name", v); next(); };
  $("#app").replaceChildren(el("div", { class: "gate" }, el("form", { class: "card welcome", onsubmit: go },
    el("div", { class: "chtitle-ar", style: "text-align:center" }, "أَهْلاً وَسَهْلاً"),
    el("h1", { style: "font-size:22px" }, CFG.welcomeTitle || "Welcome"),
    el("p", { class: "wtext" }, CFG.welcomeText || ""),
    CFG.welcomeNote ? el("p", { class: "muted wnote" }, CFG.welcomeNote) : "",
    el("label", { class: "wlabel" }, "What’s your first name?"), inp,
    el("p", { class: "muted", style: "font-size:13px;margin:6px 0 0" }, "If a classmate has the same first name, add your last initial (e.g. Sarah A.)."),
    el("button", { class: "btn primary", style: "width:100%;margin-top:10px" }, "Start"), err)));
  inp.focus();
}
function gate(next) {
  const after = () => (studentName() ? next() : nameScreen(next));
  if (store.get("ak_ok", false) === (CFG.accessCode || "")) return after();
  const inp = el("input", { placeholder: "Access code", autocomplete: "off", autocapitalize: "off" });
  const err = el("div", { class: "err" });
  const go = (e) => { e.preventDefault(); if (inp.value.trim().toLowerCase() === String(CFG.accessCode || "").toLowerCase()) { store.set("ak_ok", CFG.accessCode); after(); } else { err.textContent = "That code isn't right — check Canvas."; } };
  $("#app").replaceChildren(el("div", { class: "gate" }, el("form", { class: "card", onsubmit: go },
    el("div", { class: "chtitle-ar", style: "text-align:center" }, "أَهْلاً وَسَهْلاً"),
    el("h1", { style: "font-size:22px" }, CFG.siteTitle || "Al-Kitaab Activities"),
    el("p", { class: "muted" }, "Enter the access code from Canvas."), inp,
    el("button", { class: "btn primary", style: "width:100%;margin-top:10px" }, "Enter"), err)));
  inp.focus();
}

/* ---------------- layout ---------------- */
function shell(crumbs, ...body) {
  const top = el("header", { class: "top" }, el("div", { class: "wrap" }, el("a", { class: "brand", href: "#/" }, CFG.siteTitle || "Al-Kitaab Activities"), el("span", { class: "crumbs" }, ...crumbs),
    studentName() ? el("span", { class: "who" }, "👤 " + studentName() + " · ", el("a", { href: "#", onclick: (e) => { e.preventDefault(); nameScreen(route); } }, "change")) : ""));
  $("#app").replaceChildren(top, el("div", { class: "band" }), el("main", { class: "wrap" }, ...body));
  window.scrollTo(0, 0);
}
const chap = (n) => S.chapters.find((c) => c.n === +n);
const keyOf = (c, a) => `${c.n}:${a.id}`;

const STAGES = [
  ["rec", "👀 Step 1 · Recognize", "Get to know the key words: listen and choose."],
  ["prac", "✏️ Step 2 · Practice", "Use the key words in sentences."],
  ["game", "🎮 Step 3 · Play", "Review all the words with fast games."]
];
function home() {
  const p = prog();
  shell([], el("h1", {}, "Vocabulary & Stories"), el("p", { class: "muted" }, CFG.courseLine || ""),
    el("div", { class: "grid" }, ...S.chapters.map((c) => {
      const all = c.acts; const done = all.filter((a) => p[keyOf(c, a)] != null).length;
      const nv = all.filter((a) => a.stage !== "story").length, ns = all.length - nv;
      return el("a", { class: "card", href: `#/ch/${c.n}` }, el("div", { class: "chnum" }, `Chapter ${c.n}`), el("div", { class: "chtitle-ar" }, c.ar), el("div", { class: "muted" }, c.en),
        el("div", { class: "muted", style: "font-size:14px;margin-top:6px" }, `${(S.cards[c.n] || []).length} flashcards · ${nv} vocabulary activities · story + ${ns} questions · ${done} done`),
        el("div", { class: "bar" }, el("i", { style: `width:${Math.round(100 * done / all.length)}%` })));
    })));
}

function chapterPage(n) {
  const c = chap(n); if (!c) return home(); const p = prog();
  const row = (a) => {
    const k = keyOf(c, a);
    return el("a", { class: "row", href: `#/a/${c.n}/${encodeURIComponent(a.id)}` }, el("span", { class: "id" }, a.id),
      el("span", { class: "t" }, a.title), a.format && a.format !== "Game" ? el("span", { class: "pill" }, a.format) : null,
      p[k] != null ? el("span", { class: "done" }, "✓ " + p[k] + "%") : null);
  };
  const nCards = (S.cards[c.n] || []).length; const known = (store.get("vs_known", {})[c.n] || []).length;
  const story = c.acts.filter((a) => a.stage === "story");
  const vid = story[0] && story[0].audio && story[0].audio.video;
  shell([" › ", `Chapter ${c.n}`], el("div", { class: "chnum" }, `Chapter ${c.n}`), el("div", { class: "chtitle-ar" }, c.ar), el("h1", {}, c.en),
    el("h2", { class: "parthead" }, "Part 1 · Vocabulary · المُفْرَدات"),
    el("a", { class: "row fcrow", href: `#/fc/${c.n}` }, el("span", { class: "id" }, "🃏"), el("span", { class: "t" }, `Flashcards & games: ${nCards} key words — flashcards, Learn, Test, Match, Listen & Write, Word Drop`),
      known ? el("span", { class: "done" }, `✓ ${known} / ${nCards} known`) : null),
    ...STAGES.map(([st, h, sub]) => {
      const list = c.acts.filter((a) => a.stage === st); if (!list.length) return null;
      return el("div", {}, el("h3", { class: "stagehead" }, h), el("p", { class: "muted stagesub" }, sub), el("div", { class: "list" }, ...list.map(row)));
    }),
    story.length ? el("h2", { class: "parthead" }, "Part 2 · The Story · القِصّة") : null,
    story.length ? el("p", { class: "muted stagesub" }, "Watch the story video, then answer the True / False questions. The question page has the video too, so you can watch again.") : null,
    vid ? videoPlayer(vid, story[0].audio.khalid ? "🎬 Khalid’s story · قِصّة خالِد" : "🎬 Maha’s story · قِصّة مَها") : null,
    story.length ? el("div", { class: "list" }, ...story.map(row)) : null);
}

/* ---------------- flashcards & study modes ---------------- */
const MODES = [
  ["cards", "🃏", "Flashcards", "Flip through the words"],
  ["learn", "🎯", "Learn", "Practise until you know every word"],
  ["test", "📝", "Test", "Check yourself with a quick test"],
  ["match", "🧩", "Match", "Match words and meanings against the clock"],
  ["spell", "🎧", "Listen & Write", "Hear the word, then write it"],
  ["drop", "🌠", "Word Drop", "Catch each falling word in time"]
];
const mainForm = (ar) => String(ar).split(/\s+ج\.\s+/)[0].replace(/\(.*?\)/g, " ").replace(/\+.*$/, " ").trim();
const arForms = (ar) => { const m = mainForm(ar); return [m, ...m.split(/\s*[\/=]\s*/)].map((x) => norm(x)).filter(Boolean); };
const arOk = (typed, ar) => { const t = norm(typed); if (!t) return false; const f = arForms(ar); return f.includes(t) || f.includes(norm("ال" + t)) || f.some((x) => x.replace(/^ال/, "") === t.replace(/^ال/, "")); };
const enShort = (en) => String(en);
function pickOthers(list, card, n, key) { return shuffle(list.filter((x) => x !== card && x[key] !== card[key])).slice(0, n); }
function arSpan(t, cls = "") { return el("span", { class: "ar " + cls, dir: "rtl", lang: "ar" }, t); }
function sayBtn(w, big) { return el("button", { class: "btn ghost say" + (big ? " big" : ""), title: "Listen", onclick: (e) => { e.stopPropagation(); sayWord(w); } }, "🔊"); }

function flashPage(n, mode) {
  const c = chap(n); if (!c) return home();
  AU.pause(); window.__mute = false; document.onkeydown = null;
  if (window.__dropStop) { window.__dropStop(); window.__dropStop = null; }
  mode = MODES.some((m) => m[0] === mode) ? mode : "cards";
  const M = MODES.find((m) => m[0] === mode);
  window.__cur = { n: c.n, id: "Flashcards" + (mode === "cards" ? "" : " · " + M[2]), title: "Flashcards" + (mode === "cards" ? "" : ": " + M[2]), stage: "fc" };
  const deck = S.cards[c.n] || [];
  const area = el("div", { class: "st-area" });
  const tabs = el("div", { class: "st-modes" }, ...MODES.map(([k, ic, name]) =>
    el("a", { class: "st-mode" + (k === mode ? " on" : ""), href: `#/fc/${c.n}/${k}` }, el("span", { class: "st-ic" }, ic), el("span", {}, name))));
  shell([" › ", el("a", { href: `#/ch/${n}` }, `Chapter ${c.n}`), " › ", "Flashcards"],
    el("div", { class: "chnum" }, `Chapter ${c.n} · ${deck.length} key words`),
    el("div", { class: "st-head" }, el("h1", {}, "Vocabulary"), arSpan(c.ar, "st-headar")),
    tabs, area,
    el("div", { class: "nav2" }, el("span"), el("a", { class: "btn link", href: `#/ch/${n}` }, "All of Chapter " + n),
      c.acts[0] ? el("a", { class: "btn link primary", href: `#/a/${n}/${encodeURIComponent(c.acts[0].id)}` }, "Activities →") : el("span")));
  ({ cards: modeCards, learn: modeLearn, test: modeTest, match: modeMatch, spell: modeSpell, drop: modeDrop })[mode](area, c, deck);
}

/* ---- Flashcards ---- */
function modeCards(area, c, deck) {
  const kKey = "vs_known";
  const getKnown = () => new Set(store.get(kKey, {})[c.n] || []);
  const setKnown = (s) => { const k = store.get(kKey, {}); k[c.n] = [...s]; store.set(kKey, k); };
  let known = getKnown(), order = deck.map((_, i) => i), pos = 0, flipped = false;
  let enFirst = store.get("vs_enfirst", false), autoPlay = store.get("vs_auto", true), track = store.get("vs_track", false);
  let sessLearn = new Set(), sessKnow = new Set(), done = false;
  const bar = el("div", { class: "st-bar" }, el("i"));
  const count = el("div", { class: "st-count" });
  const inner = el("div", { class: "fl-inner" });
  const card = el("div", { class: "fl", tabindex: "0", role: "button", "aria-label": "Flip card" }, inner);
  card.onclick = () => flip();
  const navRow = el("div", { class: "fl-nav" });
  const tools = el("div", { class: "fl-tools" });
  const face = (i, side) => {
    const w = deck[i]; const showAr = (side === "front") !== enFirst;
    if (showAr) return el("div", { class: "fl-face " + side }, el("div", { class: "fl-tag" }, side === "front" ? "Term" : "Answer"), arSpan(w.ar, "fl-ar"), sayBtn(w.ar, true));
    return el("div", { class: "fl-face " + side }, el("div", { class: "fl-tag" }, side === "front" ? "Meaning" : "Answer"),
      el("div", { class: "fl-en" }, w.en), w.ex && !enFirst ? el("div", { class: "fl-ex" }, el("div", { class: "fl-exl" }, "Example · مِثال"), arSpan(w.ex)) : null);
  };
  function paint() {
    if (done) return summary();
    if (!order.length) { order = deck.map((_, i) => i); }
    const i = order[pos];
    inner.replaceChildren(face(i, "front"), face(i, "back"));
    card.classList.toggle("flipped", flipped);
    count.textContent = `${pos + 1} / ${order.length}`;
    bar.firstChild.style.width = `${Math.round(100 * (pos + 1) / order.length)}%`;
    navRow.replaceChildren(...(track
      ? [el("button", { class: "fl-round bad", title: "Still learning", onclick: () => mark(false) }, "✗", el("small", {}, String(sessLearn.size))), count,
         el("button", { class: "fl-round ok", title: "Know", onclick: () => mark(true) }, "✓", el("small", {}, String(sessKnow.size)))]
      : [el("button", { class: "fl-round", title: "Previous", onclick: () => go(-1) }, "←"), count, el("button", { class: "fl-round", title: "Next", onclick: () => go(1) }, "→")]));
    if (autoPlay && !flipped && !enFirst) sayWord(deck[i].ar);
    if (autoPlay && flipped && enFirst) sayWord(deck[i].ar);
  }
  function flip() { flipped = !flipped; card.classList.toggle("flipped", flipped); if (autoPlay && flipped && enFirst) sayWord(deck[order[pos]].ar); }
  function go(d) { const np = pos + d; if (np < 0) return; if (np >= order.length) { if (track) { done = true; return paint(); } pos = 0; } else pos = np; flipped = false; paint(); }
  function mark(k) {
    const i = order[pos]; (k ? sessKnow : sessLearn).add(i); (k ? sessLearn : sessKnow).delete(i);
    k ? known.add(i) : known.delete(i); setKnown(known); card.classList.add(k ? "swipe-r" : "swipe-l");
    setTimeout(() => { card.classList.remove("swipe-r", "swipe-l"); if (pos + 1 >= order.length) { done = true; paint(); } else go(1); }, 220);
  }
  function summary() {
    saveScore(keyOf(c, { id: "FC" }), known.size, deck.length);
    const left = [...sessLearn];
    area.replaceChildren(el("div", { class: "card st-done" },
      el("div", { class: "st-big" }, left.length ? "Nice work! 💪" : "You know them all! 🎉"),
      el("div", { class: "st-stats" }, el("div", { class: "st-stat ok" }, el("b", {}, String(sessKnow.size)), "Know"), el("div", { class: "st-stat bad" }, el("b", {}, String(left.length)), "Still learning")),
      el("div", { class: "fl-tools" },
        left.length ? el("button", { class: "btn primary", onclick: () => { order = shuffle(left); pos = 0; flipped = false; done = false; sessLearn = new Set(); sessKnow = new Set(); build(); } }, `Keep reviewing ${left.length} word${left.length > 1 ? "s" : ""}`) : null,
        el("button", { class: "btn", onclick: () => { order = deck.map((_, i) => i); pos = 0; flipped = false; done = false; sessLearn = new Set(); sessKnow = new Set(); build(); } }, "Restart flashcards"),
        el("a", { class: "btn", href: `#/fc/${c.n}/learn` }, "🎯 Try Learn"))), termList());
  }
  const tog = (label, get, set) => { const b = el("button", { class: "chip" + (get() ? " on" : "") }, label); b.onclick = () => { set(!get()); b.classList.toggle("on", get()); }; return b; };
  function build() {
    tools.replaceChildren(
      el("button", { class: "chip", onclick: () => { order = shuffle(order); pos = 0; flipped = false; paint(); toast("Shuffled 🔀"); } }, "🔀 Shuffle"),
      tog("Show English first", () => enFirst, (v) => { enFirst = v; store.set("vs_enfirst", v); flipped = false; paint(); }),
      tog("🔊 Auto-play audio", () => autoPlay, (v) => { autoPlay = v; store.set("vs_auto", v); }),
      tog("Track progress", () => track, (v) => { track = v; store.set("vs_track", v); paint(); }));
    area.replaceChildren(bar, card, navRow, tools, el("p", { class: "muted st-hint" }, "Click the card or press Space to flip · ← → to move" + (track ? " · ✗ / ✓ to sort the word" : "")), termList());
    paint();
  }
  document.onkeydown = (e) => {
    if (!location.hash.startsWith(`#/fc/${c.n}`) || done || /INPUT|TEXTAREA/.test(document.activeElement.tagName)) return;
    if (e.key === " ") { e.preventDefault(); flip(); }
    else if (e.key === "ArrowRight") track ? mark(true) : go(1);
    else if (e.key === "ArrowLeft") track ? mark(false) : go(-1);
  };
  function termList() {
    const kn = getKnown();
    return el("div", { class: "st-terms" }, el("h2", {}, `Terms in this set (${deck.length})`),
      ...deck.map((w, i) => el("div", { class: "st-term" + (kn.has(i) ? " known" : "") },
        el("div", { class: "st-tar" }, arSpan(w.ar), sayBtn(w.ar)), el("div", { class: "st-ten" }, w.en), el("div", { class: "st-tex" }, w.ex ? arSpan(w.ex) : ""))));
  }
  build();
}

/* ---- Learn ---- */
function modeLearn(area, c, deck) {
  let typing = store.get("vs_learntype", true);
  const lvl = deck.map(() => 0); let round = [], qi = 0, roundNo = 0, correct = 0, asked = 0;
  const target = () => (typing ? 2 : 1);
  const mastered = () => lvl.filter((l) => l >= target()).length;
  const prog = el("div", { class: "lr-prog" });
  const box = el("div", { class: "card lr-box" });
  function paintProg() {
    const m = mastered(), f = lvl.filter((l) => l > 0 && l < target()).length;
    prog.replaceChildren(el("div", { class: "lr-seg" }, el("span", { class: "lr-dot new" }), `Not studied ${deck.length - m - f}`),
      el("div", { class: "lr-seg" }, el("span", { class: "lr-dot fam" }), `Learning ${f}`),
      el("div", { class: "lr-seg" }, el("span", { class: "lr-dot mas" }), `Mastered ${m}`),
      el("div", { class: "st-bar" }, el("i", { style: `width:${Math.round(100 * m / deck.length)}%` })));
  }
  function newRound() {
    const pool = deck.map((_, i) => i).filter((i) => lvl[i] < target());
    if (!pool.length) return finish();
    roundNo++; round = shuffle(pool).slice(0, 7); qi = 0; ask();
  }
  function ask() {
    paintProg();
    if (qi >= round.length) return endRound();
    const i = round[qi], w = deck[i];
    if (lvl[i] === 0 || !typing) {
      const arPrompt = Math.random() < 0.6;
      const opts = shuffle([w, ...pickOthers(deck, w, 3, arPrompt ? "en" : "ar")]);
      const prompt = arPrompt ? el("div", { class: "lr-prompt" }, el("div", { class: "fl-tag" }, "Term"), arSpan(w.ar, "lr-ar"), sayBtn(w.ar)) : el("div", { class: "lr-prompt" }, el("div", { class: "fl-tag" }, "Meaning"), el("div", { class: "lr-en" }, w.en));
      if (arPrompt) sayWord(w.ar);
      const grid = el("div", { class: "lr-opts" });
      opts.forEach((o, k) => grid.append(el("button", { class: "lr-opt", onclick: (e) => answer(o === w, e.currentTarget) }, el("span", { class: "lr-k" }, String(k + 1)), arPrompt ? el("span", {}, o.en) : arSpan(o.ar))));
      box.replaceChildren(prompt, el("div", { class: "muted lr-sub" }, arPrompt ? "Choose the meaning" : "Choose the Arabic word"), grid);
      function answer(ok, btn) {
        if (box.dataset.locked) return; box.dataset.locked = "1"; asked++;
        [...grid.children].forEach((b, k) => { if (opts[k] === w) b.classList.add("right"); });
        if (!ok) btn.classList.add("wrong");
        result(ok, i);
      }
    } else {
      const inp = el("input", { class: "ans lr-input", placeholder: "اكتب بالعربية · Type the Arabic", autocomplete: "off" });
      const prompt = el("div", { class: "lr-prompt" }, el("div", { class: "fl-tag" }, "Meaning"), el("div", { class: "lr-en" }, w.en));
      const form = el("form", { class: "lr-form", onsubmit: (e) => { e.preventDefault(); if (box.dataset.locked) return; box.dataset.locked = "1"; asked++; const ok = arOk(inp.value, w.ar); inp.classList.add(ok ? "right" : "wrong"); result(ok, i, true); } },
        inp, el("div", { class: "lr-row" }, el("button", { type: "button", class: "btn ghost", onclick: () => { if (box.dataset.locked) return; box.dataset.locked = "1"; asked++; result(false, i, true); } }, "Don't know?"), el("button", { class: "btn primary" }, "Answer")));
      box.replaceChildren(prompt, el("div", { class: "muted lr-sub" }, "Write the Arabic word (vowel marks are optional)"), form);
      attachKB(inp); inp.focus();
    }
    delete box.dataset.locked;
  }
  function result(ok, i, written) {
    const w = deck[i];
    if (ok) { correct++; lvl[i] = Math.min(lvl[i] + 1, 2); } else lvl[i] = 0;
    sayWord(w.ar);
    const fb = el("div", { class: "lr-fb " + (ok ? "ok" : "bad") },
      el("b", {}, ok ? ["Great job! 👏", "You've got it! ✨", "Correct! 🎉"][Math.floor(Math.random() * 3)] : "Not quite — study this one:"),
      ok && !written ? null : el("div", { class: "lr-ans" }, arSpan(w.ar, "lr-ar"), el("span", {}, " = " + w.en)),
      w.ex ? el("div", { class: "lr-ex" }, arSpan(w.ex)) : null,
      el("button", { class: "btn primary", onclick: () => { qi++; ask(); } }, "Continue →"));
    box.append(fb); paintProg();
    fb.querySelector("button").focus();
  }
  function endRound() {
    box.replaceChildren(el("div", { class: "st-big" }, `Round ${roundNo} done!`),
      el("p", {}, `${mastered()} of ${deck.length} words mastered.`),
      el("button", { class: "btn primary", onclick: newRound }, "Continue to next round →"));
  }
  function finish() {
    saveScore(keyOf(c, { id: "FC-learn" }), correct, asked || 1);
    box.replaceChildren(el("div", { class: "st-big" }, "🏆 You've mastered all the words!"),
      el("p", {}, `${correct} correct out of ${asked} answers.`),
      el("div", { class: "fl-tools" }, el("button", { class: "btn primary", onclick: () => modeLearn(area, c, deck) }, "Learn again"), el("a", { class: "btn", href: `#/fc/${c.n}/test` }, "📝 Take a test")));
  }
  const opt = el("label", { class: "chip" + (typing ? " on" : "") }, "✍️ Include writing questions");
  opt.onclick = () => { typing = !typing; store.set("vs_learntype", typing); modeLearn(area, c, deck); };
  area.replaceChildren(el("div", { class: "fl-tools left" }, opt), prog, box);
  document.onkeydown = (e) => { if (/^[1-4]$/.test(e.key) && !/INPUT/.test(document.activeElement.tagName)) { const b = box.querySelectorAll(".lr-opt")[+e.key - 1]; b && b.click(); } };
  newRound();
}

/* ---- Test ---- */
function modeTest(area, c, deck) {
  const N = Math.min(deck.length, 20);
  let cnt = Math.min(N, 12), types = store.get("vs_testtypes", { tf: true, mc: true, wr: true });
  function setup() {
    const t = (k, label) => { const b = el("button", { class: "chip" + (types[k] ? " on" : "") }, label); b.onclick = () => { types[k] = !types[k]; if (!types.tf && !types.mc && !types.wr) types[k] = true; store.set("vs_testtypes", types); setup(); }; return b; };
    const sel = el("select", { class: "ts-sel", onchange: (e) => (cnt = +e.target.value) }, ...[5, 10, 12, 15, 20, deck.length].filter((v, i, a) => v <= deck.length && a.indexOf(v) === i).map((v) => { const o = el("option", { value: v }, String(v)); if (v === cnt) o.selected = true; return o; }));
    area.replaceChildren(el("div", { class: "card ts-setup" }, el("h2", {}, "Set up your test"),
      el("div", { class: "ts-line" }, el("span", {}, "Questions "), sel, el("span", { class: "muted" }, ` (max ${deck.length})`)),
      el("div", { class: "ts-line" }, el("span", {}, "Question types "), t("tf", "True / False"), t("mc", "Multiple choice"), t("wr", "Written")),
      el("button", { class: "btn primary", onclick: start }, "Start test")));
  }
  function start() {
    const ks = Object.keys(types).filter((k) => types[k]);
    const picks = shuffle(deck).slice(0, cnt);
    const qs = picks.map((w, i) => ({ w, type: ks[i % ks.length] }));
    const order = ["tf", "mc", "wr"]; qs.sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));
    const checks = [];
    const body = el("div", { class: "ts-list" });
    const sec = { tf: "True or False", mc: "Multiple choice", wr: "Written" }; let last = "";
    qs.forEach((q, k) => {
      if (q.type !== last) { last = q.type; body.append(el("h3", { class: "ts-sec" }, sec[q.type])); }
      const card = el("div", { class: "card ts-q" }, el("div", { class: "ts-num" }, `${k + 1} of ${qs.length}`));
      if (q.type === "tf") {
        const isTrue = Math.random() < 0.5; const shown = isTrue ? q.w : pickOthers(deck, q.w, 1, "en")[0];
        let val = null; const bs = [["True", true], ["False", false]].map(([l, v]) => { const b = el("button", { class: "lr-opt", onclick: () => { val = v; bs.forEach((x) => x.classList.remove("pick")); b.classList.add("pick"); } }, l); return b; });
        card.append(el("div", { class: "ts-pair" }, el("div", {}, el("div", { class: "fl-tag" }, "Term"), arSpan(q.w.ar, "lr-ar"), sayBtn(q.w.ar)), el("div", {}, el("div", { class: "fl-tag" }, "Meaning"), el("div", { class: "lr-en" }, shown.en))), el("div", { class: "lr-opts two" }, ...bs));
        checks.push(() => { const ok = val === isTrue; bs.forEach((b, j) => { if ((j === 0) === isTrue) b.classList.add("right"); else if (b.classList.contains("pick")) b.classList.add("wrong"); }); if (!isTrue) card.append(el("div", { class: "ts-fix" }, "Correct meaning: " + q.w.en)); return ok; });
      } else if (q.type === "mc") {
        const opts = shuffle([q.w, ...pickOthers(deck, q.w, 3, "en")]); let val = null;
        const bs = opts.map((o) => { const b = el("button", { class: "lr-opt", onclick: () => { val = o; bs.forEach((x) => x.classList.remove("pick")); b.classList.add("pick"); } }, o.en); return b; });
        card.append(el("div", { class: "lr-prompt" }, arSpan(q.w.ar, "lr-ar"), sayBtn(q.w.ar)), el("div", { class: "lr-opts" }, ...bs));
        checks.push(() => { bs.forEach((b, j) => { if (opts[j] === q.w) b.classList.add("right"); else if (b.classList.contains("pick")) b.classList.add("wrong"); }); return val === q.w; });
      } else {
        const inp = el("input", { class: "ans lr-input", placeholder: "اكتب بالعربية", autocomplete: "off" });
        card.append(el("div", { class: "lr-prompt" }, el("div", { class: "fl-tag" }, "Meaning"), el("div", { class: "lr-en" }, q.w.en)), inp);
        checks.push(() => { const ok = arOk(inp.value, q.w.ar); inp.classList.add(ok ? "right" : "wrong"); if (!ok) card.append(el("div", { class: "ts-fix" }, "Answer: ", arSpan(q.w.ar))); inp.disabled = true; return ok; });
      }
      body.append(card);
    });
    const res = el("div");
    const submit = el("button", { class: "btn primary big" }, "Submit test");
    submit.onclick = () => {
      let g = 0; checks.forEach((f) => { if (f()) g++; }); submit.remove();
      area.querySelectorAll(".lr-opt").forEach((b) => (b.disabled = true));
      const pct = Math.round(100 * g / qs.length);
      saveScore(keyOf(c, { id: "FC-test" }), g, qs.length);
      res.replaceChildren(el("div", { class: "card st-done" }, el("div", { class: "st-big" }, `${pct}%  ${pct >= 90 ? "🌟" : pct >= 70 ? "👍" : "💪"}`), el("p", {}, `${g} of ${qs.length} correct`),
        el("div", { class: "fl-tools" }, el("button", { class: "btn primary", onclick: start }, "New test"), el("a", { class: "btn", href: `#/fc/${c.n}/learn` }, "🎯 Practise with Learn"))));
      area.prepend(res); window.scrollTo(0, 0);
    };
    area.replaceChildren(res, body, submit);
    area.querySelectorAll("input.ans").forEach(attachKB);
  }
  setup();
}

/* ---- Match ---- */
function modeMatch(area, c, deck) {
  const best = store.get("vs_matchbest", {})[c.n];
  const intro = el("div", { class: "card st-done" }, el("div", { class: "st-big" }, "🧩 Match"),
    el("p", {}, "Match each Arabic word with its meaning. Tap one card, then its partner. Go as fast as you can — a wrong match adds 1 second!"),
    best ? el("p", { class: "muted" }, `Your best time: ${best.toFixed(1)} s`) : null,
    el("button", { class: "btn primary big", onclick: play }, "Start game"));
  area.replaceChildren(intro);
  function play() {
    const pairs = shuffle(deck).slice(0, 6);
    const tiles = shuffle(pairs.flatMap((w, i) => [{ i, ar: true, w }, { i, ar: false, w }]));
    let sel = null, left = pairs.length, t0 = performance.now(), pen = 0, raf;
    const timer = el("div", { class: "mt-timer" }, "0.0");
    const grid = el("div", { class: "mt-grid" });
    const tick = () => { timer.textContent = ((performance.now() - t0) / 1000 + pen).toFixed(1); raf = requestAnimationFrame(tick); };
    tiles.forEach((t) => {
      const b = el("button", { class: "mt-tile" }, t.ar ? arSpan(t.w.ar) : el("span", {}, t.w.en));
      b.onclick = () => {
        if (b.classList.contains("gone")) return;
        if (t.ar) sayWord(t.w.ar);
        if (!sel) { sel = { t, b }; b.classList.add("sel"); return; }
        if (sel.b === b) { b.classList.remove("sel"); sel = null; return; }
        if (sel.t.i === t.i && sel.t.ar !== t.ar) {
          [sel.b, b].forEach((x) => { x.classList.remove("sel"); x.classList.add("ok"); setTimeout(() => x.classList.add("gone"), 250); });
          sel = null; left--;
          if (!left) { cancelAnimationFrame(raf); const tm = (performance.now() - t0) / 1000 + pen; const bs = store.get("vs_matchbest", {}); const nb = !bs[c.n] || tm < bs[c.n]; if (nb) { bs[c.n] = tm; store.set("vs_matchbest", bs); }
            saveScore(keyOf(c, { id: "FC-match" }), 1, 1);
            setTimeout(() => area.replaceChildren(el("div", { class: "card st-done" }, el("div", { class: "st-big" }, `⏱ ${tm.toFixed(1)} seconds`), el("p", {}, nb ? "🎉 New best time!" : `Best: ${bs[c.n].toFixed(1)} s`), el("button", { class: "btn primary big", onclick: play }, "Play again"))), 350); }
        } else {
          pen += 1; const a = sel.b; [a, b].forEach((x) => { x.classList.remove("sel"); x.classList.add("bad"); setTimeout(() => x.classList.remove("bad"), 450); }); sel = null;
        }
      };
      grid.append(b);
    });
    area.replaceChildren(el("div", { class: "mt-top" }, timer, el("button", { class: "chip", onclick: () => { cancelAnimationFrame(raf); play(); } }, "↺ Restart")), grid);
    tick();
  }
}

/* ---- Listen & Write ---- */
function modeSpell(area, c, deck) {
  const list = shuffle(deck.filter((w) => clipFor(w.ar)));
  let k = 0, g = 0;
  const box = el("div", { class: "card lr-box" });
  area.replaceChildren(el("p", { class: "muted" }, "Listen to the word, then write it in Arabic. Vowel marks are optional."), box);
  function q() {
    if (k >= list.length) { saveScore(keyOf(c, { id: "FC-spell" }), g, list.length); return box.replaceChildren(el("div", { class: "st-big" }, `${g} / ${list.length} correct`), el("button", { class: "btn primary", onclick: () => modeSpell(area, c, deck) }, "Play again")); }
    const w = list[k]; let showEn = false;
    const inp = el("input", { class: "ans lr-input", placeholder: "اكتب ما تسمع", autocomplete: "off" });
    const hint = el("div", { class: "muted" });
    const form = el("form", { class: "lr-form", onsubmit: (e) => { e.preventDefault(); if (inp.disabled) return; inp.disabled = true; const ok = arOk(inp.value, w.ar); if (ok) g++; inp.classList.add(ok ? "right" : "wrong");
      form.append(el("div", { class: "lr-fb " + (ok ? "ok" : "bad") }, el("b", {}, ok ? "Correct! 🎉" : "The answer:"), el("div", { class: "lr-ans" }, arSpan(w.ar, "lr-ar"), el("span", {}, " = " + w.en)), el("button", { type: "button", class: "btn primary", onclick: () => { k++; q(); } }, "Next →"))); form.querySelector(".lr-fb button").focus(); } },
      inp, el("div", { class: "lr-row" }, el("button", { type: "button", class: "btn ghost", onclick: () => { showEn = !showEn; hint.textContent = showEn ? "Hint: " + w.en : ""; } }, "💡 Hint"), el("button", { class: "btn primary" }, "Check")));
    box.replaceChildren(el("div", { class: "ts-num" }, `${k + 1} of ${list.length}`), el("div", { class: "lr-prompt" }, el("button", { class: "btn sp-play", onclick: () => sayWord(w.ar) }, "🔊 Play the word")), hint, form);
    attachKB(inp); sayWord(w.ar); inp.focus();
  }
  q();
}

/* ---- Word Drop ---- */
function modeDrop(area, c, deck) {
  const best = store.get("vs_dropbest", {})[c.n] || 0;
  area.replaceChildren(el("div", { class: "card st-done" }, el("div", { class: "st-big" }, "🌠 Word Drop"),
    el("p", {}, "Arabic words fall from the sky. Choose the right meaning before each word reaches the ground! You have 3 lives, and the words fall faster as your score goes up."),
    best ? el("p", { class: "muted" }, `Your best score: ${best}`) : null,
    el("button", { class: "btn primary big", onclick: play }, "Start game")));
  function play() {
    let score = 0, lives = 3, y = 0, speed = 0, cur = null, raf = null, last = 0, stopped = false, wait = false;
    const sky = el("div", { class: "dr-sky" }); const word = el("div", { class: "dr-word" });
    const hud = el("div", { class: "dr-hud" }); const opts = el("div", { class: "lr-opts dr-opts" });
    sky.append(word, el("div", { class: "dr-ground" }));
    area.replaceChildren(hud, sky, opts);
    const stop = () => { stopped = true; cancelAnimationFrame(raf); };
    window.__dropStop = stop;
    const paintHud = () => hud.replaceChildren(el("span", {}, `⭐ ${score}`), el("span", {}, "❤️".repeat(lives) + "🤍".repeat(3 - lives)));
    function next() {
      if (stopped) return;
      cur = deck[Math.floor(Math.random() * deck.length)]; y = 0; speed = 0.09 + score * 0.006; wait = false;
      word.replaceChildren(arSpan(cur.ar)); word.className = "dr-word"; word.style.left = (8 + Math.random() * 52) + "%";
      const o = shuffle([cur, ...pickOthers(deck, cur, 3, "en")]);
      opts.replaceChildren(...o.map((x) => el("button", { class: "lr-opt", onclick: (e) => pick(x, e.currentTarget, o) }, x.en)));
      paintHud(); last = performance.now(); raf = requestAnimationFrame(fall);
    }
    function fall(t) {
      if (stopped) return; const dt = Math.min(50, t - last); last = t; y += speed * dt / 10;
      word.style.top = y + "%";
      if (y >= 78) return miss(null);
      raf = requestAnimationFrame(fall);
    }
    function pick(x, b, o) {
      if (wait) return; wait = true; cancelAnimationFrame(raf);
      if (x === cur) { score++; b.classList.add("right"); word.classList.add("pop"); sayWord(cur.ar); setTimeout(next, 450); }
      else { b.classList.add("wrong"); miss(o); }
    }
    function miss() {
      wait = true; cancelAnimationFrame(raf); lives--; word.classList.add("hit");
      [...opts.children].forEach((bb) => { if (bb.textContent === cur.en) bb.classList.add("right"); });
      paintHud(); sayWord(cur.ar);
      if (lives <= 0) return setTimeout(over, 900);
      setTimeout(next, 1100);
    }
    function over() {
      stop(); const bs = store.get("vs_dropbest", {}); const nb = score > (bs[c.n] || 0); if (nb) { bs[c.n] = score; store.set("vs_dropbest", bs); }
      saveScore(keyOf(c, { id: "FC-drop" }), 1, 1);
      area.replaceChildren(el("div", { class: "card st-done" }, el("div", { class: "st-big" }, `Game over — ⭐ ${score}`), el("p", {}, nb ? "🎉 New high score!" : `High score: ${bs[c.n]}`), el("button", { class: "btn primary big", onclick: play }, "Play again")));
    }
    next();
  }
}

/* ---------------- activity page ---------------- */
function activityPage(n, id, kind) {
  const c = chap(n); if (!c) return home();
  const list = kind === "g" ? c.games : c.acts; const idx = list.findIndex((a) => a.id === id); const a = list[idx]; if (!a) return chapterPage(n);
  AU.pause(); window.__mute = !!a.noAudio; window.__cur = { n: c.n, id: a.id, title: a.title, kind, stage: a.stage };
  const scorers = []; const body = el("div");
  const head = [el("div", { class: "chnum" }, `${{ rec: "Step 1 · Recognize", prac: "Step 2 · Practice", game: "Step 3 · Play", story: "The Story" }[a.stage] || "Activity"} · ${a.id}`), el("h1", {}, a.title)];
  if (a.titleAr) head.push(el("div", { class: "chtitle-ar", style: "text-align:left" }, a.titleAr));
  const meta = [a.skill, a.format !== "Game" ? a.format : null, a.mins ? `about ${a.mins} min` : null].filter(Boolean).join(" · ");
  if (meta) head.push(el("div", { class: "meta" }, meta));
  if (a.instr) head.push(el("div", { class: "instr" }, ...splitMixed(a.instr)));
  if (a.how) head.push(el("details", {}, el("summary", { class: "muted" }, "How to play"), el("p", {}, a.how)));
  if (a.audio && a.audio.video) head.push(videoPlayer(a.audio.video, a.audio.khalid ? "🎬 Khalid’s story · قِصّة خالِد" : "🎬 Maha’s story · قِصّة مَها"));
  else if (a.audio && !a.audio.segs) head.push(player(a.audio.src, a.audio.khalid ? "🎬 Khalid’s story · قِصّة خالِد" : a.audio.maha ? "🎬 Maha’s story · قِصّة مَها" : a.audio.story ? "Chapter story" : "Listen"));
  if (a.audio && a.audio.segs) head.push(player(a.audio.src, "Whole recording"));
  let sec = null;
  a.parts.forEach((p) => {
    if (p.section && p.section !== sec) { sec = p.section; body.append(el("div", { class: "sec" }, sec)); }
    const r = RENDER[p.type]; if (!r) return;
    const box = el("div", { class: "part" }); body.append(box);
    const sc = r(box, p, a, c); if (sc) scorers.push(sc);
  });
  const scoreEl = el("span", { class: "score" });
  const checkable = scorers.filter((s) => s.check);
  const checkAll = () => {
    let g = 0, t = 0; checkable.forEach((s) => { const [x, y] = s.check(); g += x; t += y; });
    scoreEl.textContent = `Score: ${g} / ${t}`; saveScore(keyOf(c, a), g, t);
    if (t && g === t) toast("Excellent! مُمْتاز 🎉");
  };
  const actions = el("div", { class: "actions" });
  if (checkable.length) actions.append(el("button", { class: "btn primary", onclick: checkAll }, "Check my answers"));
  actions.append(el("button", { class: "btn", onclick: () => activityPage(n, id, kind) }, "↺ Start again"), scoreEl);
  window.__reportScore = (g, t) => { scoreEl.textContent = `Score: ${g} / ${t}`; saveScore(keyOf(c, a), g, t); };
  if (!checkable.length && !scorers.some((s) => s.self)) actions.append(el("button", { class: "btn", onclick: () => { saveScore(keyOf(c, a), 1, 1); toast("Marked as done ✓"); } }, "Mark as done"));
  const prev = list[idx - 1], next = list[idx + 1];
  const nav = el("div", { class: "nav2" },
    prev ? el("a", { class: "btn link", href: `#/${kind}/${n}/${encodeURIComponent(prev.id)}` }, "← " + prev.id) : el("span"),
    el("a", { class: "btn link", href: `#/ch/${n}` }, "All of Chapter " + n),
    next ? el("a", { class: "btn link primary", href: `#/${kind}/${n}/${encodeURIComponent(next.id)}` }, next.id + " →") :
      el("span"));
  body.querySelectorAll("input.ans").forEach(attachKB);
  shell([" › ", el("a", { href: `#/ch/${n}` }, `Chapter ${c.n}`), " › ", a.id], ...head, body, actions, nav);
}
function splitMixed(t) { return [txt(t)]; }

/* ---------------- renderers ---------------- */
const RENDER = {};
const qline = (q, i) => {
  const m = /^\(([^)]*[A-Za-z][^)]*)\)\s*(.+)$/.exec(String(q || ""));
  if (m && isAr(m[2])) return el("div", { class: "q cueq" }, i != null ? el("span", { class: "num" }, i + 1) : null, " ", el("span", { class: "cue" }, m[1]), el("div", { class: "cue-ar" }, m[2]));
  return el("div", { class: "q" + (isAr(q) ? "" : " en") }, i != null ? el("span", { class: "num" }, i + 1) : null, " ", q);
};

function mcItem(it, i, onAnswer, opts = {}) {
  const box = el("div", { class: "item" });
  const o = shuffle(it.o); let answered = false, first = null;
  const fb = el("div", { class: "fb" });
  const btns = o.map((x) => el("button", { class: "btn" + (isAr(x) ? " ar" : ""), onclick: (e) => {
    if (answered) return;
    const ok = x === it.a; if (first == null) { first = ok; box.dataset.pick = x + (ok ? " ✓" : " ✗"); }
    if (ok || opts.reveal !== false) {
      answered = true;
      btns.forEach((b) => { if (b.textContent === it.a) b.classList.add("ok"); else if (b === e.target) b.classList.add("bad"); else b.classList.add("dim"); });
      fb.replaceChildren(ok ? el("span", {}, "✓ Correct!") : el("span", {}, "✗ The answer is ", txt(it.a)), it.why ? el("span", { class: "muted" }, "  — " + it.why) : "");
      fb.className = "fb " + (ok ? "ok" : "bad");
      onAnswer && onAnswer(ok);
    }
  } }, x));
  if (it.wedge) box.append(el("span", { class: "pill" }, it.wedge));
  box.append(qline(it.q, opts.noNum ? null : i), el("div", { class: "opts" }, ...btns), fb);
  box.result = () => first === true;
  box.answered = () => answered;
  return box;
}
RENDER.mc = (root, p) => {
  const boxes = p.items.map((it, i) => mcItem(it, i));
  root.append(...boxes);
  return { check: () => [boxes.filter((b) => b.result()).length, boxes.length] };
};
RENDER.listenpick = (root, p, a) => {
  const boxes = p.items.map((it, i) => { const b = mcItem({ q: "", o: it.o, a: it.a }, i); const sb = segBtn(a, i); b.firstChild.prepend(sb || ""); if (!sb) b.firstChild.append(el("span", { class: "muted", style: "font-size:15px" }, " (word " + (i + 1) + " in the recording)")); return b; });
  root.append(...boxes);
  return { check: () => [boxes.filter((b) => b.result()).length, boxes.length] };
};
RENDER.picture = (root, p, a) => {
  const pics = p.items.map((x) => x.pic);
  const boxes = p.items.map((it, i) => {
    const b = mcItem({ q: "", o: pics, a: it.pic }, i);
    const sb = segBtn(a, i); b.firstChild.prepend(sb || el("button", { class: "play", onclick: () => sayWord(it.w) }, "▶"));
    b.querySelectorAll(".btn").forEach((x) => (x.style.fontSize = "28px"));
    return b;
  });
  root.append(...boxes);
  return { check: () => [boxes.filter((b) => b.result()).length, boxes.length] };
};
RENDER.tf = (root, p) => {
  const res = p.items.map((it, i) => {
    let first = null; const fb = el("div", { class: "fb" });
    const mk = (val, label) => el("button", { class: "btn", onclick: (e) => {
      if (first != null) return; first = val === it.a;
      e.target.classList.add(first ? "ok" : "bad");
      fb.className = "fb " + (first ? "ok" : "bad");
      fb.replaceChildren(first ? "✓ Correct! " : "✗ Not quite. ", it.a ? "It's true." : el("span", {}, "It's false", it.fix ? ": " : ".", it.fix ? txt(it.fix) : ""));
    } }, label);
    const box = el("div", { class: "item" }, qline(it.s, i), el("div", { class: "opts", style: "direction:ltr;justify-content:flex-start" }, mk(true, "✓ True  صَحّ"), mk(false, "✗ False  خَطَأ")), fb);
    root.append(box); return () => first === true;
  });
  return { check: () => [res.filter((f) => f()).length, res.length] };
};
RENDER.type = (root, p, a) => {
  const res = p.items.map((it, i) => {
    const inp = el("input", { class: "ans", dir: "rtl", lang: "ar", placeholder: "اُكْتُب هُنا" }); const fb = el("div", { class: "fb" });
    const box = el("div", { class: "item" }, qline(it.q || "", it.q ? i : null), inp, fb);
    if (!it.q) box.firstChild.append(segBtn(a, i) || "", el("span", { class: "num" }, i + 1));
    root.append(box);
    return () => {
      const ok = it.a.some((x) => norm(x) === norm(inp.value) || norm(x).replace(/^ال/, "") === norm(inp.value).replace(/^ال/, "") && norm(inp.value).length > 2);
      inp.style.borderColor = ok ? "var(--ok)" : "var(--bad)";
      fb.className = "fb " + (ok ? "ok" : "bad"); fb.replaceChildren(ok ? "✓" : el("span", {}, "✗ Answer: ", txt(it.a.join(" / "))));
      return ok;
    };
  });
  return { check: () => [res.filter((f) => f()).length, res.length] };
};
RENDER.dictation = (root, p, a) => RENDER.type(root, { items: p.items.map((x) => ({ q: "", a: x.a })) }, a);
RENDER.gap = (root, p) => {
  const bank = p.bank && p.bank.length ? p.bank : [...new Set(p.items.map((x) => x.a))];
  root.append(el("div", { class: "chips" }, ...bank.map((w) => el("span", { class: "chip" }, w))));
  const res = p.items.map((it, i) => {
    const sel = el("select", { class: "ans" }, el("option", { value: "" }, "—"), ...shuffle(bank).map((w) => el("option", { value: w }, w)));
    const fb = el("div", { class: "fb" });
    root.append(el("div", { class: "item" }, qline(it.q, i), sel, fb));
    return () => { const ok = norm(sel.value) === norm(it.a); sel.style.borderColor = ok ? "var(--ok)" : "var(--bad)"; fb.className = "fb " + (ok ? "ok" : "bad"); fb.replaceChildren(ok ? "✓" : el("span", {}, "✗ ", txt(it.a))); return ok; };
  });
  return { check: () => [res.filter((f) => f()).length, res.length] };
};
RENDER.gaptext = (root, p) => {
  const bank = p.bank && p.bank.length ? p.bank : p.answers;
  root.append(el("div", { class: "chips" }, ...bank.map((w) => el("span", { class: "chip" }, w))));
  const sels = [];
  const div = el("div", { class: "item gaptext" });
  p.text.split(/\((\d+)\)_+/).forEach((seg, k) => {
    if (k % 2 === 0) div.append(seg);
    else { const s = el("select", {}, el("option", { value: "" }, "(" + seg + ")"), ...shuffle(bank).map((w) => el("option", { value: w }, w))); sels.push(s); div.append(s); }
  });
  root.append(div);
  return { check: () => { let g = 0; sels.forEach((s, i) => { const ok = norm(s.value) === norm(p.answers[i]); if (ok) g++; s.style.background = ok ? "var(--okbg)" : "var(--badbg)"; if (!ok) s.title = p.answers[i]; }); return [g, sels.length]; } };
};
function display(root, p) {
  if (p.title) root.append(el("div", { class: "ptitle" }, p.title));
  if (p.type === "passage") root.append(el("div", { class: "passage" }, p.text));
  if (p.type === "text") root.append(el("p", {}, txt(p.text)));
  if (p.type === "chat") { const first = p.rows[0][0]; root.append(el("div", { class: "chat" }, ...p.rows.map((r) => el("div", { class: "bubble " + (r[0] === first ? "l" : "r") }, el("b", {}, r[0]), r[1])))); }
  if (p.type === "cards") root.append(el("table", { class: "cards" }, ...p.rows.map((r) => el("tr", {}, ...r.map((cc) => el("td", {}, cc))))));
}
RENDER.passage = RENDER.text = RENDER.chat = RENDER.cards = (root, p) => { display(root, p); };

RENDER.memory = (root, p) => {
  const cards = shuffle(p.pairs.flatMap((pr, i) => [{ t: pr[0], k: i }, { t: pr[1], k: i }]));
  let open = [], moves = 0, got = 0; const info = el("div", { class: "muted" }, "Moves: 0");
  const grid = el("div", { class: "mem" }, ...cards.map((cd) => {
    const b = el("button", { class: "c" }, "؟");
    b.onclick = () => {
      if (b.classList.contains("up") || b.classList.contains("got") || open.length === 2) return;
      b.classList.add("up"); b.replaceChildren(txt(cd.t)); open.push([b, cd]);
      if (open.length === 2) {
        moves++; info.textContent = "Moves: " + moves;
        const [x, y] = open;
        if (x[1].k === y[1].k) { x[0].className = y[0].className = "c got"; open = []; got++; { const pr = p.pairs[x[1].k]; const w = isAr(pr[0]) ? pr[0] : pr[1]; if (isAr(w)) sayWord(w); } if (got === p.pairs.length) { info.textContent = `Done in ${moves} moves! ` + (moves <= p.pairs.length + 4 ? "⭐⭐⭐" : moves <= p.pairs.length + 10 ? "⭐⭐" : "⭐"); window.__reportScore(Math.min(p.pairs.length, Math.max(1, p.pairs.length * 2 - moves + 4)), p.pairs.length); } }
        else setTimeout(() => { x[0].className = y[0].className = "c"; x[0].textContent = y[0].textContent = "؟"; open = []; }, 900);
      }
    };
    return b;
  }));
  root.append(info, grid);
  return { self: true };
};
RENDER.match = (root, p) => {
  const right = shuffle(p.pairs.map((x, i) => ({ t: x[1], k: i })));
  const colors = ["#bd582c", "#e48312", "#865640", "#2f7d4f", "#3b6ea8", "#8a4fa3", "#a33b5c", "#4f8a83", "#6a6a2a", "#2a5a6a", "#9a5a1a", "#555"];
  let selL = null; const link = {};
  const L = p.pairs.map((x, i) => el("button", { class: "mcard" + (isAr(x[0]) ? "" : " en"), onclick: () => { L.forEach((b) => b.classList.remove("sel")); selL = i; L[i].classList.add("sel"); } }, x[0]));
  const R = right.map((r, j) => el("button", { class: "mcard" + (isAr(r.t) ? "" : " en"), onclick: () => {
    if (selL == null) return toast("Tap a card in the first column first");
    for (const k in link) if (link[k] === j) delete link[k];
    link[selL] = j; paint(); selL = null; L.forEach((b) => b.classList.remove("sel"));
  } }, r.t));
  function paint() { L.forEach((b, i) => { b.querySelector(".tag")?.remove(); b.style.borderColor = ""; }); R.forEach((b) => { b.querySelector(".tag")?.remove(); b.style.borderColor = ""; });
    Object.entries(link).forEach(([i, j], n) => { const col = colors[i % colors.length]; [L[i], R[j]].forEach((b) => { b.style.borderColor = col; b.prepend(el("span", { class: "tag", style: "background:" + col }, +i + 1)); }); }); }
  root.append(el("p", { class: "muted" }, "Tap a card in the first column, then its partner in the second column."), el("div", { class: "match" }, el("div", { class: "col" }, ...L), el("div", { class: "col" }, ...R)));
  return { check: () => { let g = 0; L.forEach((b, i) => { const ok = link[i] != null && right[link[i]].k === i; if (ok) g++; b.classList.toggle("ok", ok); b.classList.toggle("bad", !ok); }); return [g, L.length]; } };
};
/* drag a chip with mouse or finger; a short tap still works as a click */
function dragChip(chip, canDrag, onDrop) {
  chip.style.touchAction = "none";
  chip.addEventListener("pointerdown", (e) => {
    if (e.button > 0 || !canDrag()) return;
    const x0 = e.clientX, y0 = e.clientY; let ghost = null, over = null;
    const move = (ev) => {
      if (!ghost) {
        if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 8) return;
        ghost = chip.cloneNode(true); ghost.classList.add("ghost"); const r = chip.getBoundingClientRect();
        ghost.style.width = r.width + "px"; document.body.append(ghost); chip.classList.add("dragging");
      }
      ghost.style.left = ev.clientX + "px"; ghost.style.top = ev.clientY + "px";
      ghost.style.display = "none"; const t = document.elementFromPoint(ev.clientX, ev.clientY); ghost.style.display = "";
      const b = t && t.closest(".box"); if (b !== over) { over && over.classList.remove("over"); over = b; over && over.classList.add("over"); }
    };
    const up = (ev) => {
      document.removeEventListener("pointermove", move); document.removeEventListener("pointerup", up); document.removeEventListener("pointercancel", up);
      if (!ghost) return; ghost.remove(); chip.classList.remove("dragging"); over && over.classList.remove("over");
      chip.__dragged = true; setTimeout(() => (chip.__dragged = false), 50);
      if (over && ev.type === "pointerup") onDrop(over);
    };
    document.addEventListener("pointermove", move); document.addEventListener("pointerup", up); document.addEventListener("pointercancel", up);
  });
}
RENDER.sort = (root, p) => {
  let sel = null, first = 0, done = 0; const wrong = new Set();
  const pick = (c, w, k) => { pool.querySelectorAll(".chip").forEach((x) => x.classList.remove("sel")); sel = { c, w, k }; c.classList.add("sel"); };
  const chips = shuffle(p.items).map(([w, k]) => {
    const c = el("button", { class: "chip" }, w);
    c.onclick = () => { if (c.__dragged || c.parentNode !== pool || c.disabled) return; pick(c, w, k); sayWord(w); };
    dragChip(c, () => c.parentNode === pool && !c.disabled, (box) => { pick(c, w, k); box.onclick(); });
    return c;
  });
  const pool = el("div", { class: "chips" }, ...chips);
  const boxes = el("div", { class: "boxes", style: `grid-template-columns:repeat(${Math.min(3, p.boxes.length)},1fr)` }, ...p.boxes.map((bx, k) => {
    const inn = el("div", { class: "in" });
    const b = el("div", { class: "box" }, el("h4", {}, txt(bx)), inn);
    b.onclick = () => {
      if (!sel) return toast("Drag a word here (or tap a word first)");
      const cur = sel;
      if (cur.k === k) { cur.c.classList.remove("sel"); cur.c.classList.add("btn", "ok"); inn.append(cur.c); sayWord(cur.w); if (!wrong.has(cur.w)) first++; done++; sel = null; if (done === p.items.length) { window.__reportScore(first, p.items.length); toast(`All sorted! ${first}/${p.items.length} on the first try`); } }
      else { wrong.add(cur.w); cur.c.classList.add("shake"); setTimeout(() => cur.c.classList.remove("shake"), 400); b.classList.add("shake"); setTimeout(() => b.classList.remove("shake"), 400); }
    };
    return b;
  }));
  root.append(el("p", { class: "muted" }, "Drag each word into the box it belongs in (or tap a word, then tap the box)."), pool, boxes);
  return { self: true };
};
function tileGame(root, it, check, opts = {}) {
  const tray = el("div", { class: "tray" }); const pool = el("div", { class: "chips", style: "background:transparent" });
  const tiles = (opts.noShuffle ? it.tiles : shuffle(it.tiles)).map((t) => {
    const b = el("button", { class: "tile" }, t);
    b.onclick = () => { if (b.parentNode === pool) tray.append(b); else pool.append(b); };
    return b;
  });
  pool.append(...tiles);
  root.append(tray, pool);
  return () => [...tray.children].map((b) => b.textContent);
}
RENDER.build = (root, p) => {
  const res = p.items.map((it, i) => {
    const box = el("div", { class: "item" });
    box.append(el("div", { class: "q en" }, el("span", { class: "num" }, i + 1), " ", it.en ? el("strong", {}, it.en) : el("span", { class: "muted" }, "Tap the tiles in order:")));
    const get = tileGame(box, it); const fb = el("div", { class: "fb" }); box.append(fb); root.append(box);
    return () => { const ok = norm(get().join(" ")) === norm(it.a); fb.className = "fb " + (ok ? "ok" : "bad"); fb.replaceChildren(ok ? "✓ " : "✗ ", txt(it.a)); return ok; };
  });
  return { check: () => [res.filter((f) => f()).length, res.length] };
};
RENDER.order = (root, p) => {
  const box = el("div", { class: "item" }); const get = tileGame(box, { tiles: p.items }); const fb = el("div", { class: "fb" }); box.append(fb); root.append(el("p", { class: "muted" }, "Tap the cards in the right order."), box);
  return { check: () => { const g = get(); let n = 0; p.items.forEach((x, i) => { if (g[i] === x) n++; }); fb.className = "fb " + (n === p.items.length ? "ok" : "bad"); fb.replaceChildren(n === p.items.length ? "✓ Perfect order!" : el("span", {}, "Correct order: ", txt(p.items.join(" ← ")))); return [n, p.items.length]; } };
};
RENDER.fix = (root, p) => {
  const res = p.items.map((it, i) => {
    const box = el("div", { class: "item" }); const fb = el("div", { class: "fb" }); let state = 0, firstOk = true;
    const words = it.s.split(/\s+/);
    const opts = el("div", { class: "opts" });
    const ws = el("div", { class: "opts" }, ...words.map((w) => el("button", { class: "btn ar", onclick: (e) => {
      if (state) return;
      if (norm(w) === norm(it.wrong)) { state = 1; e.target.classList.add("bad"); fb.className = "fb"; fb.replaceChildren("Found it! Now choose the correction:");
        opts.append(...shuffle(it.o).map((o) => el("button", { class: "btn ar", onclick: (ev) => { if (state !== 1) return; const ok = norm(o) === norm(it.a); if (!ok) { firstOk = false; ev.target.classList.add("bad"); return; } state = 2; ev.target.classList.add("ok"); fb.className = "fb ok"; fb.replaceChildren("✓ Fixed!"); } }, o))); }
      else { firstOk = false; e.target.classList.add("shake"); setTimeout(() => e.target.classList.remove("shake"), 400); }
    } }, w)));
    box.append(el("div", { class: "q" }, el("span", { class: "num" }, i + 1)), ws, opts, fb); root.append(box);
    return () => state === 2 && firstOk;
  });
  return { check: () => [res.filter((f) => f()).length, res.length] };
};
RENDER.multi = (root, p) => {
  const bs = p.items.map(([t]) => { const b = el("button", { class: "btn ar" }, t); b.onclick = () => b.classList.toggle("sel"); return b; });
  root.append(el("div", { class: "opts" }, ...bs));
  return { check: () => { let g = 0; bs.forEach((b, i) => { const ok = b.classList.contains("sel") === p.items[i][1]; if (ok) g++; b.classList.add(ok ? "ok" : "bad"); }); return [g, bs.length]; } };
};
RENDER.sentences = (root, p, a, c) => {
  p.items.forEach((it, i) => {
    const k = `ak_w_${c.n}_${a.id}_${i}`;
    const ta = el("textarea", { style: "min-height:70px", oninput: (e) => store.set(k, e.target.value) }); ta.value = store.get(k, "");
    const model = el("div", { class: "fb", style: "display:none" }, "Model: ", txt(it.model));
    root.append(el("div", { class: "item" }, qline(it.q, i), ta, el("button", { class: "btn", onclick: () => (model.style.display = "block") }, "Show the model"), model));
  });
  return null;
};
RENDER.open = (root, p, a, c) => {
  const k = `ak_w_${c.n}_${a.id}`;
  if (p.guide.length) root.append(el("div", { class: "item" }, el("strong", {}, "Guiding questions"), el("ul", {}, ...p.guide.map((g) => el("li", {}, txt(g))))));
  const ta = el("textarea", { placeholder: "اُكْتُب هُنا…", oninput: (e) => store.set(k, e.target.value) }); ta.value = store.get(k, "");
  root.append(el("p", { class: "muted" }, "Your writing is saved only in this browser."), ta);
  if (p.record && window.MediaRecorder) {
    let rec = null, chunks = []; const au = el("audio", { controls: true, style: "display:none;width:100%" });
    const btn = el("button", { class: "btn" }, "🎙 Record myself");
    btn.onclick = async () => {
      if (rec && rec.state === "recording") { rec.stop(); return; }
      try { const st = await navigator.mediaDevices.getUserMedia({ audio: true }); chunks = []; rec = new MediaRecorder(st);
        rec.ondataavailable = (e) => chunks.push(e.data); rec.onstop = () => { au.src = URL.createObjectURL(new Blob(chunks)); au.style.display = "block"; btn.textContent = "🎙 Record again"; st.getTracks().forEach((t) => t.stop()); };
        rec.start(); btn.textContent = "⏹ Stop recording"; } catch (e) { toast("Microphone not available"); }
    };
    root.append(el("div", { class: "actions" }, btn, el("span", { class: "muted" }, "The recording stays on your device.")), au);
  }
  if (p.check.length) root.append(el("div", { class: "item" }, el("strong", {}, "Self-check"), ...p.check.map((x) => el("label", { class: "check" }, el("input", { type: "checkbox" }), txt(x)))));
  if (p.model) { const m = el("div", { class: "passage", style: "display:none;margin-top:10px" }, p.model); root.append(el("button", { class: "btn", onclick: () => (m.style.display = "block") }, "Show the model answer"), m); }
  return null;
};
RENDER.speed = (root, p, a, c) => {
  const voc = S.vocab[c.n] || []; const best = store.get("ak_speed_" + c.n, 0);
  const area = el("div", { class: "item", style: "text-align:center" });
  const start = () => {
    let score = 0, left = 60; const tm = el("div", { class: "timer" }, el("i")); const sc = el("div", { class: "big" }, "0"); const q = el("div", { class: "q", style: "text-align:center;font-size:36px" }); const opts = el("div", { class: "opts", style: "justify-content:center;direction:ltr" });
    area.replaceChildren(tm, sc, q, opts);
    const next = () => { const [ar, en] = voc[Math.floor(Math.random() * voc.length)]; q.textContent = ar; sayWord(ar);
      const others = shuffle(voc.filter((v) => v[1] !== en)).slice(0, 3).map((v) => v[1]);
      opts.replaceChildren(...shuffle([en, ...others]).map((o) => el("button", { class: "btn", onclick: (e) => { if (left <= 0) return; if (o === en) { score++; sc.textContent = score; next(); } else { e.target.classList.add("bad"); } } }, o))); };
    next();
    const iv = setInterval(() => { left--; tm.firstChild.style.width = (left / 60 * 100) + "%"; if (left <= 0) { clearInterval(iv); const b = Math.max(best, score); store.set("ak_speed_" + c.n, b); area.replaceChildren(el("div", { class: "big" }, score), el("p", {}, `Time! Your best: ${b}`), el("button", { class: "btn primary", onclick: start }, "Play again")); window.__reportScore(1, 1); } }, 1000);
  };
  area.append(el("p", {}, `Your best score: ${best}`), el("button", { class: "btn primary", onclick: start }, "▶ Start (60 seconds)"));
  root.append(area);
  return { self: true };
};
RENDER.ladder = (root, p) => {
  let step = 0, safe = 0, used50 = false;
  const steps = el("div", { class: "steps" }, ...p.items.map((it) => el("div", { class: /safe/.test(it.prize) ? "safe" : "" }, it.prize)));
  const stage = el("div", { style: "flex:1;min-width:260px" });
  const show = () => {
    [...steps.children].forEach((d, i) => { d.classList.toggle("cur", i === step); d.classList.toggle("won", i < step); });
    if (step >= p.items.length) { stage.replaceChildren(el("div", { class: "big" }, "🏆 Champion!"), el("p", {}, "You climbed to the top!")); window.__reportScore(p.items.length, p.items.length); return; }
    const it = p.items[step];
    const box = mcItem(it, step, (ok) => setTimeout(() => {
      if (ok) { if (/safe/.test(it.prize)) safe = step + 1; step++; show(); }
      else { window.__reportScore(step, p.items.length); stage.append(el("p", { class: "fb bad" }, `You drop back to step ${safe}.`), el("button", { class: "btn primary", onclick: () => { step = safe; show(); } }, "Try again from there")); }
    }, ok ? 700 : 300), { noNum: false });
    const fifty = el("button", { class: "btn", disabled: used50 ? true : false, onclick: () => { used50 = true; fifty.disabled = true; let rm = 0; box.querySelectorAll(".opts .btn").forEach((b) => { if (b.textContent !== it.a && rm < 1) { b.classList.add("dim"); b.disabled = true; rm++; } }); } }, "50:50");
    stage.replaceChildren(box, el("div", { class: "actions" }, fifty, el("span", { class: "muted" }, "Lifeline: removes a wrong answer (once).")));
  };
  root.append(el("div", { class: "ladder" }, stage, steps)); show();
  return { self: true };
};
RENDER.switch = (root, p) => {
  const res = p.items.map((it, i) => {
    const from = it.from.split(/\s+/), to = it.to.split(/\s+/); const cur = from.slice();
    const fb = el("div", { class: "fb" });
    const bs = from.map((w, k) => el("button", { class: "btn ar", onclick: () => { cur[k] = cur[k] === from[k] ? (to[k] || from[k]) : from[k]; bs[k].textContent = cur[k]; bs[k].classList.toggle("sel", cur[k] !== from[k]); } }, w));
    root.append(el("div", { class: "item" }, el("span", { class: "num" }, i + 1), el("div", { class: "opts" }, ...bs), fb));
    return () => { const ok = cur.join(" ") === to.join(" "); fb.className = "fb " + (ok ? "ok" : "bad"); fb.replaceChildren(ok ? "✓ " : "✗ ", txt(it.to)); return ok; };
  });
  return { check: () => [res.filter((f) => f()).length, res.length] };
};
RENDER.scramble = (root, p) => {
  const res = p.items.map((it, i) => {
    const box = el("div", { class: "item" });
    box.append(el("div", { class: "q en" }, el("span", { class: "num" }, i + 1), " Hint: ", el("strong", {}, it.hint), " ", hearBtn(it.a) || ""));
    const get = tileGame(box, { tiles: it.letters }); const fb = el("div", { class: "fb" }); box.append(fb); root.append(box);
    return () => { const ok = norm(get().join("")) === norm(it.a); fb.className = "fb " + (ok ? "ok" : "bad"); fb.replaceChildren(ok ? "✓ " : "✗ ", txt(it.a)); return ok; };
  });
  return { check: () => [res.filter((f) => f()).length, res.length] };
};
RENDER.snap = (root, p) => {
  const area = el("div", { class: "item", style: "text-align:center" });
  const start = () => {
    const seq = shuffle(p.items); let k = 0, score = 0, acted = false, tmo;
    const sc = el("div", { class: "big" }, "0"); const cards = el("div", { class: "snapbox" }, el("div"), el("div")); const tm = el("div", { class: "timer" }, el("i"));
    const snapB = el("button", { class: "btn primary", style: "font-size:24px;padding:10px 30px" }, "SNAP!");
    const nxt = () => {
      if (k > 0 && !acted && seq[k - 1].ok) toast("Missed a pair!");
      if (k >= seq.length) { area.replaceChildren(el("div", { class: "big" }, score), el("p", {}, `Final score (max ${seq.filter((x) => x.ok).length * 2})`), el("button", { class: "btn primary", onclick: start }, "Play again")); window.__reportScore(Math.max(0, score), seq.filter((x) => x.ok).length * 2); return; }
      const it = seq[k++]; acted = false; cards.children[0].textContent = it.l; cards.children[1].textContent = it.r;
      const bar = tm.firstChild; bar.style.transition = "none"; bar.style.width = "100%"; requestAnimationFrame(() => { bar.style.transition = "width 3.5s linear"; bar.style.width = "0%"; });
      tmo = setTimeout(nxt, 3500);
    };
    snapB.onclick = () => { if (acted) return; acted = true; const it = seq[k - 1]; if (it.ok) { score += 2; toast("✓ +2"); } else { score -= 1; toast("✗ −1 — not a pair"); } sc.textContent = score; clearTimeout(tmo); setTimeout(nxt, 600); };
    area.replaceChildren(sc, cards, tm, el("div", { class: "actions", style: "justify-content:center" }, snapB)); nxt();
  };
  area.append(el("button", { class: "btn primary", onclick: start }, "▶ Start"));
  root.append(area); return { self: true };
};
RENDER.verblab = (root, p) => {
  const res = p.items.map((it, i) => {
    let pre = null, suf = null; const fb = el("div", { class: "fb" });
    const mk = (vals, set) => el("div", { class: "opts" }, ...vals.map((v) => { const b = el("button", { class: "btn ar" }, v); b.onclick = () => { b.parentNode.querySelectorAll(".btn").forEach((x) => x.classList.remove("sel")); b.classList.add("sel"); set(v); }; return b; }));
    root.append(el("div", { class: "item" }, qline(`${it.p}  +  ${it.v}`, i), el("div", { class: "muted" }, "Prefix:"), mk(["أ", "ت", "ي", "ن"], (v) => (pre = v)), el("div", { class: "muted" }, "Suffix:"), mk(["—", "ـين", "ـون"], (v) => (suf = v)), fb));
    return () => { const ok = pre === it.pre && suf === it.suf; fb.className = "fb " + (ok ? "ok" : "bad"); fb.replaceChildren(ok ? "✓ " : "✗ ", txt(it.a)); return ok; };
  });
  return { check: () => [res.filter((f) => f()).length, res.length] };
};
RENDER.hearmulti = (root, p, a) => {
  const res = p.items.map((it, i) => {
    const fb = el("div", { class: "fb" }); const bs = p.options.map((o) => { const b = el("button", { class: "btn ar" }, o); b.onclick = () => b.classList.toggle("sel"); return b; });
    root.append(el("div", { class: "item" }, el("div", { class: "q" }, segBtn(a, i) || "", el("span", { class: "num" }, i + 1)), el("div", { class: "opts" }, ...bs), fb));
    return () => { const chosen = bs.filter((b) => b.classList.contains("sel")).map((b) => b.textContent); const ok = chosen.length === it.a.length && it.a.every((x) => chosen.includes(x)); fb.className = "fb " + (ok ? "ok" : "bad"); fb.replaceChildren(ok ? "✓ " : "✗ ", txt(it.s + "  ←  " + it.a.join(" + "))); return ok; };
  });
  return { check: () => [res.filter((f) => f()).length, res.length] };
};
RENDER.hearpick = (root, p, a) => {
  const boxes = p.items.map((it, i) => { const b = mcItem({ q: "", o: p.options, a: it.a }, i); b.firstChild.prepend(segBtn(a, i) || ""); return b; });
  root.append(...boxes);
  return { check: () => [boxes.filter((b) => b.result()).length, boxes.length] };
};
RENDER.forecast = (root, p, a) => {
  const icons = [...new Set(p.items.flatMap((x) => x.icons).concat(["☀️", "☁️", "🌧️", "❄️", "🔥", "💧", "🥶"]))];
  const temps = p.items.map((x) => x.t);
  const res = p.items.map((it, i) => {
    const fb = el("div", { class: "fb" }); const bs = icons.map((o) => { const b = el("button", { class: "btn", style: "font-size:26px" }, o); b.onclick = () => b.classList.toggle("sel"); return b; });
    const sel = el("select", { class: "ans" }, el("option", { value: "" }, "°"), ...shuffle(temps).map((t) => el("option", { value: t }, t + "°")));
    root.append(el("div", { class: "item" }, el("div", { class: "q" }, segBtn(a, i) || "", " ", el("strong", {}, it.city)), el("div", { class: "opts", style: "direction:ltr;justify-content:flex-start" }, ...bs), el("div", {}, "Temperature: ", sel), fb));
    return () => { const ch = bs.filter((b) => b.classList.contains("sel")).map((b) => b.textContent); const ok = ch.length === it.icons.length && it.icons.every((x) => ch.includes(x)) && sel.value === it.t;
      fb.className = "fb " + (ok ? "ok" : "bad"); fb.replaceChildren(ok ? "✓ " : "✗ ", it.icons.join(" ") + "  " + it.t + "°  — ", txt(it.s)); return ok; };
  });
  return { check: () => [res.filter((f) => f()).length, res.length] };
};
RENDER.tapword = (root, p) => {
  const res = p.items.map((it, i) => {
    let first = null; const fb = el("div", { class: "fb" });
    const bs = it.s.split(/\s+/).map((w) => el("button", { class: "btn ar", onclick: (e) => { if (first === true) return; const ok = norm(w) === norm(it.a); if (first == null) first = ok; e.target.classList.add(ok ? "ok" : "bad"); if (ok) { fb.className = "fb ok"; fb.textContent = "✓"; } } }, w));
    root.append(el("div", { class: "item" }, el("span", { class: "num" }, i + 1), el("div", { class: "opts" }, ...bs), fb));
    return () => first === true;
  });
  return { check: () => [res.filter((f) => f()).length, res.length] };
};
RENDER.bridge = (root, p) => {
  const planks = ["لِـ", "بِسَبَب", "لِأَنَّ", "لِذٰلِكَ"];
  const boxes = p.items.map((it, i) => { const b = mcItem({ q: it.left + "  ____ …", o: planks, a: it.a }, i, (ok) => b.append(el("div", { class: "fb" }, txt(it.full)))); return b; });
  root.append(...boxes);
  return { check: () => [boxes.filter((b) => b.result()).length, boxes.length] };
};
/* Web Audio playback: unlocked by the Start tap, then plays reliably from a timer on every browser (incl. iPhone/iPad/Safari) */
const WA = { ctx: null, buf: {}, src: null };
function waUnlock() {
  try { if (!WA.ctx) WA.ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (WA.ctx.state !== "running") WA.ctx.resume();
    const b = WA.ctx.createBuffer(1, 1, 22050), s0 = WA.ctx.createBufferSource(); s0.buffer = b; s0.connect(WA.ctx.destination); s0.start(0);
  } catch (e) { WA.ctx = null; }
}
function waLoad(words) {
  if (!WA.ctx) return Promise.resolve();
  return Promise.all(words.map((w) => { const f = clipFor(w); if (!f || WA.buf[f]) return null;
    return fetch(f).then((r) => r.arrayBuffer()).then((ab) => new Promise((ok, no) => WA.ctx.decodeAudioData(ab, ok, no))).then((bf) => (WA.buf[f] = bf)).catch(() => null); }));
}
function waSay(w) {
  const f = clipFor(w);
  if (WA.ctx && f && WA.buf[f]) { try { if (WA.ctx.state !== "running") WA.ctx.resume(); if (WA.src) try { WA.src.stop(); } catch (e) {}
    const s0 = WA.ctx.createBufferSource(); s0.buffer = WA.buf[f]; s0.connect(WA.ctx.destination); s0.start(0); WA.src = s0; return true; } catch (e) {} }
  return sayWord(w);
}
RENDER.bingo = (root, p) => {
  const area = el("div");
  const start = async (btn) => {
    waUnlock(); AU.play().catch(() => {}); AU.pause();
    btn.disabled = true; btn.textContent = "Loading the words…";
    await waLoad(p.words);
    const cells = shuffle(p.words); const called = new Set(); const hit = new Set(); let order = shuffle(p.words), k = 0, iv, last = null;
    const now = el("div", { class: "q", style: "text-align:center;min-height:44px" }, "…");
    const grid = el("div", { class: "bingo" }, ...cells.map((w, i) => el("button", { onclick: (e) => {
      if (!called.has(w)) { e.target.classList.add("shake"); setTimeout(() => e.target.classList.remove("shake"), 400); return; }
      hit.add(i); e.target.classList.add("hit"); if (isBingo()) { toast("BINGO! 🎉"); window.__reportScore(1, 1); }
    } }, w)));
    const isBingo = () => { const L = [[0, 1, 2, 3], [4, 5, 6, 7], [8, 9, 10, 11], [12, 13, 14, 15], [0, 4, 8, 12], [1, 5, 9, 13], [2, 6, 10, 14], [3, 7, 11, 15], [0, 5, 10, 15], [3, 6, 9, 12]]; return L.some((l) => l.every((x) => hit.has(x))); };
    let slow = false, paused = false; const gap = () => (slow ? 9000 : 6000);
    const restart = () => { clearInterval(iv); if (!paused) iv = setInterval(call, gap()); };
    const slowB = el("button", { class: "btn" }, "🐢 Slower"); slowB.onclick = () => { slow = !slow; slowB.classList.toggle("sel", slow); restart(); };
    const pauseB = el("button", { class: "btn" }, "⏸ Pause"); pauseB.onclick = () => { paused = !paused; pauseB.textContent = paused ? "▶ Continue" : "⏸ Pause"; restart(); };
    const repB = el("button", { class: "btn" }, "🔁 Repeat the word"); repB.onclick = () => { if (last) waSay(last); restart(); };
    const showB = el("button", { class: "btn" }, "👀 Show the words");
    const shown = el("div", { class: "muted ar", style: "direction:rtl" });
    showB.onclick = () => (shown.textContent = [...called].join(" · "));
    const call = () => { if (k >= order.length) { clearInterval(iv); now.textContent = "All words called!"; return; } const w = order[k++]; last = w; called.add(w); now.textContent = "🔊 " + k + " / " + order.length; if (!waSay(w)) { now.textContent = w; } };
    area.replaceChildren(now, grid, el("div", { class: "actions" }, repB, el("button", { class: "btn", onclick: () => { call(); restart(); } }, "⏭ Next word"), pauseB, slowB, showB), shown);
    call(); restart();
    window.addEventListener("hashchange", () => clearInterval(iv), { once: true });
  };
  const sb = el("button", { class: "btn primary" }, "▶ Start Bingo"); sb.onclick = () => start(sb);
  area.append(el("p", { class: "muted" }, "Turn your sound on. A new word is said every few seconds — tap it on your card if you have it. Use 🔁 to hear a word again."), sb);
  root.append(area); return { self: true };
};
RENDER.wordsearch = (root, p) => {
  const g = p.grid, R = g.length, C = g[0].length; let a = null; const found = new Set();
  const cells = [];
  const grid = el("div", { class: "ws", style: `grid-template-columns:repeat(${C},1fr)` });
  g.forEach((row, r) => row.forEach((ch, c) => { const b = el("button", {}, ch); b.onclick = () => pick(r, c); cells.push(b); grid.append(b); }));
  const list = el("div", { class: "wsl" }, ...p.words.map((w) => el("span", {}, w.en)));
  const plain = (s) => norm(s).replace(/\s/g, "");
  function pick(r, c) {
    const b = cells[r * C + c];
    if (!a) { a = [r, c]; b.classList.add("s"); return; }
    const [r0, c0] = a; a = null; cells.forEach((x) => x.classList.remove("s"));
    if (r0 !== r && c0 !== c) return;
    const path = []; const dr = Math.sign(r - r0), dc = Math.sign(c - c0); let rr = r0, cc = c0;
    while (true) { path.push([rr, cc]); if (rr === r && cc === c) break; rr += dr; cc += dc; }
    const word = path.map(([x, y]) => g[x][y]).join(""); const rev = word.split("").reverse().join("");
    const hitI = p.words.findIndex((w, i) => !found.has(i) && (plain(w.plain) === plain(word) || plain(w.plain) === plain(rev)));
    if (hitI >= 0) { found.add(hitI); path.forEach(([x, y]) => cells[x * C + y].classList.add("f")); list.children[hitI].classList.add("f"); list.children[hitI].textContent = p.words[hitI].en + " = " + p.words[hitI].ar; sayWord(p.words[hitI].ar); if (found.size === p.words.length) { toast("All words found! 🎉"); window.__reportScore(found.size, p.words.length); } }
    else toast("Not a word from the list — try again");
  }
  root.append(el("p", { class: "muted" }, "Tap the FIRST letter of a word, then its LAST letter. Words go right-to-left (←) or top-to-bottom (↓)."), el("div", { style: "display:flex;gap:16px;flex-wrap:wrap;align-items:flex-start" }, grid, el("div", { style: "flex:1;min-width:220px" }, el("strong", {}, "Find these words:"), list)));
  return { self: true };
};

/* ---------------- router ---------------- */
/* ---------------- Arabic on-screen keyboard ---------------- */
const KB_ROWS = [
  ["ض", "ص", "ث", "ق", "ف", "غ", "ع", "ه", "خ", "ح", "ج", "د"],
  ["ش", "س", "ي", "ب", "ل", "ا", "ت", "ن", "م", "ك", "ط", "ذ"],
  ["ء", "أ", "إ", "آ", "ؤ", "ئ", "ر", "ى", "ة", "و", "ز", "ظ"],
];
const KB_MARKS = [["َ", "fatḥa"], ["ُ", "ḍamma"], ["ِ", "kasra"], ["ْ", "sukūn"], ["ّ", "shadda"], ["ً", "tanwīn"], ["ٌ", ""], ["ٍ", ""]];
const KB_PUNCT = ["،", "؟", ".", "!"];
const KB_MAP = { q: "ض", w: "ص", e: "ث", r: "ق", t: "ف", y: "غ", u: "ع", i: "ه", o: "خ", p: "ح", "[": "ج", "]": "د", a: "ش", s: "س", d: "ي", f: "ب", g: "ل", h: "ا", j: "ت", k: "ن", l: "م", ";": "ك", "'": "ط", z: "ئ", x: "ء", c: "ؤ", v: "ر", b: "لا", n: "ى", m: "ة", ",": "و", ".": "ز", "/": "ظ", "`": "ذ",
  Q: "َ", W: "ً", E: "ُ", R: "ٌ", T: "لإ", Y: "إ", A: "ِ", S: "ٍ", G: "لأ", H: "أ", J: "ـ", K: "،", X: "ْ", B: "لآ", N: "آ", "?": "؟", "~": "ّ", ">": ".", "<": "،" };
let kbTarget = null, kbPanel = null;
function kbInsert(s) {
  const f = kbTarget; if (!f) return;
  const a = f.selectionStart ?? f.value.length, b = f.selectionEnd ?? f.value.length;
  f.value = f.value.slice(0, a) + s + f.value.slice(b);
  const p = a + s.length; try { f.setSelectionRange(p, p); } catch (e) {}
  f.dispatchEvent(new Event("input", { bubbles: true }));
}
function kbBackspace() {
  const f = kbTarget; if (!f) return;
  let a = f.selectionStart ?? f.value.length, b = f.selectionEnd ?? f.value.length;
  if (a === b && a > 0) a--;
  f.value = f.value.slice(0, a) + f.value.slice(b); try { f.setSelectionRange(a, a); } catch (e) {}
  f.dispatchEvent(new Event("input", { bubbles: true }));
}
function kbBuild() {
  const key = (label, fn, cls = "") => {
    const b = el("button", { type: "button", class: "kbk " + cls }, label);
    b.addEventListener("pointerdown", (e) => e.preventDefault());
    b.onclick = (e) => { e.preventDefault(); fn(); };
    return b;
  };
  const mapBox = el("input", { type: "checkbox" }); mapBox.checked = store.get("ak_kbmap", false);
  mapBox.onchange = () => store.set("ak_kbmap", mapBox.checked);
  kbPanel = el("div", { class: "kb", dir: "rtl" },
    ...KB_ROWS.map((r) => el("div", { class: "kbr" }, ...r.map((ch) => key(ch, () => kbInsert(ch))))),
    el("div", { class: "kbr" }, ...KB_MARKS.map(([m, t]) => key("ـ" + m, () => kbInsert(m), "mark")), ...KB_PUNCT.map((p) => key(p, () => kbInsert(p)))),
    el("div", { class: "kbr" }, key("⌫", kbBackspace, "wide"), key("مسافة  space", () => kbInsert(" "), "space"), key("✕ close", () => (kbPanel.style.display = "none"), "wide en")),
    el("label", { class: "kbmap", dir: "ltr" }, mapBox, " Type Arabic with my computer keys (standard Arabic layout)"));
  return kbPanel;
}
document.addEventListener("keydown", (e) => {
  const f = e.target; if (!f || !f.dataset || !f.dataset.arkb || !store.get("ak_kbmap", false)) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const ch = KB_MAP[e.key]; if (!ch) return;
  e.preventDefault(); kbTarget = f; kbInsert(ch);
});
function attachKB(f) {
  if (f.dataset.arkb) return; f.dataset.arkb = "1"; f.setAttribute("lang", "ar"); f.setAttribute("dir", "rtl");
  const btn = el("button", { type: "button", class: "btn ghost kbbtn", title: "Arabic keyboard" }, "⌨ لوحة المفاتيح العربية · Arabic keyboard");
  btn.onclick = () => {
    if (!kbPanel) kbBuild();
    if (kbTarget === f && kbPanel.style.display !== "none" && kbPanel.isConnected) { kbPanel.style.display = "none"; return; }
    kbTarget = f; btn.after(kbPanel); kbPanel.style.display = "block"; f.focus();
  };
  f.addEventListener("focus", () => { kbTarget = f; if (kbPanel && kbPanel.style.display !== "none" && kbPanel.isConnected) btn.after(kbPanel); });
  f.after(btn);
}

/* ---------------- writing feedback ---------------- */
const fmtMsg = (m) => String(m).split(/«([^»]*)»/).map((t, i) => i % 2 ? el("span", { class: "arw", dir: "rtl" }, t) : "\u200E" + t + "\u200E");
const stripV = (s) => String(s || "").replace(/[ً-ْٰـ]/g, "").replace(/[.,،؛;:!?؟«»"'()\-–—…/]/g, " ").replace(/\s+/g, " ").trim();
function lev(a, b) {
  const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) { const cur = [i]; for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; }
  return prev[n];
}
const noHamza = (w) => w.replace(/[أإآٱ]/g, "ا").replace(/ؤ/g, "و").replace(/ئ/g, "ي").replace(/ء/g, "");
const noLong = (w) => w.replace(/[اوي]/g, "");
function wordDiag(u, a) {
  if (u === a) return null;
  const q = (x) => "«" + x + "»";
  const hz = noHamza(u.slice(0, -1)) === noHamza(a.slice(0, -1)) && u.slice(0, -1) !== a.slice(0, -1) ? " Also check the hamza." : "";
  if (/ة$/.test(a) && /[هت]$/.test(u) && noHamza(u.slice(0, -1)) === noHamza(a.slice(0, -1))) return `Spelling: ${q(a)} ends in tā’ marbūṭa ة (not ${u.slice(-1)}).` + hz;
  if (/ة$/.test(a) && u === a.slice(0, -1)) return `Gender: the feminine form needs ـة → ${q(a)}.`;
  if (/ة$/.test(u) && u.slice(0, -1) === a) return `Gender: this should be masculine — no ـة → ${q(a)}.`;
  if (/ي$/.test(a) && /ى$/.test(u) && u.slice(0, -1) === a.slice(0, -1)) return `Spelling: ${q(a)} ends in ي with dots (not ى).`;
  if (/ى$/.test(a) && /ي$/.test(u) && u.slice(0, -1) === a.slice(0, -1)) return `Spelling: ${q(a)} ends in alif maqṣūra ى (no dots).`;
  if ("ال" + u === a) return `Article: add the definite article ال → ${q(a)}.`;
  if (u === "ال" + a) return `Article: no ال here → ${q(a)}.`;
  if (noHamza(u) === noHamza(a)) return `Hamza: check the hamza and its seat → ${q(a)}.`;
  if (u.length > 1 && a.length > 1 && u.slice(1) === a.slice(1) && /[أاتين]/.test(u[0]) && /[أتين]/.test(a[0])) return `Verb prefix: check who the subject is (أَ = I, تَ = you / she, يَ = he, نَ = we) → ${q(a)}.`;
  if (noLong(u) === noLong(a)) return `Long vowel: check ا / و / ي → ${q(a)}.`;
  if (lev(u, a) === 1) return `Spelling: one letter is off: ${q(u)} → ${q(a)}.`;
  if (lev(u, a) === 2 && a.length > 4) return `Spelling: two letters are off: ${q(u)} → ${q(a)}.`;
  return `${q(u)} should be ${q(a)}.`;
}
function diagnose(raw, answers) {
  const msgs = []; const val = String(raw || "").trim();
  if (!val) return { ok: false, msgs: ["Type your answer first."] };
  if (/[A-Za-z]/.test(val)) return { ok: false, msgs: ["Use Arabic letters — open the ⌨ Arabic keyboard under the box."] };
  const nu = norm(val);
  for (const a of answers) {
    if (norm(a) === nu || (norm(a).replace(/^ال/, "") === nu.replace(/^ال/, "") && nu.length > 2 && norm(a).startsWith("ال") === nu.startsWith("ال"))) {
      const wa = stripV(a).split(" "), wu = stripV(val).split(" ");
      const spell = wa.map((w, i) => (wu[i] && w !== wu[i] && noHamza(w) !== noHamza(wu[i])) ? wordDiag(wu[i], w) : null).filter(Boolean);
      if (spell.length) return { ok: false, msgs: spell };
      if (stripV(a) !== stripV(val) && noHamza(stripV(a)) === noHamza(stripV(val))) msgs.push(`Tip: don’t forget the hamza → «${stripV(a)}».`);
      return { ok: true, msgs };
    }
  }
  const U = stripV(val); let best = answers[0], bd = 1e9;
  for (const a of answers) { const d = lev(stripV(a), U); if (d < bd) { bd = d; best = a; } }
  const A = stripV(best); const wa = A.split(" "), wu = U.split(" ");
  const sa = [...wa].map(norm).sort().join(" "), su = [...wu].map(norm).sort().join(" ");
  if (wa.length > 1 && sa === su) { msgs.push("Structure: you have the right words, but the word order is not right."); return { ok: false, msgs, best }; }
  if (wa.length === wu.length) wa.forEach((w, i) => { const d = wordDiag(wu[i], w); if (d) msgs.push(d); });
  else {
    const nA = wa.map(norm), nU = wu.map(norm);
    const miss = wa.filter((w, i) => !nU.includes(nA[i])), extra = wu.filter((w, i) => !nA.includes(nU[i]));
    if (miss.length) msgs.push("Missing: «" + miss.join(" ") + "».");
    if (extra.length) msgs.push("Not needed: «" + extra.join(" ") + "».");
    if (miss.length === 1 && extra.length === 1) { const d = wordDiag(extra[0], miss[0]); if (d) msgs.push(d); }
  }
  return { ok: false, msgs, best };
}
RENDER.type = (root, p, a) => {
  const res = p.items.map((it, i) => {
    const inp = el("input", { class: "ans", dir: "rtl", lang: "ar", placeholder: "اُكْتُب هُنا" }); const fb = el("div", { class: "fb" });
    const box = el("div", { class: "item" }, qline(it.q || "", it.q ? i : null), inp, fb);
    if (!it.q) box.firstChild.append(segBtn(a, i) || "", el("span", { class: "num" }, i + 1));
    root.append(box);
    return () => {
      const r = diagnose(inp.value, it.a);
      inp.style.borderColor = r.ok ? "var(--ok)" : "var(--bad)";
      fb.className = "fb " + (r.ok ? "ok" : "bad");
      fb.replaceChildren(el("div", {}, r.ok ? "✓ Correct" : "✗ Not yet"), ...r.msgs.map((m) => el("div", { class: "fbm" }, "• ", ...fmtMsg(m))),
        r.ok ? "" : el("div", { class: "fbm" }, "Answer: ", txt(it.a.join(" / "))));
      return r.ok;
    };
  });
  return { check: () => [res.filter((f) => f()).length, res.length] };
};

const FUNC = new Set(["في", "و", "من", "مع", "هو", "هي", "انا", "انت", "على", "الى", "ان", "هل", "ما", "لا", "نعم", "يا", "ايضا", "لكن", "هذا", "هذه", "عن", "ب", "ل"]);
const lexCache = {};
function lexicon(n) {
  if (lexCache[n]) return lexCache[n];
  const set = new Set();
  const add = (s) => { if (typeof s !== "string" || !isAr(s)) return; stripV(s).split(" ").forEach((w) => w.length > 1 && set.add(w)); };
  const walk = (o) => { if (typeof o === "string") add(o); else if (o && typeof o === "object") Object.values(o).forEach(walk); };
  S.chapters.filter((c) => c.n <= n).forEach(walk);
  Object.keys(S.vocab || {}).forEach((k) => +k <= n && walk(S.vocab[k]));
  return (lexCache[n] = set);
}
const SPELL = { "انا": "أنا", "انت": "أنتَ / أنتِ", "اسكن": "أسكن", "ادرس": "أدرس", "اعمل": "أعمل", "احب": "أحب", "ايضا": "أيضاً", "اين": "أين", "ابي": "أبي", "امي": "أمي", "اخي": "أخي", "اختي": "أختي", "اخ": "أخ", "اخت": "أخت", "استاذ": "أستاذ", "استاذة": "أستاذة", "اسرة": "أسرة", "اسرتي": "أسرتي", "الى": "إلى", "فى": "في", "علي": "على (if you mean “on”)", "اكل": "آكُل / أَكَل", "اذهب": "أذهب", "اريد": "أريد", "اعرف": "أعرف", "اكتب": "أكتب", "اقرا": "أقرأ", "انجليزي": "إنجليزي", "الانجليزية": "الإنجليزية", "امريكي": "أمريكي", "امريكية": "أمريكية", "اسم": "اِسْم (no hamza ✓)", "مساء": "مساء ✓" };
function checkWriting(text, ctx) {
  const out = []; const add = (k, m) => out.push([k, m]);
  const raw = String(text || "").trim();
  if (!raw) return [["fix", "Write something first."]];
  if (/[A-Za-z]/.test(raw)) add("fix", "Use Arabic letters only — open the ⌨ Arabic keyboard under the box.");
  const sents = raw.split(/[.!؟?\n]+/).map((s) => s.trim()).filter((s) => isAr(s));
  const words = stripV(raw).split(" ").filter((w) => w && isAr(w));
  if (ctx.min && sents.length < ctx.min) add("fix", `Length: you wrote ${sents.length} sentence${sents.length === 1 ? "" : "s"}; write at least ${ctx.min}.`);
  else if (ctx.min) add("good", `Length: ${sents.length} sentences ✓`);
  if (!ctx.min && ctx.sentence && words.length < 3) add("fix", "Structure: write a full sentence (subject + verb/predicate), not just one word.");
  const lex = lexicon(ctx.n);
  const seen = new Set();
  words.forEach((w, i) => {
    const prev = i ? words[i - 1] : "";
    if (SPELL[w] && !seen.has("s" + w) && !/✓/.test(SPELL[w])) { seen.add("s" + w); add("fix", `Spelling: «${w}» → «${SPELL[w]}» (hamza / final letter).`); }
    if (/ه$/.test(w) && w.length > 2 && lex.has(w.slice(0, -1) + "ة") && !lex.has(w) && !seen.has("t" + w)) { seen.add("t" + w); add("fix", `Spelling: «${w}» → «${w.slice(0, -1)}ة» (tā’ marbūṭa).`); }
    const pv = norm(prev);
    if (pv === "هي" && /^ي/.test(w) && w.length > 2 && lex.has("ت" + w.slice(1))) add("fix", `Grammar: with هي use the تَـ form → «ت${w.slice(1)}» (not «${w}»).`);
    if (pv === "هو" && /^ت/.test(w) && w.length > 2 && lex.has("ي" + w.slice(1)) && !lex.has(w + "ة")) add("tip", `Grammar: with هو use the يَـ form → «ي${w.slice(1)}».`);
    if (pv === "انا" && /^[يت]/.test(w) && w.length > 2 && (lex.has("أ" + w.slice(1)) || lex.has("ا" + w.slice(1)))) add("fix", `Grammar: with أنا use the أَ form → «أ${w.slice(1)}».`);
    if (pv === "هي" && /ي$/.test(w) && w.length > 3 && lex.has(w + "ة")) add("fix", `Agreement: هي needs the feminine form → «${w}ة».`);
    if (pv === "هو" && /ية$/.test(w) && lex.has(w.slice(0, -1))) add("fix", `Agreement: هو needs the masculine form → «${w.slice(0, -1)}».`);
    if (/^(انا|انت|هو|هي)$/.test(pv) && /^(هو|هي|انا)$/.test(norm(w))) add("tip", `Structure: two pronouns in a row («${prev} ${w}») — check your sentence.`);
  });
  const used = [...new Set(words.filter((w) => !FUNC.has(norm(w)) && w.length > 2 && (lex.has(w) || lex.has("ال" + w) || lex.has(w.replace(/^ال/, "")))))];
  if (used.length >= 3) add("good", `Vocabulary: you used ${used.length} words from the course: ${used.slice(0, 8).join("، ")}${used.length > 8 ? "…" : ""} ✓`);
  else if (words.length >= 3) add("tip", "Vocabulary: try to use more words from this chapter’s vocabulary list.");
  if (ctx.model) {
    const key = [...new Set(stripV(ctx.model).split(" ").filter((w) => w.length > 2 && !FUNC.has(norm(w))))];
    const nw = new Set(words.map((w) => norm(w).replace(/^ال/, "")));
    const hit = key.filter((k) => nw.has(norm(k).replace(/^ال/, "")));
    if (ctx.sentence && key.length && hit.length / key.length < 0.25) add("tip", "Content: your answer may not answer the question yet — read the question again or compare with the model.");
  }
  if (sents.length && !/[.!؟?]\s*$/.test(raw)) add("tip", "Punctuation: end each sentence with a period (.) or a question mark (؟).");
  if (!out.some(([k]) => k === "fix")) add("good", "No common errors found. ممتاز!");
  add("note", "This is an automatic check of common mistakes (spelling, hamza, ة, verb forms, agreement). It can’t catch everything — compare with the model and your teacher’s feedback.");
  return out;
}
function writingFeedbackBox(getText, ctx) {
  const fb = el("div", { class: "wfb", style: "display:none" });
  const btn = el("button", { class: "btn primary" }, "✍ Check my writing");
  btn.onclick = () => {
    const t = getText(); if (t && t.trim()) track({ type: "Writing", answers: t.trim().slice(0, 4000) });
    const r = checkWriting(t, ctx);
    const icon = { fix: "✗", tip: "💡", good: "✓", note: "ℹ" };
    fb.replaceChildren(...r.map(([k, m]) => el("div", { class: "wfb-" + k }, icon[k] + " ", ...fmtMsg(m)))); fb.style.display = "block";
  };
  return [btn, fb];
}
function minSentences(instr) { const m = String(instr || "").match(/(\d+)\s*[–-]\s*\d+\s*sentences/i) || String(instr || "").match(/at least (\d+) sentences/i); return m ? +m[1] : 0; }
RENDER.sentences = (root, p, a, c) => {
  p.items.forEach((it, i) => {
    const k = `ak_w_${c.n}_${a.id}_${i}`;
    const ta = el("textarea", { style: "min-height:70px", oninput: (e) => store.set(k, e.target.value) }); ta.value = store.get(k, "");
    const model = el("div", { class: "fb", style: "display:none" }, "Model: ", txt(it.model));
    const [cb, cfb] = writingFeedbackBox(() => ta.value, { n: c.n, model: it.model, sentence: true });
    const item = el("div", { class: "item" }, qline(it.q, i), ta);
    root.append(item); attachKB(ta);
    item.append(el("div", { class: "actions" }, cb, el("button", { class: "btn", onclick: () => (model.style.display = "block") }, "Show the model")), cfb, model);
  });
  return null;
};
const _openR = RENDER.open;
RENDER.open = (root, p, a, c) => {
  const r = _openR(root, p, a, c);
  const ta = root.querySelector("textarea");
  if (ta) { attachKB(ta); const [cb, cfb] = writingFeedbackBox(() => ta.value, { n: c.n, model: p.model, min: minSentences(a.instr) }); const kbb = ta.nextSibling; (kbb || ta).after(el("div", { class: "actions" }, cb), cfb); }
  return r;
};


/* ---------------- spinning wheel ---------------- */
RENDER.wheel = (root, p) => {
  const items = p.items, N = items.length, won = new Array(N).fill(false);
  const COLORS = ["#e4572e","#f3a712","#29bf12","#00a5cf","#7a5cfa","#e83f6f","#2e86ab","#ff8c42","#3bb273","#c44536"];
  const lab = (it, i) => it.wedge || (it.q.includes("+") ? it.q.split("+")[0].trim() : String(i + 1));
  const NS = "http://www.w3.org/2000/svg", R = 150, C = 160, step = 360 / N;
  const svg = document.createElementNS(NS, "svg"); svg.setAttribute("viewBox", "0 0 320 320"); svg.setAttribute("class", "wheel-svg");
  const g = document.createElementNS(NS, "g"); g.setAttribute("class", "wheel-rot"); svg.append(g);
  const pt = (deg, r) => { const t = (deg - 90) * Math.PI / 180; return [C + r * Math.cos(t), C + r * Math.sin(t)]; };
  const wedges = items.map((it, i) => {
    const a0 = i * step, a1 = (i + 1) * step, [x0, y0] = pt(a0, R), [x1, y1] = pt(a1, R);
    const path = document.createElementNS(NS, "path");
    path.setAttribute("d", `M${C},${C} L${x0},${y0} A${R},${R} 0 ${step > 180 ? 1 : 0} 1 ${x1},${y1} Z`);
    path.setAttribute("fill", COLORS[i % COLORS.length]); path.setAttribute("stroke", "#fff"); path.setAttribute("stroke-width", "2");
    const mid = a0 + step / 2, [tx, ty] = pt(mid, R * 0.62);
    const t = document.createElementNS(NS, "text"); t.setAttribute("x", tx); t.setAttribute("y", ty);
    t.setAttribute("transform", `rotate(${mid > 180 ? mid + 90 : mid - 90} ${tx} ${ty})`);
    t.setAttribute("class", "wheel-lab"); t.setAttribute("text-anchor", "middle"); t.setAttribute("dominant-baseline", "middle");
    t.textContent = lab(it, i); g.append(path, t); return path;
  });
  const hub = document.createElementNS(NS, "circle"); hub.setAttribute("cx", C); hub.setAttribute("cy", C); hub.setAttribute("r", 18); hub.setAttribute("fill", "#fff"); hub.setAttribute("stroke", "#333"); hub.setAttribute("stroke-width", "3"); svg.append(hub);
  const pointer = el("div", { class: "wheel-ptr" }, "▼");
  const wrap = el("div", { class: "wheel-wrap" }, pointer, svg);
  const status = el("div", { class: "wheel-status" });
  const qbox = el("div");
  let rot = 0, spinning = false;
  const upd = () => { status.textContent = `Won ${won.filter(Boolean).length} / ${N}`; };
  const spinBtn = el("button", { class: "btn primary wheel-btn", onclick: () => {
    if (spinning) return; const left = won.map((w, i) => w ? -1 : i).filter((i) => i >= 0); if (!left.length) return;
    const pick = left[Math.floor(Math.random() * left.length)]; spinning = true; spinBtn.disabled = true; qbox.replaceChildren();
    const target = 360 - (pick * step + step / 2) + (Math.random() - 0.5) * step * 0.6;
    rot = rot - (rot % 360) + 360 * 5 + target; g.style.transform = `rotate(${rot}deg)`;
    setTimeout(() => {
      spinning = false;
      const box = mcItem(items[pick], 0, (ok) => {
        if (ok) { won[pick] = true; wedges[pick].setAttribute("fill", "#bbb"); upd(); }
        const done = won.every(Boolean);
        if (done) { toast("You won the whole wheel! 🎉"); window.__reportScore && window.__reportScore(N, N); spinBtn.textContent = "Wheel complete ✓"; }
        else { spinBtn.disabled = false; spinBtn.textContent = ok ? "Spin again 🎡" : "Try another spin 🎡"; }
      }, { noNum: true });
      qbox.replaceChildren(box);
    }, 3700);
  } }, "Spin the wheel 🎡");
  upd(); root.append(el("div", { class: "wheel-area" }, wrap, el("div", { class: "wheel-side" }, spinBtn, status)), qbox);
  return { self: true };
};

/* ================= Vocabulary Workshop (round 3) ================= */
function chipBank(words, onPick) {
  let sel = null;
  const chips = shuffle(words).map((w) => { const c = el("button", { class: "chip" }, w); c.onclick = () => { if (c.classList.contains("used")) return; bank.querySelectorAll(".chip").forEach((x) => x.classList.remove("sel")); sel = c; c.classList.add("sel"); sayWord(w); onPick && onPick(w); }; return c; });
  const bank = el("div", { class: "chips" }, ...chips);
  bank.take = () => { const c = sel; sel = null; if (c) c.classList.remove("sel"); return c; };
  bank.peek = () => sel;
  bank.release = (w) => { const c = chips.find((x) => x.textContent === w && x.classList.contains("used")); if (c) c.classList.remove("used"); };
  return bank;
}
/* --- Picture scene: tap a label, then a spot --- */
RENDER.scene = (root, p) => {
  const spots = p.spots.filter((s) => !s.given);
  const bank = chipBank(spots.map((s) => s.a));
  const board = el("div", { class: p.photos ? "scene-photos" : "scene scene-" + (p.bg || "plain") });
  if (p.lines) {
    const NS = "http://www.w3.org/2000/svg"; const svg = document.createElementNS(NS, "svg"); svg.setAttribute("viewBox", "0 0 100 100"); svg.setAttribute("preserveAspectRatio", "none"); svg.setAttribute("class", "scene-lines");
    p.lines.forEach(([x1, y1, x2, y2]) => { const l = document.createElementNS(NS, "line"); l.setAttribute("x1", x1); l.setAttribute("y1", y1); l.setAttribute("x2", x2); l.setAttribute("y2", y2); svg.append(l); });
    board.append(svg);
  }
  if (p.rows) p.rows.forEach((r, i) => board.append(el("div", { class: "scene-row", style: `top:${i ? 50 : 2}%` }, txt(r))));
  const slots = [];
  p.spots.forEach((s) => {
    const slot = el("button", { class: "slot" + (s.given ? " given" : "") }, s.given ? s.a : "؟");
    let sp;
    if (p.photos && s.img) {
      const img = el("img", { src: s.img, alt: "", loading: "lazy", referrerpolicy: "no-referrer" });
      img.onerror = () => img.replaceWith(el("div", { class: "pic-missing" }, s.e || "🖼️"));
      sp = el("figure", { class: "pcard" }, img, slot, el("figcaption", {}, el("a", { href: s.page, target: "_blank", rel: "noopener" }, "Photo: " + (s.by || "Wikimedia Commons")), " · " + (s.lic || "")));
    } else sp = el("div", { class: "spot", style: `left:${s.x}%;top:${s.y}%` }, el("div", { class: "emo" }, s.e), s.city ? el("div", { class: "city" }, s.city) : null, slot);
    if (!s.given) {
      slot.onclick = () => {
        const c = bank.take();
        if (!c) { if (slot.dataset.v) { sayWord(slot.dataset.v); } else toast("Tap a word label first"); return; }
        if (slot.dataset.v) bank.release(slot.dataset.v);
        slot.dataset.v = c.textContent; slot.textContent = c.textContent; slot.className = "slot filled"; c.classList.add("used");
      };
      slots.push([slot, s]);
    }
    board.append(sp);
  });
  root.append(p.title ? el("div", { class: "ptitle" }, p.title, p.titleAr ? " · " : "", p.titleAr ? txt(p.titleAr) : "") : "", el("p", { class: "muted" }, p.photos ? "Tap a word, then tap the empty box under its photo." : "Tap a label, then tap the place it belongs. Tap a label again on the picture to hear it."), bank, board);
  return { check: () => { let g = 0; slots.forEach(([sl, s]) => { const ok = norm(sl.dataset.v || "") === norm(s.a); if (ok) g++; sl.classList.toggle("ok", ok); sl.classList.toggle("bad", !ok); if (!ok) sl.title = s.a; }); return [g, slots.length]; } };
};
/* --- Story cloze with tap-to-place chips --- */
RENDER.cloze = (root, p) => {
  const bank = chipBank([...p.answers, ...(p.extra || [])]);
  const div = el("div", { class: "item gaptext cloze" }); const blanks = [];
  p.text.split(/\((\d+)\)_+/).forEach((seg, k) => {
    if (k % 2 === 0) { div.append(seg); return; }
    const b = el("button", { class: "blank" }, "(" + seg + ") ……");
    const idx = +seg - 1;
    b.onclick = () => { const c = bank.take(); if (!c) { if (b.dataset.v) { bank.release(b.dataset.v); delete b.dataset.v; b.textContent = "(" + seg + ") ……"; b.className = "blank"; } else toast("Tap a word in the bank first"); return; }
      if (b.dataset.v) bank.release(b.dataset.v); b.dataset.v = c.textContent; b.textContent = c.textContent; b.className = "blank filled"; c.classList.add("used"); };
    blanks.push([b, idx]); div.append(b);
  });
  root.append(p.title ? el("div", { class: "ptitle" }, p.title) : "", el("p", { class: "muted" }, "Tap a word, then the blank. Tap a filled blank to empty it. One word is extra."), bank, div);
  return { check: () => { let g = 0; blanks.forEach(([b, i]) => { const ok = norm(b.dataset.v || "") === norm(p.answers[i]); if (ok) g++; b.classList.toggle("ok", ok); b.classList.toggle("bad", !ok); if (!ok) b.title = p.answers[i]; }); return [g, blanks.length]; } };
};
/* --- Sort with a timer (race) --- */
const _sortR = RENDER.sort;
RENDER.sort = (root, p, a, c) => {
  if (!p.timer) return _sortR(root, p, a, c);
  const wrap = el("div"); const clock = el("div", { class: "race" }, "⏱ " + p.timer);
  const start = el("button", { class: "btn primary" }, "▶ Start the race");
  root.append(clock, start, wrap);
  let t = null;
  start.onclick = () => {
    start.remove(); let left = p.timer; _sortR(wrap, p, a, c);
    const total = p.items.length;
    t = setInterval(() => {
      left--; clock.textContent = "⏱ " + left;
      const done = wrap.querySelectorAll(".box .chip").length;
      if (done === total) { clearInterval(t); clock.textContent = `🏁 Finished with ${left} seconds left!`; const best = store.get("ak_race_" + a.id, 0); if (left > best) { store.set("ak_race_" + a.id, left); toast("New personal best! 🏆"); } return; }
      if (left <= 0) { clearInterval(t); clock.textContent = `⏰ Time’s up! ${done} / ${total} sorted.`; wrap.querySelectorAll(".chips .chip").forEach((x) => (x.disabled = true)); window.__reportScore(done, total); }
    }, 1000);
    const iv = setInterval(() => { if (!root.isConnected) { clearInterval(t); clearInterval(iv); } }, 2000);
  };
  return { self: true };
};
/* --- Crossword (RTL) --- */
const lettersOf = (w) => [...String(w).replace(/[ً-ْٰـ\s]/g, "")];
const cwNorm = (ch) => (/[أإآٱ]/.test(ch) ? "ا" : ch);
RENDER.crossword = (root, p) => {
  const g = {}; const key = (r, cc) => r + "," + cc;
  p.words.forEach((w) => lettersOf(w.w).forEach((ch, i) => { const r = w.d === "a" ? w.r : w.r + i, cc = w.d === "a" ? w.c + i : w.c; g[key(r, cc)] = g[key(r, cc)] || { ch, ins: null, nums: [] }; if (!i) g[key(r, cc)].nums.push(w.n); }));
  const grid = el("div", { class: "cw", dir: "rtl", style: `grid-template-columns:repeat(${p.cols},var(--cw))` });
  const inputs = {};
  for (let r = 0; r < p.rows; r++) for (let cc = 0; cc < p.cols; cc++) {
    const cell = g[key(r, cc)];
    if (!cell) { grid.append(el("div", { class: "cw-x" })); continue; }
    const inp = el("input", { class: "cw-in", maxlength: "2", dir: "rtl", lang: "ar", autocomplete: "off" });
    inp.addEventListener("input", () => { inp.value = inp.value.replace(/[ً-ْٰـ\s]/g, "").slice(-1); if (inp.value) moveNext(r, cc); });
    inp.addEventListener("focus", () => { lastFocus = [r, cc]; kbTarget = inp; });
    inputs[key(r, cc)] = inp; cell.ins = inp;
    grid.append(el("div", { class: "cw-c" }, cell.nums.length ? el("span", { class: "cw-n" }, Math.min(...cell.nums)) : null, inp));
  }
  let dir = "a", lastFocus = null;
  function moveNext(r, cc) { const nk = dir === "a" ? key(r, cc + 1) : key(r + 1, cc); const alt = dir === "a" ? key(r + 1, cc) : key(r, cc + 1); (inputs[nk] || inputs[alt]) && (inputs[nk] || inputs[alt]).focus(); }
  const clue = (w) => el("li", { onclick: () => { dir = w.d; inputs[key(w.r, w.c)].focus(); } }, el("b", {}, w.n + ". "), w.e ? w.e + " " : "", w.clue, el("span", { class: "muted" }, ` (${lettersOf(w.w).length})`));
  const across = p.words.filter((w) => w.d === "a"), down = p.words.filter((w) => w.d === "d");
  const kbBtn = el("button", { class: "btn ghost" }, "⌨ Arabic keyboard");
  kbBtn.onclick = () => { if (!kbPanel) kbBuild(); const f = lastFocus ? inputs[key(...lastFocus)] : Object.values(inputs)[0]; kbTarget = f; kbBtn.after(kbPanel); kbPanel.style.display = "block"; f.focus(); };
  root.append(el("div", { class: "cw-wrap" }, grid, el("div", { class: "cw-clues" }, el("h4", {}, "Across ← (right to left)"), el("ol", {}, ...across.map(clue)), el("h4", {}, "Down ↓"), el("ol", {}, ...down.map(clue)))), kbBtn);
  return { check: () => {
    let g2 = 0; p.words.forEach((w) => { let ok = true; lettersOf(w.w).forEach((ch, i) => { const r = w.d === "a" ? w.r : w.r + i, cc = w.d === "a" ? w.c + i : w.c; if (cwNorm(inputs[key(r, cc)].value) !== cwNorm(ch)) ok = false; }); if (ok) g2++; });
    Object.entries(g).forEach(([k, cell]) => { const ok = cwNorm(cell.ins.value) === cwNorm(cell.ch); cell.ins.classList.toggle("ok", ok); cell.ins.classList.toggle("bad", !ok); });
    return [g2, p.words.length]; } };
};
/* --- Name the picture --- */
RENDER.namepic = (root, p) => {
  const res = p.items.map((it, i) => {
    const inp = el("input", { class: "ans", dir: "rtl", lang: "ar", placeholder: "اُكْتُب الكَلِمة هُنا" }); const fb = el("div", { class: "fb" });
    const img = el("img", { src: it.img, alt: it.alt || "", loading: "lazy", referrerpolicy: "no-referrer" });
    img.onerror = () => img.replaceWith(el("div", { class: "pic-missing" }, it.emoji || "🖼️"));
    const fig = el("figure", { class: "pic" }, it.label ? el("div", { class: "pic-wrap" }, img, el("span", { class: "pic-label" }, it.label)) : img, el("figcaption", {}, el("a", { href: it.page, target: "_blank", rel: "noopener" }, "Photo: " + (it.by || "Wikimedia Commons")), " · " + (it.lic || "")));
    const box = el("div", { class: "item picitem" }, el("div", { class: "q en" }, el("span", { class: "num" }, i + 1), it.hint ? el("span", { class: "muted" }, " (" + it.hint + ")") : ""), fig, inp, fb);
    root.append(box); attachKB(inp);
    return () => { const r = diagnose(inp.value, it.a); inp.style.borderColor = r.ok ? "var(--ok)" : "var(--bad)"; fb.className = "fb " + (r.ok ? "ok" : "bad");
      fb.replaceChildren(el("div", {}, r.ok ? "✓ Correct" : "✗ Not yet"), ...r.msgs.map((m) => el("div", { class: "fbm" }, "• ", ...fmtMsg(m))), r.ok ? "" : el("div", { class: "fbm" }, "Answer: ", txt(it.a[0]))); sayWord(it.a[0]); return r.ok; };
  });
  return { check: () => [res.filter((f) => f()).length, res.length] };
};
/* --- helpers for open word lists --- */
const accKey = (w) => norm(w).replace(/^ال/, "").replace(/^يوم /, "").replace(/ه$/, "ه");
function matchAcc(val, acc) { const v = accKey(val); if (!v) return null; return acc.find((a) => accKey(a) === v) || null; }
/* --- Add two words --- */
RENDER.add2 = (root, p) => {
  const res = p.items.map((it, i) => {
    const ins = [0, 1].map(() => el("input", { class: "ans small", dir: "rtl", lang: "ar", placeholder: "……" }));
    const fb = el("div", { class: "fb" });
    const box = el("div", { class: "item" }, el("div", { class: "q" }, el("span", { class: "num" }, i + 1), " ", txt(it.cat), el("span", { class: "muted en" }, " — " + it.en)),
      el("div", { class: "add2", dir: "rtl" }, el("span", { class: "chip given" }, it.ex), "،", ins[0], "،", ins[1]), fb);
    root.append(box); ins.forEach(attachKB);
    return () => {
      const seen = new Set([accKey(it.ex)]); let g = 0; const msgs = [];
      ins.forEach((inp) => { const m = matchAcc(inp.value, it.acc); const k = accKey(inp.value);
        const ok = m && !seen.has(k); if (ok) { g++; seen.add(k); }
        inp.style.borderColor = ok ? "var(--ok)" : "var(--bad)";
        if (!inp.value.trim()) msgs.push("Fill both boxes.");
        else if (m && seen.has(k) && !ok) msgs.push(`«${inp.value.trim()}» is repeated — try a different word.`);
        else if (!m) { const r = diagnose(inp.value, it.acc); msgs.push(r.msgs && r.msgs.length && r.best ? `«${inp.value.trim()}» is not on this group’s list. Did you mean «${stripV(r.best)}»?` : `«${inp.value.trim()}» doesn’t fit this group (or check the spelling).`); }
      });
      fb.className = "fb " + (g === 2 ? "ok" : "bad");
      fb.replaceChildren(el("div", {}, g === 2 ? "✓ Both words fit!" : `${g} / 2`), ...msgs.map((m) => el("div", { class: "fbm" }, "• ", ...fmtMsg(m))),
        el("div", { class: "fbm muted" }, "Some possible answers: ", txt(it.acc.slice(0, 6).join("، "))));
      return g === 2;
    };
  });
  return { check: () => { let g = 0; res.forEach((f) => f() && g++); return [g, res.length]; } };
};
/* --- Word web --- */
RENDER.web = (root, p) => {
  const n = p.n || 6; const ins = []; const NS = "http://www.w3.org/2000/svg";
  const web = el("div", { class: "web" });
  const svg = document.createElementNS(NS, "svg"); svg.setAttribute("viewBox", "0 0 100 100"); svg.setAttribute("preserveAspectRatio", "none"); svg.setAttribute("class", "web-lines"); web.append(svg);
  web.append(el("div", { class: "web-c" }, txt(p.center), el("div", { class: "muted en" }, p.en)));
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * 2 * Math.PI - Math.PI / 2, x = 50 + 38 * Math.cos(ang), y = 50 + 38 * Math.sin(ang);
    const l = document.createElementNS(NS, "line"); l.setAttribute("x1", 50); l.setAttribute("y1", 50); l.setAttribute("x2", x); l.setAttribute("y2", y); svg.append(l);
    const inp = el("input", { class: "web-in", dir: "rtl", lang: "ar", placeholder: "……" }); ins.push(inp);
    inp.addEventListener("focus", () => { kbTarget = inp; });
    web.append(el("div", { class: "web-n", style: `left:${x}%;top:${y}%` }, inp));
  }
  const kbBtn = el("button", { class: "btn ghost" }, "⌨ Arabic keyboard");
  kbBtn.onclick = () => { if (!kbPanel) kbBuild(); kbTarget = kbTarget && ins.includes(kbTarget) ? kbTarget : ins[0]; kbBtn.after(kbPanel); kbPanel.style.display = "block"; kbTarget.focus(); };
  const fb = el("div", { class: "fb" });
  root.append(web, kbBtn, fb);
  return { check: () => {
    const seen = new Set([accKey(p.center)]); let g = 0; const bad = [];
    ins.forEach((inp) => { if (!inp.value.trim()) { inp.className = "web-in"; return; } const m = matchAcc(inp.value, p.acc), k = accKey(inp.value); const ok = m && !seen.has(k); if (ok) { g++; seen.add(k); } else bad.push(inp.value.trim()); inp.className = "web-in " + (ok ? "ok" : "bad"); });
    fb.className = "fb " + (g >= 4 ? "ok" : "bad");
    fb.replaceChildren(el("div", {}, g >= n ? "🌟 Perfect web!" : g >= 4 ? `✓ ${g} connected words — great!` : `${g} connected words. Try for at least 4.`),
      bad.length ? el("div", { class: "fbm" }, "Not accepted (check the spelling or try another word): ", txt(bad.join("، "))) : "",
      el("div", { class: "fbm muted" }, "More ideas: ", txt(p.acc.filter((a) => !seen.has(accKey(a))).slice(0, 8).join("، "))));
    return [Math.min(g, n), n]; } };
};
/* --- Two words, one sentence --- */
function hasWord(text, w) {
  const toks = stripV(text).split(" ").map((t) => norm(t));
  const target = norm(stripV(w)).split(" ");
  const core = (t) => t.replace(/^(و|ف|ب|ل|ك)?(ال)?/, "").replace(/(ي|ه|ها|هم|نا|ك|كم)$/, "");
  if (target.length > 1) { const T = target.map(core).join(" "); const U = toks.map(core).join(" "); return U.includes(T); }
  const t0 = core(target[0]);
  return toks.some((t) => t === target[0] || core(t) === t0 || (t0.length > 2 && core(t).startsWith(t0)) || t.endsWith(target[0].replace(/^ال/, "")));
}
RENDER.twowords = (root, p, a, c) => {
  p.items.forEach((it, i) => {
    const k = `ak_w_${c.n}_${a.id}_${i}`;
    const ta = el("textarea", { style: "min-height:60px", oninput: (e) => store.set(k, e.target.value) }); ta.value = store.get(k, "");
    const model = el("div", { class: "fb", style: "display:none" }, "Model: ", txt(it.model));
    const need = el("div", { class: "fbm" });
    const [cb, cfb] = writingFeedbackBox(() => ta.value, { n: c.n, model: it.model, sentence: true });
    cb.addEventListener("click", () => { const miss = it.w.filter((w) => !hasWord(ta.value, w)); need.replaceChildren(miss.length ? el("span", { class: "wfb-fix" }, "✗ Use both words — missing: ", txt(miss.join(" + "))) : el("span", { class: "wfb-good" }, "✓ Both words are in your sentence.")); });
    const item = el("div", { class: "item" }, el("div", { class: "q" }, el("span", { class: "num" }, i + 1), " ", ...it.w.flatMap((w, j) => [j ? el("span", { class: "plus" }, " + ") : "", el("span", { class: "chip" }, w)])), ta);
    root.append(item); attachKB(ta);
    item.append(el("div", { class: "actions" }, cb, el("button", { class: "btn", onclick: () => (model.style.display = "block") }, "Show the model")), need, cfb, model);
  });
  return null;
};
/* --- Jeopardy --- */
RENDER.jeopardy = (root, p) => {
  const vals = [100, 200, 300, 400]; let score = 0, played = 0; const total = p.cats.length * 4;
  const sc = el("div", { class: "jeo-score" }, "Score: 0");
  const board = el("div", { class: "jeo", style: `grid-template-columns:repeat(${p.cats.length},1fr)` });
  const stage = el("div");
  p.cats.forEach((cat) => board.append(el("div", { class: "jeo-h" }, txt(cat.name), el("div", { class: "en" }, cat.en))));
  vals.forEach((v, vi) => p.cats.forEach((cat) => {
    const b = el("button", { class: "jeo-v" }, String(v));
    b.onclick = () => {
      if (b.disabled) return; b.disabled = true; b.classList.add("used");
      const it = { ...cat.clues[vi], a: cat.clues[vi].o[0] };
      const box = mcItem(it, 0, (ok) => { played++; if (ok) { score += v; b.textContent = "✓"; b.classList.add("won"); } else { b.textContent = "✗"; b.classList.add("lost"); }
        sc.textContent = `Score: ${score}`; if (played === total) { const max = vals.reduce((x, y) => x + y, 0) * p.cats.length; toast(`Board cleared! ${score} / ${max} points`); window.__reportScore(score, max); } }, { noNum: true });
      stage.replaceChildren(el("div", { class: "jeo-q" }, el("div", { class: "muted" }, `${cat.en} · ${v}`), box));
      stage.scrollIntoView({ behavior: "smooth", block: "nearest" });
    };
    board.append(b);
  }));
  root.append(sc, board, stage);
  return { self: true };
};

function route() {
  document.onkeydown = null; if (window.__dropStop) { window.__dropStop(); window.__dropStop = null; }
  const h = location.hash.replace(/^#\/?/, "").split("/").map(decodeURIComponent);
  if (h[0] === "ch") return chapterPage(h[1]);
  if (h[0] === "fc") return flashPage(h[1], h[2]);
  if (h[0] === "a" || h[0] === "g") return activityPage(h[1], h[2], h[0]);
  home();
}
window.addEventListener("hashchange", route);
gate(route);
setTimeout(flushQueue, 3000);
})();
