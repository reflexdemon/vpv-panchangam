/**
 * Dev-only script: fetch Chennai Natchatram/Chandrashtamam data from harikesanallur.com (Vakya Panchangam)
 * and emit test/fixtures/vakya-panchangam/chennai-2026-10-11.json.
 *
 * Usage:
 *   node scripts/fetch-vakya-panchangam-fixtures.mjs
 *
 * NOTE: The site currently serves December 2026 data for months 06-09/2026
 * (URL path /tamil-calendar/06/2026 through /tamil-calendar/09/2026 all return
 * December 2026 content). Only months 10, 11, 12 were accessible during capture
 * on 2026-12-23. The committed fixture file records data from those months only.
 *
 * This script is NOT run in CI. The committed fixture file is the source of truth
 * for golden tests. Re-run this script manually to refresh fixtures after a site
 * content update.
 */

import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const MONTHS_TO_FETCH = [10, 11, 12]; // months available as of 2026-12-23
const YEAR = 2026;
const BASE_URL = "https://www.harikesanallur.com/tamil-calendar";
const OUTPUT_PATH = new URL(
  "../test/fixtures/vakya-panchangam/chennai-2026-10-11.json",
  import.meta.url,
);

/** Sample dates to include in the fixture — covers transitions and known mismatches. */
const SAMPLE_DATES = new Set([
  "2026-10-01",
  "2026-10-03",
  "2026-10-05",
  "2026-10-11",
  "2026-10-28",
  "2026-10-30",
  "2026-11-01",
  "2026-11-02",
  "2026-11-05",
  "2026-11-12",
  "2026-11-17",
  "2026-11-24",
  "2026-11-26",
  "2026-11-28",
  "2026-11-30",
  "2026-12-07",
  "2026-12-23",
]);

/** Parse a DD-MM-YYYY date string found in the page into YYYY-MM-DD. */
function parseDateDMY(raw) {
  const m = raw.match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (!m) return null;
  return `${m[3]}-${m[2]}-${m[1]}`;
}

/**
 * Extract day records from raw page text.
 * Each record is a block between consecutive "Date" labels.
 */
function extractDayRecords(text) {
  const records = [];
  // Split on "Date" followed by a DD-MM-YYYY pattern to find each day block
  const dayPattern =
    /Date\s*(\d{2}-\d{2}-\d{4})([\s\S]*?)(?=Date\s*\d{2}-\d{2}-\d{4}|$)/g;
  let m;
  while ((m = dayPattern.exec(text)) !== null) {
    const dateRaw = m[1];
    const block = m[2];
    const isoDate = parseDateDMY(dateRaw);
    if (!isoDate) continue;

    const natch = block.match(/Natchatram\s*(.*)/)?.[1]?.trim() ?? "";
    const chandra = block.match(/Chandrashtamam\s*(.*)/)?.[1]?.trim() ?? "";
    // Strip trailing whitespace artefacts from multi-line scrape
    records.push({
      date: isoDate,
      location: "Chennai",
      timezone: "Asia/Kolkata",
      natchatram_raw: natch.replace(/\s+/g, " "),
      chandrashtamam_raw: chandra.replace(/\s+/g, " "),
    });
  }
  return records;
}

async function fetchMonth(month) {
  const url = `${BASE_URL}/${month}/${YEAR}`;
  console.log(`Fetching ${url} …`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  const html = await res.text();
  // Strip HTML tags to get text content (simple approach for plain structure)
  const text = html.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&");
  const records = extractDayRecords(text);
  console.log(`  → ${records.length} day records found`);
  if (records.length === 0) {
    console.warn(`  ⚠ No records found — the site may be serving wrong month data`);
  }
  return records;
}

async function main() {
  const allRecords = [];
  for (const month of MONTHS_TO_FETCH) {
    try {
      const records = await fetchMonth(month);
      // Only keep sample dates
      for (const r of records) {
        if (SAMPLE_DATES.has(r.date)) {
          r.source_url = `${BASE_URL}/${month}/${YEAR}`;
          allRecords.push(r);
        }
      }
    } catch (err) {
      console.error(`  ✗ Failed to fetch month ${month}: ${err.message}`);
    }
  }

  allRecords.sort((a, b) => a.date.localeCompare(b.date));

  const missing = [...SAMPLE_DATES].filter(
    (d) => !allRecords.find((r) => r.date === d),
  );
  if (missing.length > 0) {
    console.warn(`\n⚠ Missing sample dates (not found in fetched pages):\n  ${missing.join(", ")}`);
    console.warn("  These may need to be added manually.");
  }

  const out = JSON.stringify(allRecords, null, 2);
  await writeFile(OUTPUT_PATH, out, "utf8");
  console.log(`\n✓ Wrote ${allRecords.length} records to ${fileURLToPath(OUTPUT_PATH)}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
