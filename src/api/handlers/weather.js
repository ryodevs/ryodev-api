import { allow, fail, ok, requestJson } from '../../lib/http.js';

export default async function handler(req, res) {
  if (!allow(req, res)) return;
  const { city } = req.query;
  if (!city) return fail(res, 400, 'Parameter "city" is required');
  try {
    const geo = await requestJson(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=id&format=json`,
      {},
      8000
    );
    const loc = geo.results?.[0];
    if (!loc) throw new Error('City not found');

    const w = await requestJson(
      `https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}&current=temperature_2m,wind_speed_10m,weather_code&daily=temperature_2m_max,temperature_2m_min&timezone=Asia/Jakarta`,
      {},
      8000
    );

    return ok(res, {
      city: loc.name,
      country: loc.country,
      latitude: loc.latitude,
      longitude: loc.longitude,
      current: w.current,
      daily: w.daily,
    });
  } catch (e) {
    return fail(res, 500, e.message);
  }
}
