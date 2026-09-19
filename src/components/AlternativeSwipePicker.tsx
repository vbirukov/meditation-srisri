import { useEffect, useRef, useState } from 'react';
import type { SadhanaPhaseAlternative } from '@/types';
import {
  createHorizontalSwipeHandlers,
  readAltSwipeCount,
  SWIPE_HINT_EVENT,
} from '@/utils/altSwipe';
import './AlternativeSwipePicker.css';

const SWIPE_HINT_DISMISS_AFTER = 2;

interface AlternativeSwipePickerProps {
  alternatives: SadhanaPhaseAlternative[];
  selectedBlockId: string;
  onChange: (blockId: string) => void;
  swipeHint: string;
  counterLabel: string;
  className?: string;
  /** dots сверху, без ‹ › и счётчика */
  layout?: 'full' | 'compact';
  durationLabel?: string;
  hintArrows?: boolean;
}

function AlternativeSlides({
  alternatives,
  slideIndex,
}: {
  alternatives: SadhanaPhaseAlternative[];
  slideIndex: number;
}) {
  return (
    <div className="alt-swipe__viewport">
      <div
        className="alt-swipe__track"
        style={{ transform: `translate3d(-${slideIndex * 100}%, 0, 0)` }}
      >
        {alternatives.map((alt) => (
          <div className="alt-swipe__slide" key={alt.blockId}>
            <p className="alt-swipe__label">{alt.label}</p>
            {alt.description && (
              <p className="alt-swipe__desc text-muted">{alt.description}</p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export function AlternativeSwipePicker({
  alternatives,
  selectedBlockId,
  onChange,
  swipeHint,
  counterLabel,
  className,
  layout = 'full',
  durationLabel,
  hintArrows = false,
}: AlternativeSwipePickerProps) {
  const touchStartX = useRef<number | null>(null);
  const [swipeCount, setSwipeCount] = useState(readAltSwipeCount);
  const showHint = swipeCount < SWIPE_HINT_DISMISS_AFTER;

  useEffect(() => {
    const sync = () => setSwipeCount(readAltSwipeCount());
    window.addEventListener(SWIPE_HINT_EVENT, sync);
    return () => window.removeEventListener(SWIPE_HINT_EVENT, sync);
  }, []);

  const index = Math.max(
    0,
    alternatives.findIndex((alt) => alt.blockId === selectedBlockId),
  );

  const go = (direction: -1 | 1) => {
    const next = (index + direction + alternatives.length) % alternatives.length;
    onChange(alternatives[next]!.blockId);
  };

  const swipeHandlers = createHorizontalSwipeHandlers(go, touchStartX, {
    stopPropagation: true,
    recordGesture: true,
  });

  const rootClass = [
    'alt-swipe',
    layout === 'compact' ? 'alt-swipe--compact' : null,
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const useHintArrows = hintArrows || layout === 'compact';

  const hint = showHint ? (
    useHintArrows ? (
      <p className="alt-swipe__hint alt-swipe__hint--arrows text-faint">
        <span className="alt-swipe__hint-arrow alt-swipe__hint-arrow--left" aria-hidden>
          ‹
        </span>
        <span className="alt-swipe__hint-text">{swipeHint}</span>
        <span className="alt-swipe__hint-arrow alt-swipe__hint-arrow--right" aria-hidden>
          ›
        </span>
      </p>
    ) : (
      <p className="alt-swipe__hint text-faint">{swipeHint}</p>
    )
  ) : null;

  const dots = (
    <div className="alt-swipe__dots" aria-hidden>
      {alternatives.map((alt) => (
        <span
          key={alt.blockId}
          className={`alt-swipe__dot${alt.blockId === selectedBlockId ? ' alt-swipe__dot--active' : ''}`}
        />
      ))}
    </div>
  );

  if (layout === 'compact') {
    return (
      <div className={rootClass} {...swipeHandlers}>
        <div className="alt-swipe__toolbar">
          {dots}
          {durationLabel != null && (
            <span className="alt-swipe__dur">{durationLabel}</span>
          )}
        </div>
        <AlternativeSlides alternatives={alternatives} slideIndex={index} />
        {hint}
      </div>
    );
  }

  return (
    <div className={rootClass} {...swipeHandlers}>
      <div className="alt-swipe__header">
        <button
          type="button"
          className="alt-swipe__nav"
          aria-label="Previous alternative"
          onClick={() => go(-1)}
        >
          ‹
        </button>
        <span className="alt-swipe__counter">{counterLabel}</span>
        <button
          type="button"
          className="alt-swipe__nav"
          aria-label="Next alternative"
          onClick={() => go(1)}
        >
          ›
        </button>
      </div>
      <AlternativeSlides alternatives={alternatives} slideIndex={index} />
      {hint}
      {dots}
    </div>
  );
}
