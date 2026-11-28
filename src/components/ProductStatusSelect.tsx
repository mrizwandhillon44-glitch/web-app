"use client";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/apiClient";
import { useApp } from "./AppProvider";
export default function ProductStatusSelect({ id, status, variant }: { id: number; status: string; variant?: boolean }) {
  const router = useRouter(); const { toast } = useApp();
  return (
    <select aria-label="Status" className="input select" style={{ minHeight: 36, width: 150, fontSize: ".82rem" }} value={status} onChange={async (e) => {
      try { await api(variant ? `/api/staff/variants/${id}` : `/api/staff/products/${id}/status`, { body: { status: e.target.value } }); toast("Status updated", "ok"); } catch (er) { toast(er instanceof ApiError ? er.message : "Could not update", "err"); }
      router.refresh();
    }}><option value="active">Active</option><option value="hidden">Hidden</option><option value="discontinued">Discontinued</option></select>
  );
}
