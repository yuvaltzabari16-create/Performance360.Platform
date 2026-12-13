import { type ExerciseCategory, type SessionSection } from "@/lib/catalog";
import { parseRequest, type Area, type Focus, type Level, type WorkoutSpec } from "./parse";
import { prescribe } from "./prescribe";

/**
 * Rule-based session builder. Picks exercises from the coach's own library by category, region,
 * level, equipment and body-area rules, then prescribes sets/reps/rest from fixed templates.
 * Same request + same seed always gives the same session. Output feeds `buildPreview`, which
 * re-checks every name against the library, so nothing outside it can reach a session.
 */

export interface LibraryExercise {
  id: string;
  name: string;
  category: string;
  movement_pattern?: string | null;
  primary_muscles?: string[] | null;
  equipment?: string[] | null;
  difficulty?: string | null;
}

interface BlockPlan { section: SessionSection; cats: ExerciseCategory[]; fallback?: ExerciseCategory[]; weight: number; region?: boolean }

const WARM: ExerciseCategory[] = ["warmup", "mobility", "stability"];
const COOL: ExerciseCategory[] = ["recovery", "mobility"];

const PLANS: Record<Focus, BlockPlan[]> = {
  strength: [
    { section: "warmup", cats: WARM, weight: 2 },
    { section: "strength", cats: ["strength"], weight: 5, region: true },
    { section: "core", cats: ["core"], weight: 2 },
    { section: "cooldown", cats: COOL, weight: 1 },
  ],
  power: [
    { section: "warmup", cats: WARM, weight: 2 },
    { section: "plyometrics", cats: ["plyometrics"], weight: 3, region: true },
    { section: "power", cats: ["power", "olympic"], fallback: ["strength"], weight: 3, region: true },
    { section: "core", cats: ["core"], weight: 1 },
    { section: "cooldown", cats: COOL, weight: 1 },
  ],
  speed: [
    { section: "warmup", cats: WARM, weight: 2 },
    { section: "sprint", cats: ["sprint", "acceleration", "max_velocity"], fallback: ["plyometrics"], weight: 3 },
    { section: "cod", cats: ["cod", "deceleration"], weight: 3 },
    { section: "core", cats: ["core"], weight: 1 },
    { section: "cooldown", cats: COOL, weight: 1 },
  ],
  plyometrics: [
    { section: "warmup", cats: WARM, weight: 2 },
    { section: "plyometrics", cats: ["plyometrics"], weight: 5, region: true },
    { section: "core", cats: ["core"], weight: 1 },
    { section: "cooldown", cats: COOL, weight: 1 },
  ],
  mobility: [
    { section: "mobility", cats: ["mobility"], weight: 6 },
    { section: "activation", cats: ["stability"], weight: 2 },
    { section: "recovery", cats: ["recovery", "mobility"], weight: 1 },
  ],
  core: [
    { section: "warmup", cats: WARM, weight: 2 },
    { section: "core", cats: ["core"], weight: 6 },
    { section: "activation", cats: ["stability"], weight: 2 },
    { section: "cooldown", cats: COOL, weight: 1 },
  ],
  conditioning: [
    { section: "warmup", cats: WARM, weight: 2 },
    { section: "conditioning", cats: ["conditioning"], fallback: ["cod", "plyometrics"], weight: 4 },
    { section: "core", cats: ["core"], weight: 2 },
    { section: "cooldown", cats: COOL, weight: 1 },
  ],
  rehab: [
    { section: "activation", cats: ["rehab", "stability"], weight: 4, region: true },
    { section: "strength", cats: ["rehab", "strength"], weight: 3, region: true },
    { section: "core", cats: ["core"], weight: 2 },
    { section: "mobility", cats: ["mobility"], weight: 2 },
  ],
  activation: [
    { section: "warmup", cats: WARM, weight: 3 },
    { section: "activation", cats: ["stability", "core"], weight: 2 },
    { section: "plyometrics", cats: ["plyometrics"], weight: 2, region: true },
  ],
  general: [
    { section: "warmup", cats: WARM, weight: 2 },
    { section: "strength", cats: ["strength"], weight: 4, region: true },
    { section: "plyometrics", cats: ["plyometrics"], weight: 1, region: true },
    { section: "core", cats: ["core"], weight: 2 },
    { section: "cooldown", cats: COOL, weight: 1 },
  ],
};

const LOWER = ["quadriceps", "glutes", "hamstrings", "calves", "adductors", "glute medius", "hips", "knee", "lower body"];
const UPPER = ["shoulders", "shoulder", "chest", "lats", "upper back", "biceps", "triceps", "rotator cuff", "forearm", "elbow", "neck"];

/** Muscles and movement patterns that load each body area. */
const AREA_LOAD: Record<Area, { muscles: string[]; patterns: string[] }> = {
  hamstring: { muscles: ["hamstrings"], patterns: ["hinge", "knee flexion"] },
  quadriceps: { muscles: ["quadriceps"], patterns: ["knee extension", "squat"] },
  groin: { muscles: ["adductors"], patterns: ["hip adduction", "hip abduction"] },
  calf: { muscles: ["calves"], patterns: ["ankle plantarflexion"] },
  ankle: { muscles: ["calves"], patterns: ["ankle", "jump", "change of direction"] },
  knee: { muscles: ["knee"], patterns: ["squat", "lunge", "jump", "knee extension", "knee flexion", "post-op knee", "change of direction"] },
  hip: { muscles: ["hips", "glute medius"], patterns: ["hip abduction", "hip adduction"] },
  back: { muscles: [], patterns: ["hinge", "rotation", "lateral flexion"] },
  shoulder: { muscles: ["shoulders", "shoulder", "rotator cuff"], patterns: ["shoulder", "vertical", "horizontal push", "throw"] },
};

const RANK: Record<Level, number> = { beginner: 0, intermediate: 1, advanced: 2 };
const lc = (s: string) => s.toLowerCase();

/** Small deterministic PRNG so a request and a seed always give the same session. */
function rng(seedText: string) {
  let h = 2166136261;
  for (const ch of seedText) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return () => { h += 0x6d2b79f5; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const touches = (e: LibraryExercise, area: Area) => {
  const load = AREA_LOAD[area];
  const muscles = (e.primary_muscles ?? []).map(lc);
  const pattern = lc(e.movement_pattern ?? "");
  return load.muscles.some((m) => muscles.includes(m)) || load.patterns.some((p) => pattern.includes(p));
};

function allowed(e: LibraryExercise, spec: WorkoutSpec, plan: BlockPlan): boolean {
  const level = RANK[(e.difficulty as Level) ?? "intermediate"] ?? 1;
  const gentle = spec.focus === "rehab" || (spec.focus === "activation" && spec.lowFatigue);
  const cap = spec.youth ? RANK.beginner : plan.section === "warmup" || plan.section === "cooldown" ? 1 : gentle ? Math.min(1, RANK[spec.level]) : RANK[spec.level];
  if (level > cap) return false;
  const gear = (e.equipment ?? []).map(lc);
  if (gear.some((g) => spec.banned.includes(g))) return false;
  if (spec.youth && e.category === "olympic") return false;
  if (spec.only && !gear.every((g) => g === "bodyweight" || g === "none" || spec.only!.includes(g))) return false;
  // An area the coach said to avoid is never trained, in any session type.
  if (spec.exclude.some((a) => touches(e, a))) return false;
  if (spec.focus !== "rehab" && spec.avoid.some((a) => touches(e, a))) return false;
  if (spec.focus === "rehab" && spec.avoid.length === 0 && gear.includes("crutches")) return false;
  // Rehab for a named area: rehab drills written for another area (e.g. post-op knee for a shoulder) are left out.
  const rehabbed = spec.avoid.filter((a) => !spec.exclude.includes(a));
  if (spec.focus === "rehab" && rehabbed.length && e.category === "rehab" && !rehabbed.some((a) => touches(e, a))) {
    if ((Object.keys(AREA_LOAD) as Area[]).some((a) => touches(e, a))) return false;
  }
  // Warm-up and cool-down follow the session's body region too, so a leg day doesn't warm up the neck.
  const followsRegion = plan.region || plan.section === "warmup" || plan.section === "cooldown";
  if (followsRegion && spec.region !== "full") {
    const muscles = (e.primary_muscles ?? []).map(lc);
    const set = spec.region === "lower" ? LOWER : UPPER;
    const tagged = muscles.some((m) => LOWER.includes(m) || UPPER.includes(m));
    if (tagged && !muscles.some((m) => set.includes(m))) return false;
  }
  return true;
}

export interface GeneratedWorkout {
  title: string;
  /** What the generator read from the request, in the request's language, for the coach to check before saving. */
  understood: string[];
  blocks: { section: SessionSection; exercises: ReturnType<typeof prescribe>[] }[];
}

export function generateWorkout(request: string, library: LibraryExercise[], seed = 0): GeneratedWorkout | null {
  const spec = parseRequest(request);
  // A named medical condition needs a doctor's clearance and an individual plan: never generate one.
  if (spec.conditions.length) return null;
  const rand = rng(`${request}|${seed}`);
  const plans = PLANS[spec.focus];
  const total = Math.max(4, Math.min(16, Math.round(spec.minutes / 7)));
  const weightSum = plans.reduce((s, p) => s + p.weight, 0);
  const used = new Set<string>();
  const blocks: GeneratedWorkout["blocks"] = [];
  const missing: SessionSection[] = [];

  for (const plan of plans) {
    const want = Math.max(1, Math.min(6, Math.round((plan.weight / weightSum) * total)));
    const pool = (cats: ExerciseCategory[]) => library.filter((e) => cats.includes(e.category as ExerciseCategory) && !used.has(e.id) && allowed(e, spec, plan));
    let candidates = pool(plan.cats);
    if (candidates.length < want && plan.fallback) candidates = [...candidates, ...pool(plan.fallback)];
    if (candidates.length === 0) {
      if (!missing.includes(plan.section)) missing.push(plan.section);
      continue;
    }

    // Rehab for a named area: put exercises that train that area first.
    const boosted = (e: LibraryExercise) => (spec.focus === "rehab" && spec.avoid.some((a) => !spec.exclude.includes(a) && touches(e, a)) ? 0 : 1);
    const shuffled = candidates.map((e) => ({ e, r: rand() })).sort((a, b) => boosted(a.e) - boosted(b.e) || a.r - b.r).map((x) => x.e);

    // Variety first: one exercise per movement pattern, then fill up.
    const picked: LibraryExercise[] = [];
    const patterns = new Set<string>();
    for (const e of shuffled) {
      const p = lc(e.movement_pattern ?? e.name);
      if (!patterns.has(p) && picked.length < want) { patterns.add(p); picked.push(e); }
    }
    for (const e of shuffled) if (picked.length < want && !picked.includes(e)) picked.push(e);

    for (const e of picked) used.add(e.id);
    blocks.push({ section: plan.section, exercises: picked.map((e) => prescribe(e, plan.section, spec)) });
  }
  if (blocks.length === 0) return null;
  const covered = new Set(blocks.map((b) => b.section));
  const gaps = missing.filter((m) => !covered.has(m));
  return { title: titleFor(spec), understood: [...understoodLines(spec), ...gaps.map((g) => missingLine(g, spec.language))], blocks };
}

const TITLES: Record<"en" | "he", Record<Focus, string>> = {
  en: { strength: "Strength session", power: "Power session", speed: "Speed and agility session", plyometrics: "Plyometric session", mobility: "Mobility session", core: "Core session", conditioning: "Conditioning session", rehab: "Return-to-training session", activation: "Pre-match activation", general: "Training session" },
  he: { strength: "אימון כוח", power: "אימון עוצמה", speed: "אימון מהירות וזריזות", plyometrics: "אימון פליומטרי", mobility: "אימון ניידות", core: "אימון ליבה", conditioning: "אימון כושר", rehab: "אימון חזרה לפעילות", activation: "הפעלה לפני משחק", general: "אימון" },
};
const MIN: Record<"en" | "he", string> = { en: "min", he: "דק׳" };
const REGION: Record<"en" | "he", Record<string, string>> = { en: { lower: " lower body", upper: " upper body", full: "" }, he: { lower: " פלג גוף תחתון", upper: " פלג גוף עליון", full: "" } };

function titleFor(spec: WorkoutSpec) {
  const l = spec.language;
  return `${TITLES[l][spec.focus]}${REGION[l][spec.region]} · ${spec.minutes} ${MIN[l]}`;
}

const AREA_NAMES: Record<"en" | "he", Record<Area, string>> = {
  en: { hamstring: "hamstring", quadriceps: "quadriceps", groin: "groin", calf: "calf", ankle: "ankle", knee: "knee", hip: "hip", back: "back", shoulder: "shoulder" },
  he: { hamstring: "ירך אחורית", quadriceps: "ירך קדמית", groin: "מפשעה", calf: "שוק", ankle: "קרסול", knee: "ברך", hip: "ירך ואגן", back: "גב", shoulder: "כתף" },
};
const LEVEL_NAMES: Record<"en" | "he", Record<Level, string>> = {
  en: { beginner: "beginner", intermediate: "intermediate", advanced: "advanced" },
  he: { beginner: "מתחילים", intermediate: "בינוני", advanced: "מתקדמים" },
};

const SECTION_NAMES: Record<"en" | "he", Partial<Record<SessionSection, string>>> = {
  en: { warmup: "warm-up", mobility: "mobility", activation: "activation", sprint: "sprint", plyometrics: "jumps (plyometrics)", strength: "strength", power: "power", cod: "change of direction", conditioning: "conditioning", core: "core", recovery: "recovery", cooldown: "cool-down" },
  he: { warmup: "חימום", mobility: "ניידות", activation: "אקטיבציה", sprint: "ספרינט", plyometrics: "קפיצות (פליומטריקה)", strength: "כוח", power: "עוצמה", cod: "שינוי כיוון", conditioning: "כושר", core: "ליבה", recovery: "התאוששות", cooldown: "שחרור" },
};

/** Tells the coach a planned part was left out because no library exercise fits, instead of leaving it out silently. */
function missingLine(section: SessionSection, language: "en" | "he"): string {
  const name = SECTION_NAMES[language][section] ?? section;
  return language === "he"
    ? `אין בספרייה תרגיל ${name} שמתאים לבקשה (רמה, ציוד או אזור להימנעות), ולכן החלק הזה לא נכלל.`
    : `No ${name} exercise in the library fits this request (level, equipment or an avoided area), so that part is left out.`;
}

/** Short lines that tell the coach how the request was read: avoided areas, level, equipment rules. */
export function understoodLines(spec: WorkoutSpec): string[] {
  const he = spec.language === "he";
  const names = (areas: Area[]) => areas.map((a) => AREA_NAMES[spec.language][a]).join(he ? ", " : ", ");
  const lines: string[] = [];
  if (spec.exclude.length) lines.push(he ? `נמנע לגמרי מ: ${names(spec.exclude)}` : `Avoiding completely: ${names(spec.exclude)}`);
  const rehabbed = spec.avoid.filter((a) => !spec.exclude.includes(a));
  if (rehabbed.length) lines.push(spec.focus === "rehab" ? (he ? `שיקום של: ${names(rehabbed)}` : `Rehab for: ${names(rehabbed)}`) : (he ? `בלי עומס על: ${names(rehabbed)}` : `No load on: ${names(rehabbed)}`));
  lines.push(he ? `רמה: ${LEVEL_NAMES.he[spec.level]}` : `Level: ${LEVEL_NAMES.en[spec.level]}`);
  if (spec.youth) lines.push(he ? `גיל ${spec.age}: רמת מתחילים, בלי מוט ובלי הרמות אולימפיות` : `Age ${spec.age}: beginner level, no barbell or Olympic lifts`);
  if (spec.banned.length) lines.push(he ? `בלי ציוד: ${spec.banned.join(", ")}` : `No equipment: ${spec.banned.join(", ")}`);
  if (spec.only) lines.push(spec.only.length ? (he ? `רק ציוד: ${spec.only.join(", ")}` : `Equipment only: ${spec.only.join(", ")}`) : he ? "משקל גוף בלבד" : "Bodyweight only");
  return lines;
}
