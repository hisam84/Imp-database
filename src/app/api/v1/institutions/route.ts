import { createCollectionHandlers } from "@/lib/erpCrud";
import { institutionConfig } from "@/lib/erpResources";

export const { GET, POST } = createCollectionHandlers(institutionConfig);
