let db;
export function openDB() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open("YSSH-local-v1", 1);
    r.onupgradeneeded = () => {
      for (const name of ["data", "state"]) r.result.createObjectStore(name);
    };
    r.onerror = () => reject(r.error);
    r.onsuccess = () => {
      db = r.result;
      resolve();
    };
  });
}
export function read(name) {
  return new Promise((resolve, reject) => {
    const r = db.transaction(name).objectStore(name).get("current");
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
export function write(state, data) {
  return new Promise((resolve, reject) => {
    const t = db.transaction(data ? ["state", "data"] : ["state"], "readwrite");
    t.oncomplete = () => resolve();
    t.onabort = () => reject(t.error);
    t.objectStore("state").put(state, "current");
    if (data) t.objectStore("data").put(data, "current");
  });
}
export function voices(lang) {
  const score = (v) =>
    /^es[-_](419|MX|CR|AR|BO|CL|CO|CU|DO|EC|GT|HN|NI|PA|PE|PR|PY|SV|US|UY|VE)/i.test(
      v.lang,
    )
      ? 0
      : 1;
  return (window.speechSynthesis?.getVoices() || [])
    .filter(
      (v) => v.localService && v.lang.split(/[-_]/)[0].toLowerCase() === lang,
    )
    .sort((a, b) => score(a) - score(b));
}
let finish;
export function silence() {
  finish?.(false);
  window.speechSynthesis?.cancel();
}
export function speak(text, lang, s, notify) {
  silence();
  const list = voices(lang),
    voice = list.find((v) => v.voiceURI === s[lang]) || list[0];
  if (!voice) {
    notify(
      (lang === "es" ? "スペイン語" : "英語") +
        "の端末内音声を端末の設定で追加してください",
    );
    return Promise.resolve(false);
  }
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = voice.lang;
    u.voice = voice;
    u.rate = s.speed;
    const end = (ok) => {
      if (finish !== end) return;
      finish = null;
      clearTimeout(timer);
      resolve(ok);
    };
    const fail = () => {
      if (finish === end) {
        end(false);
        silence();
        notify("音声を再生できませんでした");
      }
    };
    const timer = setTimeout(fail, 60000);
    finish = end;
    u.onend = () => end(true);
    u.onerror = fail;
    try {
      speechSynthesis.speak(u);
    } catch {
      fail();
    }
  });
}
