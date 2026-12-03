import { createCollectionHandlers } from "@/lib/erpCrud";
import { subscriptionConfig } from "@/lib/erpResources";

export const { GET, POST } = createCollectionHandlers(subscriptionConfig);
