import { createItemHandlers } from "@/lib/erpCrud";
import { softwareConfig } from "@/lib/erpResources";

export const { GET, PATCH, DELETE } = createItemHandlers(softwareConfig);
