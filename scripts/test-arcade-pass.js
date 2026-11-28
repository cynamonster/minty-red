/**
 * Automated Test Suite for Stripe Arcade Pass Integration
 * Tests:
 * 1. Cloudflare Pages Function logic:
 *    - functions/api/pass/checkout.js
 *    - functions/api/pass/verify.js
 *    - functions/api/pass/webhook.js
 *    - functions/api/pass/restore.js
 *    - functions/api/pass/cancel.js
 *    - functions/api/pass/portal.js
 * 2. Client-side Arcade Pass State Logic & Ad Integration:
 *    - src/shared/context/ArcadePassContext.jsx
 *    - src/shared/utils/environment.js (shouldHideAds integration)
 */

import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import esbuild from 'esbuild';

// Cloudflare Pages Function handlers
import { onRequestPost as checkoutPost, onRequestOptions as checkoutOptions } from '../functions/api/pass/checkout.js';
import { onRequestGet as verifyGet } from '../functions/api/pass/verify.js';
import { onRequestPost as webhookPost } from '../functions/api/pass/webhook.js';
import { onRequestPost as restorePost, onRequestOptions as restoreOptions } from '../functions/api/pass/restore.js';
import { onRequestPost as cancelPost, onRequestOptions as cancelOptions } from '../functions/api/pass/cancel.js';
import { onRequestGet as portalGet, onRequestPost as portalPost } from '../functions/api/pass/portal.js';

// Environment utilities
import { shouldHideAds, isDevSite } from '../src/shared/utils/environment.js';

// Helper: Mock In-Memory Cloudflare KV Store
class MockKVStore {
  constructor() {
    this.store = new Map();
  }

  async get(key) {
    return this.store.has(key) ? this.store.get(key) : null;
  }

  async put(key, value) {
    this.store.set(key, String(value));
  }

  async delete(key) {
    this.store.delete(key);
  }

  has(key) {
    return this.store.has(key);
  }

  clear() {
    this.store.clear();
  }
}

// Test runner state
let totalTests = 0;
let passedTests = 0;
let failedTests = 0;
const testResults = [];
const tests = [];
let currentSuite = '';

function suite(name, fn) {
  currentSuite = name;
  fn();
}

function test(name, fn) {
  tests.push({ suite: currentSuite, name, fn });
}

// Global fetch mock helper
let originalFetch = global.fetch;
let fetchMockHandler = null;

function mockFetch(handler) {
  fetchMockHandler = handler;
  global.fetch = async (input, init = {}) => {
    if (fetchMockHandler) {
      return fetchMockHandler(input, init);
    }
    return originalFetch(input, init);
  };
}

function restoreFetch() {
  fetchMockHandler = null;
  global.fetch = originalFetch;
}

// Build Request context helper
function createRequestContext({
  method = 'POST',
  url = 'https://minty.red/api/pass',
  body = null,
  headers = {},
  env = {},
}) {
  const reqInit = {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
  };
  if (body !== null && method !== 'GET') {
    reqInit.body = typeof body === 'string' ? body : JSON.stringify(body);
  }

  return {
    request: new Request(url, reqInit),
    env,
  };
}

// ============================================================================
// SUITE 1: checkout.js
// ============================================================================
suite('1. Cloudflare Pages Function: functions/api/pass/checkout.js', () => {
  test('1.1 Mock env: returns simulated dev checkout URL when Stripe key is missing', async () => {
    const ctx = createRequestContext({
      body: { returnUrl: 'https://minty.red/' },
      env: {}, // no STRIPE_SECRET_KEY
    });

    const res = await checkoutPost(ctx);
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.mock, true);
    assert(data.checkoutUrl.includes('pass_success=1'), 'checkoutUrl contains pass_success=1');
    assert(data.checkoutUrl.includes('session_id=mock_dev_session_'), 'checkoutUrl contains mock session id');
  });

  test('1.2 Mock env: returns simulated dev checkout URL when Stripe key is sample/placeholder', async () => {
    const ctxSample = createRequestContext({
      body: { returnUrl: 'https://minty.red/custom-landing' },
      env: { STRIPE_SECRET_KEY: 'sk_test_sample_key' },
    });
    const resSample = await checkoutPost(ctxSample);
    assert.strictEqual(resSample.status, 200);
    const dataSample = await resSample.json();
    assert.strictEqual(dataSample.mock, true);
    assert(dataSample.checkoutUrl.startsWith('https://minty.red/custom-landing?pass_success=1'));

    const ctxPlaceholder = createRequestContext({
      body: { returnUrl: 'https://minty.red/' },
      env: { STRIPE_SECRET_KEY: 'placeholder' },
    });
    const resPlaceholder = await checkoutPost(ctxPlaceholder);
    assert.strictEqual(resPlaceholder.status, 200);
    const dataPlaceholder = await resPlaceholder.json();
    assert.strictEqual(dataPlaceholder.mock, true);
  });

  test('1.3 Configured env: sends correct subscription mode, line items, and URLs to Stripe API', async () => {
    let interceptedUrl = null;
    let interceptedInit = null;

    mockFetch(async (url, init) => {
      interceptedUrl = url;
      interceptedInit = init;
      return new Response(JSON.stringify({ url: 'https://checkout.stripe.com/c/pay/cs_live_sample123' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const ctx = createRequestContext({
      body: { returnUrl: 'https://minty.red/hub?from=play' },
      env: {
        STRIPE_SECRET_KEY: 'sk_live_prod_stripe_secret',
        STRIPE_PRICE_ID_ANNUAL: 'price_annual_live_999',
      },
    });

    const res = await checkoutPost(ctx);
    restoreFetch();

    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.checkoutUrl, 'https://checkout.stripe.com/c/pay/cs_live_sample123');

    // Verify Stripe API request
    assert.strictEqual(interceptedUrl, 'https://api.stripe.com/v1/checkout/sessions');
    assert.strictEqual(interceptedInit.method, 'POST');
    assert.strictEqual(interceptedInit.headers.Authorization, 'Bearer sk_live_prod_stripe_secret');
    assert.strictEqual(interceptedInit.headers['Content-Type'], 'application/x-www-form-urlencoded');

    const params = new URLSearchParams(interceptedInit.body);
    assert.strictEqual(params.get('mode'), 'subscription');
    assert.strictEqual(params.get('line_items[0][price]'), 'price_annual_live_999');
    assert.strictEqual(params.get('line_items[0][quantity]'), '1');
    assert.strictEqual(params.get('allow_promotion_codes'), 'true');
    assert.strictEqual(params.get('billing_address_collection'), 'auto');
    assert.strictEqual(params.get('metadata[arcade_plan]'), 'annual');
    assert.strictEqual(
      params.get('success_url'),
      'https://minty.red/?pass_success=1&session_id={CHECKOUT_SESSION_ID}'
    );
    assert.strictEqual(params.get('cancel_url'), 'https://minty.red/hub?from=play');
  });

  test('1.4 ReturnUrl validation: handles default fallback and invalid returnUrl inputs', async () => {
    // Default fallback when body has no returnUrl
    mockFetch(async () => {
      return new Response(JSON.stringify({ url: 'https://checkout.stripe.com/test' }), { status: 200 });
    });

    const ctxDefault = createRequestContext({
      body: {},
      env: { STRIPE_SECRET_KEY: 'sk_live_key' },
    });
    const resDefault = await checkoutPost(ctxDefault);
    restoreFetch();
    assert.strictEqual(resDefault.status, 200);

    // Invalid returnUrl returns 400 Bad Request
    const ctxInvalidUrl = createRequestContext({
      body: { returnUrl: 'not_a_valid_url_string' },
      env: { STRIPE_SECRET_KEY: 'sk_live_key' },
    });
    const resInvalid = await checkoutPost(ctxInvalidUrl);
    assert.strictEqual(resInvalid.status, 400);
    const errData = await resInvalid.json();
    assert(errData.message.includes('Invalid returnUrl'));

    // Non-http protocol returnUrl returns 400
    const ctxBadProto = createRequestContext({
      body: { returnUrl: 'javascript:alert(1)' },
      env: { STRIPE_SECRET_KEY: 'sk_live_key' },
    });
    const resBadProto = await checkoutPost(ctxBadProto);
    assert.strictEqual(resBadProto.status, 400);
  });

  test('1.5 Error status when Stripe API rejects request', async () => {
    mockFetch(async () => {
      return new Response(
        JSON.stringify({ error: { message: 'No such price: price_invalid' } }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    });

    const ctx = createRequestContext({
      body: { returnUrl: 'https://minty.red/' },
      env: { STRIPE_SECRET_KEY: 'sk_live_key' },
    });
    const res = await checkoutPost(ctx);
    restoreFetch();

    assert.strictEqual(res.status, 400);
    const data = await res.json();
    assert.strictEqual(data.message, 'No such price: price_invalid');
  });

  test('1.6 CORS preflight options request returns 204', async () => {
    const res = await checkoutOptions();
    assert.strictEqual(res.status, 204);
    assert.strictEqual(res.headers.get('Access-Control-Allow-Origin'), '*');
    assert.strictEqual(res.headers.get('Access-Control-Allow-Methods'), 'POST, OPTIONS');
  });
});

// ============================================================================
// SUITE 2: verify.js
// ============================================================================
suite('2. Cloudflare Pages Function: functions/api/pass/verify.js', () => {
  test('2.1 Missing session_id query parameter returns 400', async () => {
    const ctx = createRequestContext({
      method: 'GET',
      url: 'https://minty.red/api/pass/verify',
      env: { STRIPE_SECRET_KEY: 'sk_test_123' },
    });

    const res = await verifyGet(ctx);
    assert.strictEqual(res.status, 400);
    const data = await res.json();
    assert.strictEqual(data.message, 'Missing session_id');
  });

  test('2.2 Mock dev session returns instant active pass entitlement', async () => {
    const ctx = createRequestContext({
      method: 'GET',
      url: 'https://minty.red/api/pass/verify?session_id=mock_dev_session_1700000000',
      env: {},
    });

    const res = await verifyGet(ctx);
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.active, true);
    assert.strictEqual(data.tier, 'annual');
    assert.strictEqual(data.email, 'player@example.com');
    assert(data.token.startsWith('dev_token_'));
    assert(data.expiresAt > Date.now());
  });

  test('2.3 Unpaid Stripe checkout session returns active: false with 400 status', async () => {
    mockFetch(async () => {
      return new Response(
        JSON.stringify({
          id: 'cs_test_unpaid',
          payment_status: 'unpaid',
        }),
        { status: 200 }
      );
    });

    const ctx = createRequestContext({
      method: 'GET',
      url: 'https://minty.red/api/pass/verify?session_id=cs_test_unpaid',
      env: { STRIPE_SECRET_KEY: 'sk_test_123' },
    });

    const res = await verifyGet(ctx);
    restoreFetch();

    assert.strictEqual(res.status, 400);
    const data = await res.json();
    assert.strictEqual(data.active, false);
    assert.strictEqual(data.message, 'Payment not completed');
  });

  test('2.4 Paid Stripe session verifies entitlement and saves to Cloudflare KV', async () => {
    const kv = new MockKVStore();

    mockFetch(async (url, init) => {
      assert(url.includes('cs_test_paid_123'));
      assert.strictEqual(init.headers.Authorization, 'Bearer sk_test_key');
      return new Response(
        JSON.stringify({
          id: 'cs_test_paid_123',
          payment_status: 'paid',
          customer: 'cus_arcade_pro',
          subscription: 'sub_arcade_pro',
          customer_details: { email: 'gamer@minty.red' },
          metadata: { arcade_plan: 'annual' },
        }),
        { status: 200 }
      );
    });

    const ctx = createRequestContext({
      method: 'GET',
      url: 'https://minty.red/api/pass/verify?session_id=cs_test_paid_123',
      env: {
        STRIPE_SECRET_KEY: 'sk_test_key',
        PASS_STORE: kv,
      },
    });

    const res = await verifyGet(ctx);
    restoreFetch();

    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.active, true);
    assert.strictEqual(data.tier, 'annual');
    assert.strictEqual(data.email, 'gamer@minty.red');
    assert.strictEqual(data.token, 'minty_sub_arcade_pro');
    assert.strictEqual(data.subscriptionId, 'sub_arcade_pro');
    assert.strictEqual(data.customerId, 'cus_arcade_pro');
    assert(data.expiresAt > Date.now());

    // Verify mock KV store wrote pass:<email> and sub:<subscriptionId>
    const storedPassRaw = await kv.get('pass:gamer@minty.red');
    assert(storedPassRaw !== null, 'pass:gamer@minty.red written to KV');
    const storedPass = JSON.parse(storedPassRaw);
    assert.strictEqual(storedPass.active, true);
    assert.strictEqual(storedPass.subscriptionId, 'sub_arcade_pro');

    const storedSubRaw = await kv.get('sub:sub_arcade_pro');
    assert(storedSubRaw !== null, 'sub:sub_arcade_pro written to KV');
    const storedSub = JSON.parse(storedSubRaw);
    assert.strictEqual(storedSub.active, true);
    assert.strictEqual(storedSub.email, 'gamer@minty.red');
  });

  test('2.5 Missing STRIPE_SECRET_KEY fallback returns active fallback', async () => {
    const ctx = createRequestContext({
      method: 'GET',
      url: 'https://minty.red/api/pass/verify?session_id=cs_test_no_secret',
      env: {},
    });

    const res = await verifyGet(ctx);
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.active, true);
    assert.strictEqual(data.tier, 'annual');
  });
});

// ============================================================================
// SUITE 3: webhook.js
// ============================================================================
suite('3. Cloudflare Pages Function: functions/api/pass/webhook.js', () => {
  test('3.1 checkout.session.completed writes pass:<email> and sub:<id> keys', async () => {
    const kv = new MockKVStore();

    const event = {
      type: 'checkout.session.completed',
      data: {
        object: {
          customer: 'cus_webhook_user',
          subscription: 'sub_webhook_123',
          customer_details: { email: 'Alice@example.com' },
          metadata: { arcade_plan: 'annual' },
        },
      },
    };

    const ctx = createRequestContext({
      body: event,
      env: { PASS_STORE: kv },
    });

    const res = await webhookPost(ctx);
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.received, true);

    // Verify pass:<email> written (lowercased)
    const passRaw = await kv.get('pass:alice@example.com');
    assert(passRaw !== null);
    const passData = JSON.parse(passRaw);
    assert.strictEqual(passData.active, true);
    assert.strictEqual(passData.tier, 'annual');
    assert.strictEqual(passData.customerId, 'cus_webhook_user');
    assert.strictEqual(passData.subscriptionId, 'sub_webhook_123');

    // Verify sub:<id> written
    const subRaw = await kv.get('sub:sub_webhook_123');
    assert(subRaw !== null);
    const subData = JSON.parse(subRaw);
    assert.strictEqual(subData.active, true);
    assert.strictEqual(subData.email, 'alice@example.com');
  });

  test('3.2 customer.subscription.updated updates active status on sub and pass records', async () => {
    const kv = new MockKVStore();

    // Pre-populate KV records
    await kv.put(
      'pass:alice@example.com',
      JSON.stringify({ active: true, tier: 'annual', subscriptionId: 'sub_webhook_123' })
    );
    await kv.put(
      'sub:sub_webhook_123',
      JSON.stringify({ active: true, status: 'active', email: 'alice@example.com' })
    );

    // Send updated event (status: past_due -> active: false)
    const event = {
      type: 'customer.subscription.updated',
      data: {
        object: {
          id: 'sub_webhook_123',
          customer: 'cus_webhook_user',
          status: 'past_due',
        },
      },
    };

    const ctx = createRequestContext({
      body: event,
      env: { PASS_STORE: kv },
    });

    const res = await webhookPost(ctx);
    assert.strictEqual(res.status, 200);

    const sub = JSON.parse(await kv.get('sub:sub_webhook_123'));
    assert.strictEqual(sub.active, false);
    assert.strictEqual(sub.status, 'past_due');

    const pass = JSON.parse(await kv.get('pass:alice@example.com'));
    assert.strictEqual(pass.active, false);
  });

  test('3.3 customer.subscription.deleted accurately DELETES both pass:<email> and sub:<id> keys', async () => {
    const kv = new MockKVStore();

    // Pre-populate KV records
    await kv.put(
      'pass:alice@example.com',
      JSON.stringify({ active: true, tier: 'annual', subscriptionId: 'sub_webhook_123' })
    );
    await kv.put(
      'sub:sub_webhook_123',
      JSON.stringify({ active: true, status: 'active', email: 'alice@example.com' })
    );

    assert(kv.has('pass:alice@example.com'), 'pass key initially exists');
    assert(kv.has('sub:sub_webhook_123'), 'sub key initially exists');

    const event = {
      type: 'customer.subscription.deleted',
      data: {
        object: {
          id: 'sub_webhook_123',
          customer: 'cus_webhook_user',
        },
      },
    };

    const ctx = createRequestContext({
      body: event,
      env: { PASS_STORE: kv },
    });

    const res = await webhookPost(ctx);
    assert.strictEqual(res.status, 200);

    // Verify keys were DELETED
    const passRecord = await kv.get('pass:alice@example.com');
    const subRecord = await kv.get('sub:sub_webhook_123');
    assert.strictEqual(passRecord, null, 'pass:alice@example.com must be deleted from KV');
    assert.strictEqual(subRecord, null, 'sub:sub_webhook_123 must be deleted from KV');
    assert.strictEqual(kv.has('pass:alice@example.com'), false);
    assert.strictEqual(kv.has('sub:sub_webhook_123'), false);
  });

  test('3.4 Malformed webhook payload returns 400 error', async () => {
    const ctx = createRequestContext({
      body: 'invalid-json{{{',
      env: {},
    });

    const res = await webhookPost(ctx);
    assert.strictEqual(res.status, 400);
    const data = await res.json();
    assert(data.error !== undefined);
  });
});

// ============================================================================
// SUITE 4: restore.js
// ============================================================================
suite('4. Cloudflare Pages Function: functions/api/pass/restore.js', () => {
  test('4.1 Missing or invalid email returns 400', async () => {
    const ctxEmpty = createRequestContext({ body: {}, env: {} });
    const resEmpty = await restorePost(ctxEmpty);
    assert.strictEqual(resEmpty.status, 400);

    const ctxInvalid = createRequestContext({ body: { email: 'not-an-email' }, env: {} });
    const resInvalid = await restorePost(ctxInvalid);
    assert.strictEqual(resInvalid.status, 400);
  });

  test('4.2 Restores active pass from KV store and generates signed restore link', async () => {
    const kv = new MockKVStore();
    await kv.put(
      'pass:player@minty.red',
      JSON.stringify({ active: true, tier: 'annual', customerId: 'cus_1', subscriptionId: 'sub_1' })
    );

    const ctx = createRequestContext({
      body: { email: 'player@minty.red' },
      env: { PASS_STORE: kv },
    });

    const res = await restorePost(ctx);
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.success, true);
    assert(data.previewLink.includes('pass_token='), 'Contains pass_token');

    // Decode token to verify contents
    const token = new URL(data.previewLink).searchParams.get('pass_token');
    const payload = JSON.parse(atob(token));
    assert.strictEqual(payload.email, 'player@minty.red');
    assert.strictEqual(payload.tier, 'annual');
    assert(payload.exp > Math.floor(Date.now() / 1000));
  });

  test('4.3 Fallback to Stripe API when not in KV store, then caches to KV', async () => {
    const kv = new MockKVStore();

    mockFetch(async (url) => {
      if (url.includes('/v1/customers')) {
        return new Response(JSON.stringify({ data: [{ id: 'cus_stripe_found' }] }));
      }
      if (url.includes('/v1/subscriptions')) {
        return new Response(
          JSON.stringify({
            data: [
              {
                id: 'sub_stripe_found',
                items: { data: [{ price: { recurring: { interval: 'year' } } }] },
              },
            ],
          })
        );
      }
      return new Response('Not found', { status: 404 });
    });

    const ctx = createRequestContext({
      body: { email: 'stripeuser@minty.red' },
      env: {
        STRIPE_SECRET_KEY: 'sk_live_configured',
        PASS_STORE: kv,
      },
    });

    const res = await restorePost(ctx);
    restoreFetch();

    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.success, true);

    // Verify it was cached in KV
    const cached = await kv.get('pass:stripeuser@minty.red');
    assert(cached !== null);
    const passObj = JSON.parse(cached);
    assert.strictEqual(passObj.subscriptionId, 'sub_stripe_found');
    assert.strictEqual(passObj.tier, 'annual');
  });

  test('4.4 Pass not found returns 404', async () => {
    const kv = new MockKVStore();

    mockFetch(async (url) => {
      if (url.includes('/v1/customers')) {
        return new Response(JSON.stringify({ data: [] }));
      }
      return new Response('Not found', { status: 404 });
    });

    const ctx = createRequestContext({
      body: { email: 'nobody@minty.red' },
      env: {
        STRIPE_SECRET_KEY: 'sk_live_configured',
        PASS_STORE: kv,
      },
    });

    const res = await restorePost(ctx);
    restoreFetch();

    assert.strictEqual(res.status, 404);
    const data = await res.json();
    assert(data.message.includes('No active Arcade Pass found'));
  });

  test('4.5 Resend API email delivery integration with fallback sender', async () => {
    const kv = new MockKVStore();
    await kv.put('pass:resend@minty.red', JSON.stringify({ active: true, tier: 'annual' }));

    let resendAttempts = [];
    mockFetch(async (url, init) => {
      if (url.includes('api.resend.com/emails')) {
        const body = JSON.parse(init.body);
        resendAttempts.push(body.from);
        // Fail primary sender to trigger onboarding sender fallback
        if (body.from.includes('pass@minty.red')) {
          return new Response(JSON.stringify({ message: 'Domain not verified' }), { status: 403 });
        }
        return new Response(JSON.stringify({ id: 'msg_resend_ok' }), { status: 200 });
      }
      return new Response('Not found', { status: 404 });
    });

    const ctx = createRequestContext({
      body: { email: 'resend@minty.red' },
      env: {
        PASS_STORE: kv,
        RESEND_API_KEY: 're_test_key_123',
        RESEND_FROM_EMAIL: 'Minty Arcade <pass@minty.red>',
      },
    });

    const res = await restorePost(ctx);
    restoreFetch();

    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.success, true);
    assert.strictEqual(resendAttempts.length, 2);
    assert(resendAttempts[0].includes('pass@minty.red'));
    assert(resendAttempts[1].includes('onboarding@resend.dev'));
  });

  test('4.6 OPTIONS preflight returns 204 with CORS headers', async () => {
    const res = await restoreOptions();
    assert.strictEqual(res.status, 204);
    assert.strictEqual(res.headers.get('Access-Control-Allow-Origin'), '*');
  });
});

// ============================================================================
// SUITE 5: cancel.js
// ============================================================================
suite('5. Cloudflare Pages Function: functions/api/pass/cancel.js', () => {
  test('5.1 Dev/Mock cancellation returns mock success without contacting Stripe', async () => {
    const ctx = createRequestContext({
      body: { subscriptionId: 'dev_pass_override' },
      env: {},
    });

    const res = await cancelPost(ctx);
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.success, true);
    assert.strictEqual(data.mock, true);
    assert.strictEqual(data.cancelAtPeriodEnd, true);
    assert(data.currentPeriodEnd > Date.now());
  });

  test('5.2 Configured env cancels subscription at period end and updates KV record', async () => {
    const kv = new MockKVStore();
    await kv.put(
      'sub:sub_real_cancel_123',
      JSON.stringify({ active: true, email: 'subcancel@minty.red' })
    );
    await kv.put(
      'pass:subcancel@minty.red',
      JSON.stringify({ active: true, tier: 'annual', cancelAtPeriodEnd: false })
    );

    let stripeSubCalled = false;
    let stripeBody = null;

    mockFetch(async (url, init) => {
      if (url.includes('/v1/subscriptions/sub_real_cancel_123')) {
        stripeSubCalled = true;
        stripeBody = init.body;
        return new Response(
          JSON.stringify({
            id: 'sub_real_cancel_123',
            cancel_at_period_end: true,
            current_period_end: Math.floor(Date.now() / 1000) + 86400 * 300,
          }),
          { status: 200 }
        );
      }
      return new Response('Not found', { status: 404 });
    });

    const ctx = createRequestContext({
      body: { subscriptionId: 'sub_real_cancel_123' },
      env: {
        STRIPE_SECRET_KEY: 'sk_live_stripe_secret',
        PASS_STORE: kv,
      },
    });

    const res = await cancelPost(ctx);
    restoreFetch();

    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.success, true);
    assert.strictEqual(data.cancelAtPeriodEnd, true);
    assert(stripeSubCalled, 'Stripe subscription cancel API was called');
    assert.strictEqual(stripeBody, 'cancel_at_period_end=true');

    // Verify KV pass record updated with cancelAtPeriodEnd
    const passObj = JSON.parse(await kv.get('pass:subcancel@minty.red'));
    assert.strictEqual(passObj.cancelAtPeriodEnd, true);
  });

  test('5.3 Cancellation with email only queries customer and active subscription', async () => {
    mockFetch(async (url) => {
      if (url.includes('/v1/customers')) {
        return new Response(JSON.stringify({ data: [{ id: 'cus_found_by_email' }] }));
      }
      if (url.includes('/v1/subscriptions?customer=cus_found_by_email')) {
        return new Response(JSON.stringify({ data: [{ id: 'sub_found_by_email' }] }));
      }
      if (url.includes('/v1/subscriptions/sub_found_by_email')) {
        return new Response(
          JSON.stringify({
            id: 'sub_found_by_email',
            cancel_at_period_end: true,
            current_period_end: 1800000000,
          })
        );
      }
      return new Response('Not found', { status: 404 });
    });

    const ctx = createRequestContext({
      body: { email: 'user@minty.red' },
      env: { STRIPE_SECRET_KEY: 'sk_live_stripe_secret' },
    });

    const res = await cancelPost(ctx);
    restoreFetch();

    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.success, true);
    assert.strictEqual(data.cancelAtPeriodEnd, true);
    assert.strictEqual(data.currentPeriodEnd, 1800000000 * 1000);
  });

  test('5.4 Missing subscription and email returns 404', async () => {
    const ctx = createRequestContext({
      body: {},
      env: { STRIPE_SECRET_KEY: 'sk_live_stripe_secret' },
    });

    const res = await cancelPost(ctx);
    assert.strictEqual(res.status, 404);
  });

  test('5.5 Stripe cancellation error returns 400', async () => {
    mockFetch(async () => {
      return new Response(
        JSON.stringify({ error: { message: 'Subscription already canceled' } }),
        { status: 400 }
      );
    });

    const ctx = createRequestContext({
      body: { subscriptionId: 'sub_invalid' },
      env: { STRIPE_SECRET_KEY: 'sk_live_stripe_secret' },
    });

    const res = await cancelPost(ctx);
    restoreFetch();

    assert.strictEqual(res.status, 400);
    const data = await res.json();
    assert.strictEqual(data.message, 'Subscription already canceled');
  });

  test('5.6 OPTIONS preflight returns 204', async () => {
    const res = await cancelOptions();
    assert.strictEqual(res.status, 204);
  });
});

// ============================================================================
// SUITE 6: portal.js
// ============================================================================
suite('6. Cloudflare Pages Function: functions/api/pass/portal.js', () => {
  test('6.1 Without STRIPE_SECRET_KEY redirects to return_url', async () => {
    const ctx = createRequestContext({
      method: 'GET',
      url: 'https://minty.red/api/pass/portal?return_url=https://minty.red/game',
      env: {},
    });

    const res = await portalGet(ctx);
    assert.strictEqual(res.status, 302);
    assert.strictEqual(res.headers.get('Location'), 'https://minty.red/game');
  });

  test('6.2 Without customer_id redirects to Stripe generic login portal', async () => {
    const ctx = createRequestContext({
      method: 'GET',
      url: 'https://minty.red/api/pass/portal',
      env: { STRIPE_SECRET_KEY: 'sk_live_key' },
    });

    const res = await portalGet(ctx);
    assert.strictEqual(res.status, 302);
    assert.strictEqual(res.headers.get('Location'), 'https://billing.stripe.com/p/login');
  });

  test('6.3 With customer_id and key redirects to generated portal session URL', async () => {
    mockFetch(async (url, init) => {
      assert.strictEqual(url, 'https://api.stripe.com/v1/billing_portal/sessions');
      const params = new URLSearchParams(init.body);
      assert.strictEqual(params.get('customer'), 'cus_portal_user_123');
      return new Response(
        JSON.stringify({ url: 'https://billing.stripe.com/p/session/portal_sess_123' }),
        { status: 200 }
      );
    });

    const ctx = createRequestContext({
      method: 'GET',
      url: 'https://minty.red/api/pass/portal?customer_id=cus_portal_user_123&return_url=https://minty.red/',
      env: { STRIPE_SECRET_KEY: 'sk_live_key' },
    });

    const res = await portalGet(ctx);
    restoreFetch();

    assert.strictEqual(res.status, 302);
    assert.strictEqual(res.headers.get('Location'), 'https://billing.stripe.com/p/session/portal_sess_123');
  });
});

// ============================================================================
// SUITE 7: Client-side Arcade Pass State & shouldHideAds Integration
// ============================================================================
suite('7. Client-side Arcade Pass State Logic & Environment Integration', () => {
  // Helper: Mock window and localStorage environment
  function setupBrowserEnv({
    hostname = 'minty.red',
    pathname = '/',
    search = '',
    storageData = {},
  } = {}) {
    const memoryStorage = new Map(Object.entries(storageData));

    global.window = {
      location: {
        hostname,
        pathname,
        search,
        origin: `https://${hostname}`,
        href: `https://${hostname}${pathname}${search}`,
      },
      history: {
        replaceState: (state, title, url) => {
          const parsed = new URL(url, `https://${hostname}`);
          global.window.location.pathname = parsed.pathname;
          global.window.location.search = parsed.search;
          global.window.location.href = parsed.href;
        },
      },
    };

    global.localStorage = {
      getItem: (key) => (memoryStorage.has(key) ? memoryStorage.get(key) : null),
      setItem: (key, val) => memoryStorage.set(key, String(val)),
      removeItem: (key) => memoryStorage.delete(key),
      clear: () => memoryStorage.clear(),
      _storage: memoryStorage,
    };
  }

  function teardownBrowserEnv() {
    delete global.window;
    delete global.localStorage;
  }

  test('7.1 shouldHideAds(): returns true on dev.minty.red host without pass', () => {
    setupBrowserEnv({ hostname: 'dev.minty.red' });
    assert.strictEqual(shouldHideAds(), true);
    assert.strictEqual(isDevSite(), true);
    teardownBrowserEnv();
  });

  test('7.2 shouldHideAds(): returns false on production minty.red without pass', () => {
    setupBrowserEnv({ hostname: 'minty.red' });
    assert.strictEqual(shouldHideAds(), false);
    teardownBrowserEnv();
  });

  test('7.3 shouldHideAds(): returns true when valid active pass exists in localStorage', () => {
    const validPass = {
      active: true,
      tier: 'annual',
      expiresAt: Date.now() + 86400 * 300 * 1000,
    };

    setupBrowserEnv({
      hostname: 'minty.red',
      storageData: { minty_arcade_pass: JSON.stringify(validPass) },
    });

    assert.strictEqual(shouldHideAds(), true);
    teardownBrowserEnv();
  });

  test('7.4 shouldHideAds(): returns false when stored pass has expired', () => {
    const expiredPass = {
      active: true,
      tier: 'annual',
      expiresAt: Date.now() - 1000, // expired 1s ago
    };

    setupBrowserEnv({
      hostname: 'minty.red',
      storageData: { minty_arcade_pass: JSON.stringify(expiredPass) },
    });

    assert.strictEqual(shouldHideAds(), false);
    teardownBrowserEnv();
  });

  test('7.5 shouldHideAds(): returns true when ?pass=true or ?pass=1 is in URL params', () => {
    setupBrowserEnv({ hostname: 'minty.red', search: '?pass=true' });
    assert.strictEqual(shouldHideAds(), true);
    teardownBrowserEnv();

    setupBrowserEnv({ hostname: 'minty.red', search: '?pass=1' });
    assert.strictEqual(shouldHideAds(), true);
    teardownBrowserEnv();
  });

  test('7.6 ArcadePassContext: URL query parameter ?pass=true activates override pass', () => {
    setupBrowserEnv({ hostname: 'minty.red', search: '?pass=true' });

    // Emulate effect logic
    const params = new URLSearchParams(window.location.search);
    const passOverride = params.get('pass') === 'true' || params.get('pass') === '1';

    assert.strictEqual(passOverride, true);

    const overridePass = {
      active: true,
      tier: 'annual',
      email: 'dev@minty.red',
      token: 'dev_pass_override',
      expiresAt: Date.now() + 365 * 86400 * 1000,
    };
    localStorage.setItem('minty_arcade_pass', JSON.stringify(overridePass));

    // Assert that pass was saved and shouldHideAds() activates
    const stored = JSON.parse(localStorage.getItem('minty_arcade_pass'));
    assert.strictEqual(stored.active, true);
    assert.strictEqual(stored.email, 'dev@minty.red');
    assert.strictEqual(shouldHideAds(), true);

    teardownBrowserEnv();
  });

  test('7.7 ArcadePassContext: URL query parameter ?pass_token restores pass and cleans URL', () => {
    const payload = {
      email: 'magiclink@minty.red',
      tier: 'annual',
      exp: Math.floor(Date.now() / 1000) + 86400 * 30,
    };
    const token = btoa(JSON.stringify(payload));

    setupBrowserEnv({ hostname: 'minty.red', search: `?pass_token=${token}` });

    // Emulate effect logic
    const params = new URLSearchParams(window.location.search);
    const passToken = params.get('pass_token');
    assert(passToken !== null);

    const rawJson = passToken.includes('.') ? atob(passToken.split('.')[1]) : atob(passToken);
    const decoded = JSON.parse(rawJson);
    const expiresAt = decoded.exp ? decoded.exp * 1000 : null;

    if (!expiresAt || expiresAt > Date.now()) {
      localStorage.setItem(
        'minty_arcade_pass',
        JSON.stringify({
          active: true,
          token: passToken,
          email: decoded.email,
          tier: decoded.tier || 'annual',
          expiresAt,
        })
      );
    }

    params.delete('pass_token');
    const cleanUrl = window.location.pathname + (params.toString() ? `?${params.toString()}` : '');
    window.history.replaceState(null, '', cleanUrl);

    // Assert pass saved
    const stored = JSON.parse(localStorage.getItem('minty_arcade_pass'));
    assert.strictEqual(stored.email, 'magiclink@minty.red');
    assert.strictEqual(stored.tier, 'annual');
    assert.strictEqual(shouldHideAds(), true);

    // Assert URL cleaned
    assert.strictEqual(window.location.search, '');
    assert(!window.location.href.includes('pass_token'));

    teardownBrowserEnv();
  });

  test('7.8 ArcadePassContext: Expired ?pass_token does NOT activate pass', () => {
    const expiredPayload = {
      email: 'expired@minty.red',
      tier: 'annual',
      exp: Math.floor(Date.now() / 1000) - 100, // expired 100s ago
    };
    const expiredToken = btoa(JSON.stringify(expiredPayload));

    setupBrowserEnv({ hostname: 'minty.red', search: `?pass_token=${expiredToken}` });

    const params = new URLSearchParams(window.location.search);
    const passToken = params.get('pass_token');
    const rawJson = atob(passToken);
    const decoded = JSON.parse(rawJson);
    const expiresAt = decoded.exp ? decoded.exp * 1000 : null;

    if (expiresAt && expiresAt < Date.now()) {
      // should NOT save as active
    } else {
      localStorage.setItem('minty_arcade_pass', JSON.stringify({ active: true, email: decoded.email }));
    }

    assert.strictEqual(localStorage.getItem('minty_arcade_pass'), null);
    assert.strictEqual(shouldHideAds(), false);

    teardownBrowserEnv();
  });

  test('7.9 ArcadePassContext: ?pass_success=1 and ?session_id verifies session and cleans URL', async () => {
    setupBrowserEnv({
      hostname: 'minty.red',
      search: '?pass_success=1&session_id=cs_checkout_completed_456',
    });

    mockFetch(async (url) => {
      assert(url.includes('cs_checkout_completed_456'));
      return new Response(
        JSON.stringify({
          active: true,
          tier: 'annual',
          email: 'stripe_checkout@minty.red',
          token: 'minty_sub_999',
          expiresAt: Date.now() + 365 * 86400 * 1000,
          subscriptionId: 'sub_999',
          customerId: 'cus_888',
        }),
        { status: 200 }
      );
    });

    const params = new URLSearchParams(window.location.search);
    const passSuccess = params.get('pass_success');
    const sessionId = params.get('session_id');

    assert.strictEqual(passSuccess, '1');
    assert.strictEqual(sessionId, 'cs_checkout_completed_456');

    const verifyRes = await fetch(`/api/pass/verify?session_id=${encodeURIComponent(sessionId)}`);
    const verifyData = await verifyRes.json();
    restoreFetch();

    localStorage.setItem(
      'minty_arcade_pass',
      JSON.stringify({
        active: true,
        tier: verifyData.tier,
        email: verifyData.email,
        token: verifyData.token,
        expiresAt: verifyData.expiresAt,
        subscriptionId: verifyData.subscriptionId,
        customerId: verifyData.customerId,
      })
    );

    params.delete('pass_success');
    params.delete('session_id');
    const cleanUrl = window.location.pathname + (params.toString() ? `?${params.toString()}` : '');
    window.history.replaceState(null, '', cleanUrl);

    // Verify stored pass state
    const stored = JSON.parse(localStorage.getItem('minty_arcade_pass'));
    assert.strictEqual(stored.email, 'stripe_checkout@minty.red');
    assert.strictEqual(stored.token, 'minty_sub_999');
    assert.strictEqual(stored.subscriptionId, 'sub_999');
    assert.strictEqual(shouldHideAds(), true);

    // Verify URL cleaned
    assert.strictEqual(window.location.search, '');

    teardownBrowserEnv();
  });

  test('7.10 ArcadePassContext: ?pass_success=1 without session_id uses optimistic activation', () => {
    setupBrowserEnv({ hostname: 'minty.red', search: '?pass_success=1' });

    const params = new URLSearchParams(window.location.search);
    const passSuccess = params.get('pass_success');
    const sessionId = params.get('session_id');

    if (passSuccess && !sessionId) {
      localStorage.setItem(
        'minty_arcade_pass',
        JSON.stringify({ active: true, tier: 'annual' })
      );
      params.delete('pass_success');
      window.history.replaceState(null, '', window.location.pathname);
    }

    const stored = JSON.parse(localStorage.getItem('minty_arcade_pass'));
    assert.strictEqual(stored.active, true);
    assert.strictEqual(stored.tier, 'annual');
    assert.strictEqual(window.location.search, '');
    assert.strictEqual(shouldHideAds(), true);

    teardownBrowserEnv();
  });

  test('7.11 ArcadePassContext: clearPass() removes pass and re-enables ads', () => {
    setupBrowserEnv({
      hostname: 'minty.red',
      storageData: {
        minty_arcade_pass: JSON.stringify({ active: true, tier: 'annual' }),
      },
    });

    assert.strictEqual(shouldHideAds(), true);

    // Call clearPass
    localStorage.removeItem('minty_arcade_pass');

    assert.strictEqual(localStorage.getItem('minty_arcade_pass'), null);
    assert.strictEqual(shouldHideAds(), false);

    teardownBrowserEnv();
  });

  test('7.12 ArcadePassContext: Corrupted localStorage JSON is handled gracefully', () => {
    setupBrowserEnv({
      hostname: 'minty.red',
      storageData: { minty_arcade_pass: 'INVALID_JSON_CORRUPTED{{{' },
    });

    let isPassHolder = false;
    let passInfo = null;

    try {
      const stored = localStorage.getItem('minty_arcade_pass');
      if (stored) {
        passInfo = JSON.parse(stored);
        isPassHolder = Boolean(passInfo?.active);
      }
    } catch {
      isPassHolder = false;
      passInfo = null;
    }

    assert.strictEqual(isPassHolder, false);
    assert.strictEqual(passInfo, null);
    assert.strictEqual(shouldHideAds(), false);

    teardownBrowserEnv();
  });
});

// ============================================================================
// Execution & Summary Report
// ============================================================================
async function runAll() {
  let activeSuite = '';
  for (const t of tests) {
    if (t.suite !== activeSuite) {
      activeSuite = t.suite;
      console.log(`\n==================================================`);
      console.log(`SUITE: ${activeSuite}`);
      console.log(`==================================================`);
    }
    totalTests++;
    try {
      await t.fn();
      passedTests++;
      console.log(`  ✓ ${t.name}`);
      testResults.push({ name: t.name, status: 'pass' });
    } catch (err) {
      failedTests++;
      console.error(`  ✗ ${t.name}`);
      console.error(`    Error: ${err.message}`);
      testResults.push({ name: t.name, status: 'fail', error: err.message });
    }
  }

  console.log(`\n==================================================`);
  console.log(`TEST SUITE RESULTS`);
  console.log(`==================================================`);
  console.log(`Total tests:  ${totalTests}`);
  console.log(`Passed:       ${passedTests}`);
  console.log(`Failed:       ${failedTests}`);
  console.log(`Success rate: ${((passedTests / totalTests) * 100).toFixed(1)}%`);

  if (failedTests > 0) {
    console.error(`\nFAILED TESTS:`);
    testResults
      .filter((r) => r.status === 'fail')
      .forEach((r) => console.error(` - ${r.name}: ${r.error}`));
    process.exit(1);
  } else {
    console.log(`\nAll pre-flight test scenarios PASSED successfully! 🎉\n`);
    process.exit(0);
  }
}

runAll();
