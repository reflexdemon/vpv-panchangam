/**
 * computeDetailedPanchang() — public API entry point.
 */

import type { Locale, PanchangOptions, PanchangResponse } from "../types";
import { PanchangError } from "../types";
import { EphemerisService, SE } from "../ephemeris";
import { getLocaleTable } from "../locales";
import {
  tithiIndex,
  nakshatraIndex,
  yogaIndex,
  moonSignId,
  karanaHalfIndex,
  signIdFromLon,
  degreeInSign,
  formatDms,
  jdToIso,
  generateTithis,
  generateNakshatras,
  generateYogas,
  generateKaranas,
  generateMoonSigns,
  generateNakshatraPadas,
} from "../calculations/panchang";
import { findAngleTime } from "../calculations/bisection";
import { karanaName } from "../constants/panchang";
import {
  computeSolarTimes,
  computeDaySegments,
  generateUdayaLagna,
} from "../calculations/sunrise";
import {
  muhurtaWindows,
  rahuKalam,
  yamaganda,
  gulikaKalam,
  durMuhurtam,
  brahmaMuhurta,
  pratahSandhya,
  abhijitMuhurta,
  vijayMuhurta,
  godhuliMuhurta,
  sayahnaSandhya,
  nishitaMuhurta,
  varjyamWindow,
  varjyamWindow2,
  amritKalamWindow,
  sarvarthaSiddhiYoga,
  amritaSiddhiYoga,
  bhadraWindows,
} from "../calculations/muhurta";
import { VARJYAM_GHATIKAS_2 } from "../constants/muhurta";
import { computeGowri } from "../calculations/gowri";
import { computeHora } from "../calculations/hora";
import { computeNallaNeram } from "../calculations/nalla-neram";
import { computeTyajyam } from "../calculations/tyajyam";
import {
  computeCalendars,
  computeTamilCalendar,
  findLastSankranti,
} from "../calculations/calendars";
import { computeTarabalam } from "../calculations/tarabalam";
import { computeChandrabalam } from "../calculations/chandrabalam";
import {
  chandrashtamamSequenceFromMoonSigns,
} from "../calculations/chandrashtamam";
import {
  detectGandaMula,
  detectRaviYoga,
} from "../calculations/ganda-mula-ravi-yoga";
import {
  DISHA_SHOOL,
  RAHU_VASA,
  CHANDRA_VASA,
  TAMIL_MONTHS_BY_SIGN,
} from "../constants/calendars";
import { NAK_SPAN } from "../constants/panchang";
import {
  VAKYA_PANCHANGAM_RASI_NAMES,
  VAKYA_PANCHANGAM_NATCHATRAM_NAMES,
  formatSequenceText,
} from "../constants/vakya-panchangam";

// ─── Helpers ─────────────────────────────────────────────────────────────────

function todayDate(): string {
  return new Date().toISOString().slice(0, 10);
}

function dateToJdNoon(dateStr: string, ephe: EphemerisService): number {
  const [y, m, d] = dateStr.split("-").map(Number) as [number, number, number];
  return ephe.julday(y, m, d, 12.0);
}

/** Convert a JD to an ISO string in a given timezone. */
function jdToTzIso(jd: number, tz: string, ephe: EphemerisService): string {
  const [y, mo, d, hFrac] = ephe.revjul(jd);
  const h = Math.floor(hFrac);
  const mF = (hFrac - h) * 60;
  const min = Math.floor(mF);
  const sF = (mF - min) * 60;
  const sec = Math.floor(sF);
  const ms = Math.round((sF - sec) * 1000);
  const utc = new Date(Date.UTC(y, mo - 1, d, h, min, sec, ms));
  // Format in the target timezone
  return utc
    .toLocaleString("sv-SE", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
    .replace(" ", "T");
}

// ─── Main function ────────────────────────────────────────────────────────────

/**
 * Compute the full Drik Panchang for a date, location, and locale.
 *
 * @param date       YYYY-MM-DD (defaults to today)
 * @param latitude   Decimal degrees (defaults to 0)
 * @param longitude  Decimal degrees (defaults to 0)
 * @param timezone   IANA timezone (defaults to "UTC")
 * @param locale     Output locale (defaults to "en")
 * @param options    Optional computation options (ayanamsa, natalMoonRasiIndex)
 */
export async function computeDetailedPanchang(
  date?: string,
  latitude?: number,
  longitude?: number,
  timezone = "UTC",
  locale: Locale = "en",
  options: PanchangOptions = {},
): Promise<PanchangResponse> {
  const ephe = EphemerisService.getInstance();
  // Resolve the effective ayanamsa; default to lahiri so every call is explicit.
  const effectiveAyanamsa = options.ayanamsa ?? "lahiri";

  if (!ephe.initialized) {
    try {
      await ephe.init({ ayanamsa: effectiveAyanamsa });
    } catch (err) {
      throw new PanchangError(
        "EPHEMERIS_ERROR",
        `Ephemeris initialization failed: ${String(err)}`,
      );
    }
  }
  // Always apply the effective ayanamsa after init (covers concurrent-init
  // races where this call joined another caller's in-flight promise, and
  // ensures earlier computeChart calls do not leak their mode here).
  // For sayan, setAyanamsa is a no-op in the engine; tropical flag is handled
  // below by omitting FLG_SIDEREAL.
  if (effectiveAyanamsa !== "sayan") {
    ephe.setAyanamsa(effectiveAyanamsa);
  }

  // Validate inputs
  const dateStr = date ?? todayDate();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    throw new PanchangError("INVALID_DATE", `Invalid date format: ${dateStr}`);
  }
  const lat = latitude ?? 0;
  const lon = longitude ?? 0;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) {
    throw new PanchangError(
      "INVALID_LOCATION",
      `Invalid coordinates: ${lat}, ${lon}`,
    );
  }
  // Validate natalMoonRasiIndex when supplied
  if (options.natalMoonRasiIndex != null) {
    const idx = options.natalMoonRasiIndex;
    if (!Number.isInteger(idx) || idx < 1 || idx > 12) {
      throw new PanchangError(
        "INVALID_INPUT",
        `natalMoonRasiIndex must be an integer from 1 to 12, got: ${idx}`,
      );
    }
  }

  try {
    const table = getLocaleTable(locale);
    const jdNoon = dateToJdNoon(dateStr, ephe);
    // All panchang calculations use sidereal longitudes. The 'sayan' (tropical)
    // ayanamsa is not supported for panchang because the sequence generators,
    // nakshatra boundary searches, and calendar helpers all require sidereal
    // positions; a partial tropical flag on only the noon snapshot would produce
    // internally inconsistent output. 'sayan' is accepted without error but
    // the engine remains on its previously-set sidereal mode (lahiri by default).
    const flags = SE.FLG_SWIEPH | SE.FLG_SPEED | SE.FLG_SIDEREAL;

    // ── Sun & Moon positions at noon ──────────────────────────────────────────
    const sunPos = ephe.calcUt(jdNoon, SE.SUN, flags);
    const moonPos = ephe.calcUt(jdNoon, SE.MOON, flags);
    const sunLon = sunPos.lon;
    const moonLon = moonPos.lon;

    // ── Rise/set times ────────────────────────────────────────────────────────
    const solarTimes = computeSolarTimes(jdNoon, lat, lon, ephe);
    const sunriseJd = solarTimes.sunrise ?? jdNoon - 0.25;
    const sunsetJd = solarTimes.sunset ?? jdNoon + 0.25;
    const nextSunriseJd = solarTimes.nextSunrise ?? sunriseJd + 1;

    // Previous day's sunset — needed for brahma muhurta
    // (anchored to the night that ends at today's sunrise).
    const prevSolarTimes = computeSolarTimes(jdNoon - 1, lat, lon, ephe);
    const prevSunsetJd = prevSolarTimes.sunset ?? sunsetJd - 1;

    const sunriseIso =
      solarTimes.sunrise != null ? jdToIso(sunriseJd, ephe) : null;
    const sunsetIso =
      solarTimes.sunset != null ? jdToIso(sunsetJd, ephe) : null;
    const moonriseIso =
      solarTimes.moonrise != null ? jdToIso(solarTimes.moonrise, ephe) : null;
    const moonsetIso =
      solarTimes.moonset != null ? jdToIso(solarTimes.moonset, ephe) : null;
    const nextSunriseIso =
      solarTimes.nextSunrise != null ? jdToIso(nextSunriseJd, ephe) : null;

    const dayInfo = computeDaySegments(sunriseJd, sunsetJd, nextSunriseJd);

    // ── Weekday (ISO: 1=Mon, 7=Sun) ───────────────────────────────────────────
    const weekday = ephe.isoWeekday(jdNoon);

    // ── Vara ──────────────────────────────────────────────────────────────────
    const vara = {
      index: weekday,
      sanskrit: table.varas[weekday] ?? "",
      english: table.varaEnglish[weekday] ?? "",
    };

    // ── Window for sequence generation: sunrise to next sunrise ──────────────
    const winStart = sunriseJd;
    const winEnd = nextSunriseJd;

    // ── Tithis ────────────────────────────────────────────────────────────────
    const tithiSeq = generateTithis(
      winStart,
      winEnd,
      ephe,
      (i) => table.tithis[i] ?? `Tithi ${i}`,
    );
    const tithiNow = tithiSeq[0] ?? null;

    // ── Nakshatras ────────────────────────────────────────────────────────────
    const nakSeq = generateNakshatras(
      winStart,
      winEnd,
      ephe,
      (i) => table.nakshatras[i] ?? `Nak ${i}`,
    );
    // Annotate each nakshatra with its Vakya Panchangam name
    const nakSeqVp = nakSeq.map((n) => ({
      ...n,
      name_vakya_panchangam: VAKYA_PANCHANGAM_NATCHATRAM_NAMES[n.index] ?? n.name,
    }));
    const nakNow = nakSeqVp[0] ?? null;

    // ── Yogas ─────────────────────────────────────────────────────────────────
    const yogaSeq = generateYogas(
      winStart,
      winEnd,
      ephe,
      (i) => table.yogas[i] ?? `Yoga ${i}`,
    );
    const yogaNow = yogaSeq[0] ?? null;

    // ── Karanas ───────────────────────────────────────────────────────────────
    const karanaSeq = generateKaranas(winStart, winEnd, ephe);
    const karanaNow = karanaSeq[0] ?? null;

    // ── Moon signs ────────────────────────────────────────────────────────────
    const moonSignSeq = generateMoonSigns(
      winStart,
      winEnd,
      ephe,
      (i) => table.rashis[i] ?? "",
      (i) => table.rashis[i] ?? "",
    );
    const moonSignNow = moonSignSeq[0] ?? null;

    // ── Sun sign ──────────────────────────────────────────────────────────────
    const sunSignId = signIdFromLon(sunLon);
    const sunsign = {
      index: sunSignId,
      sign: table.signs[sunSignId - 1] ?? "",
      rashi: table.rashis[sunSignId - 1] ?? "",
      longitude: sunLon,
    };

    // ── Surya Nakshatra ───────────────────────────────────────────────────────
    const sunNakIdx = Math.floor((((sunLon % 360) + 360) % 360) / NAK_SPAN);
    const suryaNak = {
      index: sunNakIdx,
      name: table.nakshatras[sunNakIdx] ?? "",
      pada:
        Math.floor(
          ((((sunLon % 360) + 360) % 360) % NAK_SPAN) / (NAK_SPAN / 4),
        ) + 1,
      ends_at: null as string | null,
    };

    // Moon nakshatra padas
    const moonNakPadas = generateNakshatraPadas(
      winStart,
      winEnd,
      ephe,
      (i) => table.nakshatras[i] ?? "",
    );

    // ── Paksha ───────────────────────────────────────────────────────────────
    const noonTithiIdx = tithiIndex(sunLon, moonLon);
    const tIdx = tithiNow?.index ?? noonTithiIdx;
    const paksha = tIdx <= 15 ? "Shukla Paksha" : "Krishna Paksha";

    // ── Muhurta windows ───────────────────────────────────────────────────────
    const brahma = brahmaMuhurta(prevSunsetJd, sunriseJd, ephe);
    const pratah = pratahSandhya(sunriseJd, sunsetJd, nextSunriseJd, ephe);
    const abhijit = abhijitMuhurta(
      sunriseJd,
      sunsetJd,
      nextSunriseJd,
      weekday,
      ephe,
    );
    const vijay = vijayMuhurta(sunriseJd, sunsetJd, nextSunriseJd, ephe);
    const godhuli = godhuliMuhurta(sunsetJd, nextSunriseJd, ephe);
    const sayahna = sayahnaSandhya(sunriseJd, sunsetJd, nextSunriseJd, ephe);
    const nishita = nishitaMuhurta(sunriseJd, sunsetJd, nextSunriseJd, ephe);

    // Varjyam + Amrit from nakshatra sequence.
    //
    // For the first nakshatra in the sequence, `starts_at` is set to `winStart`
    // (sunrise) by the generator, not the true nakshatra start. We find the true
    // start by bisecting backwards so the offset table anchors correctly.
    const varjyamWins: import("../types").TimeWindow[] = [];
    const amritWins: import("../types").TimeWindow[] = [];

    // Day boundary for membership filter: a window belongs to this day if its
    // START falls within [sunriseJd, nextSunriseJd). Windows that begin before
    // sunrise are excluded even if they overlap it — drik's behaviour.
    const inDay = (w: { start: string; end: string }): boolean => {
      const ws = new Date(w.start).getTime();
      const sunriseMs = (sunriseJd - 2440587.5) * 86400000;
      const nextSunriseMs = (nextSunriseJd - 2440587.5) * 86400000;
      return ws >= sunriseMs && ws < nextSunriseMs;
    };

    for (let ni = 0; ni < nakSeqVp.length; ni++) {
      const nak = nakSeqVp[ni]!;
      const isFirst = ni === 0;
      const isLast = ni === nakSeqVp.length - 1;

      // Find true nakshatra start.
      // For the first entry, starts_at == winStart (sunrise) — not the real start.
      // Bisect backwards up to 1.5 days from nak_end to find the true start.
      let nakStartJd: number;
      if (isFirst) {
        const nakEndJd0 =
          new Date(nak.ends_at).getTime() / 86400000 + 2440587.5;
        const targetLon = (nak.index * NAK_SPAN + 360) % 360;
        const found = findAngleTime(
          nakEndJd0 - 1.5,
          nakEndJd0 - 0.01,
          targetLon,
          (jd) => {
            const lon = ephe.calcUt(
              jd,
              SE.MOON,
              SE.FLG_SWIEPH | SE.FLG_SPEED | SE.FLG_SIDEREAL,
            ).lon;
            return ((lon % 360) + 360) % 360;
          },
        );
        nakStartJd = found ?? nakEndJd0 - 1;
      } else {
        nakStartJd =
          new Date(nak.starts_at ?? nak.ends_at).getTime() / 86400000 +
          2440587.5;
      }

      // Find true nakshatra end.
      // For the last entry, ends_at == winEnd (next sunrise) — not the real end.
      // Bisect forward up to 1.5 days from nak_start to find the true end.
      let nakEndJd: number;
      if (isLast) {
        const nextNakTargetLon = ((nak.index + 1) % 27) * NAK_SPAN;
        const lo = nakStartJd + 0.01;
        const hi = nakStartJd + 1.5;
        const found = findAngleTime(lo, hi, nextNakTargetLon, (jd) => {
          const lon = ephe.calcUt(
            jd,
            SE.MOON,
            SE.FLG_SWIEPH | SE.FLG_SPEED | SE.FLG_SIDEREAL,
          ).lon;
          return ((lon % 360) + 360) % 360;
        });
        nakEndJd = found ?? nakStartJd + 1;
      } else {
        nakEndJd = new Date(nak.ends_at).getTime() / 86400000 + 2440587.5;
      }

      const w = varjyamWindow(nak.index, nakStartJd, nakEndJd, ephe);
      if (w && inDay(w)) varjyamWins.push(w);
      // Second varjyam window for nakshatras that have one (e.g. Mula)
      const gh2 = VARJYAM_GHATIKAS_2[nak.index];
      if (gh2 != null) {
        const w2 = varjyamWindow2(gh2, nak.index, nakStartJd, nakEndJd, ephe);
        if (w2 && inDay(w2)) varjyamWins.push(w2);
      }
      const a = amritKalamWindow(nak.index, nakStartJd, nakEndJd, ephe);
      if (a && inDay(a)) amritWins.push(a);
    }

    // Siddhi Yogas
    const curNakIdx = nakNow?.index ?? 0;
    const sarvarthaWins: import("../types").TimeWindow[] = [];
    const amritaSiddhiWins: import("../types").TimeWindow[] = [];
    const sv = sarvarthaSiddhiYoga(
      sunriseJd,
      sunsetJd,
      weekday,
      curNakIdx,
      ephe,
    );
    if (sv) sarvarthaWins.push(sv);
    const as = amritaSiddhiYoga(sunriseJd, sunsetJd, weekday, curNakIdx, ephe);
    if (as) amritaSiddhiWins.push(as);

    // Inauspicious timings
    const rahuWin = rahuKalam(sunriseJd, sunsetJd, weekday, ephe);
    const yamaWin = yamaganda(sunriseJd, sunsetJd, weekday, ephe);
    const gulikaWin = gulikaKalam(sunriseJd, sunsetJd, weekday, ephe);
    const durWins = durMuhurtam(
      sunriseJd,
      sunsetJd,
      nextSunriseJd,
      weekday,
      ephe,
    );
    const bhadraWins = bhadraWindows(karanaSeq);

    // Madhyahna (midday)
    const madhyahnaJd = sunriseJd + (sunsetJd - sunriseJd) / 2;

    // ── Udaya Lagna ───────────────────────────────────────────────────────────
    const udayaLagna = generateUdayaLagna(
      sunriseJd,
      nextSunriseJd,
      lat,
      lon,
      ephe,
      (id) => table.signs[id - 1] ?? "",
      (id) => table.rashis[id - 1] ?? "",
    );

    // ── Gowri + Hora + Nalla Neram ────────────────────────────────────────────
    const gowri = computeGowri(
      sunriseJd,
      sunsetJd,
      nextSunriseJd,
      weekday,
      ephe,
    );
    const hora = computeHora(sunriseJd, sunsetJd, nextSunriseJd, weekday, ephe);
    const inauspiciousWins = [
      ...(rahuWin ? [rahuWin] : []),
      ...(yamaWin ? [yamaWin] : []),
      ...(gulikaWin ? [gulikaWin] : []),
    ];
    const allHoras = [...hora.day, ...hora.night];
    const nallaNeramWins = computeNallaNeram(allHoras, inauspiciousWins);

    // ── Calendars ──────────────────────────────────────────────────────────────
    const calInfo = computeCalendars(
      jdNoon,
      sunLon,
      moonLon,
      noonTithiIdx,
      sunriseJd,
      ephe,
      table.samvatsaras,
    );

    // Sun sign start JD (last Mesha/current sign sankranti)
    const sunSignStartJd = findLastSankranti(jdNoon, sunSignId, ephe);

    // ── Tamil Calendar ────────────────────────────────────────────────────────
    const taTable = locale === "ta" ? table : getLocaleTable("ta");
    let tamilCal: import("../types").TamilCalendar | null = null;
    try {
      tamilCal = computeTamilCalendar(
        jdNoon,
        sunSignId,
        sunSignStartJd,
        weekday,
        ephe,
        TAMIL_MONTHS_BY_SIGN,
        table.samvatsaras,
        taTable.samvatsaras,
      );
    } catch {
      /* non-critical */
    }

    // ── Tarabalam + Chandrabalam ───────────────────────────────────────────────
    // Tarabalam defaults to Rohini (3) when no birth data is provided.
    // Chandrabalam returns empty good_rashis when no natal rasi is supplied
    // (backward-compatible non-null; pass natalMoonRasiIndex for a real result).
    const tarabalam = computeTarabalam(3, (i) => table.nakshatras[i] ?? "");
    const chandrabalam = computeChandrabalam(
      options.natalMoonRasiIndex ?? 0,
      (i) => table.rashis[i] ?? "",
    );
    // When index is 0 (no natal data), force empty list rather than wrong offsets
    if (!options.natalMoonRasiIndex) {
      (chandrabalam as { good_rashis: unknown[] }).good_rashis = [];
    }

    // ── Chandrashtamam (transit — 8th rasi from Moon) ─────────────────────────
    const chandrashtamamResult = chandrashtamamSequenceFromMoonSigns(
      moonSignSeq,
      (idx) => table.rashis[idx - 1] ?? "",
      (idx) => VAKYA_PANCHANGAM_RASI_NAMES[idx] ?? "",
      (idx) => taTable.rashis[idx - 1] ?? "",
    );
    const chandrashtamamTextIst =
      chandrashtamamResult.sequence.length > 0
        ? formatSequenceText(
            chandrashtamamResult.sequence.map((e) => ({
              name: e.name_vakya_panchangam,
              ends_at: e.ends_at,
            })),
            jdToIso(nextSunriseJd, ephe),
          )
        : null;

    // ── Natchatram IST display text ───────────────────────────────────────────
    const natchatramTextIst =
      nakSeqVp.length > 0
        ? formatSequenceText(
            nakSeqVp.map((n) => ({
              name: n.name_vakya_panchangam ?? n.name,
              ends_at: n.ends_at,
            })),
            jdToIso(nextSunriseJd, ephe),
          )
        : null;

    // ── Tyajyam ───────────────────────────────────────────────────────────────
    const jupiterPos = ephe.calcUt(jdNoon, SE.JUPITER, flags);
    const venusPos = ephe.calcUt(jdNoon, SE.VENUS, flags);
    const tyajyam = computeTyajyam({
      nakshatras: nakSeqVp,
      tithis: tithiSeq,
      karanas: karanaSeq,
      sunriseIso: sunriseIso ?? jdToIso(sunriseJd, ephe),
      sunsetIso: sunsetIso ?? jdToIso(sunsetJd, ephe),
      weekday,
      gowri,
      lagnas: udayaLagna,
      signNames: table.signs,
      jupiterLon: jupiterPos.lon,
      venusLon: venusPos.lon,
      venusRetro: venusPos.speed < 0,
      sunLon,
      eclipseWins: [],
      tamilMonthEn: tamilCal?.tamil_month.en ?? "",
    });

    // ── Ganda Mula + Ravi Yoga ────────────────────────────────────────────────
    const gandaMula = detectGandaMula(nakSeqVp);
    const raviYoga = detectRaviYoga(
      sunNakIdx,
      weekday,
      sunriseIso ?? jdToIso(sunriseJd, ephe),
      sunsetIso ?? jdToIso(sunsetJd, ephe),
    );

    // ── Shool / Vasa ──────────────────────────────────────────────────────────
    const moonSignId2 = moonSignNow?.index ?? 1;
    const shoolVasa = {
      disha_shool: DISHA_SHOOL[weekday] ?? "",
      rahu_vasa: RAHU_VASA[weekday] ?? "",
      chandra_vasa: CHANDRA_VASA[moonSignId2] ?? "",
    };

    // ── Assemble response ─────────────────────────────────────────────────────
    return {
      date: dateStr,
      location: { latitude: lat, longitude: lon, timezone },
      sun_moon: {
        sunrise: sunriseIso,
        sunset: sunsetIso,
        moonrise: moonriseIso,
        moonset: moonsetIso,
        next_sunrise: nextSunriseIso,
        dinaman_hours: dayInfo.dinamanHours,
        ratriman_hours: dayInfo.ratrimanHours,
        madhyahna: jdToIso(madhyahnaJd, ephe),
      },
      vara,
      panchang: {
        tithi: tithiNow,
        tithi_sequence: tithiSeq,
        nakshatra: nakNow,
        nakshatra_sequence: nakSeqVp,
        natchatram_text_ist: natchatramTextIst,
        yoga: yogaNow,
        yoga_sequence: yogaSeq,
        karana: karanaNow,
        karana_sequence: karanaSeq,
        paksha,
      },
      rashi_nakshatra: {
        moonsign: moonSignNow,
        moonsign_sequence: moonSignSeq,
        sunsign,
        surya_nakshatra: suryaNak,
        moon_nakshatra_padas: moonNakPadas,
      },
      lunar_month: {
        samvatsara_shaka: calInfo.samvatsaraShaka,
        samvatsara_vikram: calInfo.samvatsaraVikram,
        vikram_samvat: calInfo.vikramSamvat,
        shaka_samvat: calInfo.shaka,
        gujarati_samvat: calInfo.gujaratiSamvat,
        chandramasa_amanta: calInfo.chandramasaAmanta,
        chandramasa_purnimanta: calInfo.chandramasaPurnimanta,
        paksha,
        pravishte_day: calInfo.pravishteDays,
        nirayana_solar_month: calInfo.niraayanaSolarMonth,
      },
      ritu_ayana: {
        drik_ritu: calInfo.drikRitu,
        drik_ayana: calInfo.drikAyana,
        vedic_ritu: calInfo.vedicRitu,
        vedic_ayana: calInfo.vedicAyana,
      },
      auspicious_timings: {
        brahma_muhurta: brahma,
        pratah_sandhya: pratah,
        abhijit: abhijit,
        vijay_muhurta: vijay,
        godhuli_muhurta: godhuli,
        sayahna_sandhya: sayahna,
        nishita_muhurta: nishita,
        amrit_kalam: amritWins,
        sarvartha_siddhi_yoga: sarvarthaWins,
        amrita_siddhi_yoga: amritaSiddhiWins,
      },
      inauspicious_timings: {
        rahu_kalam: rahuWin,
        yamaganda: yamaWin,
        gulika_kalam: gulikaWin,
        dur_muhurtam: durWins,
        bhadra: bhadraWins,
        varjyam: varjyamWins,
      },
      udaya_lagna: udayaLagna,
      chandrashtamam: chandrashtamamResult.current ?? null,
      chandrashtamam_sequence: chandrashtamamResult.sequence,
      chandrashtamam_text_ist: chandrashtamamTextIst,
      chandrabalam,
      tarabalam,
      shool_vasa: shoolVasa,
      yogas_extra: {
        ganda_mula: gandaMula,
        ravi_yoga: raviYoga,
      },
      gowri_panchang: gowri,
      hora,
      tyajyam,
      nalla_neram: nallaNeramWins,
      tamil_calendar: tamilCal,
      calendars: {
        kali_year: calInfo.kaliYear,
        kali_ahargana_days: calInfo.kaliAhargana,
        julian_day: calInfo.julianDay,
        modified_julian_day: calInfo.modifiedJulianDay,
        rata_die: calInfo.rataDie,
        ayanamsha_lahiri: calInfo.ayanamshaLahiri,
        national_civil_date: {
          month: calInfo.nationalCivilDate.month,
          day: calInfo.nationalCivilDate.day,
          shaka_year: calInfo.nationalCivilDate.shakaYear,
        },
        national_nirayana_date: {
          month: calInfo.nationalNirayanaDate.month,
          day: calInfo.nationalNirayanaDate.day,
          shaka_year: calInfo.nationalNirayanaDate.shakaYear,
        },
      },
    };
  } catch (err) {
    if (err instanceof PanchangError) throw err;
    throw new PanchangError("CALCULATION_FAILED", String(err));
  }
}
