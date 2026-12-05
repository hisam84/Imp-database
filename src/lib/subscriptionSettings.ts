import { prisma } from "@/lib/prisma";
import {
  SubscriptionExpirySettings,
  DEFAULT_SUBSCRIPTION_EXPIRY_SETTINGS,
  SETTINGS_KEY,
  getExpiryThresholdForCycle,
  computeEffectiveSubscriptionStatus,
} from "@/lib/subscriptionSettingsShared";

export type { SubscriptionExpirySettings };
export {
  DEFAULT_SUBSCRIPTION_EXPIRY_SETTINGS,
  SETTINGS_KEY,
  getExpiryThresholdForCycle,
  computeEffectiveSubscriptionStatus,
};

/**
 * Loads subscription and website expiry thresholds & email settings from persistent SiteSettings.
 */
export async function getSubscriptionExpirySettings(): Promise<SubscriptionExpirySettings> {
  try {
    const record = await (prisma as any).siteSettings.findUnique({
      where: { id: SETTINGS_KEY },
    });

    if (record?.adminEmail) {
      const parsed = JSON.parse(record.adminEmail);
      return {
        monthlyDays: typeof parsed.monthlyDays === "number" && parsed.monthlyDays >= 0 ? parsed.monthlyDays : DEFAULT_SUBSCRIPTION_EXPIRY_SETTINGS.monthlyDays,
        halfYearlyDays: typeof parsed.halfYearlyDays === "number" && parsed.halfYearlyDays >= 0 ? parsed.halfYearlyDays : DEFAULT_SUBSCRIPTION_EXPIRY_SETTINGS.halfYearlyDays,
        yearlyDays: typeof parsed.yearlyDays === "number" && parsed.yearlyDays >= 0 ? parsed.yearlyDays : DEFAULT_SUBSCRIPTION_EXPIRY_SETTINGS.yearlyDays,
        defaultDays: typeof parsed.defaultDays === "number" && parsed.defaultDays >= 0 ? parsed.defaultDays : DEFAULT_SUBSCRIPTION_EXPIRY_SETTINGS.defaultDays,

        websiteDays: typeof parsed.websiteDays === "number" && parsed.websiteDays >= 0 ? parsed.websiteDays : DEFAULT_SUBSCRIPTION_EXPIRY_SETTINGS.websiteDays,
        softwareDays: typeof parsed.softwareDays === "number" && parsed.softwareDays >= 0 ? parsed.softwareDays : DEFAULT_SUBSCRIPTION_EXPIRY_SETTINGS.softwareDays,

        autoEmailEnabled: typeof parsed.autoEmailEnabled === "boolean" ? parsed.autoEmailEnabled : DEFAULT_SUBSCRIPTION_EXPIRY_SETTINGS.autoEmailEnabled,
        websiteExpiryEmailEnabled: typeof parsed.websiteExpiryEmailEnabled === "boolean" ? parsed.websiteExpiryEmailEnabled : DEFAULT_SUBSCRIPTION_EXPIRY_SETTINGS.websiteExpiryEmailEnabled,
        companyExpiryEmailEnabled: typeof parsed.companyExpiryEmailEnabled === "boolean" ? parsed.companyExpiryEmailEnabled : DEFAULT_SUBSCRIPTION_EXPIRY_SETTINGS.companyExpiryEmailEnabled,
        notifyAdminOnExpiry: typeof parsed.notifyAdminOnExpiry === "boolean" ? parsed.notifyAdminOnExpiry : DEFAULT_SUBSCRIPTION_EXPIRY_SETTINGS.notifyAdminOnExpiry,
        adminNotificationEmail: typeof parsed.adminNotificationEmail === "string" ? parsed.adminNotificationEmail : DEFAULT_SUBSCRIPTION_EXPIRY_SETTINGS.adminNotificationEmail,
      };
    }
  } catch (err: any) {
    console.warn("Could not load subscription expiry settings:", err?.message);
  }

  return { ...DEFAULT_SUBSCRIPTION_EXPIRY_SETTINGS };
}

/**
 * Saves subscription and website expiry thresholds & email settings to SiteSettings.
 */
export async function saveSubscriptionExpirySettings(
  settings: Partial<SubscriptionExpirySettings>
): Promise<SubscriptionExpirySettings> {
  const current = await getSubscriptionExpirySettings();
  const updated: SubscriptionExpirySettings = {
    monthlyDays: typeof settings.monthlyDays === "number" && settings.monthlyDays >= 0 ? Math.round(settings.monthlyDays) : current.monthlyDays,
    halfYearlyDays: typeof settings.halfYearlyDays === "number" && settings.halfYearlyDays >= 0 ? Math.round(settings.halfYearlyDays) : current.halfYearlyDays,
    yearlyDays: typeof settings.yearlyDays === "number" && settings.yearlyDays >= 0 ? Math.round(settings.yearlyDays) : current.yearlyDays,
    defaultDays: typeof settings.defaultDays === "number" && settings.defaultDays >= 0 ? Math.round(settings.defaultDays) : current.defaultDays,

    websiteDays: typeof settings.websiteDays === "number" && settings.websiteDays >= 0 ? Math.round(settings.websiteDays) : current.websiteDays,
    softwareDays: typeof settings.softwareDays === "number" && settings.softwareDays >= 0 ? Math.round(settings.softwareDays) : current.softwareDays,

    autoEmailEnabled: typeof settings.autoEmailEnabled === "boolean" ? settings.autoEmailEnabled : current.autoEmailEnabled,
    websiteExpiryEmailEnabled: typeof settings.websiteExpiryEmailEnabled === "boolean" ? settings.websiteExpiryEmailEnabled : current.websiteExpiryEmailEnabled,
    companyExpiryEmailEnabled: typeof settings.companyExpiryEmailEnabled === "boolean" ? settings.companyExpiryEmailEnabled : current.companyExpiryEmailEnabled,
    notifyAdminOnExpiry: typeof settings.notifyAdminOnExpiry === "boolean" ? settings.notifyAdminOnExpiry : current.notifyAdminOnExpiry,
    adminNotificationEmail: typeof settings.adminNotificationEmail === "string" ? settings.adminNotificationEmail : current.adminNotificationEmail,
  };

  try {
    const payload = JSON.stringify(updated);
    await (prisma as any).siteSettings.upsert({
      where: { id: SETTINGS_KEY },
      create: {
        id: SETTINGS_KEY,
        password: "expiry_config",
        adminEmail: payload,
      },
      update: {
        adminEmail: payload,
      },
    });
  } catch (err: any) {
    console.error("Could not save subscription expiry settings:", err?.message);
    throw err;
  }

  return updated;
}


