import type { ReactElement, ReactNode } from "react";
import { LogoMark } from "@/components/brand/LogoMark";

/** The plain full-page frame for first-run setup: logo and name top-left (as on sign-in), one centred column. */
export function SetupFrame({ children }: { children: ReactNode }): ReactElement {
  return (
    <div className="flex min-h-svh flex-col gap-4 bg-background p-6 md:p-10">
      <div className="flex items-center gap-ds-3 font-display text-[22px] leading-7 font-semibold text-foreground">
        <LogoMark height={44} />
        Book Buddha
      </div>
      <div className="flex flex-1 items-center justify-center">
        <div className="w-full max-w-md">{children}</div>
      </div>
    </div>
  );
}
