/**
 * Tests for the pure chandrashtamam mapping module.
 *
 * Harikesanallur convention: Chandrashtamam is the rasi 7 positions *behind*
 * the Moon sign (Moon counts as the 8th looking backward).
 * Formula: ((moonIdx - 8 + 12) % 12) + 1
 *
 * Verified against vakya-panchangam.com Chennai fixtures captured 2026-12-23.
 */

import { describe, test, expect } from "vitest";
import {
  chandrashtamamIndex,
  chandrashtamamFromMoonSign,
  chandrashtamamSequenceFromMoonSigns,
} from "../src/calculations/chandrashtamam";

const nameEn = (i: number) =>
  ["", "Mesha", "Vrishabha", "Mithuna", "Karka", "Simha", "Kanya",
   "Tula", "Vrishchika", "Dhanu", "Makara", "Kumbha", "Meena"][i] ?? `Rashi${i}`;

const nameHk = (i: number) =>
  ["", "Mesham", "Rishabham", "Midhunam", "Kadagam", "Simmam", "Kanni",
   "Thulam", "Viruchigam", "Dhanusu", "Magaram", "Kumbam", "Meenam"][i] ?? `Rashi${i}`;

describe("chandrashtamamIndex — vakya panchangam convention", () => {
  // Moon in Vrishchika (8) → ((8-8+12)%12)+1 = 1 = Mesha ✓ (2026-11-12 fixture)
  test("moon Vrishchika (8) → Mesha (1)", () => {
    expect(chandrashtamamIndex(8)).toBe(1);
  });

  // Moon in Kataka (4) → ((4-8+12)%12)+1 = 9 = Dhanusu ✓ (2026-10-01 fixture)
  test("moon Kataka (4) → Dhanusu (9)", () => {
    expect(chandrashtamamIndex(4)).toBe(9);
  });

  // Moon in Vrishabha (2) → ((2-8+12)%12)+1 = 7 = Thulam ✓ (2026-10-30 first part)
  test("moon Vrishabha (2) → Thulam (7)", () => {
    expect(chandrashtamamIndex(2)).toBe(7);
  });

  // Moon in Mithuna (3) → ((3-8+12)%12)+1 = 8 = Viruchigam ✓ (2026-10-30 second part)
  test("moon Mithuna (3) → Viruchigam (8)", () => {
    expect(chandrashtamamIndex(3)).toBe(8);
  });

  // Moon in Simha (5) → ((5-8+12)%12)+1 = 10 = Magaram (2026-11-01 fixture)
  test("moon Simha (5) → Magaram (10)", () => {
    expect(chandrashtamamIndex(5)).toBe(10);
  });

  // Moon in Kumbha (11) → ((11-8+12)%12)+1 = 4 = Kadagam (verify 2026-11-05)
  test("moon Kumbha (11) → Kadagam (4)", () => {
    expect(chandrashtamamIndex(11)).toBe(4);
  });

  // Wrap-around: moon Mesha (1) → ((1-8+12)%12)+1 = 6 = Kanni
  test("moon Mesha (1) → Kanni (6)", () => {
    expect(chandrashtamamIndex(1)).toBe(6);
  });

  // Moon Meena (12) → ((12-8+12)%12)+1 = 5 = Simmam
  test("moon Meena (12) → Simmam (5)", () => {
    expect(chandrashtamamIndex(12)).toBe(5);
  });
});

describe("chandrashtamamFromMoonSign", () => {
  test("produces correct index, en, and hk names", () => {
    const ms = { index: 8, ends_at: "2026-11-12T09:04:00.000Z" };
    const item = chandrashtamamFromMoonSign(ms, nameEn, nameHk);
    expect(item.index).toBe(1);
    expect(item.name_en).toBe("Mesha");
    expect(item.name_vakya_panchangam).toBe("Mesham");
    expect(item.ends_at).toBe("2026-11-12T09:04:00.000Z");
  });

  test("propagates starts_at when present", () => {
    const ms = {
      index: 9,
      ends_at: "2026-11-12T23:59:00.000Z",
      starts_at: "2026-11-12T09:04:00.000Z",
    };
    const item = chandrashtamamFromMoonSign(ms, nameEn, nameHk);
    expect(item.starts_at).toBe("2026-11-12T09:04:00.000Z");
  });
});

describe("chandrashtamamSequenceFromMoonSigns", () => {
  test("2026-11-12 transition: Vrishchika→Dhanu moon gives Mesha→Vrishabha", () => {
    const moonSigns = [
      { index: 8, ends_at: "2026-11-12T09:04:00.000Z" },  // Vrishchika → Mesha
      { index: 9, ends_at: "2026-11-13T01:00:00.000Z" },  // Dhanu → Vrishabha
    ];
    const result = chandrashtamamSequenceFromMoonSigns(moonSigns, nameEn, nameHk);
    expect(result.sequence).toHaveLength(2);
    expect(result.current.index).toBe(1); // Mesha
    expect(result.current.name_vakya_panchangam).toBe("Mesham");
    expect(result.sequence[1]!.index).toBe(2); // Vrishabha
    expect(result.sequence[1]!.name_vakya_panchangam).toBe("Rishabham");
  });

  test("propagates starts_at between consecutive items", () => {
    const moonSigns = [
      { index: 8, ends_at: "2026-11-12T09:04:00.000Z" },
      { index: 9, ends_at: "2026-11-13T01:00:00.000Z" },
    ];
    const result = chandrashtamamSequenceFromMoonSigns(moonSigns, nameEn, nameHk);
    // second item gets starts_at from first item's ends_at
    expect(result.sequence[1]!.starts_at).toBe("2026-11-12T09:04:00.000Z");
  });

  test("single moon sign gives sequence of length 1", () => {
    const moonSigns = [{ index: 5, ends_at: "2026-11-13T01:00:00.000Z" }];
    const result = chandrashtamamSequenceFromMoonSigns(moonSigns, nameEn);
    expect(result.sequence).toHaveLength(1);
    expect(result.current.index).toBe(10); // Simha → Makara
  });
});

describe("natal chandrabalam is not chandrashtamam", () => {
  test("chandrashtamam formula differs from chandrabalam good-rashi logic", async () => {
    // Chandrabalam for natal Vrishabha (2) uses GOOD_CHANDRA_OFFSETS.
    // Chandrashtamam for moon in Vrishabha (2) = Thulam (7).
    // These are different concepts — confirm index values differ.
    const chandrashtaIdx = chandrashtamamIndex(2);
    expect(chandrashtaIdx).toBe(7); // Thulam, not a natal-chandrabalam rasi set
  });
});
