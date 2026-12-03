import { createItemHandlers } from "@/lib/erpCrud";
import { subscriptionConfig } from "@/lib/erpResources";

export const { GET, PATCH, DELETE } = createItemHandlers(subscriptionConfig);
