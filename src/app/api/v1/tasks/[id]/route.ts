import { createItemHandlers } from "@/lib/erpCrud";
import { taskConfig } from "@/lib/erpResources";

export const { GET, PATCH, DELETE } = createItemHandlers(taskConfig);
