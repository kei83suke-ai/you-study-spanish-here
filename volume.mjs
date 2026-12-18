import { fold, levels, digest, initial } from "./core.mjs";
export const header = [
  "カードID",
  "日本語（表）",
  "Español（裏）",
  "English_UK（裏・補足）",
  "品詞",
  "推奨CEFR",
  "CEFR確信度",
  "デッキ",
  "注意点",
  "CEFR根拠",
];
export function fresh() {
  const state = initial();
  state.format = "YSSH-Vol1";
  state.front = "ja";
  state.ja = "";
  state.filters.level = ["A1"];
  state.filters.major = ["基本"];
  return state;
}
export async function stage(rows, old) {
  if (
    !Array.isArray(rows) ||
    rows.length < 2 ||
    JSON.stringify(rows[0]) !== JSON.stringify(header)
  )
    throw Error("Cards の見出し・行数を確認してください");
  const before = new Map(old?.cards.map((w) => [w.id, w])),
    seen = new Set(),
    cards = [];
  let added = 0,
    changed = 0,
    held = 0;
  for (const [i, row] of rows.slice(1).entries()) {
    const [
      id,
      ja,
      es,
      en,
      pos,
      level,
      confidence,
      major,
      note = "",
      basis = "",
    ] = row;
    if (
      row.length < 8 ||
      row.length > 10 ||
      !row.slice(0, 8).every((v) => typeof v === "string" && v.trim()) ||
      !row.every(
        (v) => typeof v === "string" && v.length < 4096 && !/[\0]/.test(v),
      ) ||
      !/^[A-Za-z0-9][A-Za-z0-9_-]{1,79}$/.test(id) ||
      id in Object.prototype ||
      seen.has(id) ||
      !levels.includes(level) ||
      !["高", "中", "低"].includes(confidence) ||
      !["基本", "地域", "照合候補", "未照合候補"].includes(major)
    )
      throw Error("Cards " + (i + 2) + " 行目の形式またはIDを確認してください");
    seen.add(id);
    const w = {
      id,
      ja,
      es,
      en,
      pos,
      level,
      confidence,
      major,
      category: major,
      note,
      basis,
      search: fold([ja, es, en].join("\n")),
    };
    const prev = before.get(id);
    if (!prev) added++;
    if (prev?.major.endsWith("候補") && !major.endsWith("候補")) {
      held++;
      cards.push(prev);
      continue;
    }
    if (prev && JSON.stringify(prev) === JSON.stringify(w)) cards.push(prev);
    else {
      if (prev) changed++;
      cards.push(w);
    }
  }
  const missing = [...before.keys()].filter((id) => !seen.has(id));
  if (missing.length)
    throw Error("削除・ID置換の疑い " + missing.length + " 件。全更新を保留");
  if (!cards.some((w) => w.major === "基本")) throw Error("基本デッキが空です");
  return {
    cards,
    version: await digest(JSON.stringify(cards)),
    added,
    changed,
    held,
  };
}
export async function fetchVersion(get, old) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const rev = await get();
    if (!rev) throw Error("版を確認できません");
    if (old?.rev === rev) return { ...old, added: 0, changed: 0 };
    const rows = await get(true);
    if (rev === (await get())) return { ...(await stage(rows, old)), rev };
  }
  throw Error("編集中のため更新を延期しました");
}
let access = "",
  expires = 0;
export const active = () => access && Date.now() < expires;
export function connect(client, done, failed) {
  const ask = () =>
    window.google.accounts.oauth2
      .initTokenClient({
        client_id: client,
        scope:
          "https://www.googleapis.com/auth/spreadsheets.readonly https://www.googleapis.com/auth/drive.metadata.readonly",
        include_granted_scopes: false,
        error_callback: failed,
        callback: (r) => {
          if (!r.access_token) return failed();
          access = r.access_token;
          expires = Date.now() + 1000 * (r.expires_in - 60);
          done();
        },
      })
      .requestAccessToken({ prompt: "" });
  if (window.google?.accounts?.oauth2) return ask();
  const tag = document.createElement("script");
  tag.src = "https://accounts.google.com/gsi/client";
  tag.onload = ask;
  tag.onerror = failed;
  document.head.append(tag);
}
export async function download(id, old) {
  return fetchVersion(async (values) => {
    const url = values
      ? "https://sheets.googleapis.com/v4/spreadsheets/" +
        id +
        "/values/Cards!A1:J"
      : "https://www.googleapis.com/drive/v3/files/" + id + "?fields=version";
    const r = await fetch(url, {
      headers: { Authorization: ["Bearer", access].join(" ") },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(45000),
    });
    if (!r.ok) {
      if ([401, 403].includes(r.status)) access = "";
      throw Error("Google 接続を確認してください（" + r.status + "）");
    }
    const json = await r.json();
    return values ? json.values : json.version;
  }, old);
}
