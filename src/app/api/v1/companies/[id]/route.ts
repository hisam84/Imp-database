import { createItemHandlers } from "@/lib/erpCrud";
import { companyConfig } from "@/lib/erpResources";

export const { GET, PATCH, DELETE } = createItemHandlers(companyConfig);
