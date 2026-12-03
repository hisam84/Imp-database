import { createCollectionHandlers } from "@/lib/erpCrud";
import { softwareConfig } from "@/lib/erpResources";

export const { GET, POST } = createCollectionHandlers(softwareConfig);
