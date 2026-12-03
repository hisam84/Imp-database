import { createCollectionHandlers } from "@/lib/erpCrud";
import { targetedCategoryConfig } from "@/lib/erpResources";

export const { GET, POST } = createCollectionHandlers(targetedCategoryConfig);
