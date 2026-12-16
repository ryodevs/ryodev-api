// NoyaAPI — single entrypoint. Semua endpoint ada di file ini; import pihak ketiga
// dilakukan lazily di dalam handler supaya kegagalan satu dependency tidak
// menjatuhkan endpoint lain.
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import crypto from 'node:crypto';
import {
  allow,
  ok,
  fail,
  request,
  requestJson,
  requestText,
  requestBuffer,
  geminiText,
} from '../src/lib/http.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const FONT_PATH = join(__dirname, 'fonts', 'arialnarrow.ttf');

// Ambil nama endpoint dari path URL (bukan dari req.query.slug yang tidak selalu
// diisi runtime Vercel): /api/weather -> "weather".
function endpointName(req) {
  const path = String(req.url || '').split('?')[0];
  const m = path.match(/\/api\/([^/]+)/i);
  if (m) return decodeURIComponent(m[1]).toLowerCase();
  // fallback: /weather (tanpa /api) atau param slug kalau runtime menyediakannya
  const first = path.split('/').filter(Boolean)[0];
  if (first && first.toLowerCase() !== 'api') return decodeURIComponent(first).toLowerCase();
  const slug = req.query?.slug;
  if (Array.isArray(slug)) return String(slug[0] || '').toLowerCase();
  return String(slug || '').toLowerCase();
}

function wait(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

// ---------- ai-image ----------
async function aiImage(req, res) {
  if (!allow(req, res)) return;
  const { prompt, width = '512', height = '512' } = req.query;
  if (!prompt) return fail(res, 400, 'Parameter "prompt" is required');
  try {
    const url = `https://image.pollinations.ai/p/${encodeURIComponent(prompt)}?width=${width}&height=${height}&nologo=true`;
    const { buffer, contentType } = await requestBuffer(url, { headers: { 'User-Agent': 'Mozilla/5.0' } }, 30000);
    return ok(res, `data:${contentType};base64,${buffer.toString('base64')}`);
  } catch (e) {
    return fail(res, 500, e.message);
  }
}

// ---------- anime ----------
async function anime(req, res) {
  if (!allow(req, res)) return;
  const q = req.query.q;
  if (!q) return fail(res, 400, 'Parameter "q" is required');
  try {
    const data = await requestJson(`https://api.jikan.moe/v4/characters?q=${encodeURIComponent(q)}&limit=1`);
    const char = data?.data?.[0];
    if (!char) return fail(res, 404, 'Character not found');
    return ok(res, {
      name: char.name,
      nicknames: char.nicknames || [],
      description: (char.about || '').slice(0, 300) || '-',
      anime: char.anime?.[0]?.anime?.title || '-',
      image: char.images?.jpg?.image_url || null,
      url: char.url,
    });
  } catch (e) {
    return fail(res, 500, e.message);
  }
}

// ---------- brat ----------
async function brat(req, res) {
  if (!allow(req, res)) return;
  const text = (new URL(req.url, `http://${req.headers.host || 'localhost'}`).searchParams.get('text') || 'brat').toLowerCase();

  const SIZE = 500;
  const PADDING = 32;
  const BLUR_EXTRA = 20;
  const CANVAS_SIZE = SIZE + BLUR_EXTRA * 2;
  const MAX_WIDTH = SIZE - PADDING * 2;
  const MAX_HEIGHT = SIZE - PADDING * 2;
  const BLUR = 1.8;
  const LINE_HEIGHT = 0.92;

  function estimateWidth(str, fs) { return str.length * fs * 0.48; }
  function wrapText(words, fs) {
    const lines = [];
    let current = '';
    for (const word of words) {
      const test = current ? current + ' ' + word : word;
      if (estimateWidth(test, fs) > MAX_WIDTH && current) {
        lines.push(current);
        current = word;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
    return lines;
  }
  function findBestFontSize(words, minFs, maxFs) {
    let low = minFs, high = maxFs, bestSize = minFs;
    while (low <= high) {
      const mid = Math.floor((high + low) / 2);
      const lines = wrapText(words, mid);
      const maxLineWidth = Math.max(...lines.map((l) => estimateWidth(l, mid)));
      const totalHeight = lines.length * mid * LINE_HEIGHT;
      if (maxLineWidth <= MAX_WIDTH && totalHeight <= MAX_HEIGHT) {
        bestSize = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }
    return bestSize;
  }

  try {
    const { ImageResponse } = await import('@vercel/og');
    const sharp = await import('sharp');
    const fontData = readFileSync(FONT_PATH);

    const words = text.split(' ');
    const fontSize = findBestFontSize(words, 16, 160);
    const lines = wrapText(words, fontSize);

    const imageResponse = new ImageResponse(
      {
        type: 'div',
        props: {
          style: {
            width: CANVAS_SIZE, height: CANVAS_SIZE, background: 'white',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            padding: `${BLUR_EXTRA}px`, filter: `blur(${BLUR}px)`,
          },
          children: [{
            type: 'div',
            props: {
              style: {
                display: 'flex', flexDirection: 'column', alignItems: 'center',
                justifyContent: 'center', width: '100%', height: '100%',
              },
              children: lines.map((line, i) => ({
                type: 'div',
                props: {
                  key: String(i),
                  style: {
                    fontSize, fontWeight: 900, fontFamily: '"Arial Narrow"',
                    color: 'black', lineHeight: LINE_HEIGHT, whiteSpace: 'nowrap', textAlign: 'center',
                  },
                  children: line,
                },
              })),
            },
          }],
        },
      },
      {
        width: CANVAS_SIZE,
        height: CANVAS_SIZE,
        fonts: [{ name: 'Arial Narrow', data: fontData, weight: 900, style: 'normal' }],
      }
    );

    const buffer = Buffer.from(await imageResponse.arrayBuffer());
    const croppedBuffer = await sharp.default(buffer)
      .extract({ left: BLUR_EXTRA, top: BLUR_EXTRA, width: SIZE, height: SIZE })
      .png()
      .toBuffer();

    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.send(croppedBuffer);
  } catch (e) {
    return fail(res, 500, e.message);
  }
}

// ---------- facebook ----------
async function facebook(req, res) {
  if (!allow(req, res)) return;
  const { url } = req.query;
  if (!url) return fail(res, 400, 'Parameter "url" is required');
  try {
    const j = await requestJson(`https://api.qewertyy.dev/facebook?url=${encodeURIComponent(url)}`);
    if (j.status && j.data) return ok(res, j.data);
    throw new Error(j.message || 'Failed to fetch Facebook');
  } catch (e) {
    return fail(res, 500, e.message);
  }
}

// ---------- gemini ----------
async function gemini(req, res) {
  if (!allow(req, res)) return;
  const { text } = req.query;
  if (!text) return fail(res, 400, 'Parameter "text" is required');
  try {
    const { text: result, model } = await geminiText(text, { maxOutputTokens: 2048, temperature: 0.7, ms: 30000 });
    return ok(res, result, { model_used: model });
  } catch (e) {
    return fail(res, 500, e.message);
  }
}

// ---------- hadith ----------
async function hadith(req, res) {
  if (!allow(req, res)) return;
  const { book = 'bukhari', number = '1' } = req.query;

  try {
    const j = await requestJson(`https://api.hadith.gading.dev/books/${book}?range=${number}-${number}`, {}, 8000);
    const d = j.data?.[0] || j.data;
    if (d) return ok(res, { book, number, arab: d.arab, indonesian: d.id });
  } catch { /* fallback */ }

  try {
    const j = await requestJson(`https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/editions/eng-${book}/${number}.json`, {}, 8000);
    const h = j?.hadiths?.[0];
    if (h) return ok(res, { book, number, text: h.text, source: `eng-${book}` });
  } catch { /* fallback habis */ }

  return fail(res, 404, 'Hadith not found — try book=bukhari|muslim & number=1');
}

// ---------- instagram ----------
async function instagram(req, res) {
  if (!allow(req, res)) return;
  const { url } = req.query;
  if (!url) return fail(res, 400, 'Parameter "url" is required');
  try {
    const j = await requestJson(`https://api.qewertyy.dev/instagram?url=${encodeURIComponent(url)}`);
    if (j.status && j.data) return ok(res, j.data);
    throw new Error(j.message || 'Failed to fetch Instagram');
  } catch (e) {
    return fail(res, 500, e.message);
  }
}

// ---------- meme ----------
async function meme(req, res) {
  if (!allow(req, res)) return;
  const { top = ' ', bottom = ' ', template = 'drake' } = req.query;
  try {
    const url = `https://api.imgflip.com/get_memes/${encodeURIComponent(template)}/${encodeURIComponent(top || ' ')}/${encodeURIComponent(bottom || ' ')}.png`;
    const { buffer } = await requestBuffer(url, {}, 20000);
    return ok(res, `data:image/png;base64,${buffer.toString('base64')}`);
  } catch (e) {
    return fail(res, 500, e.message);
  }
}

// ---------- news ----------
async function news(req, res) {
  if (!allow(req, res)) return;
  const { q = 'indonesia', limit = '10' } = req.query;
  try {
    try {
      const j = await requestJson('https://api-berita-indonesia.vercel.app/antara/terbaru', {}, 8000);
      if (j.data?.posts) {
        const filtered = j.data.posts.filter((p) => p.title?.toLowerCase().includes(q.toLowerCase())).slice(0, Number(limit));
        return ok(res, filtered.length ? filtered : j.data.posts.slice(0, Number(limit)));
      }
    } catch { /* fallback */ }

    const j = await requestJson(`https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(q)}&hitsPerPage=${limit}`, {}, 8000);
    return ok(res, j.hits.map((h) => ({ title: h.title, url: h.url, points: h.points, author: h.author })));
  } catch (e) {
    return fail(res, 500, e.message);
  }
}

// ---------- proxy ----------
async function proxy(req, res) {
  if (!allow(req, res)) return;
  const { url } = req.query;
  if (!url) return fail(res, 400, 'Parameter "url" is required');
  try {
    const { buffer, contentType } = await requestBuffer(decodeURIComponent(url), {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        Accept: 'image/webp,image/apng,image/*,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        Referer: 'https://app.remini.ai/',
      },
      redirect: 'follow',
    }, 20000);
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.send(buffer);
  } catch (e) {
    return fail(res, 500, e.message);
  }
}

// ---------- qr ----------
async function qr(req, res) {
  if (!allow(req, res)) return;
  const text = req.query.text;
  if (!text) return fail(res, 400, 'Parameter "text" is required');
  try {
    const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(text)}`;
    const { buffer } = await requestBuffer(qrUrl, {}, 20000);
    return ok(res, `data:image/png;base64,${buffer.toString('base64')}`);
  } catch (e) {
    return fail(res, 500, e.message);
  }
}

// ---------- quran ----------
async function quran(req, res) {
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
        surah: Number(surah), ayah: Number(ayah),
        text: verse.teksArab, translation: verse.teksIndonesia,
        audio: verse.audio?.['01'] ?? null,
      });
    }

    return ok(res, {
      number: surat.nomor, name: surat.nama, nameLatin: surat.namaLatin,
      translation: surat.arti, totalVerses: surat.jumlahAyat,
      verses: (surat.ayat ?? []).slice(0, 5).map((v) => ({
        id: `${surat.nomor}:${v.nomorAyat}`,
        text: v.teksArab, translation: v.teksIndonesia,
        audio: v.audio?.['01'] ?? null,
      })),
    });
  } catch (e) {
    return fail(res, 500, e.message);
  }
}

// ---------- remini ----------
const REMINI = {
  BASE_URL: 'https://app.remini.ai',
  URL_USER: '/api/v1/web/users',
  URL_BULK: '/api/v1/web/tasks/bulk-upload',
  URL_APPROVAL: '/api/v1/web/tasks/bulk-upload/BULK_UPLOAD_ID/process',
  URL_TASK: '/api/v1/web/tasks/bulk-upload/',
  URL_REMOVE_WM: '/service/public/transformation/v1.0/predictions/wm/remove',
  SETTINGS: {
    face_enhance: { model: 'remini' },
    background_enhance: { model: 'rhino-tensorrt' },
    unblur: { model: 'remini' },
    denoise: { model: 'remini' },
    jpeg_quality: 100,
  },
};

function reminiUA() {
  const agents = [
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36',
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36',
  ];
  return agents[Math.floor(Math.random() * agents.length)];
}

const REMINI_BULK_PAYLOAD = (settings) => ({
  input_task_list: [{ image_content_type: 'image/jpeg', output_content_type: 'image/jpeg', ai_pipeline: settings }],
});

async function processRemini(imgBuffer) {
  const UA = reminiUA();
  const tokenRes = await request(REMINI.BASE_URL + REMINI.URL_USER, {
    method: 'POST',
    headers: {
      accept: '*/*', 'content-type': 'application/json',
      origin: 'https://app.remini.ai', referer: 'https://app.remini.ai/', 'user-agent': UA,
    },
  }, 20000);
  const tokenJson = await tokenRes.json();
  const token = tokenJson.access_token;
  if (!token) throw new Error('Gagal init token Remini');

  const authHeaders = {
    accept: '*/*', 'content-type': 'application/json',
    authorization: `Bearer ${token}`,
    origin: 'https://app.remini.ai', referer: 'https://app.remini.ai/', 'user-agent': UA,
  };

  const uploadRes = await request(REMINI.BASE_URL + REMINI.URL_BULK, {
    method: 'POST', headers: authHeaders,
    body: JSON.stringify(REMINI_BULK_PAYLOAD(REMINI.SETTINGS)),
  }, 20000);
  const uploadData = await uploadRes.json();
  const task = uploadData.task_list?.[0];
  if (!task) throw new Error('Gagal membuat task Remini');

  await request(task.upload_url, {
    method: 'PUT',
    headers: {
      'content-type': 'image/jpeg',
      'x-goog-custom-time': task.upload_headers['x-goog-custom-time'],
      'user-agent': UA,
    },
    body: imgBuffer,
  }, 30000);

  await request(REMINI.BASE_URL + REMINI.URL_APPROVAL.replace('BULK_UPLOAD_ID', uploadData.bulk_upload_id), {
    method: 'POST', headers: authHeaders,
    body: JSON.stringify(REMINI_BULK_PAYLOAD(REMINI.SETTINGS)),
  }, 20000);

  let taskResult = null;
  for (let i = 0; i < 25; i++) {
    await wait(2000);
    const taskRes = await request(REMINI.BASE_URL + REMINI.URL_TASK + uploadData.bulk_upload_id, { headers: authHeaders }, 20000);
    const taskData = await taskRes.json();
    if (taskData.task_list?.[0]?.status === 'completed') {
      taskResult = taskData.task_list[0].result.outputs[0];
      break;
    }
  }
  if (!taskResult) return null;
  return taskResult.url;
}

async function remini(req, res) {
  if (!allow(req, res, ['GET', 'POST'])) return;

  try {
    let imageBuffer = null;

    if (req.method === 'POST') {
      const { IncomingForm } = await import('formidable');
      const form = new IncomingForm({ maxFileSize: 10 * 1024 * 1024 });
      const { files } = await new Promise((resolve, reject) => {
        form.parse(req, (err, fields, files) => {
          if (err) reject(err);
          else resolve({ fields, files });
        });
      });
      const file = Array.isArray(files.file) ? files.file[0] : files.file;
      if (!file) return fail(res, 400, 'No file uploaded');
      imageBuffer = readFileSync(file.filepath);
    } else {
      const url = req.query.url;
      if (!url) return fail(res, 400, 'Parameter "url" is required');
      const imgRes = await requestBuffer(url, { headers: { 'User-Agent': reminiUA() } }, 60000);
      imageBuffer = imgRes.buffer;
    }

    const result = await processRemini(imageBuffer);
    if (!result) return fail(res, 500, 'Processing failed or timed out');

    // Proxy gambar hasilnya jadi data URL biar nggak kena hotlink.
    try {
      const imgRes = await requestBuffer(result, {
        headers: { 'User-Agent': reminiUA(), Referer: 'https://app.remini.ai/' },
        redirect: 'follow',
      }, 60000);
      if ((imgRes.contentType || '').includes('image')) {
        return ok(res, `data:${imgRes.contentType};base64,${imgRes.buffer.toString('base64')}`);
      }
    } catch { /* fallback ke URL */ }

    return ok(res, result);
  } catch (e) {
    return fail(res, 500, e.message);
  }
}

// ---------- shortlink ----------
async function shortlink(req, res) {
  if (!allow(req, res)) return;
  const { url } = req.query;
  if (!url) return fail(res, 400, 'Parameter "url" is required');

  try {
    const j = await requestJson(`https://is.gd/create.php?format=json&url=${encodeURIComponent(url)}`, {}, 8000);
    if (j.shorturl) return ok(res, { original: url, short: j.shorturl });
  } catch { /* fallback */ }

  try {
    const t = await requestText(`https://tinyurl.com/api-create.php?url=${encodeURIComponent(url)}`, {}, 8000);
    if (t.startsWith('http')) return ok(res, { original: url, short: t });
  } catch { /* fallback */ }

  try {
    const u = await requestJson(`https://ulvis.net/api/v1/short?url=${encodeURIComponent(url)}`, {}, 8000);
    if (u?.data?.url) return ok(res, { original: url, short: u.data.url });
  } catch { /* habis */ }

  return fail(res, 502, 'All shortlink providers failed');
}

// ---------- spotify ----------
async function spotify(req, res) {
  if (!allow(req, res)) return;
  const { url } = req.query;
  if (!url) return fail(res, 400, 'Parameter "url" is required');
  try {
    const j = await requestJson(`https://open.spotify.com/oembed?url=${encodeURIComponent(url)}&format=json`, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
    });
    if (!j.title && !j.type) throw new Error('Invalid Spotify URL or oEmbed failed');
    return ok(res, {
      id: url.split('/').pop().split('?')[0],
      url,
      type: j.type || null,
      title: j.title || 'Unknown',
      provider_name: j.provider_name || null,
      provider_url: j.provider_url || null,
      thumbnail_url: j.thumbnail_url || null,
      thumbnail_width: j.thumbnail_width || null,
      thumbnail_height: j.thumbnail_height || null,
      width: j.width || null,
      height: j.height || null,
      html: j.html || null,
    });
  } catch (e) {
    return fail(res, 500, e.message);
  }
}

// ---------- summarize ----------
async function summarize(req, res) {
  if (!allow(req, res)) return;
  const { url } = req.query;
  if (!url) return fail(res, 400, 'Parameter "url" is required');
  if (!process.env.GEMINI_API_KEY) return fail(res, 500, 'Server not configured');

  try {
    const html = await requestText(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
    });
    const text = html
      .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 8000);

    if (!text || text.length < 100) throw new Error('Tidak bisa mengambil konten dari URL tersebut');

    const prompt = `Ringkas artikel berikut dalam maksimal 5 kalimat poin-poin penting. Bahasa Indonesia yang santai seperti chat WhatsApp:\n\n${text}`;
    const { text: result } = await geminiText(prompt, { maxOutputTokens: 300, temperature: 0.5, ms: 25000 });
    return ok(res, result, { url });
  } catch (e) {
    return fail(res, 500, e.message);
  }
}

// ---------- tiktok ----------
async function tiktok(req, res) {
  if (!allow(req, res)) return;
  const { url } = req.query;
  if (!url) return fail(res, 400, 'Parameter "url" is required');
  try {
    const j = await requestJson(`https://www.tikwm.com/api/?url=${encodeURIComponent(url)}&hd=1`, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
    });
    if (j.code !== 0 || !j.data) throw new Error(j.msg || 'Failed to fetch TikTok');
    return ok(res, {
      title: j.data.title,
      author: j.data.author?.nickname || j.data.author,
      music: j.data.music_info?.title || null,
      cover: j.data.cover,
      play: j.data.play,
      hdplay: j.data.hdplay || j.data.play,
      wmplay: j.data.wmplay,
      music_url: j.data.music,
    });
  } catch (e) {
    return fail(res, 500, e.message);
  }
}

// ---------- translator ----------
const LANG_NAMES = {
  id: 'Indonesian', en: 'English', ja: 'Japanese', ko: 'Korean',
  zh: 'Chinese', ar: 'Arabic', fr: 'French', de: 'German',
  es: 'Spanish', pt: 'Portuguese', ru: 'Russian', it: 'Italian',
  th: 'Thai', vi: 'Vietnamese', ms: 'Malay',
};

async function translator(req, res) {
  if (!allow(req, res)) return;
  const { text, from = 'auto', to } = req.query;
  if (!text) return fail(res, 400, 'Parameter "text" is required');
  if (!to) return fail(res, 400, 'Parameter "to" is required (e.g. id, en, ja, ko)');

  const toLang = LANG_NAMES[to] || to;
  const fromLang = LANG_NAMES[from] || from;
  const prompt = from === 'auto'
    ? `Translate the following text to ${toLang}. Only return the translated text, nothing else:\n\n${text}`
    : `Translate the following text from ${fromLang} to ${toLang}. Only return the translated text, nothing else:\n\n${text}`;

  try {
    const { text: result } = await geminiText(prompt, { maxOutputTokens: 1000, temperature: 0.1, ms: 25000 });
    return ok(res, result, { from: from === 'auto' ? 'auto' : from, to, original: text });
  } catch (e) {
    return fail(res, 500, e.message);
  }
}

// ---------- tts ----------
async function tts(req, res) {
  if (!allow(req, res)) return;
  const { text, lang = 'id' } = req.query;
  if (!text) return fail(res, 400, 'Parameter "text" is required');
  try {
    const url = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(text)}&tl=${lang}&client=tw-ob`;
    const { buffer } = await requestBuffer(url, { headers: { 'User-Agent': 'Mozilla/5.0' } }, 15000);
    return ok(res, `data:audio/mpeg;base64,${buffer.toString('base64')}`);
  } catch (e) {
    return fail(res, 500, e.message);
  }
}

// ---------- twitter ----------
async function twitter(req, res) {
  if (!allow(req, res)) return;
  const { url } = req.query;
  if (!url) return fail(res, 400, 'Parameter "url" is required');
  try {
    const apiUrl = `https://api.fxtwitter.com/${url.replace(/^https?:\/\/(www\.)?(twitter\.com|x\.com)\//, '')}`;
    const j = await requestJson(apiUrl, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    if (!j.code || j.code !== 200) throw new Error(j.message || 'Failed to fetch tweet');

    const t = j.tweet;
    const media = t.media ?? [];
    return ok(res, {
      id: t.id, url: t.url, text: t.text,
      author: {
        name: t.author.name, screen_name: t.author.screen_name,
        url: t.author.url, avatar: t.author.avatar_url,
        verified: !!t.author.verification?.verified,
      },
      replies: t.replies ?? 0, retweets: t.retweets ?? 0, likes: t.likes ?? 0,
      created_at: t.created_at,
      photos: media.filter((m) => m.type === 'photo').map((m) => m.url),
      videos: media.filter((m) => m.type === 'video' || m.type === 'gif').map((m) => ({
        url: m.url, preview: m.preview_url || null,
        duration: m.duration_ms ? Math.round(m.duration_ms / 1000) : null,
      })),
    });
  } catch (e) {
    return fail(res, 500, e.message);
  }
}

// ---------- upload ----------
async function uploadToHost(buffer, filename, mimetype) {
  const FormData = (await import('form-data')).default;

  try {
    const fd = new FormData();
    fd.append('file', buffer, { filename, contentType: mimetype });
    const res = await request('https://tmpfiles.org/api/v1/upload', {
      method: 'POST', headers: fd.getHeaders(), body: fd.getBuffer(),
    }, 30000);
    const json = await res.json();
    if (json?.data?.url) return json.data.url.replace('tmpfiles.org/', 'tmpfiles.org/dl/');
  } catch { /* fallback */ }

  try {
    const fd = new FormData();
    fd.append('reqtype', 'fileupload');
    fd.append('userhash', '');
    fd.append('fileToUpload', buffer, { filename, contentType: mimetype });
    const res = await request('https://catbox.moe/user/api.php', {
      method: 'POST', headers: fd.getHeaders(), body: fd.getBuffer(),
    }, 30000);
    const text = await res.text();
    if (text.startsWith('https://')) return text.trim();
  } catch { /* habis */ }

  throw new Error('Semua host gagal, coba lagi nanti');
}

async function upload(req, res) {
  if (!allow(req, res, ['GET', 'POST'])) return;

  try {
    if (req.method === 'POST') {
      const { IncomingForm } = await import('formidable');
      const form = new IncomingForm({ maxFileSize: 10 * 1024 * 1024 });
      const { files } = await new Promise((resolve, reject) => {
        form.parse(req, (err, fields, files) => {
          if (err) reject(err);
          else resolve({ fields, files });
        });
      });
      const file = Array.isArray(files.file) ? files.file[0] : files.file;
      if (!file) return fail(res, 400, 'No file uploaded');
      const buffer = readFileSync(file.filepath);
      const result = await uploadToHost(buffer, file.originalFilename || 'image.jpg', file.mimetype || 'image/jpeg');
      return ok(res, result);
    }

    const { url } = req.query;
    if (!url) return fail(res, 400, 'Parameter "url" is required');
    const { buffer, contentType } = await requestBuffer(url, { headers: { 'User-Agent': 'Mozilla/5.0' } }, 60000);
    const ext = contentType.includes('png') ? 'png' : contentType.includes('gif') ? 'gif' : contentType.includes('webp') ? 'webp' : 'jpg';
    const result = await uploadToHost(buffer, `image.${ext}`, contentType);
    return ok(res, result, { original: url });
  } catch (e) {
    return fail(res, 500, e.message);
  }
}

// ---------- geolocation ----------
async function geolocation(req, res) {
  if (!allow(req, res)) return;
  const { ip } = req.query;
  try {
    const targetIp = ip || (req.headers['x-forwarded-for'] || '8.8.8.8').toString();
    const j = await requestJson(`http://ip-api.com/json/${encodeURIComponent(targetIp)}`, {}, 8000);
    return ok(res, {
      ip: targetIp,
      country: j.country,
      region: j.regionName,
      city: j.city,
      lat: j.lat,
      lon: j.lon,
      isp: j.isp,
      timezone: j.timezone
    });
  } catch (e) {
    return fail(res, 500, e.message);
  }
}

// ---------- metadata ----------
async function metadata(req, res) {
  if (!allow(req, res)) return;
  const { url } = req.query;
  if (!url) return fail(res, 400, 'Parameter "url" is required');
  try {
    const text = await requestText(url, {
      headers: { 'User-Agent': 'Mozilla/5.0' }
    }, 15000);

    const titleMatch = text.match(/<title>([\s\S]*?)<\/title>/i);
    const title = titleMatch ? titleMatch[1].trim() : '';

    const descMatch = text.match(/<meta name=["']description["'] content=["']([^"']+)["']/i);
    const description = descMatch ? descMatch[1] : '';

    const ogImageMatch = text.match(/<meta property=["']og:image["'] content=["']([^"']+)["']/i);
    const ogImage = ogImageMatch ? ogImageMatch[1] : '';

    const typeMatch = text.match(/<meta property=["']og:type["'] content=["']([^"']+)["']/i);
    const type = typeMatch ? typeMatch[1] : '';

    return ok(res, {
      title,
      description,
      image: ogImage || '',
      type,
      url
    });
  } catch (e) {
    return fail(res, 500, e.message);
  }
}

// ---------- pet ----------
async function pet(req, res) {
  if (!allow(req, res)) return;
  const { type } = req.query; // cat | dog
  try {
    let imageUrl, buffer;

    if (!type || type === 'dog') {
      const j = await requestJson('https://random.dog/woof.json', {}, 8000);
      imageUrl = j.url;
    } else {
      const j = await requestJson(`https://api.thecatapi.com/v1/images/search`, {}, 8000);
      imageUrl = j[0].url;
    }

    const imgRes = await requestBuffer(imageUrl, {}, 8000);
    buffer = imgRes.buffer;

    const contentType = buffer.contentType || 'image/jpeg';

    return ok(res, `data:${contentType};base64,${buffer.buffer.toString('base64')}`, {
      contentType,
      direct_url: imageUrl
    });
  } catch (e) {
    return fail(res, 500, e.message);
  }
}

 // ---------- font ----------
async function font(req, res) {
  if (!allow(req, res)) return;
  const { text, style = 'normal' } = req.query;
  if (!text) return fail(res, 400, 'Parameter "text" is required');

  // Unicode font mappings for different styles
  const FONT_MAP = {
    normal: {
      a: 'a', b: 'b', c: 'c', d: 'd', e: 'e', f: 'f', g: 'g', h: 'h',
      i: 'i', j: 'j', k: 'k', l: 'l', m: 'm', n: 'n', o: 'o', p: 'p',
      q: 'q', r: 'r', s: 's', t: 't', u: 'u', v: 'v', w: 'w', x: 'x',
      y: 'y', z: 'z',
      '0': '0', '1': '1', '2': '2', '3': '3', '4': '4', '5': '5',
      '6': '6', '7': '7', '8': '8', '9': '9',
      ' ': ' '
    },
    script: {
      a: '𝓪', b: '𝓫', c: '𝓬', d: '𝓭', e: '𝓮', f: '𝓯', g: '𝓰', h: '𝓱',
      i: '𝓲', j: '𝓳', k: '𝓴', l: '𝓵', m: '𝓶', n: '𝓷', o: '𝓸', p: '𝓹',
      q: '𝓺', r: '𝓻', s: '𝓼', t: '𝓽', u: '𝓾', v: '𝓿', w: '𝔀', x: '𝔁',
      y: '𝔂', z: '𝔃',
      '0': '𝟘', '1': '𝟙', '2': '𝟚', '3': '𝟛', '4': '𝟜', '5': '𝟝',
      '6': '𝟞', '7': '𝟟', '8': '𝟠', '9': '𝟡', ' ': ' '
    },
    bold: {
      a: '𝐚', b: '𝐛', c: '𝐜', d: '𝐝', e: '𝐞', f: '𝐟', g: '𝐠', h: '𝐡',
      i: '𝐢', j: '𝐣', k: '𝐤', l: '𝐥', m: '𝐦', n: '𝐧', o: '𝐨', p: '𝐩',
      q: '𝐪', r: '𝐫', s: '𝐬', t: '𝐭', u: '𝐮', v: '𝐰', w: '𝐰', x: '𝐱',
      y: '𝐲', z: '𝐳',
      '0': '𝟘', '1': '𝟙', '2': '𝟚', '3': '𝟛', '4': '𝟜', '5': '𝟝',
      '6': '𝟞', '7': '𝟟', '8': '𝟠', '9': '𝟡', ' ': ' '
    }
  };

  const styleMap = FONT_MAP[style] || FONT_MAP.normal;
  let result = '';

  for (let i = 0; i < text.length; i++) {
    const char = text[i].toLowerCase();
    if (styleMap[char] !== undefined) {
      result += styleMap[char];
    } else {
      result += text[i];
    }
  }

  return ok(res, result, { style, original: text });
}

// ---------- exchange ----------
async function exchange(req, res) {
  if (!allow(req, res)) return;
  const { from, to, amount } = req.query;
  if (!from || !to) return fail(res, 400, 'Parameter "from" and "to" are required');
  if (!amount) amount = 1;
  try {
    const j = await requestJson(
      `https://api.exchangerate.host/convert?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&amount=${amount}`,
      {}, 8000
    );
    return ok(res, {
      from,
      to,
      amount: Number(amount),
      result: j.result,
      date: j.date
    });
  } catch (e) {
    return fail(res, 500, e.message);
  }
}

// ---------- weather ----------
async function weather(req, res) {
  if (!allow(req, res)) return;
  const { city } = req.query;
  if (!city) return fail(res, 400, 'Parameter "city" is required');
  try {
    const geo = await requestJson(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=id&format=json`, {}, 8000);
    const loc = geo.results?.[0];
    if (!loc) throw new Error('City not found');

    const w = await requestJson(
      `https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}&current=temperature_2m,wind_speed_10m,weather_code&daily=temperature_2m_max,temperature_2m_min&timezone=Asia/Jakarta`,
      {}, 8000
    );
    return ok(res, {
      city: loc.name, country: loc.country,
      latitude: loc.latitude, longitude: loc.longitude,
      current: w.current, daily: w.daily,
    });
  } catch (e) {
    return fail(res, 500, e.message);
  }
}

// ---------- youtube ----------
async function youtube(req, res) {
  if (!allow(req, res)) return;
  const { url } = req.query;
  if (!url) return fail(res, 400, 'Parameter "url" is required');
  try {
    const id = url.match(/(?:v=|youtu\.be\/|shorts\/)([^&?/]+)/)?.[1] || url;

    let oembed = null;
    try {
      oembed = await requestJson(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${id}&format=json`, {}, 8000);
    } catch { /* opsional */ }

    let j = null;
    try {
      j = await requestJson(`https://api.qewertyy.dev/youtube?url=${encodeURIComponent(url)}`, {}, 15000);
    } catch { /* opsional */ }

    if (j && j.data) return ok(res, j.data);
    if (oembed) {
      return ok(res, {
        title: oembed.title, author: oembed.author_name,
        thumbnail: oembed.thumbnail_url, url: `https://www.youtube.com/watch?v=${id}`,
      });
    }
    throw new Error('Failed to fetch YouTube');
  } catch (e) {
    return fail(res, 500, e.message);
  }
}

// ---------- map + entrypoint ----------
const HANDLERS = {
  'ai-image': aiImage,
  anime,
  brat,
  facebook,
  gemini,
  hadith,
  instagram,
  meme,
  news,
  proxy,
  qr,
  quran,
  remini,
  shortlink,
  spotify,
  summarize,
  tiktok,
  translator,
  tts,
  twitter,
  upload,
  weather,
  'geolocation',
  'metadata',
  'pet',
  'exchange',
  'font',
  youtube,
};

export const config = {
  api: { bodyParser: false },
};

export default async function handler(req, res) {
  // CORS selalu di-set paling awal supaya error apa pun tetap terbaca browser.
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();

  const name = endpointName(req);
  const fn = HANDLERS[name];
  if (!fn) {
    return res.status(404).json({ status: 404, creator: 'NoyaAPI', error: 'Endpoint not found' });
  }

  try {
    return await fn(req, res);
  } catch (e) {
    console.error('[NoyaAPI] unhandled:', e);
    if (!res.headersSent) {
      return res.status(500).json({ status: 500, creator: 'NoyaAPI', error: e?.message || 'Internal server error' });
    }
  }
}
