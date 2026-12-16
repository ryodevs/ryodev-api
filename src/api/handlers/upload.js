import { allow, fail, ok, requestBuffer } from '../../lib/http.js';
import { IncomingForm } from 'formidable';
import fs from 'fs';
import FormData from 'form-data';

async function uploadToHost(buffer, filename, mimetype) {
  // provider 1: tmpfiles.org
  try {
    const fd = new FormData();
    fd.append('file', buffer, { filename, contentType: mimetype });
    const res = await fetch('https://tmpfiles.org/api/v1/upload', {
      method: 'POST',
      headers: fd.getHeaders(),
      body: fd.getBuffer(),
    });
    const json = await res.json();
    if (json?.data?.url) {
      const direct = json.data.url.replace('tmpfiles.org/', 'tmpfiles.org/dl/');
      return direct;
    }
  } catch (_) {}

  // provider 2: catbox
  try {
    const fd = new FormData();
    fd.append('reqtype', 'fileupload');
    fd.append('userhash', '');
    fd.append('fileToUpload', buffer, { filename, contentType: mimetype });
    const res = await fetch('https://catbox.moe/user/api.php', {
      method: 'POST',
      headers: fd.getHeaders(),
      body: fd.getBuffer(),
    });
    const text = await res.text();
    if (text.startsWith('https://')) return text.trim();
  } catch (_) {}

  throw new Error('Semua host gagal, coba lagi nanti');
}

export default async function handler(req, res) {
  if (!allow(req, res, ['GET', 'POST'])) return;

  // POST: file dari browser
  if (req.method === 'POST') {
    try {
      const form = new IncomingForm({ maxFileSize: 10 * 1024 * 1024 });
      const { files } = await new Promise((resolve, reject) => {
        form.parse(req, (err, fields, files) => {
          if (err) reject(err);
          else resolve({ fields, files });
        });
      });

      const file = Array.isArray(files.file) ? files.file[0] : files.file;
      if (!file) return fail(res, 400, 'No file uploaded');

      const buffer = fs.readFileSync(file.filepath);
      const result = await uploadToHost(buffer, file.originalFilename || 'image.jpg', file.mimetype || 'image/jpeg');
      return ok(res, result);
    } catch (err) {
      return fail(res, 500, err.message);
    }
  }

  // GET: dari URL
  if (req.method === 'GET') {
    const { url } = req.query;
    if (!url) return fail(res, 400, 'Parameter "url" is required');

    try {
      const { buffer, contentType } = await requestBuffer(url, { headers: { 'User-Agent': 'Mozilla/5.0' } }, 60000);
      const ext = contentType.includes('png') ? 'png' : contentType.includes('gif') ? 'gif' : contentType.includes('webp') ? 'webp' : 'jpg';
      const result = await uploadToHost(buffer, `image.${ext}`, contentType);
      return ok(res, result, { original: url });
    } catch (err) {
      return fail(res, 500, err.message);
    }
  }

  return fail(res, 405, 'Method not allowed');
}
