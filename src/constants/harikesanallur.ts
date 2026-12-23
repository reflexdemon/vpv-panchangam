/**
 * Harikesanallur (Chennai) convention constants and helpers.
 *
 * This module captures:
 *  - Chennai reference coordinates / timezone.
 *  - Rasi and Natchatram name mappings as used by harikesanallur.com.
 *  - A formatter that emits the site's "upto HH.MMAM/PM then Name" display text.
 *
 * No ephemeris calls are made here; all functions are pure.
 */

// ─── Reference location ───────────────────────────────────────────────────────

export const CHENNAI_LOCATION = {
  latitude: 13.0827,
  longitude: 80.2707,
  timezone: "Asia/Kolkata",
} as const;

// ─── Rasi names (harikesanallur Romanised Tamil) ──────────────────────────────
// 1-indexed; index 1 = Mesham (Aries) … 12 = Meenam (Pisces).

export const HARIKESANALLUR_RASI_NAMES: Record<number, string> = {
  1: "Mesham",
  2: "Rishabham",
  3: "Midhunam",
  4: "Kadagam",
  5: "Simmam",
  6: "Kanni",
  7: "Thulam",
  8: "Viruchigam",
  9: "Dhanusu",
  10: "Magaram",
  11: "Kumbam",
  12: "Meenam",
};

// ─── Natchatram names (harikesanallur Romanised Tamil) ────────────────────────
// 0-indexed; index 0 = Ashwini … 26 = Revathi.

export const HARIKESANALLUR_NATCHATRAM_NAMES: Record<number, string> = {
  0: "Ashwini",
  1: "Bharani",
  2: "Karthigai",
  3: "Rohini",
  4: "Mirugasirisham",
  5: "Thiruvathirai",
  6: "Punarpoosam",
  7: "Poosam",
  8: "Ayilyam",
  9: "Magam",
  10: "Pooram",
  11: "Uthiram",
  12: "Hastham",
  13: "Chithirai",
  14: "Swathi",
  15: "Vishagam",
  16: "Anusham",
  17: "Kettai",
  18: "Moolam",
  19: "Pooradam",
  20: "Uthiradam",
  21: "Thiruvonam",
  22: "Avittam",
  23: "Sadhayam",
  24: "Poorattathi",
  25: "Uthirattathi",
  26: "Revathi",
};

// ─── Canonical alias normalisation ───────────────────────────────────────────
// The site occasionally prints variants; normalise before comparison.
// All keys should be lower-case for case-insensitive lookup.

export const NATCHATRAM_ALIASES: Record<string, string> = {
  kettail: "Kettai",
  ketai: "Kettai",
  mirugasirishamn: "Mirugasirisham",
  mirugasheersham: "Mirugasirisham",
  punarpoosam: "Punarpoosam",
  punrpoosam: "Punarpoosam",
  thiruvathirai: "Thiruvathirai",
  ayulyam: "Ayilyam",
};

/** Normalise a raw harikesanallur natchatram name to a canonical form. */
export function normaliseNatchatramName(raw: string): string {
  const key = raw.trim().toLowerCase();
  return NATCHATRAM_ALIASES[key] ?? raw.trim();
}

/** Normalise a raw harikesanallur rasi name to a canonical form. */
export function normaliseRasiName(raw: string): string {
  // The site is generally consistent for rasi names; trim and return.
  return raw.trim();
}

// ─── IST display formatter ────────────────────────────────────────────────────

/**
 * Format an ISO-8601 UTC timestamp as a harikesanallur-style IST time string.
 *
 * Returns e.g. "02.34PM" matching the site's `HH.MMAM/PM` format.
 */
export function formatIst(isoUtc: string): string {
  const date = new Date(isoUtc);
  // Format in IST
  const parts = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).formatToParts(date);

  const hour = parts.find((p) => p.type === "hour")?.value ?? "0";
  const minute = parts.find((p) => p.type === "minute")?.value ?? "00";
  const dayPeriod = (
    parts.find((p) => p.type === "dayPeriod")?.value ?? "AM"
  ).toUpperCase();

  return `${hour.padStart(2, "0")}.${minute}${dayPeriod}`;
}

/**
 * Build a harikesanallur-style display string for a sequence of named entries
 * that have ends_at ISO timestamps.
 *
 * For a single all-day entry returns just the name.
 * For a multi-entry sequence returns "Name1 upto HH.MMAM/PM then Name2[…]".
 *
 * @param entries   Array of { name, ends_at } items (the full day's sequence
 *                  including any that run past the window end).
 * @param windowEnd The day-window end (next sunrise ISO string). Entries whose
 *                  ends_at equals or exceeds this boundary are considered
 *                  all-day for this calendar date and get no "upto" annotation.
 */
export function formatSequenceText(
  entries: Array<{ name: string; ends_at: string }>,
  windowEnd: string,
): string {
  if (entries.length === 0) return "";
  if (entries.length === 1) return entries[0]!.name;

  const parts: string[] = [];
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i]!;
    const isLast = i === entries.length - 1;

    if (isLast) {
      // Last entry — no "upto" annotation needed
      parts.push(entry.name);
    } else {
      const endsBeforeWindow =
        new Date(entry.ends_at) < new Date(windowEnd);
      if (endsBeforeWindow) {
        parts.push(`${entry.name} upto ${formatIst(entry.ends_at)}`);
      } else {
        parts.push(entry.name);
      }
    }
  }
  return parts.join(" then ");
}
