import type { ReactElement } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useCurrentBusiness } from "../../../app/BusinessSwitcher.js";
import { ItemForm } from "../../items/ItemFormPage.js";
import { useItems } from "../../items/api.js";

/** "+ New item" on an invoice line: the item form in a dialog. Closing it changes nothing on the invoice. */
export function NewItemDialog(props: { onSaved: (id: string) => void; onCancel: () => void }): ReactElement {
  const { companyId } = useCurrentBusiness();
  const items = useItems(companyId);
  return (
    <Dialog open onOpenChange={(open) => !open && props.onCancel()}>
      <DialogContent
        className="max-h-[90vh] w-[min(720px,calc(100%-32px))] overflow-y-auto"
        // A stray click outside must not lose what was typed.
        onInteractOutside={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle>New item</DialogTitle>
          <DialogDescription>It is added to your item list and put on this line.</DialogDescription>
        </DialogHeader>
        <ItemForm existing={undefined} list={items.data} initialNotices={[]} embedded={{ onSaved: props.onSaved, onCancel: props.onCancel }} />
      </DialogContent>
    </Dialog>
  );
}
