import { createCollectionHandlers } from "@/lib/erpCrud";
import { taskConfig } from "@/lib/erpResources";

export const { GET, POST } = createCollectionHandlers(taskConfig);
