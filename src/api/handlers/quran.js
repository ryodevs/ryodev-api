export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { surah = '1', ayah } = req.query;

  if (!surah) {
    return res.status(400).json({
      status: 400,
      creator: 'RyodevAPI',
      error: 'Parameter "surah" is required'
    });
  }

  try {
    const ac = new AbortController();
    setTimeout(ac.abort, 10000);
    const response = await fetch(
      `https://equran.id/api/v2/surat/${encodeURIComponent(surah)}`,
      { signal: ac.signal }
    );

    if (!response.ok) throw new Error('Failed to fetch Quran data');

    const data = await response.json();
    const surat = data.data;

    if (!surat) throw new Error('Surah not found');

    // Jika nomor ayat diberikan, ambil ayat tertentu
    if (ayah) {
      const verse = surat.ayat?.find(
        v => Number(v.nomorAyat) === Number(ayah)
      );

      if (!verse) {
        return res.status(404).json({
          status: 404,
          creator: 'RyodevAPI',
          error: 'Ayah not found'
        });
      }

      return res.status(200).json({
        status: 200,
        creator: 'RyodevAPI',
        result: {
          surah: Number(surah),
          ayah: Number(ayah),
          text: verse.teksArab,
          translation: verse.teksIndonesia,
          audio: verse.audio?.['01'] ?? null
        }
      });
    }

    // Jika nomor ayat tidak diberikan, tampilkan informasi surat
    return res.status(200).json({
      status: 200,
      creator: 'RyodevAPI',
      result: {
        number: surat.nomor,
        name: surat.nama,
        nameLatin: surat.namaLatin,
        translation: surat.arti,
        totalVerses: surat.jumlahAyat,
        verses: (surat.ayat ?? []).slice(0, 5).map(v => ({
          id: `${surat.nomor}:${v.nomorAyat}`,
          text: v.teksArab,
          translation: v.teksIndonesia,
          audio: v.audio?.['01'] ?? null
        }))
      }
    });
  } catch (e) {
    return res.status(500).json({
      status: 500,
      creator: 'RyodevAPI',
      error: e.message
    });
  }
}
