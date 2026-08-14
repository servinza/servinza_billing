"use client";

import { useLayoutEffect, useRef, useState } from "react";

// Measures the *actual* rendered height of its children and, if it's
// taller than the available space, shrinks the FONT SIZE (never the
// width) just enough to fit — using a real binary search against the
// live DOM, not a guess.
//
// Why font-size and not `transform: scale()`: a transform scales both
// width and height together, so any shrink also narrows the content
// horizontally — leaving a visible blank strip down the right side of
// the page even though every line of text was already using the full
// width. Scaling font-size only changes how tall the text is (line-height
// is a multiplier of font-size), so the content keeps filling the full
// width no matter how much it needs to shrink vertically.
export default function AutoFitPage({
  children,
  className = "",
  minScale = 0.55,
}: {
  children: React.ReactNode;
  className?: string;
  // Safety floor so text never becomes unreadably tiny in pathological
  // cases (dozens of very long particulars).
  minScale?: number;
}) {
  const outerRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  useLayoutEffect(() => {
    const outer = outerRef.current;
    const inner = innerRef.current;
    if (!outer || !inner) return;

    const fits = (s: number) => {
      inner.style.fontSize = s >= 1 ? "" : `${s * 100}%`;
      return inner.scrollHeight <= outer.clientHeight;
    };

    const fit = () => {
      const availableH = outer.clientHeight;
      if (!availableH) return;

      // Already fits at full size — nothing to do.
      if (fits(1)) {
        setScale(1);
        return;
      }

      // Binary search the largest scale (down to minScale) that fits,
      // re-measuring the real DOM at each step.
      let lo = minScale;
      let hi = 1;
      for (let i = 0; i < 10; i++) {
        const mid = (lo + hi) / 2;
        if (fits(mid)) lo = mid;
        else hi = mid;
      }
      fits(lo);
      setScale(lo);
    };

    fit();

    // Re-fit once web fonts finish loading (metrics can shift after the
    // very first paint) and once more on the next frame as a final
    // settle pass.
    const fontsReady = (document as any).fonts?.ready;
    if (fontsReady) fontsReady.then(fit).catch(() => {});
    const raf = requestAnimationFrame(fit);

    window.addEventListener("resize", fit);
    window.addEventListener("beforeprint", fit);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", fit);
      window.removeEventListener("beforeprint", fit);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [minScale]);

  return (
    <div ref={outerRef} className={`autofit-outer ${className}`}>
      <div
        ref={innerRef}
        className="autofit-inner"
        style={{ fontSize: scale < 1 ? `${scale * 100}%` : undefined }}
      >
        {children}
      </div>
    </div>
  );
}
