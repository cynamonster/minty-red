import React, { useState, useMemo, useEffect } from 'react';
import {
  MACRO_REGION_META,
  formatYear,
  resolveRelicImageUrl,
} from '../datasets/artifacts';
import { soundEngine } from '../../../shared/audio/soundEngine';
import {
  BookOpen,
  X,
  Lock,
  Sparkles,
  MapPin,
  Clock,
  Trophy,
  ChevronLeft,
} from 'lucide-react';

const CODEX_STORAGE_KEY = 'minty_relic_codex_v1';

/**
 * Load discovered artifacts map from localStorage:
 * { [artifactId]: { bestScore, bestDistanceKm, bestYearError, timesRestored, firstRestoredAt } }
 */
export function getRelicCodex() {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(CODEX_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

/**
 * Record an artifact discovery / best stats into Vault Codex.
 * Returns { codex, isNewDiscovery }.
 */
export function recordCodexDiscovery(artifact, roundResult) {
  if (!artifact?.id) return { codex: getRelicCodex(), isNewDiscovery: false };
  const codex = getRelicCodex();
  const existing = codex[artifact.id];
  const isNewDiscovery = !existing;

  const score = roundResult?.totalRoundScore || 0;
  const distKm =
    roundResult?.distanceKm !== null && roundResult?.distanceKm !== undefined
      ? Math.round(roundResult.distanceKm)
      : null;
  const yearErr =
    roundResult?.yearError !== null && roundResult?.yearError !== undefined
      ? roundResult.yearError
      : null;

  codex[artifact.id] = {
    bestScore: existing ? Math.max(existing.bestScore || 0, score) : score,
    bestDistanceKm:
      distKm === null
        ? existing?.bestDistanceKm ?? null
        : existing?.bestDistanceKm != null
        ? Math.min(existing.bestDistanceKm, distKm)
        : distKm,
    bestYearError:
      yearErr === null
        ? existing?.bestYearError ?? null
        : existing?.bestYearError != null
        ? Math.min(existing.bestYearError, yearErr)
        : yearErr,
    timesRestored: (existing?.timesRestored || 0) + 1,
    firstRestoredAt: existing?.firstRestoredAt || Date.now(),
  };

  try {
    localStorage.setItem(CODEX_STORAGE_KEY, JSON.stringify(codex));
  } catch {}

  return { codex, isNewDiscovery };
}

export function VaultCodexModal({
  isOpen,
  onClose,
  artifacts = [],
  codex = {},
}) {
  const [selectedRegion, setSelectedRegion] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'restored' | 'locked'
  const [activeArtifact, setActiveArtifact] = useState(null);

  useEffect(() => {
    if (!isOpen) {
      setActiveArtifact(null);
      return;
    }
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (activeArtifact) setActiveArtifact(null);
        else if (onClose) onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, activeArtifact, onClose]);

  const stats = useMemo(() => {
    const total = artifacts.length;
    let restored = 0;
    const byRegion = Object.fromEntries(
      MACRO_REGION_META.map((r) => [r.id, { total: 0, restored: 0 }])
    );

    for (const a of artifacts) {
      const reg = byRegion[a.macroRegion];
      if (reg) reg.total += 1;
      if (codex[a.id]) {
        restored += 1;
        if (reg) reg.restored += 1;
      }
    }

    return {
      total,
      restored,
      pct: total > 0 ? Math.round((restored / total) * 100) : 0,
      byRegion,
    };
  }, [artifacts, codex]);

  const filteredList = useMemo(() => {
    const list = artifacts.filter((a) => {
      if (selectedRegion !== 'all' && a.macroRegion !== selectedRegion) return false;
      const isUnlocked = Boolean(codex[a.id]);
      if (statusFilter === 'restored' && !isUnlocked) return false;
      if (statusFilter === 'locked' && isUnlocked) return false;
      return true;
    });
    // Sort unlocked discoveries first so players immediately see their collection
    return list.sort((a, b) => {
      const aHas = codex[a.id] ? 1 : 0;
      const bHas = codex[b.id] ? 1 : 0;
      if (aHas !== bHas) return bHas - aHas;
      return (codex[b.id]?.firstRestoredAt || 0) - (codex[a.id]?.firstRestoredAt || 0);
    });
  }, [artifacts, codex, selectedRegion, statusFilter]);

  if (!isOpen) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/85 backdrop-blur-md animate-in fade-in duration-150"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md h-[88dvh] max-h-[760px] rounded-3xl bg-gradient-to-b from-slate-900 via-slate-950 to-slate-900 border border-cyan-500/30 shadow-2xl flex flex-col overflow-hidden text-slate-100"
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-slate-800/80 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {activeArtifact ? (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playTap();
                  setActiveArtifact(null);
                }}
                className="p-1.5 rounded-lg bg-slate-900 border border-slate-700 text-slate-300 hover:text-white"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            ) : (
              <div className="w-8 h-8 rounded-xl bg-cyan-500/15 border border-cyan-400/40 text-cyan-300 flex items-center justify-center shrink-0">
                <BookOpen className="w-4 h-4" />
              </div>
            )}
            <div className="min-w-0">
              <h3 className="text-sm font-black text-white uppercase tracking-wide truncate">
                {activeArtifact ? activeArtifact.name : 'Vault Codex'}
              </h3>
              <p className="text-[10px] font-mono text-cyan-400">
                {activeArtifact
                  ? `${activeArtifact.culture} • ${formatYear(activeArtifact.exactYear)}`
                  : `${stats.restored} / ${stats.total} Artifacts Restored (${stats.pct}%)`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              soundEngine.playTap();
              onClose();
            }}
            className="p-1.5 rounded-full text-slate-400 hover:text-white hover:bg-slate-800 shrink-0"
            aria-label="Close Vault Codex"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Detail View for an Unlocked Artifact */}
        {activeArtifact ? (
          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            <div className="w-full h-56 rounded-2xl overflow-hidden bg-black border border-cyan-500/30 flex items-center justify-center">
              <img
                src={resolveRelicImageUrl(activeArtifact)}
                alt={activeArtifact.name}
                className="w-full h-full object-contain"
                referrerPolicy="no-referrer"
              />
            </div>

            {codex[activeArtifact.id] && (
              <div className="grid grid-cols-3 gap-2 text-center font-mono">
                <div className="p-2 rounded-xl bg-slate-900 border border-slate-800">
                  <div className="text-[9px] text-slate-400 uppercase flex items-center justify-center gap-1">
                    <Trophy className="w-2.5 h-2.5 text-amber-400" /> Best
                  </div>
                  <div className="text-xs font-black text-cyan-300 mt-0.5">
                    {(codex[activeArtifact.id].bestScore || 0).toLocaleString()}
                  </div>
                </div>
                <div className="p-2 rounded-xl bg-slate-900 border border-slate-800">
                  <div className="text-[9px] text-slate-400 uppercase flex items-center justify-center gap-1">
                    <MapPin className="w-2.5 h-2.5 text-emerald-400" /> Closest
                  </div>
                  <div className="text-xs font-black text-white mt-0.5">
                    {codex[activeArtifact.id].bestDistanceKm != null
                      ? `${codex[activeArtifact.id].bestDistanceKm.toLocaleString()} km`
                      : '--'}
                  </div>
                </div>
                <div className="p-2 rounded-xl bg-slate-900 border border-slate-800">
                  <div className="text-[9px] text-slate-400 uppercase flex items-center justify-center gap-1">
                    <Clock className="w-2.5 h-2.5 text-sky-400" /> Year Err
                  </div>
                  <div className="text-xs font-black text-white mt-0.5">
                    {codex[activeArtifact.id].bestYearError != null
                      ? `±${codex[activeArtifact.id].bestYearError}y`
                      : '--'}
                  </div>
                </div>
              </div>
            )}

            <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1.5 text-xs">
              <div className="text-[10px] font-mono font-bold text-cyan-400 uppercase">
                Origin &amp; Archival Record
              </div>
              <div className="font-bold text-white">{activeArtifact.region}</div>
              <p className="text-slate-300 leading-relaxed">{activeArtifact.historicalProvenanceFact}</p>
            </div>

            <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-800 space-y-1 text-[11px] font-mono">
              <div className="text-[10px] font-bold text-slate-400 uppercase">Physical Lab Specs</div>
              <div><span className="text-slate-500">Type:</span> <span className="text-white">{activeArtifact.objectType}</span></div>
              <div><span className="text-slate-500">Scale:</span> <span className="text-white">{activeArtifact.dimensions}</span></div>
              <div><span className="text-slate-500">Material:</span> <span className="text-slate-200">{activeArtifact.material}</span></div>
            </div>

            <div className="p-3 rounded-xl bg-slate-950/90 border border-slate-800 text-[10px] font-mono text-slate-400 italic leading-relaxed">
              <span className="text-cyan-400 not-italic font-bold">VANE VAULT LOG: </span>
              {activeArtifact.vaneVaultLog}
            </div>
          </div>
        ) : (
          /* Collection Grid View */
          <div className="flex-1 flex flex-col min-h-0">
            {/* Overall Progress + Regional Mastery Chips */}
            <div className="px-4 pt-3 pb-2 space-y-2.5 border-b border-slate-800/80 flex-shrink-0">
              <div className="w-full h-2 rounded-full bg-slate-900 border border-slate-800 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-cyan-400 via-sky-500 to-amber-400 transition-all duration-500"
                  style={{ width: `${Math.max(stats.pct, stats.restored > 0 ? 2 : 0)}%` }}
                />
              </div>

              {/* Regional Filter Pills with Progress Counts */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playTap();
                    setSelectedRegion('all');
                  }}
                  className={`px-2.5 py-1 rounded-lg border text-[10px] font-mono font-bold whitespace-nowrap transition-all ${
                    selectedRegion === 'all'
                      ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  All ({stats.restored}/{stats.total})
                </button>
                {MACRO_REGION_META.map((reg) => {
                  const counts = stats.byRegion[reg.id] || { total: 0, restored: 0 };
                  const active = selectedRegion === reg.id;
                  return (
                    <button
                      key={reg.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playTap();
                        setSelectedRegion(reg.id);
                      }}
                      className={`px-2.5 py-1 rounded-lg border text-[10px] font-mono font-bold whitespace-nowrap transition-all flex items-center gap-1.5 ${
                        active
                          ? 'bg-slate-800 border-cyan-400 text-white'
                          : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: reg.color }}
                      />
                      <span>{reg.shortLabel}</span>
                      <span className="text-slate-500">
                        {counts.restored}/{counts.total}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Status Tabs */}
              <div className="grid grid-cols-3 gap-1 bg-slate-900/80 p-0.5 rounded-xl border border-slate-800 text-[10px] font-mono font-bold">
                {[
                  { id: 'all', label: 'All' },
                  { id: 'restored', label: 'Restored' },
                  { id: 'locked', label: 'Undiscovered' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      soundEngine.playTap();
                      setStatusFilter(tab.id);
                    }}
                    className={`py-1 rounded-lg uppercase transition-all ${
                      statusFilter === tab.id
                        ? 'bg-slate-800 text-cyan-300 shadow'
                        : 'text-slate-500 hover:text-slate-300'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Artifact Cards Grid */}
            <div className="flex-1 overflow-y-auto p-3">
              {filteredList.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center px-6 py-10 text-slate-400">
                  <Sparkles className="w-7 h-7 text-slate-600 mb-2" />
                  <div className="text-xs font-bold text-slate-300">No artifacts match this filter yet</div>
                  <p className="text-[11px] mt-1">
                    Complete Daily, Archive, or Blitz missions to restore treasures into your Vault Codex.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  {filteredList.slice(0, 120).map((item) => {
                    const rec = codex[item.id];
                    const isUnlocked = Boolean(rec);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        disabled={!isUnlocked}
                        onClick={() => {
                          if (!isUnlocked) return;
                          soundEngine.playTap();
                          setActiveArtifact(item);
                        }}
                        className={`rounded-xl border text-left overflow-hidden flex flex-col transition-all ${
                          isUnlocked
                            ? 'bg-slate-900/90 border-cyan-500/30 hover:border-cyan-400 active:scale-[0.98] cursor-pointer'
                            : 'bg-slate-950/60 border-slate-800/70 opacity-65 cursor-default'
                        }`}
                      >
                        <div className="relative w-full h-24 bg-black flex items-center justify-center overflow-hidden">
                          {isUnlocked ? (
                            <img
                              src={resolveRelicImageUrl(item)}
                              alt={item.name}
                              loading="lazy"
                              className="w-full h-full object-contain"
                              referrerPolicy="no-referrer"
                            />
                          ) : (
                            <div className="flex flex-col items-center justify-center text-slate-700 gap-1">
                              <Lock className="w-5 h-5" />
                              <span className="text-[8px] font-mono uppercase">In Vault</span>
                            </div>
                          )}
                          {isUnlocked && (
                            <span className="absolute top-1 right-1 px-1.5 py-0.5 rounded bg-slate-950/85 border border-cyan-500/40 text-[9px] font-mono font-bold text-cyan-300">
                              {rec.bestScore.toLocaleString()}
                            </span>
                          )}
                        </div>
                        <div className="p-2">
                          <div className="text-[11px] font-bold text-white truncate">
                            {isUnlocked ? item.name : 'Unidentified Relic'}
                          </div>
                          <div className="text-[9px] font-mono text-slate-400 truncate mt-0.5">
                            {isUnlocked
                              ? `${formatYear(item.exactYear)} • ${item.objectType}`
                              : `${item.objectType}`}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
              {filteredList.length > 120 && (
                <p className="text-center text-[10px] font-mono text-slate-500 mt-3 pb-2">
                  Showing first 120 of {filteredList.length} — filter by region to browse all.
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default VaultCodexModal;
