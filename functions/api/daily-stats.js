// Cloudflare Pages Function: /api/daily-stats
// Universal daily score histogram stored in Cloudflare KV for global percentile & normal distribution feedback.

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
};

const VALID_GAMES = new Set(['bearings', 'relic', 'roots', 'flagship', 'orbitdrop']);
const MAX_BUCKET_INDEX = 20;

function getKvStore(env) {
  return env?.BEARINGS_STATS || env?.ORBITDROP_STATS || env?.PASS_STORE || null;
}

function isValidDateKey(dateKey) {
  return typeof dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateKey);
}

function scoreToBucket(score, maxScore) {
  const safeMax = Math.max(100, Number(maxScore) || 5000);
  const ratio = Math.max(0, Math.min(1, (Number(score) || 0) / safeMax));
  return Math.min(MAX_BUCKET_INDEX, Math.floor(ratio * MAX_BUCKET_INDEX));
}

function computeSummary(record, playerScore = null, maxScore = 5000) {
  if (!record || !record.count) {
    return {
      live: true,
      count: 0,
      avgScore: null,
      stdDev: null,
      percentile: null,
    };
  }

  const avgScore = Math.round(record.sumScore / record.count);
  const variance = record.sumScoreSq
    ? Math.max(0, record.sumScoreSq / record.count - (record.sumScore / record.count) ** 2)
    : 0;
  const stdDev = record.count >= 2 && variance > 0 ? Math.round(Math.sqrt(variance)) : null;

  let percentile = null;
  if (playerScore !== null && Number.isFinite(playerScore) && record.count >= 2) {
    const myBucket = scoreToBucket(playerScore, maxScore);
    const buckets = record.scoreBuckets || {};
    let below = 0;
    let equal = 0;
    for (let b = 0; b <= MAX_BUCKET_INDEX; b++) {
      const c = Number(buckets[b] || 0);
      if (b < myBucket) below += c;
      else if (b === myBucket) equal += c;
    }
    const rawPct = ((below + equal * 0.5) / record.count) * 100;
    percentile = Math.max(1, Math.min(99, Math.round(rawPct)));
  }

  return {
    live: true,
    count: record.count,
    avgScore,
    stdDev,
    percentile,
  };
}

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function onRequestGet(context) {
  try {
    const { request, env } = context;
    const url = new URL(request.url);
    const game = (url.searchParams.get('game') || '').toLowerCase();
    const dateKey = url.searchParams.get('date');
    const scoreParam = url.searchParams.get('score');
    const maxScore = Math.max(100, Number(url.searchParams.get('maxScore')) || 5000);
    const score = scoreParam !== null ? Number(scoreParam) : null;

    if (!VALID_GAMES.has(game) || !isValidDateKey(dateKey)) {
      return new Response(JSON.stringify({ live: false, error: 'Invalid parameters' }), {
        status: 400,
        headers: CORS_HEADERS,
      });
    }

    const kv = getKvStore(env);
    if (!kv) {
      return new Response(JSON.stringify({ live: false }), {
        status: 200,
        headers: CORS_HEADERS,
      });
    }

    const raw = await kv.get(`${game}:daily:${dateKey}`);
    const record = raw ? JSON.parse(raw) : null;
    return new Response(JSON.stringify(computeSummary(record, score, maxScore)), {
      status: 200,
      headers: CORS_HEADERS,
    });
  } catch {
    return new Response(JSON.stringify({ live: false }), {
      status: 200,
      headers: CORS_HEADERS,
    });
  }
}

export async function onRequestPost(context) {
  try {
    const { request, env } = context;
    const body = await request.json();
    const game = (body?.game || '').toLowerCase();
    const dateKey = body?.dateKey;
    const maxScore = Math.max(100, Number(body?.maxScore) || 5000);
    const score = Math.max(0, Math.min(maxScore, Math.round(Number(body?.score) || 0)));

    if (!VALID_GAMES.has(game) || !isValidDateKey(dateKey)) {
      return new Response(JSON.stringify({ live: false, error: 'Invalid payload' }), {
        status: 400,
        headers: CORS_HEADERS,
      });
    }

    const kv = getKvStore(env);
    if (!kv) {
      return new Response(JSON.stringify({ live: false }), {
        status: 200,
        headers: CORS_HEADERS,
      });
    }

    const key = `${game}:daily:${dateKey}`;
    const raw = await kv.get(key);
    const record = raw
      ? JSON.parse(raw)
      : {
          count: 0,
          sumScore: 0,
          sumScoreSq: 0,
          scoreBuckets: {},
        };

    const bucket = scoreToBucket(score, maxScore);
    record.count += 1;
    record.sumScore += score;
    record.sumScoreSq = (record.sumScoreSq || 0) + score * score;
    record.scoreBuckets[bucket] = (record.scoreBuckets[bucket] || 0) + 1;

    await kv.put(key, JSON.stringify(record), { expirationTtl: 45 * 86400 });

    return new Response(JSON.stringify(computeSummary(record, score, maxScore)), {
      status: 200,
      headers: CORS_HEADERS,
    });
  } catch {
    return new Response(JSON.stringify({ live: false }), {
      status: 200,
      headers: CORS_HEADERS,
    });
  }
}
