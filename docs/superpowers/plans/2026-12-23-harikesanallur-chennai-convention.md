# Harikesanallur (Chennai) Convention Alignment Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make `vpv-panchangam` produce Chandrashtamam and Natchatram outputs that match harikesanallur.com for Chennai (IST), while keeping `@swisseph/browser` as the only ephemeris engine.

**Architecture:** Add a first-class `chandrashtamam` (transit, derived from Moon rasi sequence = 8th rasi from Moon) alongside existing panchang fields, expose Tamil-name/IST-formatted presentation for Natchatram/Chandrashtamam, and calibrate sidereal settings against scraped harikesanallur Chennai fixtures via golden tests. Keep existing `chandrabalam` (natal good-rashis) behavior but stop hardcoding it in the default panchang response; make the reference location convention explicit (default Chennai `13.0827, 80.2707, Asia/Kolkata`).

**Tech Stack:** TypeScript, `@swisseph/browser` (WASM, existing), Node built-in test runner (`node --test` / existing project scripts), tsx/tsc build (`npm run build`), existing `src/` modules.

**Spec:** User request in-session (2026-12-23): “write a plan to implement changes to our core logic to match with `harikesanallur convention`. I would like to stick with  @swisseph/browser  API for this. Base all calculations using `Chennai` as your location.” Prior comparison evidence (this session): harikesanallur Chandrashtamam = 8th rasi from Moon rasi sequence; Natchatram/Chandrashtamam times are IST transitions (`upto <time> then <next>`). Sampled mismatches observed vs current API (Chennai): 2026-11-01 site Magam/Pooram vs API Pushya/Ashlesha (nak off by ~2) and Magaram vs derived Dhanusu (moon off by ~1 rasi); 2026-11-12 matches by name/sequence with ~15 min delta (Kettai/Jyeshtha, Mesham->Rishabham).

## Global Constraints

- Use `@swisseph/browser` for all astronomical/ephemeris calculations; do not add a second ephemeris engine or network ephemeris dependency.
- Default/reference comparison location is Chennai: latitude `13.0827`, longitude `80.2707`, timezone `Asia/Kolkata`.
- All harikesanallur comparison times are interpreted as IST (`Asia/Kolkata`); canonical stored/output timestamps remain ISO-8601 (`ends_at`/`starts_at`) unless an explicit formatted display field is added.
- Do not silently change `chandrabalam` natal semantics; Chandrashtamam (transit) must be a distinct, explicitly named field.
- Preserve existing public fields (`panchang.nakshatra`, `panchang.nakshatra_sequence`, `rashi_nakshatra.moonsign_sequence`, etc.); additive changes preferred.
- Name/style rules: keep existing English/Sanskrit identifiers stable; add Tamil names as separate fields/tables (do not overwrite English names in place).

## Review Focus

- A date where the Moon/nakshatra changes *during the day* (e.g. 2026-11-12 Kettai upto 02.34PM then Moolam; Chandrashtamam Mesham upto 02.34PM then Rishabham): expect a 2-entry sequence with a Chennai-IST transition time, not a single all-day value.
- A date where the site transition is after local midnight boundary / reported as next-day in API (sequence crossing next sunrise): expect the day’s displayed active value to reflect Chennai sunrise-day convention, not UTC midnight.
- A date with known API/site mismatch (2026-11-01 Magam/Pooram vs Pushya): the calibration test must pin the chosen harikesanallur-convention setting and fail if ayanamsha/config regresses to the wrong nakshatra/rasi.
- A consumer that reads `chandrabalam.good_rashis` for natal use: expect natal chandrabalam semantics unchanged or clearly versioned/moved; no hardcoded birth rasi silently repurposed as Chandrashtamam.
- Rasi and Natchatram naming/Tamil localization compared side-by-side with harikesanallur.com (Kettai/Kettail, Ayilyam, Rishabam/Vrishabha, Kanni/Kanya, Viruchigam/Vrishchika): expect the harikesanallur-mapped names and `ta` locale output to match the site’s chart labels after migration.

---
## File Structure

- Create: `src/constants/harikesanallur.ts` — Chennai reference coords (`13.0827, 80.2707, Asia/Kolkata`), Tamil canonical name maps/aliases for nakshatra & rasi as used by harikesanallur, and small formatting helpers/constants (no ephemeris calls).
- Create: `src/calculations/chandrashtamam.ts` — pure mapping from moon-sign sequence/item to Chandrashtamam rasi sequence/item (`8th from moon`), returns typed sequence.
- Modify: `src/types.ts` — add `Chandrashtamam`/`ChandrashtamamItem` (or equivalent) types; extend `DetailedPanchang` additively; keep `Chandrabalam` natal type intact.
- Modify: `src/calculations/chandrabalam.ts` — keep natal-good-rashi logic; add/rename clarity only if needed (no semantic flip). (Optional small export for natal helper name.)
- Modify: `src/api/get-panchang.ts` — wire `chandrashtamam` + `chandrashtamam_sequence` derived from `rashi_nakshatra.moonsign_sequence`; stop hardcoding `computeChandrabalam(2, ...)` as the daily “chandrashtamam-like” field (make natal chandrabalam opt-in input or return `null`/omit when no birth rasi supplied).
- Modify: `src/calculations/panchang.ts` / `src/constants/panchang.ts` only if needed for sequence/window semantics (sunrise-day window) — prefer no algorithm rewrite except where required by fixtures.
- Modify: `src/ephemeris/browser.ts` / `src/ephemeris/index.ts` / `src/constants/planets.ts` — expose/configure the ayanamsha/sidereal setting required to match harikesanallur (only after fixture proves it). Keep `@swisseph/browser` calls.
- Modify: `src/locales/ta.ts` (and locale types/index as needed) — align Tamil localization for Rasi/Natchatram/Chandrashtamam display with harikesanallur.com chart names; keep existing canonical Tamil fields but add explicit harikesanallur-compatible mapping where needed.
- Modify: `README.md` — document Chennai/IST reference convention, new `chandrashtamam` field, and natal-vs-transit chandrabalam distinction.
- Create: `tests/harikesanallur-chennai.test.ts` (or `src/__tests__/...` per project convention; confirm existing test setup first) — golden fixtures scraped/recorded from harikesanallur for Chennai dates covering transitions and the 2026-11-01 mismatch.
- Create: `scripts/compare-harikesanallur-chennai.mjs` (optional dev script) — reproducible fetch/compare harness for Chennai dates (no CI dependency on network).

## Task 1: Capture harikesanallur Chennai golden fixtures (Natchatram + Chandrashtamam)

**Files:**
- Create: `tests/fixtures/harikesanallur-chennai-2026-10-11.json`
- Create: `scripts/fetch-harikesanallur-fixtures.mjs`
- Test: `tests/harikesanallur-chennai.test.ts`

**Interfaces:**
- Consumes: harikesanallur.com month pages (`/tamil-calendar/MM/2026`) (manual/scripted fetch, IST data).
- Produces: stable fixture JSON records `{ date: "YYYY-MM-DD", location: "Chennai", timezone: "Asia/Kolkata", natchatram_raw: string, chandrashtamam_raw: string }` for sampled days including transitions.

- [ ] **Step 1: Write the failing test**

```ts
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

test('harikesanallur Chennai fixtures include transition-day samples', () => {
  const fx = JSON.parse(fs.readFileSync('tests/fixtures/harikesanallur-chennai-2026-10-11.json', 'utf8'));
  const byDate = Object.fromEntries(fx.map((r: any) => [r.date, r]));
  assert.equal(byDate['2026-11-01'].natchatram_raw, 'Magam upto 02.37PM then Pooram');
  assert.equal(byDate['2026-11-01'].chandrashtamam_raw, 'Magaram');
  assert.match(byDate['2026-11-12'].chandrashtamam_raw, /Mesham upto .* then Rishabham/);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/harikesanallur-chennai.test.ts`
Expected: FAIL with missing fixture/test file/module not found.

- [ ] **Step 3: Implement fixture capture script + fixture file**

Create `scripts/fetch-harikesanallur-fixtures.mjs` that fetches month pages 10/11/12 (and any verified available month in the target 6-month window), parses `DD-MM-YYYY` blocks, extracts `Natchatram` and `Chandrashtamam` raw strings, and writes `tests/fixtures/harikesanallur-chennai-2026-10-11.json`. Include at minimum these Chennai-relevant sampled dates: `2026-10-03, 2026-10-30, 2026-11-01, 2026-11-02, 2026-11-05, 2026-11-12, 2026-11-24, 2026-11-28, 2026-11-30, 2026-12-07, 2026-12-23`. Record source URL/month and note inaccessible months (`06-09/2026` currently map to Dec content) in a sibling `README`/comment in script.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/harikesanallur-chennai.test.ts`
Expected: PASS for fixture-shape assertions.

- [ ] **Step 5: Commit**

```bash
git add tests/fixtures/harikesanallur-chennai-2026-10-11.json scripts/fetch-harikesanallur-fixtures.mjs tests/harikesanallur-chennai.test.ts
git commit -m "test: add harikesanallur Chennai nakshatra/chandrashtamam fixtures"
```

### Task 2: Add Chandrashtamam domain type + pure mapping

**Files:**
- Create: `src/calculations/chandrashtamam.ts`
- Modify: `src/types.ts`
- Test: `tests/chandrashtamam.test.ts`

**Interfaces:**
- Consumes: `MoonSign[]` / moon sign sequence entries (`index: 1-12`, `ends_at` ISO, `starts_at?` as available).
- Produces: `ChandrashtamamItem[]` / `Chandrashtamam` with `{ index, name_en, name_ta, rasi, starts_at?, ends_at }` and sequence; mapping formula `(moon.index - 8 + 12) % 12 + 1`.

- [ ] **Step 1: Write the failing test**

```ts
import test from 'node:test';
import assert from 'node:assert/strict';
import { chandrashtamamFromMoonSign } from '../src/calculations/chandrashtamam';

test('chandrashtamam is 8th rasi from moon sign', () => {
  const out = chandrashtamamFromMoonSign({ index: 4, name: 'Karka', rashi: 'Karka', ends_at: '2026-11-02T00:32:55.591Z' }, (i)=>['Mesha','Vrishabha','Mithuna','Karka','Simha','Kanya','Tula','Vrishchika','Dhanu','Makara','Kumbha','Meena'][i-1]);
  assert.equal(out.name_en, 'Dhanu');
  assert.equal(out.index, 9);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/chandrashtamam.test.ts`
Expected: FAIL because module/function does not exist.

- [ ] **Step 3: Implement minimal mapping**

In `src/calculations/chandrashtamam.ts`, export `chandrashtamamIndex(moonIndex:number):number` and `chandrashtamamFromMoonSign`/`chandrashtamamSequenceFromMoonSigns`. Use pure index math only; resolve names via passed-in table function(s) (English and Tamil) so no locale/global state is baked in. Add types to `src/types.ts` without breaking existing `Chandrabalam`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/chandrashtamam.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/calculations/chandrashtamam.ts src/types.ts tests/chandrashtamam.test.ts
git commit -m "feat: add chandrashtamam transit mapping from moon sign"
```

### Task 3: Wire Chandrashtamam into detailed panchang API (additive)

**Files:**
- Modify: `src/api/get-panchang.ts`
- Modify: `src/types.ts` (if not complete)
- Test: `tests/harikesanallur-chennai.test.ts`

**Interfaces:**
- Consumes: `moonSignSeq` / `moonSignNow` from `generateMoonSigns` (`src/calculations/panchang.ts`).
- Produces: `result.chandrashtamam` and `result.chandrashtamam_sequence` (or nested under `rashi_nakshatra`/`tamil_calendar`; pick one location and document it) containing Chennai-comparable rasi + ISO end/start times.

- [ ] **Step 1: Write the failing test**

```ts
test('Chennai 2026-11-12 exposes chandrashtamam sequence from moon sign', async () => {
  const r = await computeDetailedPanchang('2026-11-12', 13.0827, 80.2707, 'Asia/Kolkata', 'en');
  assert.equal(r.chandrashtamam?.name_en ?? r.chandrashtamam?.rasi, 'Mesham'); // or Vrishabha/Tamil per chosen shape
  assert.ok((r.chandrashtamam_sequence?.length ?? 0) >= 2);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/harikesanallur-chennai.test.ts`
Expected: FAIL (property missing).

- [ ] **Step 3: Implement wiring**

In `src/api/get-panchang.ts`, after `moonSignSeq` is computed, build chandrashtamam sequence via `chandrashtamamSequenceFromMoonSigns`. Add to return object and type. Keep `moon_sign`/`moonsign_sequence` unchanged. Do not derive chandrashtamam from `computeChandrabalam`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/harikesanallur-chennai.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/api/get-panchang.ts src/types.ts tests/harikesanallur-chennai.test.ts
git commit -m "feat: expose chandrashtamam sequence in detailed panchang"
```
### Task 4: Fix ayanamsha plumbing and make Chennai+ayanamsa configurable for harikesanallur convention

**Files:**
- Modify: `src/api/get-panchang.ts`
- Modify: `src/types.ts` (options type if needed)
- Modify: `src/index.ts` (export surface only if needed)
- Test: `tests/harikesanallur-chennai.test.ts`

**Interfaces:**
- Consumes: `EphemerisService.init({ayanamsa})` / `ephe.setAyanamsa(...)` (`@swisseph/browser` wrapper).
- Produces: `computeDetailedPanchang(dateStr, lat, lon, tz, locale, options?)` (or equivalent backward-compatible signature) where `options.ayanamsa` is actually applied; default remains `'lahiri'` unless fixtures prove a different harikesanallur setting. Convenience/default constant for Chennai (`13.0827, 80.2707, 'Asia/Kolkata'`).

- [ ] **Step 1: Write the failing test**

```ts
test('get-panchang applies ayanamsha option (not hardcoded default)', async () => {
  const lahiri = await computeDetailedPanchang('2026-11-01', 13.0827, 80.2707, 'Asia/Kolkata', 'en', { ayanamsa: 'lahiri' });
  const sayan = await computeDetailedPanchang('2026-11-01', 13.0827, 80.2707, 'Asia/Kolkata', 'en', { ayanamsa: 'sayan' });
  assert.notEqual(lahiri.panchang.nakshatra?.name, sayan.panchang.nakshatra?.name);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/harikesanallur-chennai.test.ts`
Expected: FAIL with current signature (ayanamsa arg ignored) or type error; both results currently identical.

- [ ] **Step 3: Implement minimal plumbing**

Update `computeDetailedPanchang` to accept an options object (backward compatible with existing positional args). Pass selected ayanamsa to `EphemerisService.getInstance().init({ ayanamsa })` and/or `ephe.setAyanamsa(ayanamsa)` before calculations. Export a `CHENNAI_LOCATION = { latitude: 13.0827, longitude: 80.2707, timezone: 'Asia/Kolkata' }` constant. Do not remove existing positional-arg support.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/harikesanallur-chennai.test.ts`
Expected: PASS (lahiri vs sayan differ).

- [ ] **Step 5: Commit**

```bash
git add src/api/get-panchang.ts src/types.ts src/index.ts tests/harikesanallur-chennai.test.ts
git commit -m "fix: apply ayanamsa option in detailed panchang calculations"
```

### Task 5: Calibrate core calculations to harikesanallur Chennai convention (Natchatram + Chandrashtamam)

**Files:**
- Modify: `src/api/get-panchang.ts`
- Modify: `src/ephemeris/browser.ts` (only if sidereal mode/ayanamsa mapping needs correction)
- Modify: `src/calculations/panchang.ts` (only if day-window/sequence selection needs Chennai-sunrise convention adjustment)
- Modify: `src/constants/harikesanallur.ts`
- Test: `tests/harikesanallur-chennai.test.ts`

**Interfaces:**
- Consumes: harikesanallur fixtures (Task 1), `@swisseph/browser` ayanamsha modes (`SideralMode`), Chennai location.
- Produces: for fixture dates, API nakshatra/chandrashtamam sequence matches harikesanallur rasi/nakshatra names at the day level and transition times within agreed tolerance (start with <= 10 minutes; tighten after confirming reference).

- [ ] **Step 1: Write the failing calibration tests (golden cases)**

```ts
test('Chennai 2026-11-12 matches harikesanallur nakshatra/chandrashtamam transition', async () => {
  const r = await computeDetailedPanchang('2026-11-12', 13.0827, 80.2707, 'Asia/Kolkata', 'en', { ayanamsa: 'lahiri' /* replace with calibrated value */ });
  // expect Kettai/Jyeshtha upto ~2:34PM then Moolam/Mula
  // expect Mesham/Aries-chandrashtamam upto ~2:34PM then Rishabham
  assert.equal(r.panchang.nakshatra?.name_ta ?? mapTa(r.panchang.nakshatra?.name), 'கேட்டை');
  // ... assert end time within tolerance in IST
});
```

Add at least: `2026-11-01` (currently off by 2 nakshatras), `2026-11-12` (close), `2026-11-28` (large time delta), `2026-10-30` (missing transition case). Mark the currently-off cases as the calibration gate.

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run tests/harikesanallur-chennai.test.ts`
Expected: FAIL showing actual vs expected nakshatra/chandrashtamam.

- [ ] **Step 3: Implement calibration-driven fixes (minimal, evidence-based)**

In order, apply only what fixtures require:
1. Confirm ayanamsha value used at runtime (`ephe.getAyanamsaUt`) for Chennai dates; log/assert in test. If harikesanallur matches a different `@swisseph/browser` sidereal mode, set default/config to that mode but keep ayanamsa override.
2. If off-by-one-day/sequence selection is caused by day window, adjust `winStart` selection to Chennai sunrise-day convention already used (verify) and ensure the “current” nakshatra/chandrashtamam is the one active at local sunrise but transitions are reported in IST for that calendar date.
3. If residual minute deltas remain, document tolerance and pin it (do not hand-tune formulas). Keep all math through `@swisseph/browser` positions + existing bisection.

Add a short `docs/` note in the plan commit message/body only if needed; prefer code comments near the chosen ayanamsha constant.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run tests/harikesanallur-chennai.test.ts`
Expected: PASS for calibrated fixture set within tolerance.

- [ ] **Step 5: Commit**

```bash
git add src/api/get-panchang.ts src/ephemeris/browser.ts src/calculations/panchang.ts src/constants/harikesanallur.ts tests/harikesanallur-chennai.test.ts
git commit -m "fix: calibrate Chennai panchang nakshatra/chandrashtamam to harikesanallur convention"
```

### Task 6: Match Rasi and Natchatram to harikesanallur.com (including Tamil localization)

**Files:**
- Modify: `src/constants/harikesanallur.ts`
- Modify: `src/locales/ta.ts`
- Modify: `src/locales/en.ts` (only if English label mapping needs a harikesanallur-compatible alias layer)
- Modify: `src/types.ts`
- Modify: `src/api/get-panchang.ts`
- Test: `tests/harikesanallur-chennai.test.ts`

**Interfaces:**
- Consumes: computed nakshatra and moon-sign/rasi indices/sequences from `@swisseph/browser`-based calculations; harikesanallur fixture strings.
- Produces: Rasi (moon sign) and Natchatram names that match harikesanallur.com conventions for Chennai, in both API display fields and Tamil localization (`locale='ta'`), so side-by-side chart comparison matches after migration.

- [ ] **Step 1: Write the failing test**

```ts
import test from 'node:test';
import assert from 'node:assert/strict';
import { computeDetailedPanchang } from '../src/api/get-panchang';

test('Chennai 2026-11-12 rasi/natchatram names match harikesanallur Tamil convention', async () => {
  const r = await computeDetailedPanchang('2026-11-12', 13.0827, 80.2707, 'Asia/Kolkata', 'ta');
  // harikesanallur: Natchatram Kettai upto 02.34PM, Chandrashtamam Mesham upto 02.34PM then Rishabham
  assert.equal(r.panchang.nakshatra?.name, 'கேட்டை');
  assert.equal(r.rashi_nakshatra.moonsign?.name_ta ?? r.rashi_nakshatra.moonsign?.rasi, 'விருச்சிகம்');
  assert.equal(r.chandrashtamam?.name_ta, 'மேஷம்');
});

test('Romanized/English-facing labels map to harikesanallur naming where compared', async () => {
  const r = await computeDetailedPanchang('2026-11-12', 13.0827, 80.2707, 'Asia/Kolkata', 'en');
  assert.equal(r.panchang.nakshatra?.name_harikesanallur, 'Kettai');
  assert.equal(r.chandrashtamam?.name_harikesanallur, 'Mesham');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/harikesanallur-chennai.test.ts`
Expected: FAIL because harikesanallur-specific name fields/mappings do not exist.

- [ ] **Step 3: Implement minimal mapping**

Add canonical harikesanallur name maps in `src/constants/harikesanallur.ts` for:
- Rasi names (Romanized Tamil as used by site): `Mesham, Rishabam, Midhunam, Kadagam, Simmam, Kanni, Thulam, Viruchigam, Dhanusu, Magaram, Kumbam, Meenam`.
- Natchatram names (Romanized Tamil as used by site): include observed variants/aliases (`Kettai`/`Kettail`, `Ayilyam`, `Punarpoosam`/`Punrpoosam`, `Mirugasirisham`/`Mirugasirishamn`, `Chithirai`, `Sadhayam`, etc.) with one canonical output.
- Tamil script localization aligned to harikesanallur chart labels (verify `src/locales/ta.ts` already matches: `மேஷம்`, `ரிஷபம்`, `கேட்டை`, `ஆயில்யம்` etc.; adjust only where comparison requires).

Wire fields so both raw computed values and harikesanallur-comparable names are available (e.g. `name`/`name_ta` stays canonical; add `name_harikesanallur` or equivalent explicit field used by migration/comparison). Do not break existing consumers of `name`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/harikesanallur-chennai.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/constants/harikesanallur.ts src/locales/ta.ts src/locales/en.ts src/types.ts src/api/get-panchang.ts tests/harikesanallur-chennai.test.ts
git commit -m "feat: align rasi and natchatram names with harikesanallur Tamil convention"
```

### Task 7: Add Tamil harikesanallur-style display fields (Natchatram/Chandrashtamam)

**Files:**
- Create/Modify: `src/constants/harikesanallur.ts`
- Modify: `src/api/get-panchang.ts`
- Modify: `src/types.ts`
- Modify: `src/locales/ta.ts` (only if canonical names need alignment)
- Test: `tests/harikesanallur-chennai.test.ts`

**Interfaces:**
- Consumes: computed nakshatra/chandrashtamam sequences + `Asia/Kolkata` timezone.
- Produces: display-ready fields, e.g. `natchatram_ta`, `natchatram_text_ist`, `chandrashtamam_ta`, `chandrashtamam_text_ist` formatted like `Magam upto 02.37PM then Pooram` / Tamil equivalents (exact format locked by fixture strings).

- [ ] **Step 1: Write the failing test**

```ts
test('formats Chennai IST transition text like harikesanallur', async () => {
  const r = await computeDetailedPanchang('2026-11-12', 13.0827, 80.2707, 'Asia/Kolkata', 'ta');
  assert.match(r.chandrashtamam_text_ist ?? '', /Mesham upto .*02:34\s*PM.*then Rishabham/i);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/harikesanallur-chennai.test.ts`
Expected: FAIL (field missing).

- [ ] **Step 3: Implement formatter**

Add a small pure formatter in `src/constants/harikesanallur.ts` (or `src/calculations/`) that takes a sequence, timezone, and locale names and emits `upto/from <hh.mmAM/PM> then <name>` (match site punctuation/casing where practical; assert normalized form in tests). Use existing Tamil tables; add alias normalization (`Kettai` vs `Kettail` in fixtures handled by normalization).

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/harikesanallur-chennai.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/constants/harikesanallur.ts src/api/get-panchang.ts src/types.ts src/locales/ta.ts tests/harikesanallur-chennai.test.ts
git commit -m "feat: add harikesanallur-style Tamil/IST nakshatra and chandrashtamam display fields"
```
### Task 8: Deprecate/confine natal Chandrabalam misuse

**Files:**
- Modify: `src/api/get-panchang.ts`
- Modify: `src/calculations/chandrabalam.ts`
- Modify: `src/types.ts`
- Modify: `README.md`
- Test: `tests/chandrashtamam.test.ts`

**Interfaces:**
- Consumes: optional natal moon-sign/rasi input (new optional param) if caller wants natal chandrabalam.
- Produces: `chandrabalam` is either omitted/null when no natal rasi is provided, or computed for the provided natal rasi; no hardcoded `2` (Vrishabha). Docs clearly distinguish natal chandrabalam vs transit chandrashtamam.

- [ ] **Step 1: Write the failing test**

```ts
test('default panchang does not hardcode Vrishabha chandrabalam', async () => {
  const r = await computeDetailedPanchang('2026-11-01', 13.0827, 80.2707, 'Asia/Kolkata', 'en');
  assert.notDeepEqual(r.chandrabalam?.good_rashis?.map((x:any)=>x.index), [2,4,7,8,11,12]);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/chandrashtamam.test.ts`
Expected: FAIL with current hardcoded output.

- [ ] **Step 3: Implement minimal safe behavior**

Change API to compute natal chandrabalam only when a natal rasi/index is passed (e.g. options.natalMoonRasiIndex). Otherwise return `undefined`/`null` and keep the new `chandrashtamam` transit field as the day-facing output. Update types/docs.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/chandrashtamam.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/api/get-panchang.ts src/calculations/chandrabalam.ts src/types.ts README.md tests/chandrashtamam.test.ts
git commit -m "fix: separate natal chandrabalam from transit chandrashtamam"
```

### Task 9: Update example/demo for Chennai default + Chandrashtamam

**Files:**
- Modify: `example/app.js`
- Modify: `example/README.md`
- (Optional, only if needed) Modify: `example/index.html`

**Interfaces:**
- Consumes: `computeDetailedPanchang` response fields (`panchang.nakshatra`, `rashi_nakshatra.moonsign_sequence`, `chandrashtamam`, `chandrashtamam_sequence`, harikesanallur name/display fields added by Tasks 3/6/7).
- Produces: browser demo defaults to Chennai (`latitude 13.0827`, `longitude 80.2707`, timezone `Asia/Kolkata`) and visibly renders Chandrashtamam (including sequence/transition when present) alongside Natchatram/Rasi so the example matches the harikesanallur-convention migration.

- [ ] **Step 1: Write/update a small static expectation check**

Add/adjust a lightweight check (script or manual checklist in plan execution notes) that `example/app.js` default state contains `lat: 13.0827`, `lon: 80.2707`, `tz: "Asia/Kolkata"` and that the rendered Panchang view includes a Chandrashtamam section/label.

- [ ] **Step 2: Run check to verify it fails before edits**

Run: `rg -n "13.0827|80.2707|chandrashtamam" example/app.js example/README.md`
Expected: missing Chennai defaults and/or missing Chandrashtamam demo rendering before this task is implemented.

- [ ] **Step 3: Implement minimal example update**

In `example/app.js`, set default form/state to Chennai `13.0827, 80.2707, Asia/Kolkata`. Add a Chandrashtamam demo block in the Panchang view that renders `p.chandrashtamam` / `p.chandrashtamam_sequence` (harikesanallur name + Tamil/English name + IST start/end) and degrades gracefully when fields are absent in older builds. Update `example/README.md` to mention Chennai default and Chandrashtamam.

- [ ] **Step 4: Run/verify**

Run: `npm run example:build` (or `npm run build && npm run example:build` if required by local workflow)
Expected: example bundle builds; manual smoke check shows Chennai defaults and Chandrashtamam section.

- [ ] **Step 5: Commit**

```bash
git add example/app.js example/README.md
git commit -m "docs: update example demo for Chennai default and chandrashtamam"
```

### Task 10: Verification, docs, and full test run

**Files:**
- Modify: `README.md`
- Modify: `docs/superpowers/plans/2026-12-23-harikesanallur-chennai-convention.md` (checklist updates only if needed during execution)

**Interfaces:**
- Consumes: all new/changed modules.
- Produces: passing build/tests and documented Chennai harikesanallur convention.

- [ ] **Step 1: Run focused tests**

Run: `npx vitest run tests/harikesanallur-chennai.test.ts tests/chandrashtamam.test.ts`
Expected: PASS.

- [ ] **Step 2: Run project test suite**

Run: `npm test`
Expected: PASS (or pre-existing failures documented before changes; do not claim green without running).

- [ ] **Step 3: Build**

Run: `npm run build`
Expected: PASS (TypeScript emits `dist/`).

- [ ] **Step 4: Update README**

Document:
- `chandrashtamam` (transit, 8th from moon) vs `chandrabalam` (natal, optional).
- Chennai reference convention and IST display fields.
- Ayanamsa/config note (`@swisseph/browser`, calibrated setting).
- Example for Chennai: `computeDetailedPanchang('2026-11-12', 13.0827, 80.2707, 'Asia/Kolkata', 'en')`.

- [ ] **Step 5: Commit**

```bash
git add README.md
git commit -m "docs: document harikesanallur Chennai chandrashtamam/natchatram convention"
```

## Notes / Known Risks

- **Data source stability:** harikesanallur month URLs for 06-09/2026 currently returned December 2026 content during this investigation; fixture capture must record actual fetched month/date evidence and avoid silently trusting wrong pages.
- **Reference ambiguity:** “harikesanallur convention” is not formally specified (ayanamsa, sunrise rule, rounding). The plan resolves this by pinning observed Chennai fixtures and choosing the smallest `@swisseph/browser` configuration change that matches them; if fixtures conflict, stop and confirm with the user before guessing.
- **Ayanamsa currently appears not to affect output** in a quick check (`sayan` == `lahiri` on 2026-11-01 in built dist) — Task 4 must confirm/fix option plumbing before calibration.
- **No network in tests:** fixtures are committed JSON; network fetch script is manual/dev-only.
