const fs = require('fs');
const path = require('path');

let embeddingsCache = null;

function loadEmbeddings() {
  if (embeddingsCache) return embeddingsCache;
  const raw = fs.readFileSync(path.join(__dirname, '..', 'embeddings.json'), 'utf8');
  embeddingsCache = JSON.parse(raw);
  return embeddingsCache;
}

function cosine(a, b) {
  let dot = 0, magA = 0, magB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  return dot / (Math.sqrt(magA) * Math.sqrt(magB));
}

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();

  const query = req.query.q || '';
  if (!query.trim()) {
    return res.status(400).json({ error: 'Missing ?q= parameter' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: 'GEMINI_API_KEY not configured' });
  }

  try {
    const embedRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-2-preview:embedContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'models/gemini-embedding-2-preview',
          content: { parts: [{ text: query }] }
        })
      }
    );

    const embedData = await embedRes.json();
    if (!embedData.embedding) {
      return res.status(500).json({ error: 'Embedding failed', detail: embedData });
    }

    const queryVec = embedData.embedding.values;
    const reels = loadEmbeddings();

    const scored = reels
      .filter(r => r.embedding && r.embedding.length > 0)
      .map(r => ({
        slug: r.slug,
        creator: r.creator,
        business: r.business,
        city: r.city,
        category: r.category,
        url: r.url,
        score: cosine(queryVec, r.embedding)
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 12);

    return res.status(200).json({ query, results: scored });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};
