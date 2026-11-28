/** Order lifecycle (Annexe A11). Pure data and rules - safe to import from client components. */
export type OrderStatus =
  | 'awaiting_confirmation' | 'cancelled' | 'confirmed' | 'picking_packing' | 'dispatched' | 'out_for_delivery'
  | 'not_delivered' | 'delivered' | 'returned_to_sender' | 'return_requested' | 'return_received' | 'refunded';

export const STATUS_LABEL: Record<OrderStatus, string> = {
  awaiting_confirmation: 'Awaiting confirmation', cancelled: 'Cancelled', confirmed: 'Confirmed', picking_packing: 'Picking / Packing',
  dispatched: 'Dispatched', out_for_delivery: 'Out for delivery', not_delivered: 'Not delivered', delivered: 'Delivered',
  returned_to_sender: 'Returned to sender', return_requested: 'Return requested', return_received: 'Return received', refunded: 'Refunded',
};

/** What the customer sees at each stage (A11 table) */
export const CUSTOMER_TEXT: Record<OrderStatus, string> = {
  awaiting_confirmation: 'Order received - we will contact you to confirm',
  cancelled: 'Order cancelled',
  confirmed: 'Order confirmed',
  picking_packing: 'Being prepared',
  dispatched: 'Dispatched',
  out_for_delivery: 'Out for delivery',
  not_delivered: 'Delivery attempt failed',
  delivered: 'Delivered',
  returned_to_sender: 'Returned to sender',
  return_requested: 'Return requested',
  return_received: 'Return received',
  refunded: 'Refunded',
};

/** Happy-path stages shown on the tracking timeline */
export const TIMELINE: OrderStatus[] = ['awaiting_confirmation', 'confirmed', 'picking_packing', 'dispatched', 'out_for_delivery', 'delivered'];

export const TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  awaiting_confirmation: ['confirmed', 'cancelled'],
  confirmed: ['picking_packing', 'cancelled'],
  picking_packing: ['dispatched', 'cancelled'],
  dispatched: ['out_for_delivery'],
  out_for_delivery: ['delivered', 'not_delivered'],
  not_delivered: ['out_for_delivery', 'returned_to_sender'],
  delivered: ['return_requested'],
  return_requested: ['return_received', 'delivered'],
  return_received: ['refunded'],
  cancelled: [], returned_to_sender: [], refunded: [],
};

export type StaffRole = 'order_handler' | 'warehouse' | 'admin';
/** Which role performs each stage (A11 "Performed by", A14) */
export const MOVE_ROLE: Partial<Record<OrderStatus, StaffRole[]>> = {
  confirmed: ['order_handler'],
  cancelled: ['order_handler'],
  picking_packing: ['warehouse'],
  dispatched: ['warehouse'],
  out_for_delivery: ['warehouse'],
  delivered: ['warehouse'],
  not_delivered: ['warehouse'],
  returned_to_sender: ['warehouse'],
  return_received: ['warehouse'],
  refunded: ['order_handler'],
};

export const canMove = (role: string, to: OrderStatus) => role === 'admin' || (MOVE_ROLE[to] ?? []).includes(role as StaffRole);
export const isTerminal = (s: OrderStatus) => TRANSITIONS[s].length === 0;
export const CUSTOMER_CANCELLABLE: OrderStatus[] = ['awaiting_confirmation', 'confirmed'];

export const PAYMENT_LABEL: Record<string, string> = { card: 'Debit / credit card', cod: 'Cash on delivery', bank_transfer: 'Bank transfer' };
export const RETURN_REASONS: Record<string, string> = { faulty: 'Faulty item', incorrect: 'Incorrect item sent', size: 'Wrong size / fit', changed_mind: 'Changed my mind', other: 'Other' };
