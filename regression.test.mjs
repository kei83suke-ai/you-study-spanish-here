import test from "node:test";
import assert from "node:assert/strict";
import { forms, migrate, transition, forDisplay } from "./forms.mjs";
import { speak, silence } from "./device.mjs";
import {
  initial,
  validate,
  prepare,
  digest,
  quizEngine,
  select,
} from "./core.mjs";
import { columns } from "./audit.mjs";
const fixture = (es, en) => ["Noun", es, en, "M / N", "A1"];
for (const [raw, want] of Object.entries({
  "niño/a": "niño, niña",
  "bonito/a": "bonito, bonita",
  "trabajador/a": "trabajador, trabajadora",
  "francés/a": "francés, francesa",
  "español/a": "español, española",
  "actor/actriz": "actor, actriz",
  "el niño/la niña": "el niño, la niña",
  "el/la estudiante": "el estudiante, la estudiante",
  "el/la proveedor/a": "el proveedor, la proveedora",
  "propenso/a a": "propenso a, propensa a",
  "feliz, feliz": "feliz",
  difícil: "difícil",
  "la mesa": "la mesa",
  "el agua": "el agua",
  "el/la médico": "el médico, la médica",
  "el/la juez": "el juez, la jueza",
}))
  test(raw, () => assert.equal(forms(raw).join(", "), want));
test("legacy states and filters", () => {
  const s = initial();
  s.h = { a: 0, b: 1, c: 2, d: 4, e: 5, f: 6 };
  s.filters.status = ["克服", "苦手"];
  s.positions.cards = "e";
  const words = Object.keys(s.h).map((id) => ({ id }));
  const n = validate(migrate(s), words);
  assert.deepEqual(Object.values(n.h), [0, 1, 0, 4, 5, 4]);
  assert.deepEqual(
    select(words, n.filters, n.h).result.map((w) => w.id),
    ["b", "e"],
  );
  assert.equal(n.positions.cards, "e");
  assert.equal(s.h.f, 6);
  assert.deepEqual(migrate(n), n);
  for (const val of [0, 1, 4, 5]) {
    assert.equal(transition(transition(val, 1), 1), val | 1);
    assert.equal(transition(transition(val, 2), 2), val & 4);
  }
});
test("Private form mapping keeps identity, rejects mismatched mapping", async () => {
  const before = [columns, fixture("el niño", "X"), fixture("la niña", "Y")];
  const old = await prepare(before, [], 2);
  const pack = {
    format: "YSSH-forms-1",
    legacy: before.slice(1).map((r) => r[1]),
    base: await digest(JSON.stringify(before)),
    rows: [columns, fixture("el niño, la niña", "X"), before[2]],
  };
  pack.target = await digest(JSON.stringify(pack.rows));
  const damaged = structuredClone(pack);
  damaged.rows[1][1] = "test";
  await assert.rejects(prepare(damaged, old.words, 2));
  const next = await prepare(pack, old.words.map(forDisplay), 2);
  assert.deepEqual(
    next.words.map((w) => w.id),
    old.words.map((w) => w.id),
  );
  assert.equal(next.words[1].es, "la niña");
  pack.legacy.reverse();
  await assert.rejects(prepare(pack, old.words, 2));
});
test("gender variants never distract, insufficient choices skip", () => {
  const words = ["niño/a", "niña", "tipo/a", "gato/a", "lobo/a"].map((es, i) =>
    forDisplay({
      es,
      en: "Word" + i,
      id: i,
      pos: "P",
      level: "A1",
      major: "M",
      category: "M / N",
    }),
  );
  for (const front of ["es", "en"]) {
    const choices = quizEngine(words, front)(words[0]);
    assert.equal(choices.length, 4);
    assert(!choices.includes(words[1]));
    assert.equal(quizEngine(words.slice(0, 4), front)(words[0]), null);
  }
});
test("speech sequencing, interruption, rapid switch", async () => {
  const log = [];
  let end;
  globalThis.SpeechSynthesisUtterance = class {
    constructor(text) {
      this.text = text;
    }
  };
  globalThis.window = {
    speechSynthesis: (globalThis.speechSynthesis = {
      getVoices: () =>
        ["es-MX", "en-US"].map((lang) => ({ lang, localService: true })),
      cancel() {},
      speak(u) {
        log.push(u.text);
        end = u.onend;
      },
    }),
  };
  const say = (t) => speak(t, "es", initial(), assert.fail);
  const pending = say("bonito/a");
  end();
  await new Promise((r) => setTimeout(r, 300));
  assert.deepEqual(log, ["bonito", "bonita"]);
  end();
  assert(await pending);
  const interrupted = say("alto/a");
  end();
  await Promise.resolve();
  silence();
  assert.equal(await interrupted, false);
  assert(!log.includes("alta"));
  const prev = say("niño/a"),
    late = end,
    next = say("feliz");
  late();
  end();
  assert.equal(await prev, false);
  assert(await next);
  assert(!log.includes("niña"));
});
