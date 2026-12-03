import { createCollectionHandlers } from "@/lib/erpCrud";
import { employeeConfig } from "@/lib/erpResources";

export const { GET, POST } = createCollectionHandlers(employeeConfig);
