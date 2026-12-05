import { describe, expect, it } from "vitest";
import { BIOMES, CAPABILITIES, LANDMARKS } from "../../world";
import { LOCALES, detectLocale, isLocale, messagesFor, type Messages } from "./index";

/** Every string a catalog yields, including the ones produced by functions. */
function allText(m: Messages): string[] {
  return [
    ...CAPABILITIES.map((c) => m.capability[c]),
    m.pilgrimsWake,
    m.gearRequirement(3, "locked"),
    m.gearRequirement(3, "unlocked"),
    ...BIOMES.map((b) => m.terrain[b]),
    ...LANDMARKS.map((l) => m.landmarkNames[l.id] ?? ""),
    m.blocked("X", "Y"),
    m.landmarksRestored(7),
    ...Object.values(m.notebook).filter((v): v is string => typeof v === "string"),
    ...Object.values(m.backpack),
    m.completion.title,
    m.completion.summary(LANDMARKS.length),
    m.completion.resume,
    ...Object.values(m.welcome),
    ...Object.values(m.gearReveal).flatMap(Object.values),
    m.promptRestore,
    ...Object.values(m.crash),
    ...Object.values(m.saveNotice),
    ...Object.values(m.controls).flatMap((v) => (typeof v === "string" ? [v] : Object.values(v))),
    m.promptRestoreLandmark,
    m.promptSkip,
    ...Object.values(m.map).flatMap((v) => typeof v === "string" ? [v] : Object.values(v)),
    m.mapNeeds("X"),
    ...Object.values(m.settings).flat().filter((v): v is string => typeof v === "string"),
    ...m.settings.controlGroups.flatMap((g) => [g.title, ...g.rows.map((r) => r[0])]),
    ...m.settings.photoGroups.flatMap((g) => [g.title, ...g.rows.map((r) => r[0])]),
    ...Object.values(m.title).filter((v): v is string => typeof v === "string"),
    ...m.title.creditsLines,
    ...m.title.creditNotices,
    m.title.continueDetail("quiet-heron-1234", 7),
    m.title.confirmDelete("quiet-heron-1234"),
    m.title.playtime(1, 25),
    m.title.playtime(0, 0),
    m.title.saveSummary("quiet-heron-1234", 7),
    m.monuments.promptRead,
    m.monuments.promptWorn,
    ...Object.values(m.monuments.kind),
    m.monuments.inscription,
    m.monuments.box,
    m.monuments.boxOpen,
    m.monuments.progress(3, 1000),
    m.monuments.empty,
    m.monuments.newer,
    m.monuments.older,
    m.monuments.close,
    m.monuments.loading,
  ];
}

describe("i18n", () => {
  it("names every landmark in every language, and the Japanese uses Japanese script", () => {
    for (const l of LANDMARKS) {
      expect(messagesFor("en").landmarkNames[l.id], l.id).toBeTruthy();
      expect(messagesFor("ja").landmarkNames[l.id], l.id).toMatch(/[\u3040-\u30ff\u4e00-\u9fff]/);
    }
  });

  it("has the same number of strings in every language, none empty", () => {
    const counts = LOCALES.map((l) => allText(messagesFor(l)).length);
    expect(new Set(counts).size).toBe(1);
    for (const l of LOCALES) for (const s of allText(messagesFor(l))) expect(s.trim()).not.toBe("");
  });

  it("keeps the values that are inserted into sentences", () => {
    for (const l of LOCALES) {
      const m = messagesFor(l);
      // Lower case: English lower-cases the capability mid-sentence.
      expect(m.blocked("qq", "zz")).toContain("qq");
      expect(m.blocked("qq", "zz")).toContain("zz");
      expect(m.landmarksRestored(42)).toContain("42");
      for (const status of ["locked", "unlocked"] as const) {
        expect(m.gearRequirement(39, status)).toContain("39");
      }
    }
  });

  it("actually translates Japanese rather than repeating English", () => {
    const en = allText(messagesFor("en"));
    const ja = allText(messagesFor("ja"));
    const same = ja.filter((s, i) => s === en[i]);
    expect(same).toEqual([]);
    for (const s of ja) expect(s).toMatch(/[぀-ヿ一-鿿]/);
  });

  it("gives every act prompt a device placeholder", () => {
    for (const locale of LOCALES) {
      const m = messagesFor(locale);
      for (const text of [m.promptRestore, m.promptRestoreLandmark, m.promptSkip, m.monuments.promptRead, m.railway.board]) {
        expect(text).toContain("{act}");
      }
    }
  });

  it("detects the language from the browser's preference order", () => {
    expect(detectLocale(["ja-JP", "en-US"])).toBe("ja");
    expect(detectLocale(["fr-FR", "ja"])).toBe("ja");
    expect(detectLocale(["en-GB"])).toBe("en");
    expect(detectLocale(["de", "fr"])).toBe("en");
    expect(detectLocale([])).toBe("en");
  });

  it("recognises only supported locales", () => {
    expect(isLocale("ja")).toBe(true);
    expect(isLocale("fr")).toBe(false);
    expect(isLocale(3)).toBe(false);
  });
});
