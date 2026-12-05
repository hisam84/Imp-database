export interface SubscriptionExpirySettings {
  // Company Subscription Thresholds
  monthlyDays: number;     // e.g. 7 days for monthly
  halfYearlyDays: number;  // e.g. 15 days for half-yearly
  yearlyDays: number;      // e.g. 30 days for yearly
  defaultDays: number;     // e.g. 30 days fallback for custom/other

  // Website & Institution Expiry Thresholds
  websiteDays: number;     // e.g. 30 days before expireDate
  softwareDays: number;    // e.g. 30 days for Institution category='Software'

  // Automated Email Notification Settings
  autoEmailEnabled: boolean;              // Master switch for automated expiry emails
  websiteExpiryEmailEnabled: boolean;     // Automated emails for websites nearing expiry
  companyExpiryEmailEnabled: boolean;     // Automated emails for company subscriptions nearing expiry
  notifyAdminOnExpiry: boolean;           // Send copy/alert to Administrator
  adminNotificationEmail?: string;        // Custom admin recipient email
}

export const DEFAULT_SUBSCRIPTION_EXPIRY_SETTINGS: SubscriptionExpirySettings = {
  monthlyDays: 7,
  halfYearlyDays: 15,
  yearlyDays: 30,
  defaultDays: 30,

  websiteDays: 30,
  softwareDays: 30,

  autoEmailEnabled: true,
  websiteExpiryEmailEnabled: true,
  companyExpiryEmailEnabled: true,
  notifyAdminOnExpiry: true,
  adminNotificationEmail: "imperialitbd2011@gmail.com",
};

export const SETTINGS_KEY = "subscription_expiry_settings";

/**
 * Returns threshold in days based on billingCycle.
 */
export function getExpiryThresholdForCycle(
  billingCycle: string | undefined | null,
  settings: SubscriptionExpirySettings
): number {
  if (!billingCycle) return settings.defaultDays;
  const cycle = billingCycle.trim().toLowerCase();

  if (cycle === "monthly" || cycle === "month") {
    return settings.monthlyDays;
  }
  if (cycle === "half-yearly" || cycle === "halfyearly" || cycle === "half yearly" || cycle === "biannual") {
    return settings.halfYearlyDays;
  }
  if (cycle === "yearly" || cycle === "annual") {
    return settings.yearlyDays;
  }
  return settings.defaultDays;
}

/**
 * Computes effective status for a company subscription:
 * "Active" | "Expiring Soon" | "Expired" | "Deactivated" | "Cancelled"
 */
export function computeEffectiveSubscriptionStatus(
  sub: {
    status?: string | null;
    billingCycle?: string | null;
    expireDate?: string | Date | null;
  },
  settings: SubscriptionExpirySettings,
  now = new Date()
): string {
  const currentStatus = sub.status || "Active";
  if (currentStatus === "Deactivated" || currentStatus === "Cancelled") {
    return currentStatus;
  }

  if (!sub.expireDate) {
    return currentStatus;
  }

  const exp = new Date(sub.expireDate);
  if (isNaN(exp.getTime())) {
    return currentStatus;
  }

  // Calculate day difference
  const diffMs = exp.getTime() - now.getTime();
  const diffDays = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    return "Expired";
  }

  const threshold = getExpiryThresholdForCycle(sub.billingCycle, settings);
  if (diffDays <= threshold) {
    return "Expiring Soon";
  }

  return "Active";
}
