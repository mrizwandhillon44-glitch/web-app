import { route, json } from "@/lib/api";
import { requireRole } from "@/lib/auth";
import { saveProduct } from "@/lib/adminCatalog";
export const PUT = route(async (req, { params }) => saveProduct(await requireRole("order_handler"), Number((await params).id), await json(req)));
