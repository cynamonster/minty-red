// Google H5 Games Ads (adConfig / adBreak) Wrapper & Hook-Then-Cadence Interstitial Scheduler
// Feature-flagged via VITE_H5_ADS_ENABLED=true (default false while awaiting AdSense approval).
// Supports ?h5test=true in development/preview for end-to-end UX verification.

import { shouldHideAds } from '../utils/environment.js';
import { soundEngine } from '../audio/soundEngine.js';
import { trackAdEvent } from '../analytics/analyticsService.js';
import {
  GRACE_PERIOD_MS,
  GRACE_MIN_SECTORS,
  POST_REWARD_SUPPRESSION_MS,
  STRUGGLE_PROBES_THRESHOLD,
  CLEAN_WIN_PROBES_THRESHOLD,
  getInterstitialCooldownMs,
  evaluateWarpCheckpointEligibility as evaluatePureEligibility,
} from './interstitialScheduler.js';

export {
  GRACE_PERIOD_MS,
  GRACE_MIN_SECTORS,
  POST_REWARD_SUPPRESSION_MS,
  STRUGGLE_PROBES_THRESHOLD,
  CLEAN_WIN_PROBES_THRESHOLD,
  getInterstitialCooldownMs,
};

let isH5Initialized = false;
let lastRewardedAdAt = 0;

/**
 * Checks whether ?h5test=true simulator mode is active.
 */
export function isH5TestMode() {
  if (typeof window === 'undefined') return false;
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get('h5test') === 'true' || params.get('h5test') === '1';
  } catch {
    return false;
  }
}

/**
 * Checks whether Google H5 Games Ads is enabled for this environment.
 * Always disabled for Arcade Pass holders, itch.io standalone builds, or when env flag is off
 * (unless ?h5test=true is explicitly passed for testing).
 */
export function isH5AdsEnabled({ isPassHolder = false, isStandalone = false } = {}) {
  if (isPassHolder || isStandalone) return false;
  if (isH5TestMode()) return true;
  if (shouldHideAds()) return false;
  const envEnabled =
    typeof import.meta !== 'undefined' &&
    String(import.meta.env?.VITE_H5_ADS_ENABLED || '').toLowerCase() === 'true';
  return Boolean(envEnabled);
}

/**
 * Records a voluntary Rewarded Ad completion to grant a fresh 3.5-minute
 * interstitial-free suppression window globally.
 */
export function recordRewardedAdCompleted(now = Date.now()) {
  lastRewardedAdAt = Math.max(lastRewardedAdAt, now);
}

/**
 * Hook-Then-Cadence + Struggle Deferral evaluator wired with global post-reward timestamp.
 */
export function evaluateWarpCheckpointEligibility(schedulerState, context) {
  return evaluatePureEligibility(schedulerState, {
    ...context,
    globalLastRewardedAt: context.globalLastRewardedAt ?? lastRewardedAdAt,
  });
}

/**
 * Initializes Google H5 Games Ads (`adConfig`) safely when enabled.
 */
export function initH5Ads() {
  if (typeof window === 'undefined' || isH5Initialized) return;
  if (!isH5AdsEnabled()) return;

  isH5Initialized = true;
  window.adsbygoogle = window.adsbygoogle || [];
  if (typeof window.adBreak !== 'function') {
    window.adBreak = function (o) {
      window.adsbygoogle.push(o);
    };
  }
  if (typeof window.adConfig !== 'function') {
    window.adConfig = function (o) {
      window.adsbygoogle.push(o);
    };
  }

  try {
    window.adConfig({
      preloadAdBreaks: 'on',
      sound: soundEngine.isMuted() ? 'off' : 'on',
    });
  } catch {
    // Graceful no-op if AdSense H5 script isn't ready yet
  }
}

/**
 * Interactive dev-only simulator overlay triggered ONLY when ?h5test=true.
 */
function runDevAdSimulator({ kind, name, onReward, onDismiss, onDone }) {
  if (typeof document === 'undefined') {
    if (kind === 'reward' && onReward) onReward();
    if (onDone) onDone();
    return;
  }

  const overlay = document.createElement('div');
  overlay.setAttribute('data-h5-simulator', 'true');
  overlay.style.cssText =
    'position:fixed;inset:0;z-index:9999;background:rgba(3,7,18,0.92);backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:16px;font-family:system-ui,-apple-system,sans-serif;color:#f8fafc;';

  const card = document.createElement('div');
  card.style.cssText =
    'width:100%;max-width:340px;background:#0f172a;border:1px solid rgba(56,189,248,0.4);border-radius:20px;padding:20px;text-align:center;box-shadow:0 20px 50px rgba(0,0,0,0.6);';

  const badge = document.createElement('div');
  badge.textContent = kind === 'reward' ? 'H5 REWARDED AD SIMULATOR' : 'H5 INTERSTITIAL SIMULATOR';
  badge.style.cssText =
    'font-size:10px;font-weight:800;letter-spacing:0.12em;color:#38bdf8;margin-bottom:8px;font-family:monospace;';

  const title = document.createElement('div');
  title.textContent = `Placement: ${name}`;
  title.style.cssText = 'font-size:15px;font-weight:800;margin-bottom:6px;color:#ffffff;';

  const sub = document.createElement('div');
  sub.textContent =
    kind === 'reward'
      ? 'Simulates Google H5 Games Ads rewarded video (?h5test=true).'
      : 'Simulates a Warp Checkpoint interstitial break (?h5test=true).';
  sub.style.cssText = 'font-size:12px;color:#94a3b8;margin-bottom:16px;';

  const btnRow = document.createElement('div');
  btnRow.style.cssText = 'display:flex;gap:8px;justify-content:center;';

  const cleanup = () => {
    if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
  };

  const primaryBtn = document.createElement('button');
  primaryBtn.textContent = kind === 'reward' ? 'Complete Ad (+Reward)' : 'Continue to Sector';
  primaryBtn.style.cssText =
    'flex:1;padding:10px 14px;border-radius:12px;border:none;background:#38bdf8;color:#020617;font-weight:800;font-size:12px;cursor:pointer;';
  primaryBtn.onclick = () => {
    cleanup();
    if (kind === 'reward') {
      recordRewardedAdCompleted();
      trackAdEvent('rewarded_ad_complete', { placement: name, simulator: true });
      if (onReward) onReward();
    } else {
      trackAdEvent('interstitial_complete', { placement: name, simulator: true });
    }
    if (onDone) onDone();
  };

  btnRow.appendChild(primaryBtn);

  if (kind === 'reward') {
    const cancelBtn = document.createElement('button');
    cancelBtn.textContent = 'Dismiss';
    cancelBtn.style.cssText =
      'padding:10px 14px;border-radius:12px;border:1px solid #334155;background:#1e293b;color:#cbd5e1;font-weight:700;font-size:12px;cursor:pointer;';
    cancelBtn.onclick = () => {
      cleanup();
      trackAdEvent('rewarded_ad_dismissed', { placement: name, simulator: true });
      if (onDismiss) onDismiss();
      if (onDone) onDone();
    };
    btnRow.appendChild(cancelBtn);
  }

  card.appendChild(badge);
  card.appendChild(title);
  card.appendChild(sub);
  card.appendChild(btnRow);
  overlay.appendChild(card);
  document.body.appendChild(overlay);
}

/**
 * Triggers an opt-in Google H5 Games Rewarded Ad.
 * Grants reward ONLY after verified ad completion (`adViewed`) and triggers post-reward suppression.
 */
export function showRewardedAd({
  name = 'orbitdrop_reward',
  isPassHolder = false,
  isStandalone = false,
  onReward,
  onDismiss,
  onUnavailable,
}) {
  if (!isH5AdsEnabled({ isPassHolder, isStandalone })) {
    if (onUnavailable) onUnavailable();
    return;
  }

  trackAdEvent('rewarded_ad_offer', { placement: name });

  if (isH5TestMode()) {
    runDevAdSimulator({ kind: 'reward', name, onReward, onDismiss });
    return;
  }

  initH5Ads();
  if (typeof window === 'undefined' || typeof window.adBreak !== 'function') {
    if (onUnavailable) onUnavailable();
    return;
  }

  const wasMuted = soundEngine.isMuted();
  let settled = false;
  const safeUnavailable = () => {
    if (settled) return;
    settled = true;
    if (onUnavailable) onUnavailable();
  };

  // Guard timeout in case adBreak callback never fires (e.g., adblock)
  const guardTimer = setTimeout(safeUnavailable, 4500);

  try {
    window.adBreak({
      type: 'reward',
      name,
      beforeAd: () => {
        clearTimeout(guardTimer);
        if (!wasMuted) soundEngine.toggleMute();
      },
      afterAd: () => {
        if (!wasMuted && soundEngine.isMuted()) soundEngine.toggleMute();
      },
      beforeReward: (showAdFn) => {
        clearTimeout(guardTimer);
        showAdFn();
      },
      adDismissed: () => {
        settled = true;
        trackAdEvent('rewarded_ad_dismissed', { placement: name });
        if (onDismiss) onDismiss();
      },
      adViewed: () => {
        settled = true;
        recordRewardedAdCompleted();
        trackAdEvent('rewarded_ad_complete', { placement: name });
        if (onReward) onReward();
      },
      adBreakDone: (placementInfo) => {
        clearTimeout(guardTimer);
        if (!settled && placementInfo?.breakStatus !== 'viewed') {
          safeUnavailable();
        }
      },
    });
  } catch {
    clearTimeout(guardTimer);
    safeUnavailable();
  }
}

/**
 * Triggers a natural-break Google H5 Games Interstitial Ad (used at Warp Checkpoints).
 */
export function showInterstitialAd({
  name = 'orbitdrop_warp_checkpoint',
  type = 'next',
  isPassHolder = false,
  isStandalone = false,
  onDone,
}) {
  if (!isH5AdsEnabled({ isPassHolder, isStandalone })) {
    if (onDone) onDone();
    return;
  }

  trackAdEvent('interstitial_attempt', { placement: name });

  if (isH5TestMode()) {
    runDevAdSimulator({ kind: 'interstitial', name, onDone });
    return;
  }

  initH5Ads();
  if (typeof window === 'undefined' || typeof window.adBreak !== 'function') {
    if (onDone) onDone();
    return;
  }

  const wasMuted = soundEngine.isMuted();
  let completed = false;
  const finish = () => {
    if (completed) return;
    completed = true;
    if (!wasMuted && soundEngine.isMuted()) soundEngine.toggleMute();
    if (onDone) onDone();
  };

  const guardTimer = setTimeout(finish, 4000);

  try {
    window.adBreak({
      type,
      name,
      beforeAd: () => {
        clearTimeout(guardTimer);
        if (!wasMuted) soundEngine.toggleMute();
      },
      afterAd: () => {
        if (!wasMuted && soundEngine.isMuted()) soundEngine.toggleMute();
      },
      adBreakDone: (placementInfo) => {
        clearTimeout(guardTimer);
        trackAdEvent('interstitial_complete', {
          placement: name,
          status: placementInfo?.breakStatus || 'unknown',
        });
        finish();
      },
    });
  } catch {
    clearTimeout(guardTimer);
    finish();
  }
}
