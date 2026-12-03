import { createItemHandlers } from "@/lib/erpCrud";
import { customFieldConfig } from "@/lib/erpResources";

export const { GET, PATCH, DELETE } = createItemHandlers(customFieldConfig);
