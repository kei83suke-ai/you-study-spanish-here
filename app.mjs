import { forDisplay, transition, migrate } from "./forms.mjs";
import {
  fields,
  select,
  initial,
  optionsFor,
  shuffle,
  prepare,
  parse,
  validate,
  quizEngine,
  digest,
} from "./core.mjs";
import { openDB, read, write, voices, silence, speak } from "./device.mjs";
const $ = (q) => document.querySelector(q),
  main = $("main"),
  dialog = $("dialog"),
  toast = $("aside");
const esc = (x) =>
  String(x)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;");
const paths = {
  home: "M3 10 12 3l9 7v11h-7v-7h-4v7H3Z",
  cards: "M4 7h14v14H4z M8 3h14v14 M8 14h6m-3-3v6",
  grid: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  listen:
    "M3 16v-4a9 9 0 0 1 18 0v4 M3 13h4v8H5q-2 0-2-2z M21 13h-4v8h2q2 0 2-2z",
  quiz: "M4 3h16v18H4z M8 8l1 1 2-2m2 1h3M8 15l1 1 2-2m2 1h3",
  search: "M17 17l5 5M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0",
  stats: "M4 20v-6h3v6z M11 20V9h3v11z M18 20V4h3v16z",
  settings:
    "M10 2h4l1 3 3 1 3 3-2 3 2 3-3 3-3 1-1 3h-4l-1-3-3-1-3-3 2-3-2-3 3-3 3-1z M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0",
  weak: "M6 3h12v18l-6-4-6 4z",
  ok: "M4 12l5 5L20 6",
  sound: "M3 10h4l5-5v14l-5-5H3z M16 8q4 4 0 8M19 5q7 7 0 14",
  left: "M15 5l-7 7 7 7",
  right: "M9 5l7 7-7 7",
  expand: "M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6",
  play: "M6 4v16l13-8z",
  pause: "M8 4v16m8-16v16",
  filter: "M2 7h6m4 0h10M2 17h11m4 0h5M8 4h4v6H8zM13 14h4v6h-4z",
};
const icon = (k) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[k]}"/></svg>`;
const btn = (cmd, label, cls = "", disabled = false) =>
  `<button data-do="${cmd}" class="${cls}" ${disabled ? "disabled" : ""}>${label}</button>`;
const ib = (cmd, k, title, cls = "") =>
  btn(cmd, icon(k) + `<span class="sr">${title}</span>`, cls);
const modes = {
  cards: "フラッシュカード",
  grid: "カード一覧",
  listen: "聞き流し",
  quiz: "4択クイズ",
};
const names = {
  ...modes,
  home: "ホーム",
  search: "単語検索",
  settings: "設定",
  stats: "学習進捗",
  study: "学習",
};
const langs = { en: "英語", es: "スペイン語" },
  labels = [
    "CEFR レベル",
    "品詞",
    "大分類ジャンル",
    "詳細ジャンル",
    "学習状態",
  ];
let s = initial(),
  words = [],
  byId = new Map(),
  options = optionsFor([]),
  version = "",
  page = "home",
  deck = [],
  i = 0,
  back = false,
  playing = false,
  epoch = 0,
  query = "",
  undo,
  offline = false,
  flips = new Set(),
  quiz = {},
  notice,
  filterIndex = 0,
  loaded = false;
const other = () => (s.front === "en" ? "es" : "en");
const mark = (w) => s.h[w.id] || 0;
const status = (w) => mark(w) & 1;
const selected = () =>
  select(words, s.filters, s.h, page === "search" ? query : "");
const current = () => deck[i];
function notify(msg) {
  clearTimeout(notice);
  toast.textContent = msg;
  toast.hidden = false;
  notice = setTimeout(() => (toast.hidden = true), 4000);
}
function save() {
  if (loaded)
    write(s).catch(() =>
      alert("保存失敗。空き容量を確認し、バックアップしてください。"),
    );
}
function seen(w) {
  if (!(mark(w) & 4)) {
    s.h[w.id] = mark(w) | 4;
    save();
  }
}
function stop() {
  epoch++;
  playing = false;
  silence();
}
function go(to) {
  stop();
  page = to;
  undo = null;
  render();
  scrollTo(0, 0);
}
const count = (n) => n.toLocaleString("en-US");
const bar = (a, b) => `<progress value="${a}" max="${b || 1}"></progress>`;
const fileInput = (type, title) =>
  `<label class="file">${title}<input type="file" id="${type}" accept=".json${type === "data" ? ",.csv" : ""}"></label>`;
function home() {
  const resume = selected().result.find((w) => w.id === s.positions[s.last]),
    weak = words.filter((w) => status(w) === 1).length;
  const learned = words.filter((w) => mark(w) & 4).length;
  return `<section class="hero"><div><small>DELE C1　 /　 ${words.length ? "続きから" : "はじめに"}</small>
 <h2>${words.length ? (resume ? modes[s.last] : "今日の学習を始める") : "語彙を読み込む"}</h2>
 <p>${words.length ? (resume ? esc(resume[s.front]) : count(words.length) + " 語　•　A1 – C2") : "本人用の JSON または CSV を選択してください。データはこの端末に保存されます。"}</p>
 ${words.length ? btn("resume", (resume ? "学習を再開" : "学習を始める") + icon("right"), "white") : fileInput("data", "ファイルを選ぶ")}</div></section>
 ${tiles()}<section class="panel"><button class="review" data-do="weak" ${weak ? "" : "disabled"}>${icon("weak")}苦手の復習 <b>${weak} 語</b>${icon("right")}</button>
 <div class="summary"><strong>全体の学習進捗</strong><b>${count(learned)} / ${count(words.length)} 語</b></div>${bar(learned, words.length)}</section>`;
}
function tiles() {
  const available = selected().result.length;
  return `<h3>学習モード</h3><div class="tiles">${Object.keys(modes)
    .map((m, j) =>
      btn(
        "start:" + m,
        `<i>${icon(m)}</i><span>${modes[m]}<small>${["1枚ずつ覚える", "まとめて復習", "音声で学ぶ", "理解度を確認"][j]}</small></span>`,
        "tile",
        !words.length || !available,
      ),
    )
    .join("")}</div>`;
}
function toolbar() {
  return `<div class="row">${btn("filters", icon("filter") + "絞り込み " + count(selected().result.length))}${btn("direction", s.front === "en" ? "英 → 西" : "西 → 英")}${btn("shuffle", s.seed ? "ランダム ✓" : "通常順", s.seed ? "on" : "")}</div>`;
}
function filters() {
  const { counts, result } = selected();
  const k = fields[filterIndex],
    values = s.filters[k];
  dialog.innerHTML = `<div class="row"><strong>絞り込み　${count(result.length)} 語</strong>${btn("resetFilters", "リセット")}</div><div class="chips">${labels.map((l, j) => btn("tab:" + j, l + " " + s.filters[fields[j]].length, filterIndex === j ? "primary" : "")).join("")}</div>
 <div class="row">${k === "status" ? btn("none", "全件", values.length ? "" : "on") : btn("all", "一括選択")}${btn("none", "一括解除")}</div><div class="chips scroll">${options[
   filterIndex
 ]
   .map((v, j) => {
     const n = counts[filterIndex].get(v) || 0,
       active = values.includes(v);
     return btn(
       "toggle:" + j,
       (active ? "✓ " : "") + esc(v) + " · " + n,
       active ? "on" : "",
       !n && !active,
     );
   })
   .join("")}</div>${btn("apply", "条件を反映", "primary wide")}`;
}
// One session-scoped face per stable ID across grid, cards and settings.
function saveFaces() {
  try {
    sessionStorage.setItem("yssh.faces", JSON.stringify([s.front, [...flips]]));
  } catch {}
}
function loadFaces() {
  try {
    const [front, ids] = JSON.parse(
      sessionStorage.getItem("yssh.faces") || "[]",
    );
    if (front === s.front && Array.isArray(ids))
      flips = new Set(ids.filter((id) => byId.has(id)));
  } catch {}
}
function start(mode, resume = false, id, source) {
  stop();
  undo = null;
  deck = source || selected().result;
  if (!deck.length) {
    notify("該当する語彙がありません。条件を変更してください");
    go("study");
    return;
  }
  if (s.seed && !source) shuffle(deck, s.seed);
  i = Math.max(
    0,
    deck.findIndex((w) => w.id === (id || (resume && s.positions[mode]))),
  );
  const anchor = deck[i].id;
  if (mode === "grid") i -= i % 60;
  back = mode === "cards" && flips.has(anchor);
  page = s.last = mode;
  if (mode === "quiz") quiz = {};
  s.positions[mode] = anchor;
  save();
  render();
  scrollTo(0, 0);
  if (mode === "grid" && resume)
    document.querySelector('[data-id="' + anchor + '"]')?.scrollIntoView();
  if (mode === "cards" && s.autoStart && !resume && !id) run();
}
function position() {
  s.positions[page] = current().id;
  save();
}
function move(n) {
  const target = i + n;
  if (target < 0 || target >= deck.length) return false;
  i = target;
  back = page === "cards" && flips.has(current().id);
  position();
  render();
  return true;
}
const weakClass = (w) => (status(w) ? "is-weak" : "");
function tags(w) {
  return `<small>${w.level}　${esc(w.pos)} ${status(w) ? '<span class="weak-label">・苦手</span>' : ""}</small>`;
}
function marks(w, tiny = false) {
  return [1, 2]
    .map((n, j) =>
      btn(
        "mark:" + n + ":" + w.id,
        icon(j ? "ok" : "weak") +
          `<span class="${tiny ? "sr" : ""}">${j ? "克服" : "苦手"}</span>`,
        (j ? "green" : "rust") + (status(w) === n ? " active" : ""),
      ),
    )
    .join("");
}
const audio = (w, l) =>
  ib("sound:" + l + ":" + w.id, "sound", langs[l] + "を再生");
function player() {
  const w = current(),
    l = back ? other() : s.front,
    listening = page === "listen";
  return `<div class="row"><b>${i + 1} / ${count(deck.length)}</b>${!listening ? ib("focus", "expand", s.focus ? "集中解除" : "集中モード") : btn("repeat", s.repeat ? "リピート ✓" : "リピート")}</div>${bar(i + 1, deck.length)}
 <section class="big ${weakClass(w)} ${back && !listening ? "back" : ""}">${tags(w)}
 ${listening ? [s.front, other()].map((lang) => `<div lang="${lang}">${esc(w[lang])} ${audio(w, lang)}</div>`).join("") : `<button data-do="flip" lang="${l}">${esc(w[l])}</button><div>${langs[l]} ${audio(w, l)}</div>`}</section>
 <div class="row controls">${ib("prev", "left", "前へ")}${listening ? ib("play", playing ? "pause" : "play", playing ? "一時停止" : "再生", "primary round") : marks(w)}${ib("next", "right", "次へ")}</div>
 <div class="row">${listening ? marks(w) : btn("play", icon(playing ? "pause" : "play") + (playing ? "停止" : "自動送り"))}${!s.focus || listening ? btn("settings", "速度 " + s.speed + "× ・間隔") : ""}</div>`;
}
function list() {
  const search = page === "search";
  const rows = search ? selected().result : deck;
  if (search && s.seed) shuffle(rows, s.seed);
  if (i >= rows.length) i = 0;
  return `<div class="row">${btn("before", "前の60件", "", !i)}${rows.length ? i + 1 : 0} – ${Math.min(i + 60, rows.length)} / ${rows.length}${btn("after", "次の60件", "", i + 60 >= rows.length)}</div>
 ${search ? "" : btn("invert", "一括反転", "wide")}<div class="${search ? "results" : "grid"}">${rows
   .slice(i, i + 60)
   .map((w) => {
     const l = flips.has(w.id) ? other() : s.front;
     return `<article data-id="${w.id}" class="${weakClass(w)} ${!search && l !== s.front ? "back" : ""}">${tags(w)}
 ${search ? [s.front, other()].map((lang) => `<div>${esc(w[lang])} ${audio(w, lang)}</div>`).join("") : `<button class="word" data-do="turn:${w.id}" lang="${l}">${esc(w[l])}</button>`}
 <footer>${search ? "" : audio(w, l)}${ib("large:" + w.id, "expand", "大画面へ")}${marks(w, !search)}</footer></article>`;
   })
   .join(
     "",
   )}</div>${rows.length > 60 ? btn("after", "次の60件", "wide", i + 60 >= rows.length) : ""}`;
}
function question() {
  if (!quiz.engine)
    return `<section class="panel"><h3>問題数</h3><div class="chips">${[10, 20, 50, 100, 0].map((n) => btn("limit:" + n, n || "全件", s.limit === n ? "on" : "")).join("")}</div><p>選択肢が揃わない問題はスキップします。</p>${btn("begin", "クイズを始める", "primary wide")}</section>`;
  if (quiz.done)
    return `<section class="panel"><h2>${quiz.total - quiz.errors.length} / ${quiz.total} 問正解</h2><p>スキップ　${quiz.skipped} 件</p>${quiz.errors.length ? btn("bulk", "間違えた単語を苦手に登録", "rust") + quiz.errors.map((w) => `<p>${esc(w.en)}　/　${esc(w.es)} ${audio(w, other())}</p>`).join("") : ""}${btn("again", "もう一度", "wide")}</section>`;
  const w = current();
  return `<section class="panel ${weakClass(w)}"><small>第 ${quiz.total + (quiz.answer ? 0 : 1)} 問</small><h2>${esc(w[s.front])} ${audio(w, s.front)}</h2>${tags(w)}
 ${quiz.choices.map((d, j) => btn("answer:" + j, (quiz.answer ? (d === w ? "✓ 正解　" : d === quiz.answer ? "×　" : "") : "") + esc(d[other()]), "wide " + (quiz.answer && d === w ? "on" : ""), !!quiz.answer)).join("")}
 ${quiz.answer ? `<div class="row">${audio(w, other())}${marks(w)}${btn("advance", "次へ", "primary")}</div>` : ""}${btn("end", "結果を見る")}</section>`;
}
function advance() {
  quiz.answer = null;
  while (quiz.total < quiz.target && quiz.cursor < deck.length) {
    i = quiz.cursor++;
    quiz.choices = quiz.engine(current());
    if (quiz.choices) {
      position();
      render();
      return;
    }
    quiz.skipped++;
  }
  quiz.done = true;
  render();
}
function stats() {
  const block = (title, rows) => {
    const total = rows.length,
      studied = rows.filter((w) => mark(w) & 4).length;
    return `<div class="summary"><strong>${esc(title)}</strong>${count(studied)} / ${count(total)}　${Math.round((studied * 100) / (total || 1))}%</div>${bar(studied, total)}<small>未学習 ${total - studied}　学習済み ${studied}　苦手 ${rows.filter((w) => status(w) === 1).length}</small>`;
  };
  return (
    `<section class="panel">${block("全体", words)}</section>` +
    ["レベル別", "品詞別", "ジャンル別"]
      .map(
        (t, j) =>
          `<details class="panel"><summary>${t}進捗</summary>${options[j]
            .map((v) =>
              block(
                v,
                words.filter((w) => w[fields[j]] === v),
              ),
            )
            .join("")}</details>`,
      )
      .join("") +
    `<section class="panel"><h3>苦手登録数</h3>${["苦手"]
      .map((t, j) => {
        const n = words.filter((w) => status(w) === j + 1).length;
        return `${t}　${n} 語　${Math.round((n * 100) / (words.length || 1))}%${bar(n, words.length)}`;
      })
      .join("")}</section>`
  );
}
function settings() {
  const pick = (key, label, pairs) =>
    `<label>${label}<select data-key="${key}">${pairs.map(([v, t]) => `<option value="${esc(v)}" ${s[key] === v ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>`;
  const tick = (key, title) =>
    `<label>${title}<input type="checkbox" data-key="${key}" ${s[key] ? "checked" : ""}></label>`;
  const seconds = (k, l, min = 0) =>
    pick(
      k,
      l,
      Array.from({ length: 11 - min }, (_, j) => [j + min, j + min + "秒"]),
    );
  return `<section class="panel">${pick("theme", "テーマ", [
    ["system", "端末設定"],
    ["light", "ライト"],
    ["dark", "ダーク"],
  ])}${pick("front", "出題方向", [
    ["en", "英語 → スペイン語"],
    ["es", "スペイン語 → 英語"],
  ])}
 ${tick("focus", "集中モード")}${tick("auto", "反転時に読み上げる")}${tick("autoStart", "カードを自動で送る")}${seconds("flip", "反転まで", 1)}${seconds("next", "次のカードまで", 1)}</section>
 <section class="panel"><h3>音声・聞き流し</h3>${pick(
   "speed",
   "再生速度",
   Array.from({ length: 11 }, (_, j) => [(j + 5) / 10, (j + 5) / 10 + "×"]),
 )}
 ${["es", "en"].map((l) => pick(l, langs[l], [["", "自動選択"], ...voices(l).map((v) => [v.voiceURI, v.name + " " + v.lang])]) + btn("sample:" + l, langs[l] + "を試聴")).join("")}
 ${seconds("delay", "解答まで")}${seconds("gap", "次の語彙まで")}${pick(
   "times",
   "解答の回数",
   [1, 2, 3].map((n) => [n, n + "回"]),
 )}</section>
 <section class="panel"><h3>データ管理 · v1.0.1</h3><p>オフライン保存　${offline && words.length ? "完了" : "未完了"}</p>
 <small>Spanish Vocabulary Master ・本人専用<br>再配布不可 ・権利確認未了<br>${count(words.length)} 語　${version.slice(0, 12)}</small>
 ${fileInput("data", "語彙データを読み込み・更新")}${btn("backup", "履歴のバックアップ", "wide")}${fileInput("restore", "バックアップを復元")}${btn("reset", "学習履歴をリセット", "wide rust")}<p>履歴ファイルは非公開で保管してください。語彙データは含まれません。</p></section>`;
}
function render() {
  document.documentElement.dataset.theme = s.theme;
  const focus = s.focus && page === "cards";
  const top =
    page === "home"
      ? '<img src="icon.svg" width="36" alt="">You study Spanish here'
      : ib("home", "left", "ホームへ") + names[page];
  let content = "";
  if (page === "home") content = home();
  if (page === "settings") content = settings();
  if (page === "stats") content = stats();
  if (page === "study") content = toolbar() + tiles();
  if (page === "search")
    content = `<input type="search" placeholder="英語・スペイン語で検索" aria-label="単語検索" value="${esc(query)}"><div id="matches">${toolbar() + list()}</div>`;
  if (modes[page])
    content =
      (focus ? "" : toolbar()) +
      (page === "grid" ? list() : page === "quiz" ? question() : player());
  main.innerHTML =
    (focus
      ? ""
      : `<header>${top}${page === "settings" ? btn("return", "戻る") : ib("settings", "settings", "設定")}</header>`) +
    content +
    (undo ? btn("undo", "操作を取り消す", "undo") : "") +
    (focus
      ? ""
      : `<nav>${["home", "study", "search", "stats"].map((k, j) => btn(k, icon(k === "study" ? "cards" : k) + ["ホーム", "学習", "検索", "進捗"][j], page === k || (k === "study" && modes[page]) ? "selected" : "")).join("")}</nav>`);
  main.classList.toggle("focus", focus);
}
const wait = (seconds) =>
  new Promise((resolve) => setTimeout(resolve, seconds * 1000));
async function run() {
  stop();
  const runId = epoch;
  playing = true;
  render();
  while (runId === epoch) {
    const w = current(),
      say = (l) => speak(w[l], l, s, notify);
    if (page === "listen") {
      if (!(await say(s.front)) || runId !== epoch) break;
      await wait(s.delay);
      for (let j = 0; j < s.times && runId === epoch; j++) {
        if (!(await say(other()))) {
          if (runId === epoch) {
            stop();
            render();
          }
          return;
        }
        if (runId === epoch) seen(w);
      }
      if (runId !== epoch) return;
      await wait(s.gap);
    } else {
      if (!back) {
        if (s.auto && !(await say(s.front))) break;
        if (runId !== epoch) return;
        await wait(s.flip);
        if (runId !== epoch) return;
        back = true;
        flips.add(w.id);
        saveFaces();
        seen(w);
        render();
      }
      if (s.auto && !(await say(other()))) break;
      if (runId !== epoch) return;
      await wait(s.next);
    }
    if (runId !== epoch) return;
    if (!move(1)) {
      if (page === "listen" && s.repeat) {
        i = 0;
        position();
        render();
      } else break;
    }
  }
  if (runId === epoch) {
    stop();
    render();
  }
}
function refreshMarks() {
  if (
    ["grid", "cards", "listen"].includes(page) &&
    s.filters.status.includes("苦手")
  ) {
    const id = current()?.id;
    deck = selected().result;
    if (s.seed) shuffle(deck, s.seed);
    if (!deck.length) {
      stop();
      page = "study";
      i = 0;
    } else {
      const match = deck.findIndex((w) => w.id === id);
      i = match >= 0 ? match : Math.min(i, deck.length - 1);
      if (page === "grid") i -= i % 60;
      back = flips.has(current().id);
      s.positions[page] = current().id;
    }
  }
  save();
  render();
}
function setMark(list, n) {
  list = list.filter((w) => mark(w) !== transition(mark(w), n));
  if (!list.length) return;
  undo = list.map((w) => [w, status(w)]);
  for (const w of list) s.h[w.id] = transition(mark(w), n);
  refreshMarks();
}
let from = "home",
  oldFilters;
document.addEventListener("click", (e) => {
  const button = e.target.closest("[data-do]");
  if (!button || button.disabled) return;
  const [cmd, a, id] = button.dataset.do.split(":"),
    n = Number(a);
  const wasPlaying = playing;
  stop();
  if (wasPlaying) render();
  if (cmd === "settings") {
    from = page;
    go(cmd);
    return;
  }
  if (cmd === "return") {
    if (modes[from]) start(from, true);
    else go(from);
    return;
  }
  if (["home", "stats", "search", "study"].includes(cmd)) {
    i = 0;
    go(cmd);
    return;
  }
  if (cmd === "resume") return start(s.last, true);
  if (cmd === "start") return start(a);
  if (cmd === "weak") {
    s.filters = initial().filters;
    s.filters.status = ["苦手"];
    return start("cards");
  }
  if (cmd === "filters") {
    oldFilters = structuredClone(s.filters);
    filters();
    dialog.showModal();
    return;
  }
  if (dialog.open) {
    const k = fields[filterIndex],
      vs = s.filters[k],
      v = options[filterIndex][n];
    if (cmd === "tab") filterIndex = n;
    if (cmd === "resetFilters") s.filters = initial().filters;
    if (cmd === "toggle")
      s.filters[k] = vs.includes(v) ? vs.filter((t) => t !== v) : [...vs, v];
    if (cmd === "none") s.filters[k] = [];
    if (cmd === "all") {
      const counts = selected().counts[filterIndex];
      s.filters[k] = options[filterIndex].filter(
        (t) => counts.has(t) || vs.includes(t),
      );
    }
    if (cmd === "apply") {
      dialog.close();
      i = 0;
      save();
      if (modes[page]) start(page, true);
      else render();
    } else {
      const y = $(".scroll").scrollTop;
      filters();
      if (cmd !== "tab") $(".scroll").scrollTop = y;
    }
    return;
  }
  if (cmd === "direction" || cmd === "shuffle") {
    if (cmd === "direction") {
      s.front = other();
      flips.clear();
      saveFaces();
    } else s.seed = s.seed ? 0 : 1 + Math.floor(Math.random() * 4294967294);
    save();
    if (modes[page]) start(page);
    else render();
    return;
  }
  if (cmd === "mark") return setMark([byId.get(id)], n);
  if (cmd === "undo") {
    for (const [w, v] of undo) s.h[w.id] = (mark(w) & 4) | v;
    undo = null;
    refreshMarks();
    return;
  }
  if (cmd === "sound") return speak(byId.get(id)[a], a, s, notify);
  if (cmd === "sample")
    return speak(a === "es" ? "Hola" : "Hello", a, s, notify);
  if (cmd === "prev" || cmd === "next") return move(cmd === "prev" ? -1 : 1);
  if (cmd === "play") {
    if (!wasPlaying) run();
    return;
  }
  if (cmd === "focus" || cmd === "repeat") {
    s[cmd] = !s[cmd];
    save();
    render();
    return;
  }
  if (cmd === "flip" || cmd === "turn") {
    const w = a ? byId.get(a) : current();
    const answer = !flips.has(w.id);
    if (answer) flips.add(w.id);
    else flips.delete(w.id);
    if (!a) back = answer;
    saveFaces();
    if (answer) seen(w);
    render();
    const lang = answer ? other() : s.front;
    if (s.auto) speak(w[lang], lang, s, notify);
    return;
  }
  if (cmd === "before" || cmd === "after") {
    i += cmd === "before" ? -60 : 60;
    if (page === "grid") position();
    render();
    scrollTo(0, 0);
    return;
  }
  if (cmd === "invert") {
    const toBack = deck.some((w) => !flips.has(w.id));
    for (const w of deck)
      if (toBack) flips.add(w.id);
      else flips.delete(w.id);
    saveFaces();
    render();
    return;
  }
  if (cmd === "large")
    return start("cards", false, a, page === "grid" ? deck : undefined);
  if (cmd === "limit") {
    s.limit = n;
    save();
    render();
    return;
  }
  if (cmd === "begin") {
    quiz = {
      engine: quizEngine(words, s.front),
      cursor: i,
      total: 0,
      skipped: 0,
      errors: [],
      target: s.limit || deck.length,
    };
    if (i) {
      deck = deck.slice(i).concat(deck.slice(0, i));
      quiz.cursor = 0;
    }
    advance();
    return;
  }
  if (cmd === "advance") return advance();
  if (cmd === "answer" && !quiz.answer) {
    quiz.answer = quiz.choices[n];
    quiz.total++;
    seen(current());
    if (quiz.answer !== current()) quiz.errors.push(current());
    render();
    speak(current()[other()], other(), s, notify);
    return;
  }
  if (cmd === "end") {
    quiz.done = true;
    render();
    return;
  }
  if (cmd === "again") return start("quiz");
  if (cmd === "bulk") return setMark(quiz.errors, 1);
  if (cmd === "backup") backup();
  if (
    cmd === "reset" &&
    confirm("学習済み・苦手と再開位置を消去します。バックアップ済みですか？") &&
    confirm("学習履歴を削除しますか？")
  )
    replace({ ...s, h: {}, positions: {}, last: "cards" });
});
dialog.oncancel = () => {
  s.filters = oldFilters;
  render();
};
document.oninput = (e) => {
  if (e.target.type === "search") {
    query = e.target.value;
    i = 0;
    stop();
    $("#matches").innerHTML = toolbar() + list();
  }
};
let touch;
main.addEventListener(
  "touchstart",
  (e) => {
    touch = e.target.closest(".big") ? e.touches[0] : null;
  },
  { passive: true },
);
main.addEventListener(
  "touchend",
  (e) => {
    if (page !== "cards" || !touch) return;
    const dx = e.changedTouches[0].clientX - touch.clientX;
    if (
      Math.abs(dx) > 60 &&
      Math.abs(dx) > Math.abs(e.changedTouches[0].clientY - touch.clientY)
    ) {
      if (e.cancelable) e.preventDefault();
      stop();
      move(dx < 0 ? 1 : -1);
      render();
    }
  },
  { passive: false },
);
const identityKey = (w) =>
  JSON.stringify([w.pos, w.sourceEs ?? w.es, w.category, w.level]).normalize();
async function reconcile(data) {
  const state = data.state;
  const ids = new Set([
    ...Object.keys(state.h),
    ...Object.values(state.positions),
  ]);
  const missing = [...ids].filter((id) => !byId.has(id));
  if (!missing.length) return;
  const index = new Map();
  for (let start = 0; start < words.length; start += 500) {
    await Promise.all(
      words.slice(start, start + 500).map(async (w) => {
        const hash = await digest(identityKey(w));
        index.set(hash, index.has(hash) ? null : w.id);
      }),
    );
  }
  const changes = [];
  for (const id of missing) {
    const next = index.get(data.identities?.[id]);
    if (!/^[a-f0-9]{32}$/.test(id) || !next || ids.has(next)) throw Error();
    ids.add(next);
    if (Object.hasOwn(state.h, id)) {
      state.h[next] = state.h[id];
      delete state.h[id];
    }
    for (const k of Object.keys(state.positions))
      if (state.positions[k] === id) state.positions[k] = next;
    const w = byId.get(next);
    changes.push(w.es + " / " + w.en);
  }
  validate(state, words);
  for (let j = 0; j < changes.length; j += 8)
    if (
      !confirm(
        "ID変更を検出しました。品詞・西語・分類・レベルが一意に一致します。履歴を以下に移しますか？\n" +
          changes.slice(j, j + 8).join("\n"),
      )
    )
      throw Error();
}
async function backup() {
  const state = structuredClone(s);
  const ids = new Set([
    ...Object.keys(state.h),
    ...Object.values(state.positions),
  ]);
  const identities = {};
  const anchors = new Map();
  for (const w of words) {
    const key = identityKey(w);
    anchors.set(key, (anchors.get(key) || 0) + 1);
  }
  for (const id of ids) {
    const key = identityKey(byId.get(id));
    if (anchors.get(key) === 1) identities[id] = await digest(key);
  }
  const payload = JSON.stringify({ state, version, identities });
  const hash = await digest(payload);
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify({ payload, hash })], { type: "application/json" }),
  );
  link.download = "YSSH-history.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}
function loadData(data) {
  words = data.words.map(forDisplay);
  version = data.version;
  byId = new Map(words.map((w) => [w.id, w]));
  options = optionsFor(words);
}
async function replace(state, data) {
  try {
    await write(state, data);
    if (data) loadData(data);
    s = state;
    if (!data) {
      flips.clear();
      saveFaces();
    }
    from = "home";
    query = "";
    deck = [];
    quiz = {};
    go("home");
    notify("端末に保存しました");
  } catch {
    alert("保存に失敗しました。以前のデータを維持します。");
  }
}
document.onchange = async (e) => {
  const el = e.target,
    k = el.dataset.key;
  stop();
  if (k) {
    if (k === "front") {
      flips.clear();
      saveFaces();
    }
    s[k] =
      el.type === "checkbox"
        ? el.checked
        : typeof s[k] === "number"
          ? Number(el.value)
          : el.value;
    save();
    render();
    return;
  }
  const file = el.files?.[0];
  if (!file) return;
  el.value = "";
  main.inert = true;
  notify("ファイルを確認中…");
  try {
    if (file.size > 16000000) throw Error();
    const text = await file.text();
    if (el.id === "data") {
      const {
        words: items,
        changes,
        version: v,
        revised,
      } = await prepare(parse(text), words);
      for (let j = 0; j < changes.length; j += 8) {
        if (
          !confirm(
            "翻訳修正として同じIDを維持しますか？\n" +
              changes
                .slice(j, j + 8)
                .map(([a, b]) => a.es + "　" + a.en + " → " + b.en)
                .join("\n"),
          )
        )
          return;
      }
      if (
        !confirm(
          `Spanish Vocabulary Master\n${revised ? "語形変更 " + revised + " 件。" : ""}${items.length} 語を端末内に保存します。履歴は維持されます。`,
        )
      )
        return;
      const state = structuredClone(s);
      const opts = optionsFor(items);
      fields.forEach(
        (f, j) =>
          (state.filters[f] = state.filters[f].filter((v) =>
            opts[j].includes(v),
          )),
      );
      await replace(state, {
        words: items,
        version: v,
        source: "Spanish Vocabulary Master",
        rights: "private only, unverified",
      });
    } else {
      if (!version) throw Error();
      const { payload, hash } = JSON.parse(text);
      if (typeof payload !== "string" || (await digest(payload)) !== hash)
        throw Error();
      const data = JSON.parse(payload);
      if (!/^[a-f0-9]{32}$/.test(data.version)) throw Error();
      if (data.state?.format !== s.format) throw Error();
      data.state = migrate(data.state);
      await reconcile(data);
      const state = validate(data.state, words);
      const lost = Object.keys(s.h).filter(
        (id) => s.h[id] !== state.h[id],
      ).length;
      if (
        confirm(
          `${data.version === version ? "同じ語彙版" : "異なる語彙版・参照ID照合済み"}\n履歴 ${Object.keys(s.h).length} 件 → ${Object.keys(state.h).length} 件\n変更・削除される既存履歴 ${lost} 件。設定と再開位置も上書きします。復元しますか？`,
        )
      )
        await replace(state);
    }
  } catch {
    alert(
      "形式、件数、語彙IDまたは対応関係を確認できません。現在のデータを維持します。",
    );
  } finally {
    main.inert = false;
    toast.hidden = true;
  }
};
function saveScroll() {
  if (page !== "grid") return;
  const first = [...document.querySelectorAll("article")].find(
    (el) => el.getBoundingClientRect().bottom > 0,
  );
  if (first && s.positions.grid !== first.dataset.id) {
    s.positions.grid = first.dataset.id;
    save();
  }
}
window.addEventListener("scroll", saveScroll, { passive: true });
window.addEventListener("pagehide", () => {
  stop();
  saveScroll();
});
window.speechSynthesis?.addEventListener("voiceschanged", () => {
  if (page === "settings" && !main.inert) render();
});
async function init() {
  try {
    await openDB();
    const data = await read("data");
    if (data) {
      if (data.words.length !== 15665) throw Error();
      loadData(data);
    }
    const state = await read("state");
    if (state) {
      s = validate(migrate(state), words);
      if (JSON.stringify(state) !== JSON.stringify(s))
        await write(s, undefined, true);
    }
    loadFaces();
    loaded = true;
    render();
  } catch {
    main.textContent =
      "端末の保存領域を開けません。データを削除せずに再起動してください。";
    return;
  }
  if ("serviceWorker" in navigator)
    try {
      await navigator.serviceWorker.register("./sw.js", { scope: "./" });
      const reg = await navigator.serviceWorker.ready;
      const ch = new MessageChannel();
      ch.port1.onmessage = (e) => {
        offline = e.data;
        if (page === "settings" && !main.inert) render();
      };
      reg.active.postMessage("check", [ch.port2]);
    } catch {
      notify("オフライン保存が未完了です");
    }
}
// A second writer could overwrite an older in-memory history.
if (navigator.locks) {
  const acquire = () =>
    navigator.locks.request(
      "YSSH-writer",
      { ifAvailable: true },
      async (lock) => {
        if (!lock) {
          main.textContent =
            "別のタブで学習中です。そのタブを閉じてから再読み込みしてください。";
          return;
        }
        const closed = new Promise((resolve) =>
          window.addEventListener("pagehide", resolve, { once: true }),
        );
        init();
        await closed;
      },
    );
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) location.reload();
  });
  acquire();
} else init();
