# vpv-panchangam

A complete Vedic Panchanga and Kundali (birth chart) calculator for Node.js and browsers, written in TypeScript. Uses the Swiss Ephemeris via [`@swisseph/browser`](https://www.npmjs.com/package/@swisseph/browser) (WebAssembly) for astronomical calculations and pure TypeScript for all astrological logic.

Try the live interactive demo: https://reflexdemon.github.io/vpv-panchangam/

## Features

- **Full Drik Panchang**: Tithi, Nakshatra, Yoga, Karana, Vara, Moon sign, Sun sign
- **Auspicious timings**: Brahma Muhurta, Abhijit, Vijay, Godhuli, Nishita, Amrit Kalam, Sarvartha/Amrita Siddhi Yoga
- **Inauspicious timings**: Rahu Kalam, Yamaganda, Gulika, Dur Muhurtam, Bhadra, Varjyam
- **Gowri Panchangam** (8+8 segments) and **Planetary Hora** (12+12)
- **Nalla Neram** (auspicious hours after subtracting inauspicious windows)
- **Tyajyam**: all 10 types (Nakshatra, Tithi, Vara, Amritadi, Lagna, Karana, Gowri, Dosha, Tithi-Lagna, Tamil Month)
- **Calendars**: Shaka, Vikram, Kali, Gujarati, National Civil, Nirayana solar, Lunar month
- **Ritu/Ayana**, Chandra Vasa, Disha Shool, Rahu Vasa
- **Birth Chart (Kundali)**: All 17 divisional charts (D1–D60), including D11 Rudramsa
- **Vimshottari Dasha**: Mahadasha + Antardasha + Pratyantar
- **Ashtakavarga**: BAV + SAV for all 7 planets
- **Special placements**: Exaltation, debilitation, own sign, Moolatrikona, Vargottama, Digbala, Pushkara, Mrityu Bhaga, Gandanta, Neecha Bhanga, Parivartana, Graha Yuddha
- **Jaimini Chara Karakas** + Karakamsa/Swamsa
- **Planetary friendships** (natural, temporal, composite)
- **Graha Drishti** (aspects with strength)
- **Kalsarpa Yoga** detection
- **Locales**: English (`en`), Hindi/Devanagari (`hi`), Tamil (`ta`)

## Requirements

- Node.js 20+ (Node only; browsers are also supported)

## Installation

```bash
npm install vpv-panchangam
```

The astronomical engine ships as a WebAssembly module inside `@swisseph/browser`; no native C++ build step is required. In browsers the engine is loaded automatically; in Node.js a small `fetch` shim is installed on first use to serve the bundled `.wasm`.

## Browser and CDN usage

The npm entry point is **CommonJS** and it lazily `import()`s the ESM-only
`@swisseph/browser` package, so a CDN cannot load the package by name — a bare
specifier like `https://cdn.jsdelivr.net/npm/vpv-panchangam` will not resolve,
and the Swiss Ephemeris WebAssembly is a sidecar file that must sit next to the
module loading it.

That is what `dist/browser/` is for: a pre-bundled ESM module with
`swisseph.wasm` beside it, both served straight from npm.

### npm (Node.js and bundlers)

```bash
npm install vpv-panchangam
```

```js
import { computeDetailedPanchang } from 'vpv-panchangam';
```

### CDN — no build step

```js
import { computeDetailedPanchang } from 'https://cdn.jsdelivr.net/npm/vpv-panchangam@0.4.0/dist/browser/vpv-panchangam.mjs';
```

On `unpkg` instead:

```js
import { computeDetailedPanchang } from 'https://unpkg.com/vpv-panchangam@0.4.0/dist/browser/vpv-panchangam.mjs';
```

### CDN — plain script tag

Paste into your HTML; it exposes `window.vpv`.

```html
<script type="module">
  import * as vpv from "https://cdn.jsdelivr.net/npm/vpv-panchangam@0.4.0/dist/browser/vpv-panchangam.mjs";

  window.vpv = vpv;
</script>
```

```js
const p = await window.vpv.computeDetailedPanchang('2026-09-28', 23.1765, 75.7885, 'Asia/Kolkata', 'en');
```

> The `swisseph.wasm` sidecar wants an `application/wasm` MIME type. Hosts that
> serve it as `application/octet-stream` — which jsDelivr and unpkg commonly do —
> still load the module fine, but Emscripten logs a MIME warning and falls back
> to `ArrayBuffer` instantiation instead of `instantiateStreaming`. Harmless.

> Pin the exact version. The URL hardcodes the `dist/browser/` path, so a range
> like `@0.4` or `@latest` will break the moment a release moves that file.

Try it all live at <https://reflexdemon.github.io/vpv-panchangam/>.

## Quick Start

### Panchang (Daily Almanac)

```typescript
import { computeDetailedPanchang } from 'vpv-panchangam';

const panchang = await computeDetailedPanchang(
  '2026-07-04',       // date (YYYY-MM-DD), defaults to today
  34.075,             // latitude
  -84.294,            // longitude
  'America/New_York', // IANA timezone (defaults to 'UTC')
  'en',               // locale: 'en' | 'hi' | 'ta'
);

console.log(panchang.vara.english);           // "Saturday"
console.log(panchang.panchang.tithi?.name);   // e.g. "Ashtami"
console.log(panchang.sun_moon.sunrise);       // ISO datetime string
console.log(panchang.auspicious_timings.abhijit);
// { start: "2026-07-04T17:23:00.000Z", end: "2026-07-04T18:11:00.000Z" }
```

### Chennai / IST — vakya-panchangam.com convention

```typescript
import { computeDetailedPanchang, CHENNAI_LOCATION } from 'vpv-panchangam';

// CHENNAI_LOCATION = { latitude: 13.0827, longitude: 80.2707, timezone: 'Asia/Kolkata' }
const p = await computeDetailedPanchang(
  '2026-11-12',
  CHENNAI_LOCATION.latitude,
  CHENNAI_LOCATION.longitude,
  CHENNAI_LOCATION.timezone,
  'en',
);

// Chandrashtamam — transit rasi (8th behind Moon, vakya panchangam convention)
// Distinct from natal Chandrabalam.
console.log(p.chandrashtamam?.name_vakya_panchangam); // "Mesham"
console.log(p.chandrashtamam_text_ist);              // "Mesham upto 02.34PM then Rishabham"

// Natchatram (Nakshatra) with vakya panchangam name
console.log(p.panchang.nakshatra?.name);             // "Jyeshtha" (en locale)
console.log(p.chandrashtamam?.name_ta);              // "மேஷம்" (Tamil)

// Multi-entry sequence when Moon changes sign during the day
p.chandrashtamam_sequence.forEach(e => {
  console.log(e.name_vakya_panchangam, e.ends_at);
});

// Natal Chandrabalam (optional — only when birth rasi is known)
const withNatal = await computeDetailedPanchang(
  '2026-11-12',
  CHENNAI_LOCATION.latitude,
  CHENNAI_LOCATION.longitude,
  CHENNAI_LOCATION.timezone,
  'en',
  { natalMoonRasiIndex: 4 }, // Kataka natal moon
);
console.log(withNatal.chandrabalam?.good_rashis);    // rashis auspicious for Kataka natal
```

### Key distinction: Chandrashtamam vs Chandrabalam

| Field | Concept | Input | Output |
|---|---|---|---|
| `chandrashtamam` | Transit (daily) — 8th rasi counting backward from today's Moon | Today's Moon rasi | Rasi active/transitioning today |
| `chandrabalam` | Natal (birth-time) — good rashis relative to birth Moon | Birth Moon rasi (optional) | Set of auspicious rashis |

`chandrabalam` is `null` by default (no birth data). Pass `options.natalMoonRasiIndex` to compute it.

### Ayanamsa

The default ayanamsa is Lahiri (Chitrapaksha), which matches vakya-panchangam.com results for Chennai. You can override it:

```typescript
const p = await computeDetailedPanchang(date, lat, lon, tz, locale, {
  ayanamsa: 'lahiri',  // default; matches vakya panchangam Chennai results
  // ayanamsa: 'raman' | 'kp_new' | 'kp_old' | 'kp_khullar' | 'manoj' | 'sayan'
});
```

### Birth Chart (Kundali)

```typescript
import { computeChart } from 'vpv-panchangam';

const chart = await computeChart(
  {
    date:      '1990-03-15',
    time:      '08:30',          // 24-hour local time
    latitude:  28.6139,
    longitude: 77.2090,
    timezone:  'Asia/Kolkata',
    ayanamsa:  'lahiri',         // default
  },
  'en',  // locale
);

console.log(chart.ascendant.sign);             // "Aries"
console.log(chart.planets_data[0].name);       // "Sun"
console.log(chart.dasha[0].lord);              // Current Mahadasha lord
console.log(chart.d9_chart.asc_sign);          // D9 ascendant sign id (1-12)
console.log(chart.kalsarpa.present);           // true/false
console.log(chart.ashtakavarga.sav);           // [12 SAV totals per sign]
```

### Hindi / Tamil output

```typescript
const panchang = await computeDetailedPanchang(
  '2026-07-04', 13.083, 80.270, 'Asia/Kolkata', 'ta'
);
console.log(panchang.vara.sanskrit);           // "சனிவாரம்"
console.log(panchang.panchang.nakshatra?.name); // Tamil nakshatra name
```

## API Reference

### `computeDetailedPanchang(date?, latitude, longitude, timezone?, locale?)`

Returns a `Promise<PanchangResponse>`. All time strings are UTC ISO-8601.

| Parameter   | Type     | Default     | Description                         |
|-------------|----------|-------------|-------------------------------------|
| `date`      | `string` | today       | `YYYY-MM-DD`                        |
| `latitude`  | `number` | `0`         | Geographic latitude (−90 to 90)     |
| `longitude` | `number` | `0`         | Geographic longitude (−180 to 180)  |
| `timezone`  | `string` | `'UTC'`     | IANA timezone identifier            |
| `locale`    | `Locale` | `'en'`      | `'en'`, `'hi'`, or `'ta'`           |

Throws `PanchangError` with codes: `INVALID_DATE`, `INVALID_LOCATION`, `CALCULATION_FAILED`, `EPHEMERIS_ERROR`.

### `computeChart(birthInfo, locale?)`

Returns a `Promise<ChartResponse>`.

```typescript
interface BirthInfo {
  date:       string;      // YYYY-MM-DD
  time:       string;      // HH:MM (24-hour, local time)
  latitude:   number;
  longitude:  number;
  timezone?:  string;      // IANA, defaults to 'UTC'
  ayanamsa?:  AyanamsaId;  // defaults to 'lahiri'
}
```

**Supported ayanamsas**: `lahiri`, `kp_new`, `kp_old`, `raman`, `kp_khullar`, `sayan`, `manoj`

Throws `ChartError` with codes: `INVALID_BIRTH_INFO`, `CALCULATION_FAILED`, `EPHEMERIS_ERROR`.

## Configuration

### Ephemeris engine

The engine is `@swisseph/browser` (WebAssembly). `init()` is async and should be
awaited once before calling the calculation functions (the public `compute*`
functions auto-initialize):

```typescript
import { EphemerisService } from 'vpv-panchangam';

const ephe = EphemerisService.getInstance();
await ephe.init({ ayanamsa: 'lahiri' }); // default
```

If you never call `init()` yourself, `computeDetailedPanchang()` / `computeChart()`
initialize the engine (with the default `lahiri` ayanamsa) on first use.

### Timezone

Unlike the Python backend, this library has **no built-in coordinate-to-timezone lookup**. Pass the IANA timezone string explicitly. If you need automatic resolution, use a package like [`geo-tz`](https://www.npmjs.com/package/geo-tz):

```typescript
import { find } from 'geo-tz';
const [timezone] = find(lat, lon);
```

## Locale system

All three locales are bundled and resolved at runtime:

```typescript
import { getLocaleTable, resolveName } from 'vpv-panchangam';

const table = getLocaleTable('ta');
console.log(table.nakshatras[0]); // "அஸ்வினி"

const name = resolveName(0, 'nakshatras', 'hi');
console.log(name); // "अश्विनी"
```

## Architecture

```
src/
├── index.ts               # Public barrel export
├── types.ts               # All TypeScript interfaces + error classes
├── locales/               # en, hi, ta locale tables
├── constants/             # Lookup tables (BAV rules, dashas, muhurta tables, etc.)
├── ephemeris/             # Swiss Ephemeris adapter (@swisseph/browser WASM wrapper)
├── calculations/          # Pure calculation modules
│   ├── bisection.ts       # Angular boundary search engine
│   ├── panchang.ts        # Tithi/nakshatra/yoga/karana index + sequence generators
│   ├── sunrise.ts         # Rise/set times + Udaya Lagna
│   ├── muhurta.ts         # Auspicious/inauspicious timing windows
│   ├── vargas.ts          # D1–D60 divisional charts
│   ├── dasha.ts           # Vimshottari dasha
│   ├── ashtakavarga.ts    # BAV + SAV
│   ├── placements.ts      # Special planetary placements
│   ├── jaimini.ts         # Chara karakas
│   ├── relationships.ts   # Planetary friendships
│   ├── aspects.ts         # Graha drishti
│   ├── kalsarpa.ts        # Kalsarpa yoga
│   ├── gowri.ts           # Gowri Panchangam
│   ├── hora.ts            # Planetary hora
│   ├── nalla-neram.ts     # Nalla Neram
│   ├── calendars.ts       # Multi-calendar conversions
│   ├── tyajyam/           # 10 tyajyam types
│   └── ganda-mula-ravi-yoga.ts
└── api/
    ├── get-panchang.ts    # computeDetailedPanchang() orchestration
    └── calculate.ts       # computeChart() orchestration
```

## Development

```bash
npm run build        # Compile TypeScript → dist/
npm test             # Run Vitest test suite
npm run lint         # ESLint
npm run format       # Prettier
npm run test:watch   # Watch mode
npm run test:drik    # Run offline Drik parity test harness
```

### DrikPanchang Parity

The panchang calculations reproduce DrikPanchang conventions as the library default, verified offline against committed reference fixtures.

**What is DrikPanchang-compatible:** calendar eras (Shaka/Vikram/Gujarati samvat + samvatsara names), amanta and purnimanta lunar month (derived from the last new moon), Kaliyuga year, paksha (from sunrise tithi), vara and karana spellings, all five muhurta/sandhya windows (Brahma, Pratah Sandhya, Vijaya, Godhuli, Sayahna Sandhya), varjyam and amrit kalam, dur muhurtam.

**Fixture capture workflow** (run once, not during `npm test`):
```bash
node scripts/capture-drik-fixtures.mjs   # ~90 s, requires internet
```
Captured fixtures are committed as JSON under `test/fixtures/drik/`. The parity test suite runs offline against those files:
```bash
npm run test:drik    # DRIK_PARITY=1 npx vitest run test/drik-parity.test.ts
```

**Moonrise/moonset:** The library evaluates moonrise and moonset within the panchang day `[sunrise, nextSunrise)` with the Moon's topocentric center at the geometric horizon (`alt0 = 0°`), matching DrikPanchang convention within 1 minute across all fixtures.

> **Note on Kelowna, BC (2026-11-09):** On 2026-11-09, drikpanchang.com rendered wall-clock times for Kelowna in PDT (UTC−7) even though Daylight Saving Time in British Columbia ended on 2026-11-01 (PST, UTC−8). The library's astronomical UTC instants are correct.


## License

MIT, aside from the bundled Swiss Ephemeris. `@swisseph/browser` (and the Swiss Ephemeris `swisseph.wasm` sidecar) is distributed under the [AGPL-3.0 license](https://www.gnu.org/licenses/agpl-3.0.html) by Astrodienst. If you use this package in a server or network service, the Swiss Ephemeris AGPL terms may apply to your distribution.
