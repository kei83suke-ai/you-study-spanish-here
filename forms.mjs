// Expand explicit shorthand only. Single-form additions require a reviewed import.
function feminine(word) {
  if (word === "actor") return "actriz";
  if (/o$/u.test(word)) return word.slice(0, -1) + "a";
  if (/(?:és|án|ón|ín)$/u.test(word))
    return (
      word
        .normalize("NFD")
        .replace(/\u0301/g, "")
        .normalize() + "a"
    );
  if (/(?:or|ol|al)$/u.test(word)) return word + "a";
  return null;
}
export function forms(text) {
  const pair = text.toLowerCase().split(/\s*,\s*/);
  if (pair.length === 2 && pair[0] === pair[1]) return [text.split(",")[0]];
  // Only split coordinated gender variants, not commas in sentences.
  const stem = (value) =>
    value.replace(/\bel\b/gu, "la").replace(/[oa]s?(?=[^\p{L}]|$)/gu, "a");
  const coordinated = pair.some(
    (v, i) => i > 0 && stem(v) === stem(pair[i - 1]),
  );
  if (
    !coordinated &&
    !/^(?:ese|este|aquel|cualquier),/i.test(text) &&
    pair.length > 1 &&
    !text.includes("/") &&
    !(
      pair.length === 2 &&
      ((/^el /.test(pair[0]) && /^la /.test(pair[1])) ||
        feminine(pair[0]) === pair[1] ||
        (pair[0] === "rey" && pair[1] === "reina"))
    )
  )
    return [text];
  const out = [];
  for (const part of text.normalize().split(/\s*,\s*/)) {
    const dual = /^el\s*\/\s*la\s+(.+)$/iu.exec(part);
    const body = dual ? dual[1] : part;
    const short = /^(?:(el) )?(\p{L}+)\s*\/\s*-?a(\s.*)?$/iu.exec(body);
    if (short) {
      const [, art, root, tail = ""] = short;
      const f = feminine(root);
      if (!f) return [];
      out.push(
        (dual || art ? "el " : "") + root + tail,
        (dual || art ? "la " : "") + f + tail,
      );
    } else if (dual) {
      const [first, second] = body.split(/\s*\/\s*/);
      if (!first || body.split("/").length > 2) return [];
      const irregular = new Map([
        ["actor", "actriz"],
        ["juez", "jueza"],
        ["médico", "médica"],
        ["concejal", "concejala"],
        ["gramático", "gramática"],
        ["exjefe", "exjefa"],
        ["expresidente", "expresidenta"],
        ["sirviente", "sirvienta"],
        ["nene", "nena"],
        ["gracioso", "graciosa"],
        ["cuate", "cuata"],
      ]);
      out.push(
        "el " + first,
        "la " + (second || irregular.get(first) || first),
      );
    } else out.push(...body.split(/\s*\/\s*/));
  }
  if (
    out.some(
      (x) =>
        !x.trim() ||
        x.includes("/") ||
        (/^-?[ao]s?$/.test(x) && out.length > 1),
    )
  )
    return [];
  return [...new Set(out.map((x) => x.trim()))];
}
export function forDisplay(w) {
  const raw = w.sourceEs ?? w.es;
  const es = forms(raw).join(", ") || raw;
  return {
    ...w,
    sourceEs: raw,
    es,
    search: (es + "\n" + w.en)
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300\u0301\u0308]/g, "")
      .normalize(),
  };
}
export function transition(value, action) {
  return (value & 4) | (action === 1 ? 1 : 0);
}
export function migrate(state) {
  if (
    state?.format !== "YSSH-1" ||
    !Array.isArray(state.filters?.status) ||
    !state.h ||
    typeof state.h !== "object" ||
    Array.isArray(state.h)
  )
    throw Error("Invalid state");
  const copy = structuredClone(state);
  for (const [id, n] of Object.entries(copy.h)) {
    if (n === 2 || n === 6) copy.h[id] = n & 4;
  }
  copy.filters.status = copy.filters.status.filter(
    (v) => v !== "克服" && v !== "未判定",
  );
  return copy;
}
