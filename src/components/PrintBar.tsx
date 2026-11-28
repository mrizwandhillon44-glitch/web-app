"use client";
import { Printer } from "lucide-react";
import { api } from "@/lib/apiClient";
export default function PrintBar({ orderNo }: { orderNo: string }) {
  return (
    <div className="no-print row between mb-3" style={{ background: "#f6f4f0", padding: ".75rem 1rem", borderRadius: 10 }}>
      <span className="sm">Printing records that the invoice and packing slip were produced (required before dispatch).</span>
      <button className="btn btn-dark" onClick={async () => { try { await api(`/api/staff/orders/${orderNo}/documents`, { body: {} }); } catch { /* only warehouse can mark */ } window.print(); }}><Printer size={16} /> Print</button>
    </div>
  );
}
