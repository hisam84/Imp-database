import { PrismaClient } from "@prisma/client";

const WEBHOOK_MODEL_MAP: Record<string, string> = {
  Institution: "institution",
  CustomFieldDefinition: "custom_field",
  TargetedClient: "targeted_client",
  TargetedCategory: "targeted_category",
  Employee: "employee",
  Task: "task",
  Subtask: "subtask",
  Software: "software",
  Company: "company",
  CompanySubscription: "subscription",
};

const MUTATION_OPS = new Set(["create", "update", "upsert", "delete"]);

function createPrismaClient() {
  const base = new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

  return base.$extends({
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          const result = await query(args);

          if (model && WEBHOOK_MODEL_MAP[model] && MUTATION_OPS.has(operation)) {
            const resource = WEBHOOK_MODEL_MAP[model];
            let action: string = operation;
            if (operation === "create") action = "created";
            else if (operation === "delete") action = "deleted";
            else if (operation === "update") {
              const data = (args as any)?.data;
              action = data && data.deletedAt ? "deleted" : "updated";
            } else if (operation === "upsert") {
              action = "updated";
            }

            import("@/lib/erpWebhook")
              .then(({ dispatchErpWebhook }) => {
                dispatchErpWebhook(`${resource}.${action}`, result);
              })
              .catch(() => {});
          }

          return result;
        },
      },
    },
  });
}

type ExtendedPrismaClient = ReturnType<typeof createPrismaClient>;

const globalForPrisma = globalThis as unknown as { prisma?: ExtendedPrismaClient };

export const prisma: ExtendedPrismaClient =
  globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
