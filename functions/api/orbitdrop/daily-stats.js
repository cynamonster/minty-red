// Cloudflare Pages Function: /api/orbitdrop/daily-stats
// Lightweight daily score & probe histogram stored in Cloudflare KV for global percentile feedback.

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
};

const SCORE_BUCKET_SIZE = 1500; // 0..30,000+ across 21 buckets
const MAX_BUCKET_INDEX = 20;

function getKvStore(env) {
  return env?.ORBITDROP_STATS || env?.PASS_STORE || null;
}

function isValidDateKey(dateKey) {
  return typeof dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateKey);
}

function scoreToBucket(score) {
  const clamped = Math.max(0, Math.min(35000, Number(score) || 0));
  return Math.min(MAX_BUCKET_INDEX, Math.floor(clamped / SCORE_BUCKET_SIZE));
}

function computeSummary(record, playerScore = null) {
  if (!record || !record.count) {
    return {
      live: true,
      count: 0,
      avgProbes: null,
      avgScore: null,
      percentile: null,
    };
  }

  const avgProbes = Number((record.sumProbes / record.count).toFixed(1));
  const avgScore = Math.round(record.sumScore / record.count);
  const variance = record.sumScoreSq
    ? Math.max(0, record.sumScoreSq / record.count - (record.sumScore / record.count) ** 2)
    : 0;
  const stdDev = record.count >= 2 && variance > 0 ? Math.round(Math.sqrt(variance)) : null;

  let percentile = null;
  if (playerScore !== null && Number.isFinite(playerScore) && record.count >= 2) {
    const myBucket = scoreToBucket(playerScore);
    const buckets = record.scoreBuckets || {};
    let below = 0;
    let equal = 0;
    for (let b = 0; b <= MAX_BUCKET_INDEX; b++) {
      const c = Number(buckets[b] || 0);
      if (b < myBucket) below += c;
      else if (b === myBucket) equal += c;
    }
    // Mid-rank percentile clamped cleanly to [1, 99]
    const rawPct = ((below + equal * 0.5) / record.count) * 100;
    percentile = Math.max(1, Math.min(99, Math.round(rawPct)));
  }

  return {
    live: true,
    count: record.count,
    avgProbes,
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
    const dateKey = url.searchParams.get('date');
    const scoreParam = url.searchParams.get('score');
    const score = scoreParam !== null ? Number(scoreParam) : null;

    if (!isValidDateKey(dateKey)) {
      return new Response(JSON.stringify({ live: false, error: 'Invalid date' }), {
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

    const raw = await kv.get(`orbitdrop:daily:${dateKey}`);
    const record = raw ? JSON.parse(raw) : null;
    return new Response(JSON.stringify(computeSummary(record, score)), {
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
    const dateKey = body?.dateKey;
    const score = Math.max(0, Math.min(40000, Math.round(Number(body?.score) || 0)));
    const probes = Math.max(5, Math.min(100, Math.round(Number(body?.probes) || 0)));

    if (!isValidDateKey(dateKey) || probes < 5) {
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

    const key = `orbitdrop:daily:${dateKey}`;
    const raw = await kv.get(key);
    const record = raw
      ? JSON.parse(raw)
      : {
          count: 0,
          sumProbes: 0,
          sumScore: 0,
          flawlessCount: 0,
          scoreBuckets: {},
        };

    const bucket = scoreToBucket(score);
    record.count += 1;
    record.sumProbes += probes;
    record.sumScore += score;
    record.sumScoreSq = (record.sumScoreSq || 0) + score * score;
    if (body?.flawless) record.flawlessCount += 1;
    record.scoreBuckets[bucket] = (record.scoreBuckets[bucket] || 0) + 1;

    await kv.put(key, JSON.stringify(record), { expirationTtl: 45 * 86400 });

    return new Response(JSON.stringify(computeSummary(record, score)), {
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
