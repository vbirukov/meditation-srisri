import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { formatTime, wallClockProgress } from '@/utils/time';
import { AlternativeSwipePicker } from '@/components/AlternativeSwipePicker';
import type { SadhanaPhaseAlternative, SadhanaPhaseSlot } from '@/types';
import { createHorizontalSwipeHandlers, createVerticalSwipeHandlers } from '@/utils/altSwipe';
import { formatPhaseDuration } from '@/utils/sadhana';
import './SadhanaPhaseTimer.css';

type Phase = {
  id: string;
  label: string;
  durationSeconds?: number;
  audioUrl?: string;
  startingAudioUrl?: string;
  finishingAudioUrl?: string;
};

interface SadhanaPhaseTimerProps {
  phases: Phase[];
  slots?: SadhanaPhaseSlot[];
  choicesPracticeId?: string;
  practiceAlternatives?: SadhanaPhaseAlternative[];
  selectedPracticeVariantId?: string;
  onPracticeVariantChange?: (variantId: string) => void;
  onBlockChoiceChange?: (choicesPracticeId: string, choicesSlotIndex: number, blockId: string) => void;
  onComplete: () => void;
  running: boolean;
  onRunningChange: (running: boolean) => void;
  setupMode?: boolean;
  initialPhaseIndex?: number;
  initialPhaseProgress?: number;
  initialRunning?: boolean;
  onPhaseStateChange?: (state: {
    phaseIndex: number;
    phaseProgress: number;
    running: boolean;
  }) => void;
  onTotalDurationChange?: (totalSeconds: number) => void;
  focusMode?: boolean;
  labels: {
    total: string;
    start: string;
    pause: string;
    resume: string;
    restart: string;
    remaining: string;
    phaseOf: string;
    prevPhase: string;
    nextPhase: string;
    swipeHint: string;
    alternativeOf: string;
  };
}

const durationCache = new Map<string, Promise<number>>();

function loadAudioDurationSeconds(url: string): Promise<number> {
  const cached = durationCache.get(url);
  if (cached) return cached;

  const p = new Promise<number>((resolve) => {
    const a = new Audio();
    a.preload = 'metadata';
    a.src = url;
    const cleanup = () => {
      a.removeEventListener('loadedmetadata', onMeta);
      a.removeEventListener('error', onErr);
    };
    const onMeta = () => {
      cleanup();
      const d = Number(a.duration);
      resolve(Number.isFinite(d) && d > 0 ? Math.ceil(d) : 0);
    };
    const onErr = () => {
      cleanup();
      resolve(0);
    };
    a.addEventListener('loadedmetadata', onMeta);
    a.addEventListener('error', onErr);
  });

  durationCache.set(url, p);
  return p;
}

function phaseTargetSeconds(
  durationSeconds: number | undefined,
  audioDuration: number | undefined,
): number | null {
  if (typeof durationSeconds === 'number' && Number.isFinite(durationSeconds)) {
    return durationSeconds;
  }
  if (typeof audioDuration === 'number' && audioDuration > 0) {
    return audioDuration;
  }
  return null;
}

function isTimedPhase(phase: Phase): boolean {
  return typeof phase.durationSeconds === 'number' && phase.durationSeconds > 0;
}

function PlayIcon() {
  return (
    <svg className="sadhana-timer-run__icon" viewBox="0 0 24 24" aria-hidden>
      <path d="M8 5v14l11-7z" fill="currentColor" />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg className="sadhana-timer-run__icon" viewBox="0 0 24 24" aria-hidden>
      <path d="M6 4h4v16H6V4zm8 0h4v16h-4V4z" fill="currentColor" />
    </svg>
  );
}

function RestartIcon() {
  return (
    <svg className="sadhana-timer-run__icon" viewBox="0 0 24 24" aria-hidden>
      <path
        d="M12 4V1L8 5l4 4V6c3.31 0 6 2.69 6 6 0 1.01-.25 1.97-.7 2.8l1.46 1.46A7.93 7.93 0 0 0 20 12c0-4.42-3.58-8-8-8zm0 14c-3.31 0-6-2.69-6-6 0-1.01.25-1.97.7-2.8L5.24 7.74A7.93 7.93 0 0 0 4 12c0 4.42 3.58 8 8 8v3l4-4-4-4v3z"
        fill="currentColor"
      />
    </svg>
  );
}

function sumPhasesSeconds(
  slotPhases: Phase[],
  audioDurations: Record<string, number>,
): number | null {
  if (slotPhases.length === 0) return null;
  let sum = 0;
  for (const p of slotPhases) {
    const audioDur = p.audioUrl ? audioDurations[p.audioUrl] : undefined;
    const sec = phaseTargetSeconds(p.durationSeconds, audioDur);
    if (sec == null || sec <= 0) return null;
    sum += sec;
  }
  return sum;
}

export function SadhanaPhaseTimer({
  phases,
  slots,
  choicesPracticeId,
  practiceAlternatives,
  selectedPracticeVariantId,
  onPracticeVariantChange,
  onBlockChoiceChange,
  onComplete,
  running,
  onRunningChange,
  setupMode = false,
  initialPhaseIndex = 0,
  initialPhaseProgress = 0,
  initialRunning = false,
  onPhaseStateChange,
  onTotalDurationChange,
  focusMode = false,
  labels,
}: SadhanaPhaseTimerProps) {
  const [phaseIndex, setPhaseIndex] = useState(initialPhaseIndex);
  const [progress, setProgress] = useState(initialPhaseProgress);
  const startedAtRef = useRef<number | null>(null);
  const pausedAtRef = useRef<number | null>(null);
  const pausedProgressRef = useRef(0);
  const completedRef = useRef(false);
  const startingAudioRef = useRef<HTMLAudioElement>(null);
  const phaseAudioRef = useRef<HTMLAudioElement>(null);
  const finishingAudioRef = useRef<HTMLAudioElement>(null);
  const [audioDurations, setAudioDurations] = useState<Record<string, number>>({});
  const [phaseOverlay, setPhaseOverlay] = useState<'starting' | 'finishing' | null>(null);
  const phaseRunIdRef = useRef(0);
  const restoredRef = useRef(false);

  useEffect(() => {
    if (restoredRef.current || setupMode) return;
    if (initialPhaseIndex <= 0 && initialPhaseProgress <= 0) return;
    restoredRef.current = true;
    pausedProgressRef.current = initialPhaseProgress;
    if (initialRunning && initialPhaseProgress > 0) {
      startedAtRef.current = Date.now() - initialPhaseProgress * 1000;
      pausedAtRef.current = null;
    } else if (initialPhaseProgress > 0) {
      pausedAtRef.current = Date.now();
      startedAtRef.current = null;
    }
  }, [initialPhaseIndex, initialPhaseProgress, initialRunning, setupMode]);

  useEffect(() => {
    if (setupMode || !onPhaseStateChange) return;
    onPhaseStateChange({ phaseIndex, phaseProgress: progress, running });
  }, [phaseIndex, progress, running, setupMode, onPhaseStateChange]);

  const overlayActive = phaseOverlay !== null;

  const currentPhase = phases[phaseIndex];
  const currentAudioDuration = currentPhase?.audioUrl ? audioDurations[currentPhase.audioUrl] : undefined;
  const targetSeconds = phaseTargetSeconds(currentPhase?.durationSeconds, currentAudioDuration);

  const remaining = targetSeconds == null ? 0 : Math.max(0, targetSeconds - progress);

  const totalSeconds = useMemo(() => {
    let sum = 0;
    for (const p of phases) {
      const audioDur = p.audioUrl ? audioDurations[p.audioUrl] : undefined;
      const sec = phaseTargetSeconds(p.durationSeconds, audioDur);
      if (typeof sec === 'number' && sec > 0) sum += sec;
    }
    return sum;
  }, [audioDurations, phases]);

  const totalRemaining = useMemo(() => {
    let sum = 0;
    for (let i = phaseIndex; i < phases.length; i++) {
      const p = phases[i];
      const audioDur = p.audioUrl ? audioDurations[p.audioUrl] : undefined;
      const sec = phaseTargetSeconds(p.durationSeconds, audioDur);
      if (typeof sec !== 'number' || sec <= 0) continue;
      sum += i === phaseIndex ? remaining : sec;
    }
    return sum;
  }, [audioDurations, phaseIndex, phases, remaining]);

  const prevPhase = phaseIndex > 0 ? phases[phaseIndex - 1] : null;
  const nextPhase = phaseIndex < phases.length - 1 ? phases[phaseIndex + 1] : null;

  useEffect(() => {
    onTotalDurationChange?.(totalSeconds);
  }, [onTotalDurationChange, totalSeconds]);

  // Prefetch audio durations for phases missing durationSeconds.
  useEffect(() => {
    let cancelled = false;
    const urls = phases
      .map((p) => (p.audioUrl && typeof p.durationSeconds !== 'number' ? p.audioUrl : null))
      .filter((u): u is string => Boolean(u));
    if (urls.length === 0) return;

    (async () => {
      const updates: Record<string, number> = {};
      await Promise.all(
        urls.map(async (url) => {
          if (audioDurations[url] != null) return;
          updates[url] = await loadAudioDurationSeconds(url);
        }),
      );
      if (cancelled) return;
      if (Object.keys(updates).length > 0) {
        setAudioDurations((prev) => ({ ...prev, ...updates }));
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phases]);

  const resetAll = useCallback(() => {
    setPhaseIndex(0);
    setProgress(0);
    startedAtRef.current = null;
    pausedAtRef.current = null;
    pausedProgressRef.current = 0;
    completedRef.current = false;
    setPhaseOverlay(null);
  }, []);

  const playOneShot = useCallback(async (el: HTMLAudioElement | null, url: string): Promise<void> => {
    if (!el) return;
    el.src = url;
    el.currentTime = 0;
    try {
      await el.play();
    } catch {
      return;
    }
    await new Promise<void>((resolve) => {
      const done = () => {
        el.removeEventListener('ended', done);
        el.removeEventListener('error', done);
        resolve();
      };
      el.addEventListener('ended', done);
      el.addEventListener('error', done);
    });
  }, []);

  const start = useCallback(() => {
    resetAll();
    startedAtRef.current = Date.now();
    onRunningChange(true);
  }, [onRunningChange, resetAll]);

  const pause = useCallback(() => {
    startingAudioRef.current?.pause();
    phaseAudioRef.current?.pause();
    if (!startedAtRef.current || pausedAtRef.current) return;
    pausedProgressRef.current = wallClockProgress(startedAtRef.current, null, 0);
    pausedAtRef.current = Date.now();
    setProgress(pausedProgressRef.current);
    onRunningChange(false);
  }, [onRunningChange]);

  const resume = useCallback(() => {
    if (!pausedAtRef.current) return;
    const pauseDur = Date.now() - pausedAtRef.current;
    startedAtRef.current = (startedAtRef.current ?? Date.now()) + pauseDur;
    pausedAtRef.current = null;
    onRunningChange(true);
  }, [onRunningChange]);

  const goToPhase = useCallback(
    (index: number) => {
      if (index < 0 || index >= phases.length || index === phaseIndex) return;
      phaseRunIdRef.current += 1;
      startingAudioRef.current?.pause();
      phaseAudioRef.current?.pause();
      finishingAudioRef.current?.pause();
      setPhaseOverlay(null);
      completedRef.current = false;
      setPhaseIndex(index);
      setProgress(0);
      startedAtRef.current = null;
      pausedAtRef.current = null;
      pausedProgressRef.current = 0;
    },
    [phaseIndex, phases.length],
  );

  const advancePhase = useCallback(() => {
    if (phaseIndex >= phases.length - 1) {
      completedRef.current = true;
      onRunningChange(false);
      onComplete();
      return;
    }
    goToPhase(phaseIndex + 1);
  }, [goToPhase, onComplete, onRunningChange, phaseIndex, phases.length]);

  const playFinishing = useCallback(async (): Promise<void> => {
    const url = currentPhase?.finishingAudioUrl;
    if (!url) return;
    setPhaseOverlay('finishing');
    phaseAudioRef.current?.pause();
    await playOneShot(finishingAudioRef.current, url);
    setPhaseOverlay(null);
  }, [currentPhase?.finishingAudioUrl, playOneShot]);

  // Старт фазы: startingAudioUrl → основной трек + таймер.
  useEffect(() => {
    if (!running || !currentPhase || setupMode) return;

    const runId = ++phaseRunIdRef.current;

    (async () => {
      startingAudioRef.current?.pause();
      phaseAudioRef.current?.pause();
      startedAtRef.current = null;

      if (currentPhase.startingAudioUrl) {
        setPhaseOverlay('starting');
        await playOneShot(startingAudioRef.current, currentPhase.startingAudioUrl);
        if (phaseRunIdRef.current !== runId) return;
        setPhaseOverlay(null);
      }

      if (!running || phaseRunIdRef.current !== runId) return;

      startedAtRef.current = Date.now();
      pausedAtRef.current = null;
      pausedProgressRef.current = 0;

      const main = phaseAudioRef.current;
      if (currentPhase.audioUrl && main) {
        main.src = currentPhase.audioUrl;
        main.currentTime = 0;
        main.play().catch(() => {});
      }
    })();

    return () => {
      phaseRunIdRef.current += 1;
    };
  }, [currentPhase, phaseIndex, playOneShot, running, setupMode]);

  useEffect(() => {
    const a = phaseAudioRef.current;
    if (!a) return;
    if (!running || overlayActive) {
      a.pause();
      return;
    }
    if (currentPhase?.audioUrl && startedAtRef.current) {
      a.play().catch(() => {});
    }
  }, [currentPhase?.audioUrl, overlayActive, running]);

  useEffect(() => {
    if (!running || !currentPhase) return;
    if (overlayActive) return;
    if (targetSeconds == null) return;
    if (!startedAtRef.current) return;
    const id = window.setInterval(() => {
      const p = wallClockProgress(
        startedAtRef.current,
        pausedAtRef.current,
        pausedProgressRef.current,
      );
      setProgress(p);
      if (p >= targetSeconds && !completedRef.current) {
        completedRef.current = true;
        phaseAudioRef.current?.pause();
        (async () => {
          if (currentPhase.finishingAudioUrl) {
            await playFinishing();
          }
          advancePhase();
        })();
      }
    }, 250);
    return () => clearInterval(id);
  }, [advancePhase, currentPhase, overlayActive, playFinishing, running, targetSeconds]);

  const variantTouchStart = useRef<number | null>(null);
  const phaseTouchStartY = useRef<number | null>(null);
  const cyclePracticeVariant = useCallback(
    (direction: -1 | 1) => {
      if (!practiceAlternatives || practiceAlternatives.length < 2 || !onPracticeVariantChange) {
        return;
      }
      const currentId =
        selectedPracticeVariantId ?? practiceAlternatives[0]?.blockId ?? '';
      const idx = Math.max(
        0,
        practiceAlternatives.findIndex((alt) => alt.blockId === currentId),
      );
      const next =
        practiceAlternatives[
          (idx + direction + practiceAlternatives.length) % practiceAlternatives.length
        ]!;
      onPracticeVariantChange(next.blockId);
    },
    [practiceAlternatives, selectedPracticeVariantId, onPracticeVariantChange],
  );
  const variantInnerSwipe = useMemo(
    () =>
      createHorizontalSwipeHandlers(cyclePracticeVariant, variantTouchStart, {
        recordGesture: true,
      }),
    [cyclePracticeVariant],
  );

  const cyclePhase = useCallback(
    (direction: -1 | 1) => {
      goToPhase(phaseIndex + direction);
    },
    [goToPhase, phaseIndex],
  );

  const phaseSwipe = useMemo(
    () =>
      createVerticalSwipeHandlers(cyclePhase, phaseTouchStartY, { stopPropagation: true }),
    [cyclePhase],
  );

  if (setupMode) {
    const setupSlots: SadhanaPhaseSlot[] =
      slots ??
      phases.map((phase, i) => ({
        slotIndex: i,
        label: phase.label,
        durationSeconds: phase.durationSeconds,
        hasUnknownDuration: typeof phase.durationSeconds !== 'number' && Boolean(phase.audioUrl),
        selectedBlockId: phase.id,
        phaseCount: 1,
      }));

    const variantId =
      selectedPracticeVariantId ?? practiceAlternatives?.[0]?.blockId ?? '';

    return (
      <div
        className={
          practiceAlternatives && practiceAlternatives.length > 1
            ? 'sadhana-timer-setup sadhana-timer-setup--has-variant glass-panel'
            : 'sadhana-timer-setup glass-panel'
        }
      >
        {practiceAlternatives && practiceAlternatives.length > 1 && (
          <AlternativeSwipePicker
            className="sadhana-timer-setup__variant"
            hintArrows
            alternatives={practiceAlternatives}
            selectedBlockId={variantId}
            onChange={(id) => onPracticeVariantChange?.(id)}
            swipeHint={labels.swipeHint}
            counterLabel={labels.alternativeOf
              .replace(
                '{current}',
                String(
                  practiceAlternatives.findIndex((a) => a.blockId === variantId) + 1 || 1,
                ),
              )
              .replace('{total}', String(practiceAlternatives.length))}
          />
        )}
        <div
          className="sadhana-timer-setup__inner"
          {...(practiceAlternatives && practiceAlternatives.length > 1
            ? variantInnerSwipe
            : {})}
        >
        <ol className="sadhana-timer-setup__list">
          {(() => {
            let phaseOffset = 0;
            let displayNum = 0;
            return setupSlots.flatMap((slot, i) => {
              const slotPhases = slots
                ? phases.slice(phaseOffset, phaseOffset + slot.phaseCount)
                : [phases[i]!].filter(Boolean);
              phaseOffset += slot.phaseCount;

              const slotSec = sumPhasesSeconds(slotPhases, audioDurations);
              const showSlot =
                Boolean(slot.alternatives?.length) || slotPhases.some(isTimedPhase);
              if (!showSlot) return [];

              displayNum += 1;

              return (
                <li
                  key={`slot-${slot.slotIndex}`}
                  className={slot.alternatives ? 'sadhana-timer-setup__item--choice' : undefined}
                >
                  <span className="sadhana-timer-setup__num">{displayNum}</span>
                  <div className="sadhana-timer-setup__body">
                    {slot.alternatives && slot.alternatives.length > 1 ? (
                      <AlternativeSwipePicker
                        layout="compact"
                        durationLabel={slotSec != null ? formatPhaseDuration(slotSec) : '…'}
                        alternatives={slot.alternatives}
                        selectedBlockId={slot.selectedBlockId}
                        onChange={(blockId) =>
                          onBlockChoiceChange?.(
                            slot.choicesPracticeId ?? choicesPracticeId ?? '',
                            slot.choicesSlotIndex ?? slot.slotIndex,
                            blockId,
                          )
                        }
                        swipeHint={labels.swipeHint}
                        counterLabel={labels.alternativeOf
                          .replace('{current}', String(
                            slot.alternatives.findIndex((a) => a.blockId === slot.selectedBlockId) + 1 || 1,
                          ))
                          .replace('{total}', String(slot.alternatives.length))}
                      />
                    ) : (
                      <span className="sadhana-timer-setup__label">{slot.label}</span>
                    )}
                    {slot.phaseCount > 1 && (
                      <span className="sadhana-timer-setup__subphases">
                        {slotPhases.map((p) => p.label).join(' → ')}
                      </span>
                    )}
                  </div>
                  {!slot.alternatives && (
                    <span className="sadhana-timer-setup__dur">
                      {slotSec != null ? formatPhaseDuration(slotSec) : '…'}
                    </span>
                  )}
                </li>
              );
            });
          })()}
        </ol>
        <p className="sadhana-timer-setup__total text-muted">
          {labels.total}:{' '}
          {totalSeconds > 0 ? formatPhaseDuration(totalSeconds) : '…'}
        </p>
        <button type="button" className="btn-primary timer-start-btn" onClick={start}>
          {labels.start}
        </button>
        </div>
      </div>
    );
  }

  if (!currentPhase) return null;

  return (
    <div className="sadhana-timer-run" aria-live="polite">
      <audio ref={startingAudioRef} preload="auto" />
      <audio ref={phaseAudioRef} preload="auto" />
      <audio ref={finishingAudioRef} preload="auto" />
      <div className="sadhana-timer-run__top-spacer" aria-hidden />
      <p className="sadhana-timer-run__phase-time">
        {targetSeconds == null ? '…' : formatTime(remaining)}
      </p>
      <div className="sadhana-timer-run__below">
        <p className="sadhana-timer-run__total-time">{formatTime(totalRemaining)}</p>
        <div
          className="sadhana-timer-run__phases"
          {...phaseSwipe}
          role="group"
          aria-label={`${labels.prevPhase} / ${labels.nextPhase}`}
        >
          <p className="sadhana-timer-run__phase-adj">{prevPhase?.label ?? '\u00A0'}</p>
          <p className="sadhana-timer-run__phase-current">{currentPhase.label}</p>
          <p className="sadhana-timer-run__phase-adj">{nextPhase?.label ?? '\u00A0'}</p>
        </div>
        {!focusMode && (
          <div className="sadhana-timer-run__controls">
          {running ? (
            <button
              type="button"
              className="btn-secondary sadhana-timer-run__play-btn"
              onClick={pause}
              aria-label={labels.pause}
            >
              <PauseIcon />
            </button>
          ) : progress > 0 && phaseIndex < phases.length ? (
            <button
              type="button"
              className="btn-primary sadhana-timer-run__play-btn"
              onClick={resume}
              aria-label={labels.resume}
            >
              <PlayIcon />
            </button>
          ) : (
            <button
              type="button"
              className="btn-primary sadhana-timer-run__play-btn"
              onClick={start}
              aria-label={labels.start}
            >
              <PlayIcon />
            </button>
          )}
          <button
            type="button"
            className="btn-secondary sadhana-timer-run__play-btn"
            onClick={() => {
              resetAll();
              onRunningChange(false);
            }}
            aria-label={labels.restart}
          >
            <RestartIcon />
          </button>
          </div>
        )}
      </div>
    </div>
  );
}
