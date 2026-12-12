/**
 * Slice 9.0d. Totals for the report screens, so the browser never adds up money. Pure functions over the
 * rows the existing report methods return: the totals route reads the SAME rows (same query, same schema)
 * and sums them here, so a total cannot disagree with its report.
 *
 * Reports where a total would be meaningless are deliberately left without one:
 *  - /reports/low-stock: rows are items at or below their threshold; quantities of different units
 *    do not add up and it holds no money, so it has no /totals route.
 */

const sum = <T>(rows: readonly T[], pick: (row: T) => number): number => rows.reduce((total, row) => total + pick(row), 0);

export function trialBalanceTotals(rows: ReadonlyArray<{ debitPaise: number; creditPaise: number }>) {
  const totalDebitPaise = sum(rows, (r) => r.debitPaise);
  const totalCreditPaise = sum(rows, (r) => r.creditPaise);
  return { totalDebitPaise, totalCreditPaise, balanced: totalDebitPaise === totalCreditPaise };
}

export function openItemTotals(rows: ReadonlyArray<{ outstandingPaise: number }>) {
  return { totalPaise: sum(rows, (r) => r.outstandingPaise), count: rows.length };
}

export function inventoryValuationTotals(rows: ReadonlyArray<{ quantity: number; valuePaise: number }>) {
  return { totalQuantity: sum(rows, (r) => r.quantity), totalValuePaise: sum(rows, (r) => r.valuePaise), count: rows.length };
}

export function salesByItemTotals(rows: ReadonlyArray<{ quantity: number; salesPaise: number; returnedQuantity: number; returnsPaise: number; netQuantity: number; netSalesPaise: number }>) {
  return {
    totalQuantity: sum(rows, (r) => r.quantity),
    totalSalesPaise: sum(rows, (r) => r.salesPaise),
    totalReturnedQuantity: sum(rows, (r) => r.returnedQuantity),
    totalReturnsPaise: sum(rows, (r) => r.returnsPaise),
    totalNetQuantity: sum(rows, (r) => r.netQuantity),
    totalNetSalesPaise: sum(rows, (r) => r.netSalesPaise),
    count: rows.length,
  };
}

export function projectSalesTotals(rows: ReadonlyArray<{ invoiceCount: number; invoicedPaise: number; creditNotesPaise: number; netSalesPaise: number; creditNoteCount: number }>) {
  return {
    totalInvoiceCount: sum(rows, (r) => r.invoiceCount),
    totalInvoicedPaise: sum(rows, (r) => r.invoicedPaise),
    totalCreditNotesPaise: sum(rows, (r) => r.creditNotesPaise),
    totalNetSalesPaise: sum(rows, (r) => r.netSalesPaise),
    totalCreditNoteCount: sum(rows, (r) => r.creditNoteCount),
    count: rows.length,
  };
}

export function transactionListTotals(rows: ReadonlyArray<{ totalPaise: number }>) {
  return { totalPaise: sum(rows, (r) => r.totalPaise), count: rows.length };
}

export function stockMovementTotals(rows: ReadonlyArray<{ quantityIn: number; quantityOut: number; valuePaise: number }>) {
  return {
    totalQuantityIn: sum(rows, (r) => r.quantityIn),
    totalQuantityOut: sum(rows, (r) => r.quantityOut),
    netValuePaise: sum(rows, (r) => r.valuePaise),
    count: rows.length,
  };
}
