import type { ReactElement } from "react";
import { LogoMark } from "./LogoMark";

interface BrandLoaderProps {
  /**
   * "glow": the still logo with the breathing halo, for general waits (app start, setup).
   * "breathe": the logo itself breathes, for reports and documents.
   */
  variant: "glow" | "breathe";
  /** What is loading; read out to screen readers and, with `showLabel`, shown under the logo. */
  label: string;
  showLabel?: boolean;
  /** Logo height in px. */
  size?: number;
  className?: string;
}

/** A calm logo loader. Motion stops under prefers-reduced-motion (see styles/brand.css). */
export function BrandLoader({ variant, label, showLabel = false, size = 64, className = "" }: BrandLoaderProps): ReactElement {
  return (
    <div
      role="status"
      aria-label={label}
      className={`flex flex-col items-center justify-center gap-ds-3 py-ds-6 ${className}`.trim()}
      data-testid={`brand-loader-${variant}`}
    >
      {variant === "glow" ? <LogoMark height={size} glow /> : <LogoMark height={size} motion="breathe" />}
      {showLabel && <p className="text-center text-sm text-muted-foreground">{label}</p>}
    </div>
  );
}
