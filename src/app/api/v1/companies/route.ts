import { createCollectionHandlers } from "@/lib/erpCrud";
import { companyConfig } from "@/lib/erpResources";

export const { GET, POST } = createCollectionHandlers(companyConfig);
