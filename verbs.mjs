const persons = [
  "yo",
  "tú",
  "él / ella / usted",
  "nosotros / nosotras",
  "vosotros / vosotras",
  "ellos / ellas / ustedes",
];
const tense = [
  "直説法・現在",
  "点過去",
  "線過去",
  "未来",
  "過去未来",
  "接続法・現在",
  "接続法・過去 -ra",
  "接続法・過去 -se",
  "肯定命令",
];
const perfect = [
  ["直説法・現在完了", "he has ha hemos habéis han"],
  ["直説法・過去完了", "había habías había habíamos habíais habían"],
  ["直説法・未来完了", "habré habrás habrá habremos habréis habrán"],
  ["直説法・過去未来完了", "habría habrías habría habríamos habríais habrían"],
  ["接続法・現在完了", "haya hayas haya hayamos hayáis hayan"],
  [
    "接続法・過去完了 -ra",
    "hubiera hubieras hubiera hubiéramos hubierais hubieran",
  ],
  [
    "接続法・過去完了 -se",
    "hubiese hubieses hubiese hubiésemos hubieseis hubiesen",
  ],
];
function el(parent, tag, text, cls) {
  const e = document.createElement(tag);
  if (text) e.textContent = text;
  if (cls) e.className = cls;
  parent.append(e);
  return e;
}
export function openTable(w, row, say, stop) {
  const d = el(document.body, "dialog", "", "conjugate");
  d.setAttribute("aria-label", "動詞の活用表");
  const marks = new Set(
    row[13].slice(1).split(",").filter(Boolean).map(Number),
  );
  const button = (parent, label, fn) => {
    const b = el(parent, "button", label);
    b.onclick = fn;
    return b;
  };
  function sound(parent, text, irregular = false) {
    if (text === "-") return el(parent, "span", "—");
    for (const form of text.split("/")) {
      const b = button(parent, form, () => say(form));
      b.lang = "es";
      b.setAttribute("aria-label", form + " を再生");
      if (irregular) b.className = "irregular";
      const svg = document.querySelector('main [data-do^="sound:es"] svg');
      if (svg) b.append(svg.cloneNode(true));
    }
  }
  function line(parent, k, v, idx) {
    const r = el(parent, "div", "", "inflect");
    el(r, "span", k);
    sound(el(r, "div"), v, marks.has(idx));
  }
  const title = el(d, "div", "", "row");
  sound(title, row[0]);
  button(title, "閉じる", () => d.close());
  el(d, "strong", w.ja);
  el(d, "small", w.en);
  line(d, "現在分詞", row[1], 0);
  line(d, "過去分詞", row[2], 1);
  const nav = el(d, "div", "", "tenseNav"),
    body = el(d, "section");
  const show = (n) => {
    stop();
    for (const [i, b] of [...nav.children].entries())
      b.setAttribute("aria-pressed", String(n === i));
    body.replaceChildren();
    el(body, "h3", tense[n]);
    row[n + 3]
      .split("|")
      .forEach((x, i) =>
        line(body, n === 8 ? persons[[1, 4][i]] : persons[i], x, 2 + n * 6 + i),
      );
    if (n === 8 || row[0].endsWith("se")) {
      const [nos, neg] = row[12].split("|");
      line(body, "補足・nosotros", nos);
      line(body, "否定・tú", neg);
      if (row[0] === "levantarse") line(body, "現在分詞・yo", "levantándome");
    }
  };
  tense.forEach((t, i) => button(nav, t, () => show(i)));
  show(0);
  el(
    d,
    "small",
    "下線は規則形との違い（代名詞の結合を含む）。— は対象外または未収録。",
  );
  function guide(label) {
    const det = el(d, "details");
    el(det, "summary", label);
    return det;
  }
  const pp = guide("完了形の作り方");
  el(
    pp,
    "p",
    "haber の活用形 ＋ 過去分詞。過去分詞は性・数で変化しません。再帰代名詞は haber の前に置きます。",
  );
  const list = el(pp, "select");
  list.setAttribute("aria-label", "完了形の種類");
  perfect.forEach(([t]) => el(list, "option", t));
  const aux = el(pp, "div");
  function update() {
    stop();
    aux.replaceChildren();
    perfect[list.selectedIndex][1]
      .split(" ")
      .forEach((h, i) => line(aux, persons[i], h));
    el(aux, "p", "＋ " + row[2]);
  }
  list.onchange = update;
  update();
  const imp = guide("命令形の作り方");
  for (const text of [
    "肯定 tú は原則、直説法現在の三人称単数。vosotros は不定詞の末尾の r を d に変更。",
    "usted・nosotros・ustedes は原則、接続法現在の三人称単数・一人称複数・三人称複数をそれぞれ使います。",
    "否定は全人称で no ＋ 接続法現在。代名詞は動詞の前に置きます。",
    "肯定では代名詞を後ろに付け、強勢を保ちます。nosotros は末尾の s、vosotros は原則 d が落ちます。",
    "levántate・levantaos・levantémonos・no te levantes",
    "irse は vete・idos（iros も可）・vámonos・no te vayas。",
    "不規則な tú と派生形",
  ])
    el(imp, "p", text);
  for (const pair of [
    "decir di",
    "hacer haz",
    "ir ve",
    "poner pon",
    "salir sal",
    "ser sé",
    "tener ten",
    "venir ven",
    "componer compón",
    "mantener mantén",
    "predecir predice",
    "deshacer deshaz",
  ])
    line(imp, ...pair.split(" "));
  const y = scrollY;
  d.onclose = () => {
    stop();
    d.remove();
    window.scrollTo(0, y);
  };
  d.showModal();
}
