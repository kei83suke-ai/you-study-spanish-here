import fs from "node:fs";
import assert from "node:assert/strict";
import {
  prepare,
  parse,
  quizEngine,
  initial,
  fields,
  select,
  optionsFor,
  fold,
  validate,
  shuffle,
} from "./core.mjs";
const rows = parse(fs.readFileSync(process.argv[2], "utf8"));
const { words } = await prepare(rows);
const s = initial();
assert.equal(s.seed, 0);
assert.ok(words.every((w, i) => w.es === rows[i + 1][1] && w.en === rows[i + 1][2]));
const regular = select(words, s.filters, s.h).result;
assert.ok(shuffle(regular, 42).some((w, i) => w !== words[i]));
assert.deepEqual(select(words, s.filters, s.h).result, words);
assert.equal(fold("ÁéíóüÑ"), "aeiouñ");
assert.notEqual(fold("ñ"), fold("n"));
assert.equal(new Set(shuffle([...words], 42)).size, words.length);
const opts = optionsFor(words);
for (let i = 0; i < words.length; i++)
  s.h[words[i].id] = [0, 1, 2, 4, 5, 6][i % 6];
validate(s, words);
assert.throws(() => validate({ ...s, h: { x: 4 } }, words));
assert.throws(() => validate({ ...s, format: "other" }, words));
assert.throws(() => validate({ ...s, speed: 9 }, words));
assert.equal(select(words, s.filters, s.h).result.length, 15665);
for (let i = 0; i < 30; i++) {
  const chosen = opts.map((a, j) =>
    i % (j + 2) ? [a[i % a.length], a[(i + 2) % a.length]] : [],
  );
  const f = Object.fromEntries(fields.map((k, j) => [k, chosen[j]]));
  const { result, counts } = select(words, f, s.h);
  const values = (w, k) =>
    k === "status"
      ? [
          ["未判定", "苦手", "克服"][s.h[w.id] & 3],
          s.h[w.id] & 4 ? "学習済み" : "未学習",
        ]
      : [w[k]];
  const match = (w, skip) =>
    fields.every(
      (k) =>
        k === skip ||
        !f[k].length ||
        values(w, k).some((x) => f[k].includes(x)),
    );
  assert.deepEqual(
    result,
    words.filter((w) => match(w)),
  );
  fields.forEach((k, j) => {
    const ref = new Map();
    for (const w of words)
      if (match(w, k))
        for (const x of values(w, k)) ref.set(x, (ref.get(x) || 0) + 1);
    assert.deepEqual(counts[j], ref);
  });
}
console.log("Filters OK");
for (const front of ["en", "es"]) {
  const back = front === "en" ? "es" : "en",
    make = quizEngine(words, front);
  const truth = new Map();
  for (const w of words) {
    const k = fold(w[front]);
    if (!truth.has(k)) truth.set(k, new Set());
    truth.get(k).add(fold(w[back]));
  }
  let skipped = 0;
  for (const w of words) {
    const choices = make(w);
    if (!choices) {
      skipped++;
      continue;
    }
    assert.equal(new Set(choices.map((d) => fold(d[back]))).size, 4);
    assert(choices.includes(w));
    for (const d of choices) {
      assert.equal(d.pos, w.pos);
      if (d !== w) assert(!truth.get(fold(w[front])).has(fold(d[back])));
    }
  }
  console.log(front, { skipped });
}
const updated = [rows[0], ...rows.slice(1).reverse()];
updated[1] = updated[1].with(2, "__fixture__");
const next = await prepare(updated, words);
assert.equal(next.changes.length, 1);
assert.deepEqual(
  next.words.map((w) => w.id),
  words.map((w) => w.id).reverse(),
);
await assert.rejects(prepare(updated.slice(0, -1), words));
console.log("ID OK");
