import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { buildPreview } from "./preview";
import { generateWorkout, type LibraryExercise } from "./generate";
import { parseRequest } from "./parse";

const rows = JSON.parse(readFileSync("supabase/data/exercise-library.json", "utf8")) as Omit<LibraryExercise, "id">[];
const library: LibraryExercise[] = rows.map((r, i) => ({ ...r, id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}` }));

describe("parseRequest", () => {
  it("reads English requests", () => {
    const s = parseRequest("60-minute lower-body power session for a U19 footballer, MD-2. No barbell.");
    expect(s).toMatchObject({ focus: "power", region: "lower", minutes: 60, language: "en" });
    expect(s.banned).toContain("barbell");
  });
  it("reads dumbbells only and injury areas", () => {
    expect(parseRequest("45-minute upper-body strength session, dumbbells only").only).toEqual(["dumbbell"]);
    const r = parseRequest("Return-to-play lower-body session after a hamstring strain, conservative");
    expect(r.focus).toBe("rehab");
    expect(r.avoid).toContain("hamstring");
    expect(r.lowFatigue).toBe(true);
  });
  it("reads Hebrew requests", () => {
    const s = parseRequest("אימון כוח פלג גוף תחתון 45 דקות ללא מוט");
    expect(s).toMatchObject({ focus: "strength", region: "lower", minutes: 45, language: "he" });
    expect(s.banned).toContain("barbell");
    expect(parseRequest("שיקום אחרי פציעה בירך אחורית").avoid).toContain("hamstring");
  });
});

describe("generateWorkout", () => {
  const ask = (text: string, seed = 0) => generateWorkout(text, library, seed);

  it("is deterministic and varies with the seed", () => {
    expect(ask("Lower body strength 60 min")).toEqual(ask("Lower body strength 60 min"));
    expect(ask("Lower body strength 60 min", 1)).not.toEqual(ask("Lower body strength 60 min", 2));
  });
  it("only uses library exercises and passes buildPreview untouched", () => {
    for (const text of ["Lower body power 60 min", "Speed and agility 45 min", "Core 30 min", "Mobility session", "אימון כוח 60 דקות", "Pre-match activation, 25 minutes, low fatigue"]) {
      const g = ask(text)!;
      const preview = buildPreview(g, library)!;
      expect(preview.matched).toBe(preview.suggested);
      expect(preview.blocks.length).toBeGreaterThan(0);
    }
  });
  it("respects equipment rules", () => {
    const names = new Map(library.map((l) => [l.name, l]));
    const g = ask("Upper body strength, dumbbells only")!;
    for (const b of g.blocks) for (const e of b.exercises) {
      const gear = names.get(e.name)!.equipment ?? [];
      expect(gear.every((x) => x === "bodyweight" || x === "dumbbell")).toBe(true);
    }
    const nb = ask("Lower body strength, no barbell")!;
    for (const b of nb.blocks) for (const e of b.exercises) expect(names.get(e.name)!.equipment ?? []).not.toContain("barbell");
  });
  describe("content checks from the external audit", () => {
    const byName = new Map(library.map((l) => [l.name, l]));
    const UPPER_ONLY = ["neck", "elbow", "forearm", "biceps", "triceps", "shoulders", "shoulder", "rotator cuff", "chest", "lats", "upper back"];
    it("a leg session warms up the legs (or the whole body), never the neck or elbows", () => {
      for (const text of ["Lower body strength 60 min", "אימון רגליים 45 דקות", "Leg day 60 minutes"]) {
        for (const seed of [0, 1, 2, 3]) {
          const g = generateWorkout(text, library, seed)!;
          const warm = g.blocks.find((b) => b.section === "warmup");
          expect(warm, text).toBeTruthy();
          for (const e of warm!.exercises) {
            const muscles = byName.get(e.name)!.primary_muscles ?? [];
            expect(muscles.length && muscles.every((m) => UPPER_ONLY.includes(m)), `${text}: ${e.name}`).toBeFalsy();
          }
        }
      }
    });
    it("the library has general warm-up exercises", () => {
      expect(library.filter((e) => e.category === "warmup").length).toBeGreaterThanOrEqual(8);
    });
    it("shoulder rehab has no post-op knee exercises", () => {
      for (const text of ["Shoulder rehab session", "שיקום כתף", "Return to play after a shoulder injury"]) {
        for (const seed of [0, 1, 2, 3]) {
          const g = generateWorkout(text, library, seed)!;
          for (const b of g.blocks) for (const e of b.exercises) expect(byName.get(e.name)!.movement_pattern ?? "", `${text}: ${e.name}`).not.toMatch(/knee/i);
        }
      }
    });
    it("a beginner jump session has jumps", () => {
      for (const text of ["Plyometrics for beginners, 30 minutes", "אימון קפיצות למתחילים"]) {
        const g = generateWorkout(text, library)!;
        expect(g.blocks.find((b) => b.section === "plyometrics")?.exercises.length, text).toBeGreaterThan(0);
      }
    });
    it("says so when a planned part has no fitting exercise", () => {
      const noBeginnerJumps = library.filter((e) => !(e.category === "plyometrics" && e.difficulty === "beginner"));
      const en = generateWorkout("Plyometrics for beginners, 30 minutes", noBeginnerJumps)!;
      expect(en.blocks.map((b) => b.section)).not.toContain("plyometrics");
      expect(en.understood.join(" ")).toMatch(/No jumps \(plyometrics\) exercise/);
      const he = generateWorkout("אימון קפיצות למתחילים", noBeginnerJumps)!;
      expect(he.understood.join(" ")).toMatch(/אין בספרייה תרגיל קפיצות/);
    });
    it("a no-equipment session has no weighted or barbell exercises", () => {
      for (const name of ["Conventional Deadlifts", "Weighted Push-Ups", "Weighted Countermovement Jump", "Single Leg Weighted Hip Thrust"]) {
        expect(byName.get(name)!.equipment, name).not.toEqual(["bodyweight"]);
      }
      for (const text of ["Full body strength, no equipment, 60 min", "אימון כוח בלי ציוד"]) {
        for (const seed of [0, 1, 2]) {
          const g = generateWorkout(text, library, seed)!;
          for (const b of g.blocks) for (const e of b.exercises) {
            const gear = byName.get(e.name)!.equipment ?? [];
            expect(gear.every((x) => x === "bodyweight" || x === "none"), `${text}: ${e.name}`).toBe(true);
          }
        }
      }
    });
    it("chest flys are chest exercises, not shoulder", () => {
      for (const name of ["DB Fly", "Incline DB Fly", "Machine Flys"]) {
        expect(byName.get(name)!.primary_muscles).toContain("chest");
        expect(byName.get(name)!.movement_pattern).not.toMatch(/shoulder/i);
      }
    });
  });
  it("keeps jumps and sprints out of a return-to-play session", () => {
    const g = ask("Return-to-play after a knee injury")!;
    expect(g.blocks.map((b) => b.section)).not.toContain("plyometrics");
    expect(g.blocks.map((b) => b.section)).not.toContain("sprint");
  });
  it("never repeats an exercise and caps block size", () => {
    const g = ask("Full body strength 90 minutes")!;
    const all = g.blocks.flatMap((b) => b.exercises.map((e) => e.name));
    expect(new Set(all).size).toBe(all.length);
    for (const b of g.blocks) expect(b.exercises.length).toBeLessThanOrEqual(8);
  });
  it("titles in the language of the request", () => {
    expect(ask("אימון כוח 60 דקות")!.title).toContain("אימון כוח");
    expect(ask("Strength 60 min")!.title).toContain("Strength session");
  });
  it("never trains an area the coach said to avoid, even after an injury", () => {
    const byName = new Map(library.map((l) => [l.name, l]));
    const kneeLoad = (name: string) => {
      const e = byName.get(name)!;
      const pattern = (e.movement_pattern ?? "").toLowerCase();
      return (e.primary_muscles ?? []).includes("knee") || ["squat", "lunge", "jump", "knee"].some((p) => pattern.includes(p));
    };
    for (const text of ["אימון רגליים אחרי פציעה, להימנע מהברך", "Leg session after an injury, avoid the knee", "Lower body strength 45 min without loading the knees"]) {
      for (const seed of [0, 1, 2]) {
        const g = ask(text, seed);
        const names = (g?.blocks ?? []).flatMap((b) => b.exercises.map((e) => e.name));
        expect(names.filter(kneeLoad), `${text} (seed ${seed})`).toEqual([]);
      }
    }
  });
  it("tells the coach what it understood", () => {
    expect(ask("אימון רגליים אחרי פציעה, להימנע מהברך")!.understood[0]).toBe("נמנע לגמרי מ: ברך");
    expect(ask("Lower body strength, no barbell")!.understood).toContain("No equipment: barbell");
  });
});

describe("parseRequest word matching", () => {
  it("matches whole words, not fragments", () => {
    expect(parseRequest("אימון בעצימות גבוהה ללא ציוד").avoid).not.toContain("back");
    expect(parseRequest("אימון כוח עם משקל חופשי").lowFatigue).toBe(false);
    expect(parseRequest("אימון קל לפני משחק").lowFatigue).toBe(true);
    expect(parseRequest("Lower body session, give feedback after").avoid).not.toContain("back");
  });
  it("reads avoid phrases with Hebrew prefixes", () => {
    expect(parseRequest("אימון רגליים ולהימנע מהברך").exclude).toEqual(["knee"]);
    expect(parseRequest("אימון בלי עומס על הכתפיים").exclude).toEqual(["shoulder"]);
    expect(parseRequest("Return to play after a hamstring strain").exclude).toEqual([]);
  });
});

describe("medical conditions and age", () => {
  const ask = (text: string, seed = 0) => generateWorkout(text, library, seed);

  it("does not build a session when a medical condition is named", () => {
    for (const text of ["Strength session for a client with high blood pressure", "אימון כוח למתאמן עם לחץ דם גבוה", "Workout for a pregnant woman, 45 min", "אימון לאישה בהריון", "Session after a concussion"]) {
      expect(parseRequest(text).conditions.length, text).toBeGreaterThan(0);
      expect(ask(text), text).toBeNull();
    }
    expect(parseRequest("אימון בעצימות גבוהה, 60 דקות").conditions).toEqual([]);
  });

  it("reads the age and keeps under-16s at beginner level without barbell or Olympic lifts", () => {
    expect(parseRequest("אימון כוח לבן 14").age).toBe(14);
    expect(parseRequest("Strength session for a 14-year-old").age).toBe(14);
    expect(parseRequest("U15 speed session").age).toBe(14);
    expect(parseRequest("Strength for a 30 year old").youth).toBe(false);
    const byName = new Map(library.map((l) => [l.name, l]));
    for (const text of ["אימון כוח לבן 14", "Lower body strength 60 min for a 14 year old"]) {
      for (const seed of [0, 1, 2]) {
        for (const e of ask(text, seed)!.blocks.flatMap((b) => b.exercises)) {
          const lib = byName.get(e.name)!;
          expect(lib.equipment ?? [], e.name).not.toContain("barbell");
          expect(lib.category).not.toBe("olympic");
          expect(lib.difficulty ?? "beginner", e.name).toBe("beginner");
        }
      }
    }
  });
});
