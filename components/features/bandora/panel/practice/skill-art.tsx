import { useId } from "react";

export const practiceSkills = ["speaking", "listening", "reading", "writing"] as const;
export type PracticeSkill = (typeof practiceSkills)[number];

export function PracticeSkillArt({ skill }: { skill: PracticeSkill }) {
  const gradient = useId();
  const metal = useId();
  const mesh = useId();
  const face = `url(#${gradient})`;

  return (
    <svg className="vr-practice-art" data-skill={skill} viewBox="0 0 124 86" fill="none" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={metal}>
          <stop stopColor="var(--vr-outline)" />
          <stop offset=".23" stopColor="var(--vr-ivory)" />
          <stop offset=".54" stopColor="var(--vr-paper)" />
          <stop offset=".82" stopColor="var(--vr-blue)" />
          <stop offset="1" stopColor="var(--vr-navy)" />
        </linearGradient>
        <pattern id={mesh} width="3" height="3" patternUnits="userSpaceOnUse">
          <circle cx="1" cy="1" r=".82" fill="var(--vr-navy)" opacity=".74" />
        </pattern>
        <linearGradient id={gradient} x1="20" y1="8" x2="95" y2="80" gradientUnits="userSpaceOnUse">
          <stop className="vr-practice-art-light" />
          <stop className="vr-practice-art-mid" offset=".55" />
          <stop className="vr-practice-art-deep" offset="1" />
        </linearGradient>
      </defs>
      <ellipse cx="62" cy="72" rx="35" ry="7" className="vr-practice-art-shadow" />
      {skill === "speaking" && (
        <g transform="rotate(-13 62 44)">
          <path d="M56 59h12v10h-12z" className="vr-practice-art-deep-fill" />
          <rect x="44" y="67" width="36" height="8" rx="4" className="vr-practice-art-deep-fill" />
          <rect x="45" y="66" width="34" height="5" rx="2.5" fill={face} />
          <path d="M42 34v9a19 19 0 0 0 38 0v-9" stroke={`url(#${metal})`} strokeWidth="5" strokeLinecap="round" />
          <rect x="50" y="10" width="25" height="45" rx="12.5" className="vr-practice-art-deep-fill" />
          <rect x="48" y="9" width="25" height="44" rx="12.5" fill={face} />
          <rect x="48" y="8" width="25" height="24" rx="12" fill={`url(#${metal})`} />
          <rect x="48" y="8" width="25" height="24" rx="12" fill={`url(#${mesh})`} />
          <rect x="47" y="27" width="27" height="4" rx="2" fill={`url(#${metal})`} />
          <path d="M51 34h18M52 39h16M55 44h10" className="vr-practice-art-glint" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M53 22a8 8 0 0 1 7-8" className="vr-practice-art-glint" strokeWidth="2" strokeLinecap="round" />
        </g>
      )}
      {skill === "listening" && (
        <g transform="rotate(10 62 44)">
          <path d="M32 50V42a30 30 0 0 1 60 0v8" className="vr-practice-art-edge" strokeWidth="11" strokeLinecap="round" />
          <path d="M32 47v-8a30 30 0 0 1 60 0v8" stroke={face} strokeWidth="9" strokeLinecap="round" />
          <path d="M32 48V33M92 48V33" stroke={`url(#${metal})`} strokeWidth="6" />
          <path d="M38 31a25 25 0 0 1 40-9" className="vr-practice-art-glint" strokeWidth="1.25" strokeLinecap="round" />
          <rect x="24" y="43" width="22" height="28" rx="9" className="vr-practice-art-deep-fill" />
          <rect x="78" y="43" width="22" height="28" rx="9" className="vr-practice-art-deep-fill" />
          <rect x="24" y="41" width="20" height="26" rx="8" fill={face} />
          <rect x="80" y="41" width="20" height="26" rx="8" fill={face} />
          <rect x="19" y="45" width="10" height="18" rx="5" fill={`url(#${metal})`} />
          <rect x="95" y="45" width="10" height="18" rx="5" fill={`url(#${metal})`} />
          <rect x="34" y="45" width="8" height="18" rx="4" className="vr-practice-art-paper" />
          <rect x="82" y="45" width="8" height="18" rx="4" className="vr-practice-art-paper" />
        </g>
      )}
      {skill === "reading" && (
        <g transform="rotate(-9 62 48)">
          <path d="M18 28q22-5 44 8 22-13 44-8v39q-23-4-44 8-21-12-44-8z" fill={face} />
          <path d="M23 23q22-2 39 10 17-12 39-10v38q-21-1-39 11-18-12-39-11z" className="vr-practice-art-paper-edge" />
          <path d="M25 21q21-2 37 10 17-12 37-10v36q-21-1-37 11-17-12-37-11z" className="vr-practice-art-paper" />
          <path d="M62 31v37M32 32q12 1 23 8m-23-1q12 1 23 8m-23-1q12 1 17 5m20-11q11-7 23-8m-23 15q11-7 23-8m-23 15q11-7 18-7" className="vr-practice-art-lines" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M26 59q20-1 36 11 16-12 36-11M61 33v32" stroke="var(--vr-blue)" opacity=".6" />
          <path d="M74 26v25l5-4 5 1V23z" fill={face} />
        </g>
      )}
      {skill === "writing" && (
        <g transform="rotate(-10 61 43)">
          <rect x="32" y="20" width="50" height="54" rx="6" className="vr-practice-art-deep-fill" />
          <rect x="27" y="14" width="50" height="54" rx="6" className="vr-practice-art-paper-edge" />
          <rect x="25" y="11" width="50" height="54" rx="6" className="vr-practice-art-paper" />
          <path d="M34 25h28M34 33h28M34 41h23M34 49h17" className="vr-practice-art-lines" strokeWidth="1.5" strokeLinecap="round" />
          <g transform="rotate(34 78 43)">
            <rect x="73" y="12" width="11" height="45" rx="5.5" className="vr-practice-art-deep-fill" />
            <rect x="71" y="11" width="11" height="45" rx="5.5" fill={face} />
            <path d="M71 23h11M71 49h11" stroke={`url(#${metal})`} strokeWidth="3" />
            <path d="M71 52h11l-5.5 13z" className="vr-practice-art-paper-edge" />
            <path d="m75 61 1.5 4 1.8-4z" className="vr-practice-art-deep-fill" />
            <path d="M74 20v29" className="vr-practice-art-glint" strokeWidth="1.5" strokeLinecap="round" />
          </g>
        </g>
      )}
    </svg>
  );
}
