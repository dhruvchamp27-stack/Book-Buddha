/**
 * R15: match a proposal against what is already on file. SUGGESTIONS ONLY - nothing here writes.
 *
 *  - Supplier: by GSTIN (active suppliers only), then by exact name (case and spacing ignored).
 *    No match -> `newSupplier`, a suggestion the owner must confirm before it is created (D2).
 *  - Item lines: by barcode / ISBN, then by exact name. No match -> a free-text line flagged
 *    "pick an item" (D3).
 */
import type { BillProposal } from "./parse-bill.js";

export interface SupplierCandidate {
  readonly id: string;
  readonly name: string;
  readonly gstin: string | null;
  readonly active: boolean;
}

export interface ItemCandidate {
  readonly id: string;
  readonly name: string;
  readonly active: boolean;
}

export interface MatchSources {
  readonly suppliers: readonly SupplierCandidate[];
  readonly items: readonly ItemCandidate[];
  /** Barcode-gun lookup (S23-2); returns every item holding that barcode, active ones first. */
  readonly findItemsByBarcode: (code: string) => readonly ItemCandidate[];
}

export interface LineMatch {
  readonly itemId: string | null;
  readonly itemName: string | null;
  readonly matchedBy: "barcode" | "name" | null;
  /** True when no item was matched: the line is free text and the owner should pick an item. */
  readonly pickAnItem: boolean;
}

export interface ProposalMatches {
  readonly supplier: { readonly id: string; readonly name: string; readonly matchedBy: "gstin" | "name" } | null;
  readonly newSupplier: { readonly name: string; readonly gstin: string | null; readonly address?: string } | null;
  readonly lines: readonly LineMatch[];
}

const norm = (text: string): string => text.normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim();

export function matchProposal(proposal: BillProposal, sources: MatchSources): ProposalMatches {
  const name = proposal.supplierName.value;
  const gstin = proposal.supplierGstin.value;
  const active = sources.suppliers.filter((supplier) => supplier.active);

  let supplier: ProposalMatches["supplier"] = null;
  if (gstin !== null) {
    const hit = active.find((candidate) => candidate.gstin !== null && candidate.gstin.trim().toUpperCase() === gstin.toUpperCase());
    if (hit !== undefined) supplier = { id: hit.id, name: hit.name, matchedBy: "gstin" };
  }
  if (supplier === null && name !== null) {
    const hits = active.filter((candidate) => norm(candidate.name) === norm(name));
    if (hits.length === 1) supplier = { id: (hits[0] as SupplierCandidate).id, name: (hits[0] as SupplierCandidate).name, matchedBy: "name" };
  }

  const newSupplier = supplier === null && name !== null ? { name, gstin } : null;

  const lines = proposal.lines.map((line): LineMatch => {
    if (line.barcode !== null) {
      const hits = sources.findItemsByBarcode(line.barcode).filter((item) => item.active);
      if (hits.length === 1) {
        const hit = hits[0] as ItemCandidate;
        return { itemId: hit.id, itemName: hit.name, matchedBy: "barcode", pickAnItem: false };
      }
    }
    const wanted = norm(line.description.value);
    const byName = sources.items.filter((item) => item.active && norm(item.name) === wanted);
    if (byName.length === 1) {
      const hit = byName[0] as ItemCandidate;
      return { itemId: hit.id, itemName: hit.name, matchedBy: "name", pickAnItem: false };
    }
    return { itemId: null, itemName: null, matchedBy: null, pickAnItem: true };
  });

  return { supplier, newSupplier, lines };
}
