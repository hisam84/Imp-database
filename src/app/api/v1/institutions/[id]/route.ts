import { createItemHandlers } from "@/lib/erpCrud";
import { institutionConfig } from "@/lib/erpResources";

export const { GET, PATCH, DELETE } = createItemHandlers(institutionConfig);
