import { useEffect, useState } from "react";
import "./prism.css";

/** Decorative only: never represents a computed map of learner source. */
export function PrismScene() {
  const [paused, setPaused] = useState(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const stop = () => {
      if (preference.matches) setPaused(true);
    };
    preference.addEventListener("change", stop);
    return () => preference.removeEventListener("change", stop);
  }, []);
  return (
    <div
      className={`prism-illustration ${paused ? "prism-paused" : "prism-playing"}`}
    >
      <svg viewBox="0 0 440 330" aria-hidden="true" focusable="false">
        <g className="prism-rays">
          <path d="M0 130 210 165 425 60M0 138 210 165 435 105M0 146 210 165 440 150M0 154 210 165 435 195M0 162 210 165 425 240" />
        </g>
        <g className="prism-object">
          <polygon className="prism-face-a" points="210,40 110,205 300,235" />
          <polygon className="prism-face-b" points="210,40 310,120 300,235" />
          <polygon className="prism-face-c" points="110,205 200,285 300,235" />
          <path
            className="prism-edges"
            d="M210 40 200 180 110 205M200 180 310 120M200 180 300 235M200 180 200 285"
          />
        </g>
      </svg>
      <button
        type="button"
        className="prism-motion"
        onClick={() => setPaused(!paused)}
      >
        {paused ? "Play background motion" : "Pause background motion"}
      </button>
    </div>
  );
}
