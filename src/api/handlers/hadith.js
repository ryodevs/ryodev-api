import { allow, fail, ok, requestJson } from '../../lib/http.js';

const HINT = 'Hadith not found — try book=bukhari|muslim & number=1';

export default async function handler(req, res) {
  if (!allow(req, res)) return;
  const { book = 'bukhari', number = '1' } = req.query;

  // provider 1: gading.dev
  try {
    const j = await requestJson(`https://api.hadith.gading.dev/books/${book}?range=${number}-${number}`, {}, 8000);
    const d = j.data?.[0] || j.data;
    if (d) return ok(res, { book, number, arab: d.arab, indonesian: d.id });
  } catch {
    /* lanjut fallback */
  }

  // provider 2: fawazahmed cdn
  try {
    const j = await requestJson(
      `https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/editions/eng-${book}/${number}.json`,
      {},
      8000
    );
    if (j.text) return ok(res, { book, number, arab: j.text, english: j.text });
  } catch {
    /* lanjut fallback */
  }

  return fail(res, 404, HINT);
}
