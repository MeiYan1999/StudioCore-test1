import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import baseline from "../fixtures/form-field-names.v1.json";

/** Fields added on purpose by features (not by layout work). */
const ALLOWED_ADDED: Record<string, string[]> = {
  "src/components/hr/hr-controls.tsx": ["effectiveFrom", "mode", "value"],
};

const FILES = [
  "src/components/crm/customer-form-sheet.tsx",
  "src/components/wardrobe/wardrobe-item-sheet.tsx",
  "src/components/wardrobe/equipment-sheet.tsx",
  "src/components/wardrobe/rental-sheets.tsx",
  "src/components/wardrobe/equipment-rental-sheets.tsx",
  "src/components/finance/finance-sheets.tsx",
  "src/components/finance/invoice-sheets.tsx",
  "src/components/makeup/makeup-job-sheets.tsx",
  "src/components/orders/contract-create-modal.tsx",
  "src/components/orders/order-create-sheet.tsx",
  "src/components/scheduling/booking-sheet.tsx",
  "src/components/manage/staff-edit-form.tsx",
  "src/components/hr/hr-controls.tsx",
];

function fieldNames(source: string): string[] {
  const names = new Set<string>();
  for (const match of source.matchAll(/\bname=(?:"([^"]+)"|\{([^}]+)\})/g)) names.add(match[1] ?? `{${match[2]}}`);
  for (const match of source.matchAll(/\.(?:set|append)\("([^"]+)"/g)) names.add(match[1]!);
  return [...names].sort();
}

describe("form field names are unchanged versus the v1 baseline (main at 475354f)", () => {
  for (const file of FILES) {
    it(file, () => {
      const before = (baseline as Record<string, string[]>)[file]!;
      const after = fieldNames(readFileSync(file, "utf8"));
      const added = after.filter((name) => !before.includes(name) && !(ALLOWED_ADDED[file] ?? []).includes(name));
      const removed = before.filter((name) => !after.includes(name));
      expect({ added, removed }).toEqual({ added: [], removed: [] });
    });
  }
});
