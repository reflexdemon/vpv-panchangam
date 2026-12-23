/**
 * Chandrashtamam — transit rasi computation.
 *
 * Chandrashtamam (literally "moon's eighth") is the 8th rasi counted from the
 * current Moon rasi in the sidereal rasi sequence (1-12, Mesha first).
 * It is a transit / day-panchang concept and is entirely distinct from natal
 * Chandrabalam (which uses the birth moon sign and assesses good/bad rashis).
 *
 * Vakya Panchangam convention: Chandrashtamam is the rasi 7 positions *behind*
 * the Moon (i.e. Moon counts as the 8th rasi when counting backwards).
 * Formula: ((moon_index - 8 + 12) % 12) + 1
 */

import type { MoonSign } from "../types";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ChandrashtamamItem {
  /** 1-12 (Mesha=1) */
  index: number;
  /** English/Sanskrit name, e.g. "Dhanu" */
  name_en: string;
  /** Vakya Panchangam Romanised Tamil name, e.g. "Dhanusu" */
  name_vakya_panchangam: string;
  /** Tamil script name, e.g. "தனுசு" */
  name_ta: string;
  /** ISO-8601 end of this entry within the day window (matches source MoonSign) */
  ends_at: string;
  /** ISO-8601 start (populated for all but the first entry in a sequence) */
  starts_at?: string;
}

export interface ChandrashtamamResult {
  /** Active at day start (sunrise) */
  current: ChandrashtamamItem;
  /** All entries within the sunrise-to-sunrise window */
  sequence: ChandrashtamamItem[];
}

// ─── Index maths ──────────────────────────────────────────────────────────────

/**
 * Return the Chandrashtamam rasi index (1-12) for a given Moon rasi index.
 * Both input and output are 1-based (Mesha=1 … Meena=12).
 *
 * Vakya Panchangam convention: Chandrashtamam is the rasi that is 7 positions
 * *behind* the Moon in the 12-rasi sequence (the Moon is the 8th counting
 * backward, so Chandrashtamam is Moon − 7).
 *
 * Formula: ((moonRasiIndex - 8 + 12) % 12) + 1
 *
 * Examples (verified against Chennai Vakya Panchangam fixtures):
 *   Moon Vrishchika (8)  → Chandrashtamam Mesha     (1)   ✓ 2026-11-12
 *   Moon Kataka     (4)  → Chandrashtamam Dhanusu    (9)   ✓ 2026-10-01
 *   Moon Vrishabha  (2)  → Chandrashtamam Thulam     (7)   ✓ 2026-10-30 first part
 *   Moon Mithuna    (3)  → Chandrashtamam Viruchigam (8)   ✓ 2026-10-30 second part
 */
export function chandrashtamamIndex(moonRasiIndex: number): number {
  return ((moonRasiIndex - 8 + 12) % 12) + 1;
}

// ─── Single-item helper ───────────────────────────────────────────────────────

/**
 * Derive one ChandrashtamamItem from one MoonSign entry.
 *
 * @param moonSign    A MoonSign sequence entry (index 1-12).
 * @param nameEnFn    Returns an English/Sanskrit name for a 1-based rasi index.
 * @param nameVpFn    Returns the Vakya Panchangam Romanised Tamil name for a 1-based rasi index.
 * @param nameTaFn    Returns the Tamil script name for a 1-based rasi index.
 */
export function chandrashtamamFromMoonSign(
  moonSign: Pick<MoonSign, "index" | "ends_at"> & { starts_at?: string },
  nameEnFn: (index: number) => string,
  nameVpFn?: (index: number) => string,
  nameTaFn?: (index: number) => string,
): ChandrashtamamItem {
  const idx = chandrashtamamIndex(moonSign.index);
  return {
    index: idx,
    name_en: nameEnFn(idx),
    name_vakya_panchangam: nameVpFn ? nameVpFn(idx) : nameEnFn(idx),
    name_ta: nameTaFn ? nameTaFn(idx) : nameEnFn(idx),
    ends_at: moonSign.ends_at,
    ...(moonSign.starts_at != null ? { starts_at: moonSign.starts_at } : {}),
  };
}

// ─── Sequence helper ──────────────────────────────────────────────────────────

/**
 * Derive the full Chandrashtamam sequence for a day from the moon-sign sequence.
 *
 * @param moonSigns  The day's moon-sign sequence (from generateMoonSigns).
 * @param nameEnFn   English name resolver.
 * @param nameVpFn   Vakya Panchangam Romanised Tamil name resolver.
 * @param nameTaFn   Tamil script name resolver.
 */
export function chandrashtamamSequenceFromMoonSigns(
  moonSigns: Array<Pick<MoonSign, "index" | "ends_at"> & { starts_at?: string }>,
  nameEnFn: (index: number) => string,
  nameVpFn?: (index: number) => string,
  nameTaFn?: (index: number) => string,
): ChandrashtamamResult {
  const sequence = moonSigns.map((ms) =>
    chandrashtamamFromMoonSign(ms, nameEnFn, nameVpFn, nameTaFn),
  );

  // Propagate starts_at between consecutive entries so callers have full windows
  for (let i = 1; i < sequence.length; i++) {
    if (!sequence[i]!.starts_at) {
      sequence[i] = {
        ...sequence[i]!,
        starts_at: sequence[i - 1]!.ends_at,
      };
    }
  }

  return {
    current: sequence[0] ?? {
      index: 1,
      name_en: "",
      name_vakya_panchangam: "",
      name_ta: "",
      ends_at: "",
    },
    sequence,
  };
}
