import { allow, fail, ok, requestJson } from '../../lib/http.js';

export default async function handler(req, res) {
  if (!allow(req, res)) return;
  const { surah = '1', ayah } = req.query;
  if (!surah) return fail(res, 400, 'Parameter "surah" is required');
  try {
    const data = await requestJson(`https://equran.id/api/v2/surat/${encodeURIComponent(surah)}`);
    const surat = data.data;
    if (!surat) return fail(res, 404, 'Surah not found');

    if (ayah) {
      const verse = surat.ayat?.find((v) => Number(v.nomorAyat) === Number(ayah));
      if (!verse) return fail(res, 404, 'Ayah not found');
      return ok(res, {
        surah: Number(surah),
        ayah: Number(ayah),
        text: verse.teksArab,
        translation: verse.teksIndonesia,
        audio: verse.audio?.['01'] ?? null,
      });
    }

    return ok(res, {
      number: surat.nomor,
      name: surat.nama,
      nameLatin: surat.namaLatin,
      translation: surat.arti,
      totalVerses: surat.jumlahAyat,
      verses: (surat.ayat ?? []).slice(0, 5).map((v) => ({
        id: `${surat.nomor}:${v.nomorAyat}`,
        text: v.teksArab,
        translation: v.teksIndonesia,
        audio: v.audio?.['01'] ?? null,
      })),
    });
  } catch (e) {
    return fail(res, 500, e.message);
  }
}
