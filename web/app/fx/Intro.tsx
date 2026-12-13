import type { CSSProperties } from "react";
import { Logo } from "../Logo";

/**
 * The opening: shown ONLY on the homepage (/, /hi, /es, /de, /fr, /ja, /nl), ONLY once per
 * browser session (sessionStorage), and NEVER blocks content paint behind it.
 * Direct visits to /pricing or other subpages never show the intro or mark it seen.
 */
const STEPS = ["Waking Bolt", "Lighting the scenes", "Tuning the notch", "Ready"];

export const INTRO_SCRIPT = `(()=>{try{var r=document.documentElement,p=location.pathname;var m=p.match(/^\\/(hi|es|de|fr|ja|nl)(?:\\/|$)/);r.lang=m?m[1]:'en';var isHome=p==='/'||/^\\/(hi|es|de|fr|ja|nl)\\/?$/.test(p);if(!isHome){r.dataset.introSeen='';return;}if(sessionStorage.getItem('kl-intro')){r.dataset.introSeen='';return;}sessionStorage.setItem('kl-intro','1');r.dataset.introActive='';var done=function(){delete r.dataset.introActive;r.dataset.introSeen='';};setTimeout(done,3100);document.addEventListener('click',function(e){if(e.target&&e.target.closest&&e.target.closest('[data-intro-skip]'))done();});}catch(e){}})()`;

export function Intro() {
  return (
    <div className="kl-intro" aria-hidden="true">
      <div className="absolute inset-x-0 top-0 flex items-center justify-between px-6 py-5 sm:px-10">
        <span className="kl-mono-label">KALKI · Windows 10 &amp; 11</span>
        <button
          type="button"
          data-intro-skip
          className="kl-mono-label pointer-events-auto rounded-full border border-white/15 px-3 py-1.5 transition-colors hover:border-white/35 hover:text-white"
          tabIndex={-1}
        >
          Skip intro
        </button>
      </div>
      <div className="flex flex-col items-center">
        <div className="kl-intro-logo drop-shadow-[0_0_40px_rgba(240,162,79,0.55)]">
          <Logo className="size-20 sm:size-24" />
        </div>
        <p className="kl-display mt-6 text-[64px] text-white sm:text-[96px]">
          {"KALKI".split("").map((c, i) => (
            <span key={i} className="kl-intro-letter" style={{ "--i": i } as CSSProperties}>
              {c}
            </span>
          ))}
        </p>
      </div>
      <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-6 px-6 pb-8 sm:px-10">
        <ul className="space-y-1.5">
          {STEPS.map((s, i) => (
            <li key={s} className="kl-intro-step kl-mono-label flex gap-3" style={{ "--i": i } as CSSProperties}>
              <span className="text-sun">0{i + 1}</span>
              {s}
            </li>
          ))}
        </ul>
        <p className="kl-display flex items-start text-[72px] leading-none text-white tabular-nums sm:text-[120px]">
          <span className="kl-intro-count" />
          <span className="ml-1 mt-2 text-[28px] text-sun sm:text-[40px]">%</span>
        </p>
      </div>
      <div className="absolute inset-x-0 bottom-0 h-[2px] bg-white/5">
        <div className="kl-intro-bar h-full bg-sun shadow-[0_0_14px_rgba(240,162,79,0.9)]" />
      </div>
    </div>
  );
}
