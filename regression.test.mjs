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

import { header, stage, fetchVersion, fresh } from "./volume.mjs";
const item = (id, major = "基本") => [
  id,
  "テスト" + id,
  "es" + id,
  "en" + id,
  "名詞",
  "A1",
  "高",
  major,
];
test("Vol1 stable IDs, edit, order, addition and candidate quarantine", async () => {
  const before = await stage([
    header,
    item("AA"),
    item("BB"),
    item("CC", "照合候補"),
  ]);
  const edit = item("AA");
  edit[1] = "変更";
  const next = await stage(
    [header, item("BB"), edit, item("DD"), item("CC")],
    before,
  );
  assert.equal(next.cards[0], before.cards[1]);
  assert.equal(next.cards[1].ja, "変更");
  assert.deepEqual([next.added, next.changed, next.held], [1, 1, 1]);
  assert.equal(next.cards[3].major, "照合候補");
  const s = fresh();
  s.h.AA = 5;
  s.positions.cards = "AA";
  assert.equal(validate(s, next.cards).h.AA, 5);
  for (const rows of [
    [],
    [item("AA")],
    [item("AA"), item("AA")],
    [item("ZZ", "不正")],
    [["ZZ"]],
  ])
    await assert.rejects(stage([header, ...rows], before));
});
test("Vol1 race retry and unavailable sync", async () => {
  const rows = [header, item("AA")];
  const series = ["1", rows, "2", "2", rows, "2"];
  const next = await fetchVersion(async () => series.shift());
  assert.equal(next.rev, "2");
  assert.equal(
    (
      await fetchVersion(async (values) => {
        assert.ok(!values);
        return "2";
      }, next)
    ).cards,
    next.cards,
  );
  for (const reason of ["offline", "401"])
    await assert.rejects(
      fetchVersion(async () => {
        throw Error(reason);
      }, next),
    );
  assert.deepEqual(forms("Muy bien, gracias"), ["Muy bien, gracias"]);
  assert.deepEqual(forms("el niño, la niña"), ["el niño", "la niña"]);
});
test("Gender pairs within expressions", () => {
  assert.equal(forms("Estoy contento, Estoy contenta").length, 2);
  assert.equal(forms("nuevos, nuevas").length, 2);
  assert.equal(forms("Hola, por favor").length, 1);
});
test("Google mock — expired session and network failure retain old data", async () => {
  const { connect, download, active } = await import("./volume.mjs");
  const before = await stage([header, item("AA")]);
  const prev = globalThis.window,
    net = globalThis.fetch;
  try {
    globalThis.window = {
      google: {
        accounts: {
          oauth2: {
            initTokenClient: ({ callback }) => ({
              requestAccessToken() {
                callback(
                  Object.fromEntries([
                    ["access_token", "test"],
                    ["expires_in", 3600],
                  ]),
                );
              },
            }),
          },
        },
      },
    };
    connect(
      "demo",
      () => {},
      () => assert.fail(),
    );
    assert.ok(active());
    globalThis.fetch = async () => {
      throw Error("offline");
    };
    await assert.rejects(download("demo", before), /offline/);
    globalThis.fetch = async () => new Response("", { status: 401 });
    await assert.rejects(download("demo", before), /401/);
    assert.ok(!active());
    assert.equal(before.cards[0].id, "AA");
  } finally {
    globalThis.window = prev;
    globalThis.fetch = net;
  }
});

import { upgrade } from "./volume.mjs";
test("Vol2 expands the default deck, preserving explicit selections and history", () => {
  const prior = fresh();
  delete prior.filters.topic;
  prior.filters.major = ["基本"];
  prior.h = { AA: 5 };
  const next = upgrade(prior);
  assert.deepEqual(next.filters.major, []);
  assert.deepEqual(next.h, prior.h);
  assert.deepEqual(prior.filters.major, ["基本"]);
  prior.filters.major = ["地域"];
  assert.deepEqual(upgrade(prior).filters.major, ["地域"]);
});
test("Vol2 joins every deck by ID and shares a verb across senses", async () => {
  const cards = ["基本", "地域", "照合候補", "未照合候補"].map((name, i) => {
    const row = item("ID" + i, name);
    row[2] = "probar";
    row[4] = "動詞";
    return row;
  });
  const rows = {
    format: "YSSH-Cards2",
    cards: [header, ...cards],
    categories: [
      ["カードID"],
      ...cards.map(([id]) => [id, "大", "小", "probar"]).reverse(),
    ],
    tables: [
      ["Infinitivo"],
      [
        "probar",
        "probando",
        "probado",
        ...Array(8).fill("a|b|c|d|e|f"),
        "a|b",
        "a|b",
        "x",
        "test",
      ],
    ],
  };
  const data = await stage(rows);
  assert.equal(data.cards.length, 4);
  assert.ok(data.cards.every((w) => w.topic === "大" && data.verbs[w.lemma]));
  rows.tables[1][3] = "a|b";
  await assert.rejects(stage(rows, data));
  rows.tables[1][3] = "a|b|c|d|e|f";
  rows.categories.pop();
  await assert.rejects(stage(rows, data));
});
