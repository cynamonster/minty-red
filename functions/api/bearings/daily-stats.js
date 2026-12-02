// Cloudflare Pages Function: /api/bearings/daily-stats
// Lightweight daily score & average-error histogram stored in Cloudflare KV for global percentile feedback.

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
};

const SCORE_BUCKET_SIZE = 250; // 0..5,000 across 21 buckets
const MAX_BUCKET_INDEX = 20;

function getKvStore(env) {
  return env?.BEARINGS_STATS || env?.ORBITDROP_STATS || env?.PASS_STORE || null;
}

function isValidDateKey(dateKey) {
  return typeof dateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateKey);
}

function scoreToBucket(score) {
  const clamped = Math.max(0, Math.min(5000, Number(score) || 0));
  return Math.min(MAX_BUCKET_INDEX, Math.floor(clamped / SCORE_BUCKET_SIZE));
}

function computeSummary(record, playerScore = null) {
  if (!record || !record.count) {
    return {
      live: true,
      count: 0,
      avgScore: null,
      avgError: null,
      bossSolveRate: null,
      percentile: null,
    };
  }

  const avgScore = Math.round(record.sumScore / record.count);
  const avgError = Number((record.sumAvgError / record.count).toFixed(1));
  const bossSolveRate = Math.round(((record.bossSolvedCount || 0) / record.count) * 100);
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
    const rawPct = ((below + equal * 0.5) / record.count) * 100;
    percentile = Math.max(1, Math.min(99, Math.round(rawPct)));
  }

  return {
    live: true,
    count: record.count,
    avgScore,
    stdDev,
    avgError,
    bossSolveRate,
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

    const raw = await kv.get(`bearings:daily:${dateKey}`);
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
    const score = Math.max(0, Math.min(5000, Math.round(Number(body?.score) || 0)));
    const avgError = Math.max(0, Math.min(180, Number(body?.avgError) || 0));

    if (!isValidDateKey(dateKey)) {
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

    const key = `bearings:daily:${dateKey}`;
    const raw = await kv.get(key);
    const record = raw
      ? JSON.parse(raw)
      : {
          count: 0,
          sumScore: 0,
          sumAvgError: 0,
          bossSolvedCount: 0,
          scoreBuckets: {},
        };

    const bucket = scoreToBucket(score);
    record.count += 1;
    record.sumScore += score;
    record.sumScoreSq = (record.sumScoreSq || 0) + score * score;
    record.sumAvgError = Math.round((record.sumAvgError + avgError) * 10) / 10;
    if (body?.bossSolved) record.bossSolvedCount += 1;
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
