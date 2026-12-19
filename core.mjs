import { forms } from "./forms.mjs";
import { audit } from "./audit.mjs";
export const levels = ["A1", "A2", "B1", "B2", "C1", "C2"];
export const fields = ["level", "pos", "major", "category", "status", "topic"];
export const fold = (s) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300\u0301\u0308]/g, "")
    .normalize();
const key = (...a) => JSON.stringify(a).normalize().toLowerCase();
export async function digest(s) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 32);
}
export function parse(text) {
  if (/^[\[{]/.test(text.trimStart())) return JSON.parse(text);
  const rows = [];
  let quoted = false,
    row = [],
    cell = "";
  text = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && (c === "," || c === "\n")) {
      row.push(cell);
      cell = "";
      if (c === "\n") {
        rows.push(row);
        row = [];
      }
    } else cell += c;
  }
  if (quoted) throw Error("CSV");
  if (cell || row.length) rows.push([...row, cell]);
  return rows;
}
function buckets(a, fn) {
  const m = new Map();
  for (const w of a) {
    const k = fn(w);
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(w);
  }
  return m;
}
export async function prepare(rows, old = [], expected = 15665) {
  // A private import pairs each new Spanish field with its previous value.
  // Both tables must pass validation before any ID can be transferred.
  if (rows?.format === "YSSH-forms-1") {
    const { rows: after, legacy, base } = rows;
    if (!Array.isArray(legacy) || legacy.length !== expected)
      throw Error("Mapping size");
    audit(after, expected);
    const before = [
      after[0],
      ...after.slice(1).map((r, i) => [r[0], legacy[i], ...r.slice(2)]),
    ];
    if ((await digest(JSON.stringify(before))) !== base)
      throw Error("Mapping mismatch");
    const prior = await prepare(before, [], expected);
    const next = await prepare(after, [], expected);
    if (next.version !== rows.target) throw Error("Review checksum mismatch");
    const ids = new Set(old.map((w) => w.id));
    const existing = new Map(old.map((w) => [w.id, w]));
    for (const [i, w] of next.words.entries()) {
      const prev = prior.words[i];
      const match = existing.get(prev.id);
      if (
        old.length &&
        (!match ||
          match.pos !== w.pos ||
          match.en !== w.en ||
          ![prev.es, w.es].includes(match.sourceEs ?? match.es))
      )
        throw Error("Unknown mapping");
      w.id = prev.id;
      ids.delete(w.id);
    }
    if (ids.size || (old.length && old.length !== expected))
      throw Error("Incomplete mapping");
    next.revised = next.words.filter((w, i) => w.es !== legacy[i]).length;
    return next;
  }
  const report = audit(rows, expected);
  if (Object.values(report.counts).some((n) => !n) && expected === 15665)
    throw Error("levels");
  const words = rows.slice(1).map(([pos, es, en, category, level]) => ({
    pos,
    es,
    en,
    category,
    major: category.split(" / ")[0],
    level,
    search: fold(es + "\n" + en),
  }));
  const exact = (w) => key(w.pos, w.sourceEs ?? w.es, w.en);
  const anchor = (w) => key(w.pos, w.sourceEs ?? w.es, w.category, w.level);
  if (buckets(words, exact).size !== words.length)
    throw Error("Ambiguous identity");
  const previous = new Map(old.map((w) => [exact(w), w]));
  const used = new Set();
  for (const w of words) {
    const before = previous.get(exact(w));
    if (before) {
      w.id = before.id;
      used.add(w.id);
    }
  }
  const changes = [];
  const missing = buckets(
    old.filter((w) => !used.has(w.id)),
    anchor,
  );
  const fresh = buckets(
    words.filter((w) => !w.id),
    anchor,
  );
  for (const [k, group] of fresh) {
    const prior = missing.get(k);
    if (prior?.length === 1 && group.length === 1) {
      const w = group[0];
      w.id = prior[0].id;
      changes.push([prior[0], w]);
      used.add(w.id);
    }
  }
  // Never discard an unmatched old identity on an automatic update.
  if (used.size !== old.length) throw Error("Unresolved identities");
  for (let i = 0; i < words.length; i += 400)
    await Promise.all(
      words.slice(i, i + 400).map(async (w) => {
        if (!w.id) w.id = await digest(exact(w));
      }),
    );
  if (new Set(words.map((w) => w.id)).size !== words.length)
    throw Error("ID conflict");
  return {
    words,
    changes,
    version: await digest(JSON.stringify(rows)),
    report,
  };
}
export function select(words, filters, h, q = "") {
  const query = fold(q.trim()),
    result = [],
    counts = fields.map(() => new Map());
  const groups = fields.map((f) => new Set(filters[f]));
  for (const w of words) {
    if (query && !w.search.includes(query)) continue;
    const state = h[w.id] || 0;
    const values = [
      [w.level],
      [w.pos],
      [w.major],
      [w.category],
      [...(state & 1 ? ["苦手"] : []), state & 4 ? "学習済み" : "未学習"],
      [w.topic],
    ];
    let misses = 0,
      failed = -1;
    for (let i = 0; i < fields.length; i++)
      if (groups[i].size && !values[i].some((v) => groups[i].has(v))) {
        misses++;
        failed = i;
      }
    if (!misses) result.push(w);
    if (misses < 2)
      values.forEach((vs, i) => {
        if (!misses || failed === i)
          for (const v of vs) counts[i].set(v, (counts[i].get(v) || 0) + 1);
      });
  }
  return { result, counts };
}
export function shuffle(a, seed) {
  let x = seed;
  for (let i = a.length - 1; i > 0; i--) {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    const j = Math.floor((x / 4294967296) * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const norm = (s) =>
  fold(s)
    .replace(/\([^)]*\)/g, "")
    .trim()
    .replace(/^(?:el|la|los|las|un|una|the|a|an|to) /, "")
    .replace(/[.!?¡¿]/g, "")
    .trim();
const variants = (s) => [
  ...new Set(
    [norm(s), ...s.split(/[,;/|]|\s+(?:or|o)\s+/).map(norm)].filter(Boolean),
  ),
];
export function quizEngine(words, front) {
  const back = front === "es" ? (words[0]?.ja ? "ja" : "en") : "es";
  const index = new Map();
  const candidates = words.map((w) => {
    const aliases = (l) =>
      l === "es"
        ? [...new Set(forms(w.es).flatMap(variants))]
        : l === "ja"
          ? [
              ...variants(
                w.ja.replace(/[、／]/g, ",").replace(/（[^）]*）/g, ""),
              ),
              ...variants(w.en).map((x) => "en:" + x),
            ]
          : variants(w.en);
    const q = aliases(front),
      a = aliases(back);
    for (const t of q) {
      if (!index.has(t)) index.set(t, new Set());
      for (const x of a) index.get(t).add(x);
    }
    return {
      w,
      q,
      a,
      len: w[back].length,
      rank: levels.indexOf(w.level),
      article: /^(el|la|las|los|the|a|an|to) /i.test(w[back]),
    };
  });
  const lookup = new Map(candidates.map((c) => [c.w.id, c]));
  const pools = [(w) => w.category, (w) => w.topic ?? w.major, () => "*"].map(
    (fn) => {
      const map = buckets(candidates, (c) => key(c.w.pos, fn(c.w), c.rank));
      return (c, n) => map.get(key(c.w.pos, fn(c.w), n)) || [];
    },
  );
  return (w) => {
    const c = lookup.get(w.id);
    if (!c.q.length || !c.a.length) return null;
    const answers = [w],
      blocked = new Set(c.q.flatMap((t) => [...index.get(t)])),
      questions = new Set(c.q);
    for (const pool of pools)
      for (const delta of [0, 1]) {
        const group = delta
          ? [...pool(c, c.rank - 1), ...pool(c, c.rank + 1)]
          : pool(c, c.rank);
        const options = [];
        for (const d of group) {
          if (
            !d.a.length ||
            !d.q.length ||
            d.article !== c.article ||
            Math.max(c.len, d.len) > Math.min(c.len, d.len) * 1.85 + 1
          )
            continue;
          if (
            d.a.some((t) => blocked.has(t)) ||
            d.q.some((t) => questions.has(t))
          )
            continue;
          if (d.q.some((t) => [...index.get(t)].some((v) => c.a.includes(v))))
            continue;
          options.push([Math.abs(c.len - d.len) + Math.random() * 4, d]);
        }
        options.sort((a, b) => a[0] - b[0]);
        for (const [, d] of options) {
          if (
            d.a.some((t) => blocked.has(t)) ||
            d.q.some((t) => questions.has(t))
          )
            continue;
          answers.push(d.w);
          for (const t of d.q) {
            questions.add(t);
            for (const v of index.get(t)) blocked.add(v);
          }
          if (answers.length === 4)
            return shuffle(answers, Math.random() * 4294967296);
        }
      }
    return null;
  };
}
export function initial() {
  return {
    format: "YSSH-1",
    h: {},
    filters: Object.fromEntries(fields.map((f) => [f, []])),
    front: "en",
    theme: "system",
    auto: true,
    focus: false,
    speed: 1,
    delay: 2,
    gap: 2,
    times: 1,
    flip: 3,
    next: 3,
    repeat: false,
    es: "",
    en: "",
    seed: 0,
    positions: {},
    last: "cards",
    limit: 10,
    autoStart: false,
  };
}
export function optionsFor(words) {
  return [
    levels,
    ...fields
      .slice(1, 4)
      .map((k) => [...new Set(words.map((w) => w[k]))].sort()),
    ["苦手", "未学習", "学習済み"],
    [...new Set(words.map((w) => w.topic).filter(Boolean))].sort(),
  ];
}
export function validate(s, words) {
  const vol = s?.format === "YSSH-Vol1";
  const ids = new Set(words.map((w) => w.id)),
    options = optionsFor(words);
  const shape = (a, b) =>
    a &&
    typeof a === "object" &&
    !Array.isArray(a) &&
    Object.keys(a).sort().join("|") === Object.keys(b).sort().join("|");
  const record = (x) => x && typeof x === "object" && !Array.isArray(x);
  const modes = ["cards", "grid", "listen", "quiz"];
  if (
    !shape(s, vol ? { ...initial(), ja: "" } : initial()) ||
    (!vol && s.format !== "YSSH-1") ||
    !record(s.h) ||
    !record(s.positions) ||
    !Object.entries(s.h).every(
      ([id, v]) => ids.has(id) && [0, 1, 4, 5].includes(v),
    ) ||
    !Object.entries(s.positions).every(
      ([mode, id]) => modes.includes(mode) && ids.has(id),
    ) ||
    !shape(s.filters, initial().filters) ||
    !fields.every(
      (k, i) =>
        Array.isArray(s.filters[k]) &&
        s.filters[k].length <= options[i].length &&
        s.filters[k].every((v) => options[i].includes(v)),
    ) ||
    (vol
      ? !["ja", "es"].includes(s.front) ||
        typeof s.ja !== "string" ||
        s.ja.length > 1024
      : !["en", "es"].includes(s.front)) ||
    !["system", "light", "dark"].includes(s.theme) ||
    !modes.includes(s.last) ||
    !["auto", "focus", "repeat", "autoStart"].every(
      (k) => typeof s[k] === "boolean",
    ) ||
    !["es", "en"].every(
      (k) => typeof s[k] === "string" && s[k].length < 1024,
    ) ||
    ![10, 20, 50, 100, 0].includes(s.limit) ||
    !Number.isInteger(s.seed) ||
    s.seed < 0 ||
    s.seed > 4294967295 ||
    !Number.isFinite(s.speed) ||
    s.speed < 0.5 ||
    s.speed > 1.5 ||
    ![1, 2, 3].includes(s.times) ||
    !["delay", "gap", "flip", "next"].every(
      (k) =>
        Number.isInteger(s[k]) &&
        s[k] >= (["flip", "next"].includes(k) ? 1 : 0) &&
        s[k] <= 10,
    )
  )
    throw Error("Invalid backup");
  return s;
}
