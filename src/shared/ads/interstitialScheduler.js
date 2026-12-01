// Pure Hook-Then-Cadence + Struggle Deferral Interstitial Scheduler
// Zero DOM/browser dependencies so it can be deterministically unit-tested in Node and Vite.

export const GRACE_PERIOD_MS = 180_000; // 3 minutes minimum in an Infinite run
export const GRACE_MIN_SECTORS = 3; // At least 3 sectors cleared before any interstitial
export const POST_REWARD_SUPPRESSION_MS = 210_000; // 3.5 minutes ad-free after any voluntary rewarded ad
export const STRUGGLE_PROBES_THRESHOLD = 6; // Defer interstitial if cleared sector took >= 6 probes
export const CLEAN_WIN_PROBES_THRESHOLD = 3; // Fire deferred interstitial after a clean win (<= 3 probes)

/**
 * Computes required wall-clock cooldown between interstitials, stretching gently
 * during marathon Infinite sessions (180s -> 180s -> 210s -> 240s).
 */
export function getInterstitialCooldownMs(adsShownInRun = 0) {
  if (adsShownInRun >= 3) return 240_000; // 4 minutes after 3rd interstitial
  if (adsShownInRun === 2) return 210_000; // 3.5 minutes after 2nd interstitial
  return 180_000; // 3 minutes baseline
}

/**
 * Evaluates whether a "Warp Checkpoint" interstitial is eligible on a sector-clear transition.
 */
export function evaluateWarpCheckpointEligibility(schedulerState, context) {
  const {
    now = Date.now(),
    mode = 'infinite',
    isFirstSession = false,
    isPassHolder = false,
    isStandalone = false,
    h5Enabled = false,
    sectorsCleared = 0,
    attemptsOnClearedSector = 1,
    globalLastRewardedAt = 0,
  } = context;

  // Hard exclusions: never in Daily, never for Pass holders / standalone / disabled H5, never Day 1 first session
  if (!h5Enabled || isPassHolder || isStandalone || mode !== 'infinite' || isFirstSession) {
    return { eligible: false, reason: 'excluded', nextState: schedulerState };
  }

  const runStartAt = schedulerState.runStartAt || now;
  const elapsedRunMs = now - runStartAt;

  // 1. Grace Period (Hook Window): first 180s AND at least 3 cleared sectors
  if (sectorsCleared < GRACE_MIN_SECTORS || elapsedRunMs < GRACE_PERIOD_MS) {
    return { eligible: false, reason: 'grace_period', nextState: schedulerState };
  }

  // 2. Post-Reward Suppression: fresh 3.5-minute interstitial-free window after any voluntary rewarded ad
  const effectiveRewardAt = Math.max(
    schedulerState.lastRewardedAt || 0,
    globalLastRewardedAt || 0
  );
  if (effectiveRewardAt > 0 && now - effectiveRewardAt < POST_REWARD_SUPPRESSION_MS) {
    return {
      eligible: false,
      reason: 'post_reward_suppression',
      nextState: { ...schedulerState, deferredFromStruggle: false },
    };
  }

  // 3. Wall-Clock Time Gate (stretching gently across marathon runs)
  const requiredCooldownMs = getInterstitialCooldownMs(schedulerState.adsShownInRun || 0);
  const lastBreakRef = Math.max(schedulerState.lastInterstitialAt || 0, runStartAt);
  if (schedulerState.adsShownInRun > 0 && now - lastBreakRef < requiredCooldownMs) {
    return { eligible: false, reason: 'cooldown', nextState: schedulerState };
  }

  // 4. Struggle Deferral (Emotional-State Gate)
  const wasDeferred = Boolean(schedulerState.deferredFromStruggle);
  if (attemptsOnClearedSector >= STRUGGLE_PROBES_THRESHOLD) {
    return {
      eligible: false,
      reason: 'struggle_deferred',
      nextState: {
        ...schedulerState,
        deferredFromStruggle: true,
        deferredSectorsCount: (schedulerState.deferredSectorsCount || 0) + 1,
      },
    };
  }

  if (wasDeferred && attemptsOnClearedSector > CLEAN_WIN_PROBES_THRESHOLD) {
    if ((schedulerState.deferredSectorsCount || 0) < 2) {
      return {
        eligible: false,
        reason: 'awaiting_clean_win',
        nextState: {
          ...schedulerState,
          deferredSectorsCount: (schedulerState.deferredSectorsCount || 0) + 1,
        },
      };
    }
  }

  // Eligible! Advance scheduler state for the Warp Checkpoint firing
  return {
    eligible: true,
    reason: wasDeferred ? 'clean_win_after_deferral' : 'cadence_ready',
    nextState: {
      ...schedulerState,
      adsShownInRun: (schedulerState.adsShownInRun || 0) + 1,
      lastInterstitialAt: now,
      deferredFromStruggle: false,
      deferredSectorsCount: 0,
    },
  };
}
