import { EdgeTTS } from 'node-edge-tts';

function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

async function synthMuuse(text, pitchHz = 0, ratePct = 0) {
  const p = Math.max(-40, Math.min(40, Math.round(Number(pitchHz) || 0)));
  const r = Math.max(-30, Math.min(65, Math.round(Number(ratePct) || 0)));

  const tts = new EdgeTTS({
    voice: 'so-SO-MuuseNeural',
    lang: 'so-SO',
    outputFormat: 'audio-24khz-48kbitrate-mono-mp3',
    pitch: `${p >= 0 ? '+' : ''}${p}Hz`,
    rate: `${r >= 0 ? '+' : ''}${r}%`,
    timeout: 15000,
  });

  const chunks = [];
  for await (const chunk of tts.streamAudio(escapeXml(text))) {
    if (Buffer.isBuffer(chunk)) chunks.push(chunk);
  }
  if (!chunks.length) throw new Error('Cod lama helin');
  return Buffer.concat(chunks);
}

// Habka Deep Translator: Google Translate -> Automatic Fallback to MyMemory
async function deepTranslateEnToSo(text) {
  const clean = (text || '').trim();
  if (!clean) return '';

  // 1. Google Translator
  try {
    const gUrl =
      'https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=so&dt=t&q=' +
      encodeURIComponent(clean);
    const gRes = await fetch(gUrl);
    if (gRes.ok) {
      const data = await gRes.json();
      if (Array.isArray(data) && Array.isArray(data[0])) {
        const out = data[0].map((part) => part?.[0] || '').join('').trim();
        if (out) return out;
      }
    }
  } catch {}

  // 2. MyMemory Fallback (haddii Google xirmo/mashquulo)
  try {
    const mUrl =
      'https://api.mymemory.translated.net/get?q=' +
      encodeURIComponent(clean.slice(0, 480)) +
      '&langpair=en|so';
    const mRes = await fetch(mUrl);
    if (mRes.ok) {
      const mData = await mRes.json();
      const out = mData?.responseData?.translatedText?.trim();
      if (out) return out;
    }
  } catch {}

  return clean;
}

export default async (req) => {
  const url = new URL(req.url);
  const path = url.pathname;

  try {
    if (path.endsWith('/preview')) {
      const pitch = url.searchParams.get('pitch') ?? '0';
      const sample = 'Asc, codkaygu sidan ayuu u dhawaaqayaa markaan muuqaalka kuu turjumo.';
      const audio = await synthMuuse(sample, pitch, 0);
      return new Response(audio, {
        status: 200,
        headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'no-store' },
      });
    }

    if (path.endsWith('/translate') && req.method === 'POST') {
      const { sentences = [] } = await req.json();
      const translations = await Promise.all(sentences.map((s) => deepTranslateEnToSo(s)));
      return Response.json({ translations });
    }

    if (path.endsWith('/tts') && req.method === 'POST') {
      const { text = '', pitch = 0, rate = 0 } = await req.json();
      if (!text.trim()) return Response.json({ error: 'Empty text' }, { status: 400 });
      const audio = await synthMuuse(text, pitch, rate);
      return new Response(audio, {
        status: 200,
        headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'no-store' },
      });
    }

    return Response.json({ ok: true });
  } catch (err) {
    return Response.json({ error: err?.message || 'Server error' }, { status: 500 });
  }
};

export const config = {
  path: '/api/*',
};
