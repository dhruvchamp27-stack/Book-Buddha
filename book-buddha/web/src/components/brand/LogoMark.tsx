import type { CSSProperties, ReactElement } from "react";
import "../../styles/brand.css";

/** His logo, served unchanged from `web/public/brand` (never edited; framed in CSS only). */
export const LOGO_SRC = "/brand/book-buddha-logo.png";

/** Calm motion on the logo itself; every one stops under prefers-reduced-motion. */
export type LogoMotion = "none" | "breathe" | "reveal";

interface LogoMarkProps {
  /** Shown height in px; the width follows the drawing's shape. */
  height: number;
  /** The breathing halo glow behind a still logo. */
  glow?: boolean;
  /** "breathe": a slow 2.4 s scale and fade loop. "reveal": a 0.9 s gentle arrival, once. */
  motion?: LogoMotion;
  /** Empty by default: the name usually sits beside the logo. */
  alt?: string;
}

const MOTION_CLASS: Record<LogoMotion, string> = { none: "", breathe: " bb-breathe", reveal: " bb-reveal" };

/** The Book Buddha logo, cropped to its drawing, optionally with the halo glow. */
export function LogoMark({ height, glow = false, motion = "none", alt = "" }: LogoMarkProps): ReactElement {
  const size = { "--bb-logo-h": `${height}px` } as CSSProperties;
  const logo = (
    <span className={`bb-logo${glow ? "" : MOTION_CLASS[motion]}`} style={size} data-testid="logo-mark">
      <img src={LOGO_SRC} alt={alt} draggable={false} />
    </span>
  );
  if (!glow) return logo;
  return (
    <span className={`bb-mark${MOTION_CLASS[motion]}`} style={size}>
      <span className="bb-mark-glow" aria-hidden="true" data-testid="logo-glow" />
      {logo}
    </span>
  );
}
