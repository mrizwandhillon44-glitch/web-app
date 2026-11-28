import { route, json } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { saveProduct } from "@/lib/adminCatalog";
export const POST = route(async (req) => saveProduct(await requireRole("order_handler"), null, await json(req)));
