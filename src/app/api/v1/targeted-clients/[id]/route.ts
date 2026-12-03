import { createItemHandlers } from "@/lib/erpCrud";
import { targetedClientConfig } from "@/lib/erpResources";

export const { GET, PATCH, DELETE } = createItemHandlers(targetedClientConfig);
