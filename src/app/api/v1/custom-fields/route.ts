import { createCollectionHandlers } from "@/lib/erpCrud";
import { customFieldConfig } from "@/lib/erpResources";

export const { GET, POST } = createCollectionHandlers(customFieldConfig);
