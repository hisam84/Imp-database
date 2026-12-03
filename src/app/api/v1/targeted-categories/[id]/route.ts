import { createItemHandlers } from "@/lib/erpCrud";
import { targetedCategoryConfig } from "@/lib/erpResources";

export const { GET, PATCH, DELETE } = createItemHandlers(targetedCategoryConfig);
