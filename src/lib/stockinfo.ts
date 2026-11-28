/** Shared (client-safe) stock display rules from A12. */
export type StockState = 'in' | 'low' | 'out';
export const LOW_STOCK = 5;
export const availableOf = (onHand: number, reserved: number) => Math.max(0, onHand - reserved);
export function stockInfo(available: number, threshold = LOW_STOCK): { state: StockState; label: string } {
  if (available <= 0) return { state: 'out', label: 'Out of stock' };
  if (available <= threshold) return { state: 'low', label: `Only ${available} left` };
  return { state: 'in', label: 'In stock' };
}
