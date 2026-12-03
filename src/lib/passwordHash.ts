import crypto from "crypto";

const SCRYPT_PREFIX = "scrypt:";

export function hashPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(plain.trim(), salt, 64).toString("hex");
  return `${SCRYPT_PREFIX}${salt}:${derived}`;
}

export function verifyPassword(plain: string, stored: string | null | undefined): boolean {
  if (!stored || !plain) return false;
  const cleanPlain = plain.trim();
  const cleanStored = stored.trim();

  if (cleanStored.startsWith(SCRYPT_PREFIX)) {
    const rest = cleanStored.slice(SCRYPT_PREFIX.length);
    const [salt, hashHex] = rest.split(":");
    if (!salt || !hashHex) return false;
    try {
      const derived = crypto.scryptSync(cleanPlain, salt, 64);
      const expected = Buffer.from(hashHex, "hex");
      if (derived.length !== expected.length) return false;
      return crypto.timingSafeEqual(derived, expected);
    } catch {
      return false;
    }
  }

  // Legacy plaintext fallback so existing unmigrated accounts continue working
  const a = Buffer.from(cleanPlain, "utf8");
  const b = Buffer.from(cleanStored, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
