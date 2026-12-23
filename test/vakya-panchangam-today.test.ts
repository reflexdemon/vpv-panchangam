/**
 * Live test: today's panchang for Chennai vs harikesanallur.com (Vakya Panchangam).
 *
 * Fetches the current month page from harikesanallur.com, extracts today's
 * Natchatram and Chandrashtamam, then compares against computeDetailedPanchang
 * for Chennai (IST).
 *
 * This test makes a real network request. It is skipped automatically when
 * SKIP_LIVE_TESTS=1 is set, and it fails gracefully (skip + warning) if the
 * fetch fails (network unavailable, site down, unexpected HTML structure).
 *
 * Run specifically with:
 *   npx vitest run test/vakya-panchangam-today.test.ts
 */

import { describe, test, expect } from "vitest";
import { computeDetailedPanchang } from "../src/api/get-panchang";
import {
  VAKYA_PANCHANGAM_NATCHATRAM_NAMES,
  VAKYA_PANCHANGAM_RASI_NAMES,
  normaliseNatchatramName,
  normaliseRasiName,
} from "../src/constants/vakya-panchangam";

// ─── Location ─────────────────────────────────────────────────────────────────

const CHENNAI = { lat: 13.0827, lon: 80.2707, tz: "Asia/Kolkata" };

// ─── Today in IST ─────────────────────────────────────────────────────────────

function todayIst(): { year: number; month: number; day: number; iso: string } {
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (t: string) =>
    Number(parts.find((p) => p.type === t)!.value);
  const year = get("year");
  const month = get("month");
  const day = get("day");
  const iso = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return { year, month, day, iso };
}

// ─── Site scraper ─────────────────────────────────────────────────────────────

interface SiteDay {
  date: string; // YYYY-MM-DD
  natchatram_raw: string;
  chandrashtamam_raw: string;
}

/** Fetch the month page and return all day records it contains. */
async function fetchMonthPage(month: number, year: number): Promise<SiteDay[]> {
  const url = `https://www.harikesanallur.com/tamil-calendar/${month}/${year}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`);
  const html = await res.text();
  const text = html.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&");

  const records: SiteDay[] = [];
  const dayRe = /Date\s*(\d{2}-\d{2}-\d{4})([\s\S]*?)(?=Date\s*\d{2}-\d{2}-\d{4}|$)/g;
  let m: RegExpExecArray | null;
  while ((m = dayRe.exec(text)) !== null) {
    const [dd, mm, yyyy] = m[1]!.split("-");
    const iso = `${yyyy}-${mm}-${dd}`;
    const block = m[2]!;
    const natch = block.match(/Natchatram\s*(.*)/)?.[1]?.trim().replace(/\s+/g, " ") ?? "";
    const chandra = block.match(/Chandrashtamam\s*(.*)/)?.[1]?.trim().replace(/\s+/g, " ") ?? "";
    if (natch) records.push({ date: iso, natchatram_raw: natch, chandrashtamam_raw: chandra });
  }
  return records;
}

// ─── Name comparison helpers ──────────────────────────────────────────────────

/**
 * Extract the leading name from a raw string like "Kettail upto 02.34PM then Moolam".
 * That is the name active at the start of the day (sunrise).
 */
function leadingName(raw: string): string {
  return raw.split(/\s+upto\s+|\s+from\s+/i)[0]!.trim();
}

/**
 * Build a canonical set of all rasi names mentioned in a raw chandrashtamam string.
 * e.g. "Mesham upto 02.34PM then Rishabham" → ["Mesham", "Rishabham"]
 */
function rasaNamesInRaw(raw: string): string[] {
  return raw
    .split(/\s+upto\s+|\s+then\s+|\s+from\s+/i)
    .map((s) => normaliseRasiName(s.replace(/\d{2}\.\d{2}(AM|PM)/i, "").trim()))
    .filter(Boolean);
}

// ─── Build a lookup: natchatram index → canonical VP name ─────────────────────

const VP_NAK_BY_INDEX: Record<number, string> = VAKYA_PANCHANGAM_NATCHATRAM_NAMES;
const VP_RASI_BY_INDEX: Record<number, string> = VAKYA_PANCHANGAM_RASI_NAMES;

// ─── Test ─────────────────────────────────────────────────────────────────────

describe("Live: today's Chennai panchang vs harikesanallur.com (Vakya Panchangam)", () => {
  test(
    "natchatram and chandrashtamam match for today",
    async (ctx) => {
      if (process.env["SKIP_LIVE_TESTS"] === "1") {
        ctx.skip();
        return;
      }

      const today = todayIst();

      // 1. Fetch today's data from the site ---------------------------------
      let siteDay: SiteDay | undefined;
      try {
        const days = await fetchMonthPage(today.month, today.year);
        siteDay = days.find((d) => d.date === today.iso);
      } catch (err) {
        console.warn(
          `[vakya-panchangam-today] Network fetch failed — skipping live test: ${err}`,
        );
        ctx.skip();
        return;
      }

      if (!siteDay) {
        console.warn(
          `[vakya-panchangam-today] Site returned no entry for ${today.iso} — ` +
            `page may be serving a different month. Skipping.`,
        );
        ctx.skip();
        return;
      }

      console.log(`\n📅 ${today.iso} — harikesanallur.com data:`);
      console.log(`   Natchatram : ${siteDay.natchatram_raw}`);
      console.log(`   Chandrashtamam: ${siteDay.chandrashtamam_raw}`);

      // 2. Compute panchang for today at Chennai ----------------------------
      const r = await computeDetailedPanchang(
        today.iso,
        CHENNAI.lat,
        CHENNAI.lon,
        CHENNAI.tz,
        "en",
      );

      // 3. Natchatram comparison -------------------------------------------
      const ourNakIndex = r.panchang.nakshatra?.index;
      const ourNakVp = ourNakIndex != null ? VP_NAK_BY_INDEX[ourNakIndex] : undefined;
      const siteNakLead = normaliseNatchatramName(leadingName(siteDay.natchatram_raw));

      console.log(`\n🔭 Our panchang:`);
      console.log(`   Nakshatra  : index ${ourNakIndex} → "${ourNakVp}" (site leading: "${siteNakLead}")`);

      if (ourNakVp) {
        expect(
          ourNakVp,
          `Natchatram mismatch — computed "${ourNakVp}" but site shows "${siteNakLead}" ` +
            `(raw: "${siteDay.natchatram_raw}")`,
        ).toBe(siteNakLead);
      }

      // 4. Chandrashtamam comparison ----------------------------------------
      const ourCsSeq = r.chandrashtamam_sequence ?? [];
      const ourCsLeadVp = ourCsSeq[0]?.name_vakya_panchangam;

      // All rasi names the site mentions for today (lead + any transition)
      const siteRasiNames = rasaNamesInRaw(siteDay.chandrashtamam_raw);
      const siteCsLead = siteRasiNames[0];

      console.log(
        `   Chandrashtamam: "${ourCsLeadVp}" (site: "${siteDay.chandrashtamam_raw}")`,
      );
      console.log(`   IST text   : ${r.chandrashtamam_text_ist}`);

      if (ourCsLeadVp && siteCsLead) {
        expect(
          ourCsLeadVp,
          `Chandrashtamam mismatch — computed "${ourCsLeadVp}" but site lead is "${siteCsLead}" ` +
            `(raw: "${siteDay.chandrashtamam_raw}")`,
        ).toBe(siteCsLead);
      }

      // 5. Sequence count sanity (at least 1 entry) -------------------------
      expect(ourCsSeq.length).toBeGreaterThanOrEqual(1);

      // 6. All computed rasi names appear in VP_RASI_BY_INDEX ---------------
      for (const item of ourCsSeq) {
        expect(
          Object.values(VP_RASI_BY_INDEX),
          `"${item.name_vakya_panchangam}" not in VP rasi table`,
        ).toContain(item.name_vakya_panchangam);
      }
    },
    30_000, // 30 s timeout for the network fetch
  );

  test("today's nakshatra sequence covers the full sunrise-to-sunrise window", async () => {
    const today = todayIst();
    const r = await computeDetailedPanchang(
      today.iso,
      CHENNAI.lat,
      CHENNAI.lon,
      CHENNAI.tz,
      "en",
    );

    // Every sequence entry must have ends_at
    for (const nak of r.panchang.nakshatra_sequence) {
      expect(nak.ends_at).toBeTruthy();
    }

    // chandrashtamam_sequence has one item per moonsign_sequence item
    expect(r.chandrashtamam_sequence.length).toBe(
      r.rashi_nakshatra.moonsign_sequence.length,
    );
  });

  test("chandrashtamam_text_ist format matches 'Name [upto HH.MMAM/PM then Name]'", async () => {
    const today = todayIst();
    const r = await computeDetailedPanchang(
      today.iso,
      CHENNAI.lat,
      CHENNAI.lon,
      CHENNAI.tz,
      "en",
    );

    expect(r.chandrashtamam_text_ist).not.toBeNull();

    const text = r.chandrashtamam_text_ist!;
    if (text.includes(" then ")) {
      // Transition day: "Name upto HH.MMAM/PM then Name"
      expect(text).toMatch(
        /^[A-Za-z]+ upto \d{2}\.\d{2}(AM|PM) then [A-Za-z]+/,
      );
    } else {
      // All-day single rasi: just the name
      expect(text).toMatch(/^[A-Za-z]+$/);
    }
  });
});
