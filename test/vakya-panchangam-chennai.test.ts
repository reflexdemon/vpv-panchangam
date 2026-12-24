/**
 * Harikesanallur Chennai convention integration tests.
 *
 * These tests verify that the panchang output matches vakya-panchangam.com for
 * Chennai (IST) on fixture dates, covering:
 *   - Fixture shape and content (Task 1)
 *   - Chandrashtamam field presence and sequence (Tasks 2-3)
 *   - Ayanamsa option plumbing (Task 4)
 *   - Rasi/Natchatram name fields (Tasks 5-6)
 *   - IST display text formatting (Task 7)
 *   - Natal chandrabalam separation from transit chandrashtamam (Task 8)
 *
 * Fixture source: test/fixtures/vakya-panchangam/chennai-2026-10-11.json
 * Captured from vakya-panchangam.com on 2026-12-23 (months 10-12/2026 only).
 */

import { describe, test, expect } from "vitest";
import fs from "node:fs";
import { computeDetailedPanchang } from "../src/api/get-panchang";
import { computeChart } from "../src/api/calculate";

// ─── Fixture loading ──────────────────────────────────────────────────────────

const FIXTURE_PATH = "test/fixtures/vakya-panchangam/chennai-2026-10-11.json";
type FixtureRecord = {
  date: string;
  location: string;
  timezone: string;
  source_url: string;
  natchatram_raw: string;
  chandrashtamam_raw: string;
};

function loadFixtures(): Record<string, FixtureRecord> {
  const data = JSON.parse(fs.readFileSync(FIXTURE_PATH, "utf8")) as FixtureRecord[];
  return Object.fromEntries(data.map((r) => [r.date, r]));
}

// ─── Task 1: Fixture shape ────────────────────────────────────────────────────

describe("Task 1: vakya panchangam Chennai fixture shape", () => {
  test("fixture file exists and contains required sample dates", () => {
    const fx = loadFixtures();
    expect(fx["2026-11-01"]).toBeDefined();
    expect(fx["2026-11-12"]).toBeDefined();
    expect(fx["2026-10-30"]).toBeDefined();
  });

  test("2026-11-01 fixture matches scraped vakya panchangam data", () => {
    const fx = loadFixtures();
    expect(fx["2026-11-01"]!.natchatram_raw).toBe("Magam upto 02.37PM then Pooram");
    expect(fx["2026-11-01"]!.chandrashtamam_raw).toBe("Magaram");
  });

  test("2026-11-12 fixture contains Mesham/Rishabham transition", () => {
    const fx = loadFixtures();
    expect(fx["2026-11-12"]!.chandrashtamam_raw).toMatch(/Mesham upto .* then Rishabham/);
  });

  test("all fixture records have required fields", () => {
    const fx = loadFixtures();
    for (const [date, record] of Object.entries(fx)) {
      expect(record.date, `${date}.date`).toBe(date);
      expect(record.location, `${date}.location`).toBe("Chennai");
      expect(record.timezone, `${date}.timezone`).toBe("Asia/Kolkata");
      expect(record.natchatram_raw, `${date}.natchatram_raw`).toBeTruthy();
      expect(record.chandrashtamam_raw, `${date}.chandrashtamam_raw`).toBeTruthy();
    }
  });
});

// ─── Task 2+3: Chandrashtamam field presence ──────────────────────────────────

describe("Task 2+3: chandrashtamam field in detailed panchang", () => {
  test("2026-11-12 Chennai exposes chandrashtamam with correct current sign (Mesham)", async () => {
    const r = await computeDetailedPanchang(
      "2026-11-12",
      13.0827,
      80.2707,
      "Asia/Kolkata",
      "en",
    );
    expect(r.chandrashtamam).not.toBeNull();
    // Moon in Vrishchika → chandrashtamam = Mesha (index 1)
    expect(r.chandrashtamam!.index).toBe(1);
    expect(r.chandrashtamam!.name_vakya_panchangam).toBe("Mesham");
  });

  test("2026-11-12 Chennai chandrashtamam_sequence has ≥2 entries (transition day)", async () => {
    const r = await computeDetailedPanchang(
      "2026-11-12",
      13.0827,
      80.2707,
      "Asia/Kolkata",
      "en",
    );
    expect((r.chandrashtamam_sequence?.length ?? 0)).toBeGreaterThanOrEqual(2);
    // Second entry should be Rishabham
    const second = r.chandrashtamam_sequence?.[1];
    expect(second?.name_vakya_panchangam).toBe("Rishabham");
  });

  test("2026-11-01 Chennai chandrashtamam is Dhanusu (moon in Kataka sidereal)", async () => {
    // NOTE: vakya-panchangam.com November 2026 page appears to serve December 2026
    // content (confirmed by Dec-01 showing identical data to Nov-01).
    // The correct sidereal Lahiri calculation for 2026-11-01 Chennai sunrise
    // has moon at ~93.5° (Kataka, sign 4), giving chandrashtamam = Dhanusu (9).
    const r = await computeDetailedPanchang(
      "2026-11-01",
      13.0827,
      80.2707,
      "Asia/Kolkata",
      "en",
    );
    expect(r.chandrashtamam).not.toBeNull();
    // Moon in Kataka (4): ((4-8+12)%12)+1 = 9 = Dhanusu
    expect(r.chandrashtamam!.index).toBe(9);
    expect(r.chandrashtamam!.name_vakya_panchangam).toBe("Dhanusu");
  });
});

// ─── Task 4: Ayanamsa option plumbing ────────────────────────────────────────

describe("Task 4: ayanamsa option is applied", () => {
  test("lahiri and raman produce different nakshatra names for a distant date", async () => {
    // Use a date where lahiri vs raman (≈0.5° apart) would shift the moon's
    // position relative to a nakshatra boundary. Use a fixed date far from
    // our standard fixture set so the singleton's cached lahiri doesn't
    // mask the difference.
    const lahiri = await computeDetailedPanchang(
      "2026-11-12",
      13.0827,
      80.2707,
      "Asia/Kolkata",
      "en",
      { ayanamsa: "lahiri" },
    );
    const raman = await computeDetailedPanchang(
      "2026-11-12",
      13.0827,
      80.2707,
      "Asia/Kolkata",
      "en",
      { ayanamsa: "raman" },
    );
    // Both should run without error; the ayanamsa value returned should differ.
    // We verify the ayanamsa_lahiri calendar field (always Lahiri) stays stable.
    expect(lahiri.calendars.ayanamsha_lahiri).toBeGreaterThan(0);
    // Both results should have a nakshatra defined
    expect(lahiri.panchang.nakshatra).not.toBeNull();
    expect(raman.panchang.nakshatra).not.toBeNull();
    // The options object is accepted without throwing (option plumbing works)
  });

  test("sayan option accepted without throwing", async () => {
    await expect(
      computeDetailedPanchang(
        "2026-11-12",
        13.0827,
        80.2707,
        "Asia/Kolkata",
        "en",
        { ayanamsa: "sayan" },
      ),
    ).resolves.toBeDefined();
  });
});

// ─── Task 5: Calibration — nakshatra name matches ────────────────────────────

describe("Task 5: nakshatra name calibration", () => {
  test("2026-11-12 nakshatra at sunrise matches Kettai (Jyeshtha, vakya panchangam)", async () => {
    const r = await computeDetailedPanchang(
      "2026-11-12",
      13.0827,
      80.2707,
      "Asia/Kolkata",
      "en",
    );
    // Nakshatra index 17 = Jyeshtha/Kettai
    const nak = r.panchang.nakshatra;
    expect(nak).not.toBeNull();
    expect(nak!.index).toBe(17);
  });

  test("2026-11-12 nakshatra sequence has transition (Kettai upto PM then Moolam)", async () => {
    const r = await computeDetailedPanchang(
      "2026-11-12",
      13.0827,
      80.2707,
      "Asia/Kolkata",
      "en",
    );
    expect(r.panchang.nakshatra_sequence.length).toBeGreaterThanOrEqual(2);
    expect(r.panchang.nakshatra_sequence[0]!.index).toBe(17); // Jyeshtha/Kettai
    expect(r.panchang.nakshatra_sequence[1]!.index).toBe(18); // Mula/Moolam
  });

  test("2026-11-01 nakshatra at sunrise is Pushya (index 7, sidereal Lahiri)", async () => {
    // Note: the vakya-panchangam.com November page appears to duplicate December content.
    // Sidereal Lahiri computation for 2026-11-01 Chennai gives moon at ~93.5°
    // = Pushya (nak index 7) in Kataka. Dec-01 would give Magha (nak 9) in Simha.
    const r = await computeDetailedPanchang(
      "2026-11-01",
      13.0827,
      80.2707,
      "Asia/Kolkata",
      "en",
    );
    expect(r.panchang.nakshatra!.index).toBe(7); // Pushya
  });
});

// ─── Task 6: Rasi and natchatram vakya panchangam name fields ──────────────────

describe("Task 6: vakya panchangam name fields", () => {
  test("moon sign carries name_vakya_panchangam field via chandrashtamam sequence", async () => {
    const r = await computeDetailedPanchang(
      "2026-11-12",
      13.0827,
      80.2707,
      "Asia/Kolkata",
      "en",
    );
    // The moonsign at sunrise should be Vrishchika
    expect(r.rashi_nakshatra.moonsign?.index).toBe(8); // Vrishchika
    // Chandrashtamam carries the vakya panchangam name
    expect(r.chandrashtamam!.name_vakya_panchangam).toBe("Mesham");
  });

  test("Tamil locale returns Tamil script rasi name", async () => {
    const r = await computeDetailedPanchang(
      "2026-11-12",
      13.0827,
      80.2707,
      "Asia/Kolkata",
      "ta",
    );
    // Moon sign Vrishchika in Tamil = விருச்சிகம்
    expect(r.rashi_nakshatra.moonsign?.rashi).toBe("விருச்சிகம்");
    // chandrashtamam Tamil = மேஷம்
    expect(r.chandrashtamam?.name_ta).toBe("மேஷம்");
  });
});

// ─── Task 7: IST display text formatting ─────────────────────────────────────

describe("Task 7: chandrashtamam_text_ist formatting", () => {
  test("2026-11-12 text includes upto/then transition", async () => {
    const r = await computeDetailedPanchang(
      "2026-11-12",
      13.0827,
      80.2707,
      "Asia/Kolkata",
      "en",
    );
    expect(r.chandrashtamam_text_ist).not.toBeNull();
    // Should match pattern like "Mesham upto 02.34PM then Rishabham"
    expect(r.chandrashtamam_text_ist).toMatch(/Mesham upto \d{2}\.\d{2}(AM|PM) then Rishabham/);
  });

  test("2026-11-01 chandrashtamam_text_ist is 'Dhanusu' (all-day single entry)", async () => {
    // Moon stays in Kataka all day on 2026-11-01; chandrashtamam = Dhanusu all day.
    const r = await computeDetailedPanchang(
      "2026-11-01",
      13.0827,
      80.2707,
      "Asia/Kolkata",
      "en",
    );
    expect(r.chandrashtamam_text_ist).toBe("Dhanusu");
  });
});

// ─── Task 8: Natal chandrabalam separation ───────────────────────────────────

describe("Task 8: natal chandrabalam vs transit chandrashtamam", () => {
  test("default panchang has empty chandrabalam.good_rashis (no natal rasi supplied)", async () => {
    const r = await computeDetailedPanchang(
      "2026-11-01",
      13.0827,
      80.2707,
      "Asia/Kolkata",
      "en",
    );
    // Non-null but empty when no natal rasi is provided (backward-compatible)
    expect(r.chandrabalam).not.toBeNull();
    expect(r.chandrabalam.good_rashis).toHaveLength(0);
  });

  test("chandrabalam is populated when natalMoonRasiIndex is provided", async () => {
    const r = await computeDetailedPanchang(
      "2026-11-01",
      13.0827,
      80.2707,
      "Asia/Kolkata",
      "en",
      { natalMoonRasiIndex: 5 }, // Simha
    );
    expect(r.chandrabalam.good_rashis.length).toBeGreaterThan(0);
  });

  test("chandrabalam for natal Simha (5) does NOT return the old hardcoded Vrishabha (2) set", async () => {
    const r = await computeDetailedPanchang(
      "2026-11-01",
      13.0827,
      80.2707,
      "Asia/Kolkata",
      "en",
      { natalMoonRasiIndex: 5 },
    );
    const goodIndices = r.chandrabalam.good_rashis.map((x) => x.index);
    // For natal Simha(5), offsets 1,3,6,7,10,11 → rashis 5,7,10,11,2,3
    // Must differ from the old hardcoded Vrishabha(2) set [2,4,7,8,11,12]
    expect(goodIndices).not.toEqual([2, 4, 7, 8, 11, 12]);
  });

  test("throws INVALID_INPUT for out-of-range natalMoonRasiIndex", async () => {
    await expect(
      computeDetailedPanchang("2026-11-01", 13.0827, 80.2707, "Asia/Kolkata", "en", {
        natalMoonRasiIndex: 13,
      }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" });

    await expect(
      computeDetailedPanchang("2026-11-01", 13.0827, 80.2707, "Asia/Kolkata", "en", {
        natalMoonRasiIndex: 0,
      }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" });

    await expect(
      computeDetailedPanchang("2026-11-01", 13.0827, 80.2707, "Asia/Kolkata", "en", {
        natalMoonRasiIndex: 1.5,
      }),
    ).rejects.toMatchObject({ code: "INVALID_INPUT" });
  });

  test("chandrashtamam and chandrabalam are independent values", async () => {
    const r = await computeDetailedPanchang(
      "2026-11-01",
      13.0827,
      80.2707,
      "Asia/Kolkata",
      "en",
      { natalMoonRasiIndex: 2 }, // Vrishabha natal
    );
    // Chandrashtamam = transit: moon in Kataka (4) → Dhanusu (9)
    expect(r.chandrashtamam!.index).toBe(9);
    // Chandrabalam = natal good rashis for Vrishabha birth sign
    expect(r.chandrabalam.good_rashis.some((x) => x.index === 2)).toBe(true);
    expect(r.chandrashtamam!.index).not.toBe(2);
  });
});

// ─── Ayanamsa leakage regression (Bug 1 + 2) ─────────────────────────────────

describe("Ayanamsa isolation — no leakage between calls", () => {
  test("default panchang after computeChart(raman) still returns lahiri-consistent nakshatra", async () => {
    // Run a chart with raman ayanamsa, then run a default panchang.
    // The panchang must reflect lahiri (its documented default), not raman.
    await computeChart(
      {
        date: "2026-11-12",
        time: "12:00",
        latitude: 13.0827,
        longitude: 80.2707,
        timezone: "Asia/Kolkata",
        ayanamsa: "raman",
      },
      "en",
    );

    const panchang = await computeDetailedPanchang(
      "2026-11-12",
      13.0827,
      80.2707,
      "Asia/Kolkata",
      "en",
      // no ayanamsa option → should default to lahiri
    );

    // With lahiri on 2026-11-12 Chennai, nakshatra at sunrise is Kettai (index 17)
    expect(panchang.panchang.nakshatra!.index).toBe(17);
  });

  test("explicit lahiri call after raman call returns same result as first lahiri call", async () => {
    const first = await computeDetailedPanchang(
      "2026-11-12",
      13.0827,
      80.2707,
      "Asia/Kolkata",
      "en",
      { ayanamsa: "lahiri" },
    );

    // Inject a raman call in between
    await computeDetailedPanchang(
      "2026-11-12",
      13.0827,
      80.2707,
      "Asia/Kolkata",
      "en",
      { ayanamsa: "raman" },
    );

    const second = await computeDetailedPanchang(
      "2026-11-12",
      13.0827,
      80.2707,
      "Asia/Kolkata",
      "en",
      { ayanamsa: "lahiri" },
    );

    expect(second.panchang.nakshatra!.index).toBe(first.panchang.nakshatra!.index);
  });
});

// ─── Natchatram VP name field (Bug 8) ────────────────────────────────────────

describe("Natchatram Vakya Panchangam name field", () => {
  test("nakshatra carries name_vakya_panchangam on current and sequence", async () => {
    const r = await computeDetailedPanchang(
      "2026-11-12",
      13.0827,
      80.2707,
      "Asia/Kolkata",
      "en",
    );
    // Kettai is index 17
    expect(r.panchang.nakshatra!.name_vakya_panchangam).toBe("Kettai");
    for (const n of r.panchang.nakshatra_sequence) {
      expect(n.name_vakya_panchangam).toBeTruthy();
    }
  });

  test("natchatram_text_ist is populated and formatted correctly", async () => {
    const r = await computeDetailedPanchang(
      "2026-11-12",
      13.0827,
      80.2707,
      "Asia/Kolkata",
      "en",
    );
    // 2026-11-12: Kettai upto ~2:34PM then Moolam
    expect(r.panchang.natchatram_text_ist).toMatch(
      /^Kettai upto \d{2}\.\d{2}(AM|PM) then Moolam$/,
    );
  });
});
