import { upgrade } from "./volume.mjs";
import { openTable } from "./verbs.mjs";
import { commitVolume, readVolume } from "./device.mjs";
import { fresh, stage, download, connect, active } from "./volume.mjs";
import { transition } from "./forms.mjs";
import {
  fields,
  select,
  initial,
  optionsFor,
  shuffle,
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
const langs = { ja: "日本語", en: "英語", es: "スペイン語" },
  labels = [
    "CEFR レベル",
    "品詞",
    "デッキ",
    "小カテゴリー",
    "学習状態",
    "大カテゴリー",
  ];
let s = fresh(),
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
const other = () => (s.front === "ja" ? "es" : "ja");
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
    write(s, undefined, false, "vol2").catch(() =>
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
  if (page === "home" && deferred) syncNow();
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
 <p>${words.length ? (resume ? esc(resume[s.front]) : count(selected().result.length) + " 枚　•　" + esc(s.filters.major.join("・") || "全デッキ") + " " + esc(s.filters.level.join("・"))) : "Google に接続するか、Cards の CSV を選んでください。"}</p>
 ${words.length ? btn("resume", (resume ? "学習を再開" : "学習を始める") + icon("right"), "white") : btn("settings", "接続・取り込み", "white")}</div></section>
 ${tiles()}<section class="panel"><button class="review" data-do="weak" ${weak ? "" : "disabled"}>${icon("weak")}苦手の復習 <b>${weak} 語</b>${icon("right")}</button>
 <div class="summary"><strong>全体の学習進捗</strong><b>${count(learned)} / ${count(words.length)} 語</b></div>${bar(learned, words.length)}</section>`;
}
function tiles() {
  const available = selected().result.length;
  return `${words.length && !available ? btn("filters", "条件を変更（該当なし）", "wide") : ""}<h3>学習モード</h3><div class="tiles">${Object.keys(
    modes,
  )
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
  return `<div class="row">${btn("filters", icon("filter") + "絞り込み " + count(selected().result.length))}${btn("direction", s.front === "ja" ? "日 → 西" : "西 → 日")}${btn("shuffle", s.seed ? "ランダム ✓" : "通常順", s.seed ? "on" : "")}</div>`;
}
function filters() {
  const { counts, result } = selected();
  const k = fields[filterIndex],
    values = s.filters[k];
  dialog.innerHTML = `<div class="row"><strong>絞り込み　${count(result.length)} 語</strong>${btn("resetFilters", "リセット")}</div><div class="chips">${[0, 1, 2, 5, 3, 4].map((j) => btn("tab:" + j, labels[j] + " " + s.filters[fields[j]].length, filterIndex === j ? "primary" : "")).join("")}</div>
 <div class="row">${k === "status" || k === "major" ? btn("none", k === "major" ? "すべて" : "全件", values.length ? "" : "on") : btn("all", "一括選択")}${btn("none", "一括解除")}</div><div class="chips scroll">${options[
   filterIndex
 ]
   .map((v, j) => {
     if (
       k === "category" &&
       s.filters.topic.length &&
       !words.some((w) => w.category === v && s.filters.topic.includes(w.topic))
     )
       return "";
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
    sessionStorage.setItem(
      "yssh.vol1.faces",
      JSON.stringify([s.front, [...flips]]),
    );
  } catch {}
}
function loadFaces() {
  try {
    const [front, ids] = JSON.parse(
      sessionStorage.getItem("yssh.vol1.faces") || "[]",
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
  l === "ja" ? "" : ib("sound:" + l + ":" + w.id, "sound", langs[l] + "を再生");
const verbButton = (w) =>
  w.pos.startsWith("動詞") && w.lemma && volume.verbs?.[w.lemma]
    ? btn("verb:" + w.id, "活用表を見る", "verb-open")
    : "";
const face = (w, l) =>
  esc(w[l]) + (l === "es" ? "<span class=uk>" + esc(w.en) + "</span>" : "");
const sounds = (w) =>
  '<div class="dual">西 ' + audio(w, "es") + " 英 " + audio(w, "en") + "</div>";
function player() {
  const w = current(),
    l = back ? other() : s.front,
    listening = page === "listen";
  return `<div class="row"><b>${i + 1} / ${count(deck.length)}</b>${!listening ? btn("focus", s.focus ? "集中解除" : "集中モード") : btn("repeat", s.repeat ? "リピート ✓" : "リピート")}</div>${bar(i + 1, deck.length)}
 <section class="big ${weakClass(w)} ${back && !listening ? "back" : ""}">${tags(w)}
 ${listening ? (s.front === "es" ? ["es", "en", "ja"] : ["ja", "es", "en"]).map((lang) => `<div lang="${lang}">${esc(w[lang])} ${audio(w, lang)}</div>`).join("") : `<button data-do="flip" lang="${l}">${face(w, l)}</button>${l === "es" ? sounds(w) + verbButton(w) : ""}`}</section>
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
 ${search ? ["ja", "es", "en"].map((lang) => `<div>${esc(w[lang])} ${audio(w, lang)}</div>`).join("") : `<button class="word" data-do="turn:${w.id}" lang="${l}">${face(w, l)}</button>`}
 ${!search && l === "es" ? sounds(w) + verbButton(w) : ""}<footer>${marks(w, !search)}</footer></article>`;
   })
   .join(
     "",
   )}</div>${rows.length > 60 ? btn("after", "次の60件", "wide", i + 60 >= rows.length) : ""}`;
}
function question() {
  if (!quiz.engine)
    return `<section class="panel"><h3>問題数</h3><div class="chips">${[10, 20, 50, 100, 0].map((n) => btn("limit:" + n, n || "全件", s.limit === n ? "on" : "")).join("")}</div><p>選択肢が揃わない問題はスキップします。</p>${btn("begin", "クイズを始める", "primary wide")}</section>`;
  if (quiz.done)
    return `<section class="panel"><h2>${quiz.total - quiz.errors.length} / ${quiz.total} 問正解</h2><p>スキップ　${quiz.skipped} 件</p>${quiz.errors.length ? btn("bulk", "間違えた単語を苦手に登録", "rust") + quiz.errors.map((w) => `<p>${esc(w.ja)}　/　${esc(w.es)} ${audio(w, "es")}</p>`).join("") : ""}${btn("again", "もう一度", "wide")}</section>`;
  const w = current();
  return `<section class="panel ${weakClass(w)}"><small>第 ${quiz.total + (quiz.answer ? 0 : 1)} 問</small><h2>${face(w, s.front)} ${audio(w, s.front)}</h2>${tags(w)}
 ${quiz.choices.map((d, j) => btn("answer:" + j, (quiz.answer ? (d === w ? "✓ 正解　" : d === quiz.answer ? "×　" : "") : "") + face(d, other()), "wide " + (quiz.answer && d === w ? "on" : ""), !!quiz.answer)).join("")}
 ${quiz.answer ? `<p>${esc(w.en)}</p><div class="row">${audio(w, "es")}${marks(w)}${btn("advance", "次へ", "primary")}</div>` : ""}${btn("end", "結果を見る")}</section>`;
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
    ["レベル別", "品詞別", "デッキ別"]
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
 ${syncPanel()}<section class="panel"><h3>データ管理 · Vol. 2</h3><p>オフライン保存　${offline && words.length ? "完了" : "未完了"}</p>
 <small>YSSH Vocabulary Master ・本人専用<br>再配布不可 ・権利確認未了<br>${count(words.length)} 語　${version.slice(0, 12)}</small>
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
  if (page === "home")
    content =
      home() +
      (message && !active() ? btn("settings", "Google に再接続", "wide") : "");
  if (page === "settings") content = settings();
  if (page === "stats") content = stats();
  if (page === "study") content = toolbar() + tiles();
  if (page === "search")
    content = `<input type="search" placeholder="日本語・西語・英語で検索" aria-label="単語検索" value="${esc(query)}"><div id="matches">${toolbar() + list()}</div>`;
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
      if (!(await say(s.front === "ja" ? "en" : "es")) || runId !== epoch)
        break;
      await wait(s.delay);
      for (let j = 0; j < s.times && runId === epoch; j++) {
        if (!(await say(s.front === "ja" ? "es" : "en"))) {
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
        if (s.auto && s.front === "es" && !(await say("es"))) break;
        if (runId !== epoch) return;
        await wait(s.flip);
        if (runId !== epoch) return;
        back = true;
        flips.add(w.id);
        saveFaces();
        seen(w);
        render();
      }
      if (s.auto && other() === "es" && !(await say("es"))) break;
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
  if (cmd === "google") return authorize();
  if (cmd === "update") return syncNow(true);
  if (cmd === "legacy") return backup(legacy);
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
    if (k === "topic" && ["toggle", "none", "all"].includes(cmd))
      s.filters.category = [];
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
  if (cmd === "direction") {
    s.front = other();
    flips.clear();
    saveFaces();
    save();
    if (modes[page]) start(page, true);
    else render();
    return;
  }
  if (cmd === "verb") {
    const w = byId.get(a);
    return openTable(
      w,
      volume.verbs[w.lemma],
      (value) => speak(value, "es", s, notify),
      stop,
    );
  }
  if (cmd === "shuffle") {
    s.seed = s.seed ? 0 : 1 + Math.floor(Math.random() * 4294967294);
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
    if (s.auto && lang === "es") speak(w[lang], lang, s, notify);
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
    speak(current().es, "es", s, notify);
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
async function backup(old) {
  const state = structuredClone(old?.state ?? s);
  const payload = JSON.stringify({
    state,
    version: old?.version ?? version,
    identities: {},
  });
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
  volume = data;
  words = data.cards;
  version = data.version;
  byId = new Map(words.map((w) => [w.id, w]));
  options = optionsFor(words);
}
async function replace(state, data) {
  try {
    await write(state, data, false, "vol2");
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
      const next = await stage(parse(text), volume);
      if (
        confirm(
          "Cards " +
            next.cards.length +
            " 枚。追加 " +
            next.added +
            "・変更 " +
            next.changed +
            "・保留 " +
            next.held +
            "。履歴を保って取り込みますか？",
        )
      )
        await install({ ...next, sheet: volume?.sheet });
    } else {
      if (!version) throw Error();
      const { payload, hash } = JSON.parse(text);
      if (typeof payload !== "string" || (await digest(payload)) !== hash)
        throw Error();
      const data = JSON.parse(payload);
      if (!/^[a-f0-9]{32}$/.test(data.version)) throw Error();
      if (data.state?.format !== s.format) throw Error();
      const state = validate(upgrade(data.state), volume.cards);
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
  if (
    page === "settings" &&
    !main.inert &&
    !document.activeElement.matches("input")
  )
    render();
});
let volume,
  legacy,
  busy = false,
  deferred = false,
  message = "";
const pref = (key) => localStorage.getItem("yssh.vol1." + key) || "";
function syncPanel() {
  return `<section class="panel"><h3>Google Sheets · Cards</h3>
 <p>非公開のまま読み込みます。版の確認にドライブのメタデータ、語彙の取得にスプレッドシート全体の読み取り権限を使います。書き込みは行いません。</p>
 <label>OAuth クライアント ID<input id="client" value="${esc(pref("client"))}"></label>
 <label>シート URL または ID<input id="sheet" value="${esc(pref("sheet"))}"></label>
 ${btn("google", pref("client") ? "Google に再接続" : "Google に接続", "primary wide", busy)}
 ${btn("update", "今すぐ更新", "wide", busy)}
 <p role="status">${esc(message)} ${volume?.checked ? "最終同期 " + new Date(volume.checked).toLocaleString("ja-JP") : ""}</p>
 ${volume ? `<small>追加 ${volume.added} ・変更 ${volume.changed} ・保留 ${volume.held}　活用表 ${Object.keys(volume.verbs || {}).length} 件</small>` : ""}
 ${legacy ? "<p>旧履歴 " + Object.keys(legacy.state.h || {}).length + " 件はID未対応のため別に保管しています。</p>" + btn("legacy", "旧履歴を保存", "wide") : ""}</section>`;
}
function authorize() {
  const client = $("#client").value.trim(),
    sheet = $("#sheet")
      .value.trim()
      .replace(/^https:\/\/docs\.google\.com\/spreadsheets\/d\//, "")
      .split("/")[0];
  if (
    !/^[\w-]+\.apps\.googleusercontent\.com$/.test(client) ||
    !/^[-\w]{20,100}$/.test(sheet)
  )
    return notify("クライアント ID とシート URL を確認してください");
  if (volume?.sheet && sheet !== volume.sheet)
    return notify("接続先の変更を保留しました");
  connect(
    client,
    () => {
      localStorage.setItem("yssh.vol1.client", client);
      localStorage.setItem("yssh.vol1.sheet", sheet);
      syncNow(true);
    },
    () => notify("Google に再接続してください。ポップアップを許可してください"),
  );
}
async function install(next) {
  const state = structuredClone(s);
  const opt = optionsFor(next.cards);
  fields.forEach(
    (k, j) =>
      (state.filters[k] = state.filters[k].filter((v) => opt[j].includes(v))),
  );
  await commitVolume(state, next, volume);
  s = state;
  loadData(next);
  deferred = false;
  undo = null;
  from = "home";
  render();
}
async function syncNow(manual = false) {
  if (!loaded || busy || main.inert || !navigator.onLine)
    return manual && notify("通信状態を確認してください");
  if (!active()) {
    if (manual || pref("client")) {
      message = "Google に再接続してください";
      if (manual) notify(message);
      if (page === "home") render();
    }
    return;
  }
  busy = true;
  const base = volume,
    sheet = pref("sheet");
  try {
    const next = await download(sheet, base);
    if (base !== volume || main.inert) return;
    if (modes[page] || dialog.open || page === "search") {
      deferred = true;
      return;
    }
    main.inert = true;
    try {
      await install({ ...next, sheet, checked: Date.now() });
      message = "同期完了";
    } finally {
      main.inert = false;
    }
  } catch (err) {
    message = err.message || "同期失敗";
  } finally {
    busy = false;
    if (
      page === "settings" &&
      !main.inert &&
      !document.activeElement.matches("input")
    )
      render();
    if (!deferred && message) notify(message);
  }
}
window.addEventListener("online", () => syncNow());
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) syncNow();
});
async function init() {
  try {
    await openDB();
    const prior = await read("state");
    if (prior)
      legacy = { state: prior, version: (await read("data"))?.version };
    let data = await readVolume(),
      state = await read("state", "vol2");
    if (!data) {
      const v1 = await readVolume("vol1");
      if (v1) {
        const priorState = await read("state", "vol1");
        data = {
          ...v1,
          rev: null,
          verbs: {},
          cards: v1.cards.map((w) => ({
            ...w,
            topic: "同期待ち",
            category: "同期待ち",
            lemma: "",
          })),
        };
        state = validate(upgrade(priorState || fresh()), data.cards);
        await commitVolume(state, data);
      }
    }
    if (data) loadData(data);
    if (state) s = validate(upgrade(state), words);
    loadFaces();
    loaded = true;
    syncNow();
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
        if (
          page === "settings" &&
          !main.inert &&
          !document.activeElement.matches("input")
        )
          render();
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
