import { route, json, bad } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { saveCategory, saveSubcategory } from "@/lib/adminCatalog";
export const POST = route(async (req) => {
  const u = await requireRole("order_handler"); const b = await json(req);
  if (b.type === "subcategory") await saveSubcategory(u, { categoryId: Number(b.categoryId), name: String(b.name ?? "") });
  else if (b.type === "category") await saveCategory(u, { id: b.id ? Number(b.id) : undefined, name: String(b.name ?? ""), description: b.description, isActive: b.isActive });
  else throw bad("Unknown type");
  return { ok: true };
});
