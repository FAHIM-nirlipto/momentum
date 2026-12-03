import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export const AVATARS = ["sprout", "oak", "pine", "lotus", "cactus", "fern", "maple", "bamboo"] as const;
export type AvatarCode = (typeof AVATARS)[number];

/** Small illustrated plant avatars (token colours only, so they work in light and dark mode). */
export function PlantAvatar({ code, className }: { code: string; className?: string }) {
  const stem = "stroke-accent-strong";
  const leaf = "fill-accent-strong";
  const soft = "fill-success";
  let art: ReactNode;
  switch (code) {
    case "oak":
      art = (
        <>
          <rect x="29" y="34" width="6" height="16" rx="2" className={leaf} />
          <circle cx="32" cy="26" r="12" className={soft} />
          <circle cx="22" cy="30" r="8" className={soft} />
          <circle cx="42" cy="30" r="8" className={soft} />
        </>
      );
      break;
    case "pine":
      art = (
        <>
          <rect x="29.5" y="42" width="5" height="9" rx="1.5" className={leaf} />
          <path d="M32 12 L43 26 H21 Z" className={soft} />
          <path d="M32 20 L46 36 H18 Z" className={soft} />
          <path d="M32 28 L48 44 H16 Z" className={leaf} />
        </>
      );
      break;
    case "lotus":
      art = (
        <>
          <path d="M32 18 C38 26 38 36 32 44 C26 36 26 26 32 18 Z" className={leaf} />
          <path d="M18 26 C27 28 31 36 32 44 C24 42 18 36 18 26 Z" className={soft} />
          <path d="M46 26 C37 28 33 36 32 44 C40 42 46 36 46 26 Z" className={soft} />
          <path d="M16 47 H48" strokeWidth="3" strokeLinecap="round" className={stem} />
        </>
      );
      break;
    case "cactus":
      art = (
        <>
          <rect x="27" y="14" width="10" height="36" rx="5" className={soft} />
          <path d="M27 34 H21 a4 4 0 0 1 -4 -4 V24" fill="none" strokeWidth="5" strokeLinecap="round" className="stroke-success" />
          <path d="M37 30 H43 a4 4 0 0 0 4 -4 V20" fill="none" strokeWidth="5" strokeLinecap="round" className="stroke-success" />
          <rect x="22" y="47" width="20" height="5" rx="2" className={leaf} />
        </>
      );
      break;
    case "fern":
      art = (
        <>
          <path d="M22 50 C26 36 32 24 44 14" fill="none" strokeWidth="2.5" strokeLinecap="round" className={stem} />
          {[0, 1, 2, 3, 4].map((i) => (
            <g key={i}>
              <ellipse cx={26 + i * 4} cy={42 - i * 6.5} rx="5" ry="2.2" transform={`rotate(-50 ${26 + i * 4} ${42 - i * 6.5})`} className={soft} />
              <ellipse cx={30 + i * 4} cy={45 - i * 6.5} rx="5" ry="2.2" transform={`rotate(20 ${30 + i * 4} ${45 - i * 6.5})`} className={leaf} />
            </g>
          ))}
        </>
      );
      break;
    case "maple":
      art = (
        <>
          <path
            d="M32 12 L36 22 L44 18 L42 28 L50 30 L42 36 L44 42 L35 39 L33 46 H31 L29 39 L20 42 L22 36 L14 30 L22 28 L20 18 L28 22 Z"
            className="fill-spark"
          />
          <path d="M32 46 V52" strokeWidth="2.5" strokeLinecap="round" className={stem} />
        </>
      );
      break;
    case "bamboo":
      art = (
        <>
          {[24, 38].map((x, k) => (
            <g key={x}>
              <rect x={x - 3} y={k ? 16 : 12} width="6" height={k ? 36 : 40} rx="2.5" className={soft} />
              {[22, 32, 42].map((y) => (
                <path key={y} d={`M${x - 3.5} ${y} H${x + 3.5}`} strokeWidth="1.5" className={stem} />
              ))}
            </g>
          ))}
          <ellipse cx="31" cy="18" rx="6" ry="2.2" transform="rotate(-30 31 18)" className={leaf} />
          <ellipse cx="45" cy="24" rx="6" ry="2.2" transform="rotate(25 45 24)" className={leaf} />
        </>
      );
      break;
    default: // sprout
      art = (
        <>
          <path d="M32 50 V30" strokeWidth="3" strokeLinecap="round" className={stem} />
          <path d="M32 32 C22 32 17 26 17 18 C26 18 32 23 32 32 Z" className={soft} />
          <path d="M32 28 C40 28 47 23 47 14 C38 14 32 19 32 28 Z" className={leaf} />
          <path d="M22 51 H42" strokeWidth="3" strokeLinecap="round" className={stem} />
        </>
      );
  }
  return (
    <svg viewBox="0 0 64 64" aria-hidden className={cn("size-12 shrink-0 rounded-full bg-accent-soft", className)}>
      {art}
    </svg>
  );
}
