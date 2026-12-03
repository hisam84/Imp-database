import { createItemHandlers } from "@/lib/erpCrud";
import { employeeConfig } from "@/lib/erpResources";

export const { GET, PATCH, DELETE } = createItemHandlers(employeeConfig);
