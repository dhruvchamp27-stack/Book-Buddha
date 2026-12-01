/**
 * One refund as the cancel screens list it (A2 slice 1). `date` is the day the money moved
 * (`refunded_on`). A cancelled refund keeps its row: `cancelledOn` and `cancellationReason` say so.
 */
export interface RefundRecord {
  readonly id: string;
  readonly amountPaise: number;
  readonly date: string;
  readonly moneyAccount: string;
  readonly paymentMode: string | null;
  readonly paymentReference: string | null;
  readonly cancelledOn: string | null;
  readonly cancellationReason: string | null;
}

/** One use of a credit note on another invoice. An undone use keeps its row: `reversedOn` says so. */
export interface CreditApplicationRecord {
  readonly id: string;
  readonly invoiceId: string;
  readonly amountPaise: number;
  readonly appliedOn: string;
  readonly reversedOn: string | null;
}

/** One use of a credit note on another invoice. An undone use keeps its row: `reversedOn` says so. */
export interface CreditApplicationRecord {
  readonly id: string;
  readonly invoiceId: string;
  readonly amountPaise: number;
  readonly appliedOn: string;
  readonly reversedOn: string | null;
}
