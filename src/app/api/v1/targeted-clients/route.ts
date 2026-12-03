import { createCollectionHandlers } from "@/lib/erpCrud";
import { targetedClientConfig } from "@/lib/erpResources";

export const { GET, POST } = createCollectionHandlers(targetedClientConfig);
