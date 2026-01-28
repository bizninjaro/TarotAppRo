// src/utils/reading.js

function pickUnique(arr, n) {
  const pool = [...arr];
  const out = [];
  while (pool.length && out.length < n) {
    const i = Math.floor(Math.random() * pool.length);
    out.push(pool.splice(i, 1)[0]);
  }
  return out;
}

function cleanQuestion(q) {
  const s = (q || "").trim();
  return s.length ? s : "";
}

const PREVIEW_THEMES = [
  "o decizie care trebuie luată fără să mai amâni",
  "o perioadă în care ai nevoie de structură, nu doar motivație",
  "o relație/situație care cere sinceritate, nu presupuneri",
  "un început bun, dar care are nevoie de direcție",
  "un blocaj mental care se rupe cu un pas mic, repetat",
  "o tensiune care poate deveni putere dacă o canalizezi corect",
];

const PREVIEW_ACTIONS = [
  "fă 1 pas mic azi și repetă-l 7 zile",
  "taie zgomotul: 1 singură prioritate până mâine",
  "spune clar ce vrei, fără justificări",
  "nu căuta perfecțiune, caută consistență",
  "pune o limită simplă și ține-te de ea",
];

const POSITIONS = [
  "Tema de bază",
  "Blocajul principal",
  "Ce te ajută",
  "Ce e de acceptat",
  "Ce e de schimbat",
  "În următoarele zile",
  "Concluzie / direcție",
];

const SENTENCES = [
  "Aici energia e directă și cere acțiune, nu amânare.",
  "Se vede că intuiția ta știe deja răspunsul, doar îți trebuie confirmare.",
  "Nu e despre perfecțiune — e despre alegerea corectă acum.",
  "Tensiunea de aici poate fi combustibil, dacă o canalizezi într-un plan simplu.",
  "Ai de câștigat dacă pui limite clare și nu te mai explici la nesfârșit.",
  "E o lecție de răbdare, dar nu pasivitate: răbdare cu direcție.",
  "Ce e stabil și repetabil te ajută mai mult decât un sprint emoțional.",
  "Închide ce e deschis: lucrurile neterminate consumă energie fără să-ți dai seama.",
  "Nu te uita la tot drumul — uită-te la următorul pas.",
  "Aici apare o clarificare: ce e real rămâne, ce e confuz se risipește.",
  "O alegere simplă făcută azi valorează mai mult decât 10 planuri mâine.",
  "Ai nevoie de ordine în minte ca să simți pace în corp.",
  "E momentul să alegi calmul în locul reacției.",
  "Ce pare greu acum devine ușor după ce începi.",
];

export function generatePreview(picked) {
  const theme = PREVIEW_THEMES[Math.floor(Math.random() * PREVIEW_THEMES.length)];
  const action = PREVIEW_ACTIONS[Math.floor(Math.random() * PREVIEW_ACTIONS.length)];
  const titles = picked.map((c) => c.title);

  return {
    headline: "Preview (gratuit)",
    bullets: [
      `Tema principală pare legată de ${theme}.`,
      "Ai atât sprijin, cât și un blocaj — nu e rău, e un punct de lucru.",
      `Cel mai bun pas acum: ${action}.`,
    ],
    cardsLine: `Cărți: ${titles.join(" • ")}`,
  };
}

export function generateFullReading(picked, question) {
  const q = cleanQuestion(question);

  const chosen = pickUnique(SENTENCES, 7);

  const items = picked.slice(0, 7).map((card, i) => {
    const base = chosen[i] || SENTENCES[i % SENTENCES.length];
    const tieIn = q
      ? ` Leagă asta de întrebarea ta (“${q}”) și răspunsul se simplifică.`
      : " Leagă asta de situația ta actuală și vezi ce iese la suprafață.";
    return {
      pos: POSITIONS[i],
      card: card.title,
      text: base + tieIn,
    };
  });

  const closing =
    "Concluzie: nu e despre noroc — e despre structură + curaj. Alege un pas mic, dar real, și ține-l 7 zile. Acolo se schimbă tot.";

  return {
    headline: "Citire completă",
    question: q,
    items,
    closing,
  };
}
