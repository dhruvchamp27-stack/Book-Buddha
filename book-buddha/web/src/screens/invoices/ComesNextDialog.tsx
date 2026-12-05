import { Dialog } from "radix-ui";
import type { ReactElement } from "react";
import { CloseIcon } from "../../ui/icons.js";
import { FOCUS_RING } from "../../app/BusinessSwitcher.js";

/** What every not-yet-built action opens. `what` names the action the person asked for. */
export function ComesNextDialog({
  what,
  onClose,
}: {
  /** null = closed */
  what: string | null;
  onClose: () => void;
}): ReactElement {
  return (
    <Dialog.Root open={what !== null} onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-[rgba(31,42,36,0.4)]" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[min(480px,calc(100%-32px))] -translate-x-1/2 -translate-y-1/2 rounded-md border border-border bg-surface p-ds-6 shadow-lg">
          <div className="flex items-start gap-ds-4">
            <div className="flex min-w-0 flex-1 flex-col gap-ds-2">
              <Dialog.Title className="text-h2">This screen comes next</Dialog.Title>
              <Dialog.Description className="text-body text-text-muted">
                {what ? `“${what}” is planned but not built yet. ` : ""}Invoices is the screen to use for now.
              </Dialog.Description>
            </div>
            <Dialog.Close
              aria-label="Close"
              className={`inline-flex size-8 shrink-0 items-center justify-center rounded-md text-text-muted hover:bg-surface-sunken hover:text-text ${FOCUS_RING}`}
            >
              <CloseIcon size={16} />
            </Dialog.Close>
          </div>
          <div className="mt-ds-6 flex justify-end">
            <Dialog.Close
              className={`inline-flex h-9 items-center rounded-md border border-border-strong bg-surface px-ds-4 text-body-strong shadow-sm hover:bg-surface-sunken ${FOCUS_RING}`}
            >
              Got it
            </Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
