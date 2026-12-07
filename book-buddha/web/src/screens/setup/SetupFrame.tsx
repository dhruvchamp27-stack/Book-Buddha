import type { ReactElement, ReactNode } from "react";

/** The plain full-page frame for first-run setup: wordmark top-left, one centred column. */
export function SetupFrame({ children }: { children: ReactNode }): ReactElement {
  return (
    <div className="flex min-h-svh flex-col gap-4 bg-background p-6 md:p-10">
      <div className="font-display font-semibold text-foreground">Book Buddha</div>
      <div className="flex flex-1 items-center justify-center">
        <div className="w-full max-w-md">{children}</div>
      </div>
    </div>
  );
}
