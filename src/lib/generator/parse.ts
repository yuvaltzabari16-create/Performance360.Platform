/**
 * Reads a coach's free-text request (English or Hebrew) into a structured spec.
 * Plain keyword tables, no network: the same text always gives the same spec.
 */

export const FOCUSES = ["strength", "power", "speed", "plyometrics", "mobility", "core", "conditioning", "rehab", "activation", "general"] as const;
export type Focus = (typeof FOCUSES)[number];
export type Region = "lower" | "upper" | "full";
export type Level = "beginner" | "intermediate" | "advanced";
export type Condition = "hypertension" | "pregnancy" | "heart" | "diabetes" | "osteoporosis" | "epilepsy" | "concussion";
export type Area = "hamstring" | "quadriceps" | "groin" | "calf" | "ankle" | "knee" | "hip" | "back" | "shoulder";

export interface WorkoutSpec {
  focus: Focus;
  region: Region;
  minutes: number;
  level: Level;
  /** Equipment that must not appear. */
  banned: string[];
  /** When set, only these items (plus bodyweight) may appear. */
  only: string[] | null;
  /** Body areas to keep light or out of the session (in a rehab session these are the areas being rehabbed). */
  avoid: Area[];
  /** Body areas the coach explicitly said to avoid ("avoid the knee", "בלי ברך"). Always left out, rehab included. */
  exclude: Area[];
  /** Match-day proximity or "easy" requests: fewer sets, lower effort. */
  lowFatigue: boolean;
  language: "en" | "he";
  /** Medical conditions named in the request. Any of them stops generation: the session needs a doctor's clearance. */
  conditions: Condition[];
  /** Age read from the request ("14 year old", "בן 14", "U15"), or null. */
  age: number | null;
  /** Under 16: beginner level at most, no barbell or Olympic lifts. */
  youth: boolean;
}

/** Below this age the generator keeps to beginner level and leaves out barbell and Olympic lifts. */
export const YOUTH_AGE = 16;

const norm = (s: string) => s.toLowerCase().replace(/[֑-ׇ]/g, "").replace(/\s+/g, " ").trim();

const FOCUS_WORDS: [Focus, string[]][] = [
  ["rehab", ["return to play", "return-to-play", "rtp", "rehab", "post-injury", "after a", "שיקום", "חזרה למשחק", "חזרה לפעילות", "אחרי פציעה"]],
  ["power", ["power", "explosive", "olympic", "עוצמה", "מתפרץ", "התפרצות", "פיצוץ"]],
  ["speed", ["speed", "sprint", "acceleration", "agility", "change of direction", "cod", "מהירות", "ספרינט", "האצה", "זריזות", "שינוי כיוון"]],
  ["plyometrics", ["plyo", "plyometric", "plyometrics", "jump", "פליו", "פליומטרי", "פליומטרית", "פליומטריקה", "קפיצות", "קפיצה"]],
  ["conditioning", ["conditioning", "endurance", "cardio", "hiit", "כושר", "סיבולת", "אירובי"]],
  ["mobility", ["mobility", "flexibility", "stretch", "גמישות", "ניידות", "מתיחות"]],
  ["core", ["core", "abs", "trunk", "ליבה", "בטן"]],
  ["strength", ["strength", "hypertrophy", "muscle", "weights", "lifting", "כוח", "חיזוק", "שרירים", "משקולות"]],
  ["activation", ["activation", "pre-match", "prematch", "md-1", "md-2", "md-3", "match day", "הפעלה", "לפני משחק", "ערב משחק"]],
];

const AREA_WORDS: [Area, string[]][] = [
  ["hamstring", ["hamstring", "ירך אחורית", "המסטרינג", "שריר אחורי"]],
  ["quadriceps", ["quad", "quadricep", "quadriceps", "ירך קדמית", "קוואדריספס"]],
  ["groin", ["groin", "adductor", "מפשעה", "אדוקטור"]],
  ["calf", ["calf", "calves", "achilles", "תאומים", "אכילס", "שוק"]],
  ["ankle", ["ankle", "קרסול", "קרסוליים"]],
  ["knee", ["knee", "acl", "ברך", "ברכיים", "ברכי", "רצועה צולבת"]],
  ["hip", ["hip", "ירך", "ירכיים", "אגן"]],
  ["back", ["back", "lower back", "lumbar", "spine", "גב", "גב תחתון", "מותני", "מותניים"]],
  ["shoulder", ["shoulder", "rotator", "כתף", "כתפיים", "כתפי", "אפקט"]],
];

const EQUIPMENT_WORDS: [string, string[]][] = [
  ["barbell", ["barbell", "מוט", "מוטות"]],
  ["dumbbell", ["dumbbell", "משקולות יד", "דמבל", "דמבלים", "משקולת יד"]],
  ["machine", ["machine", "מכונה", "מכונות", "מכשיר", "מכשירים"]],
  ["cable", ["cable", "כבל", "כבלים"]],
  ["band", ["band", "גומי", "גומיות", "רצועת התנגדות"]],
  ["kettlebell", ["kettlebell", "קטלבל"]],
  ["medicine ball", ["medicine ball", "med ball", "כדור כוח", "כדור מדיסין"]],
  ["box", ["box", "ארגז", "קופסה"]],
];

const CONDITION_WORDS: [Condition, string[]][] = [
  ["hypertension", ["high blood pressure", "hypertension", "hypertensive", "blood pressure", "לחץ דם גבוה", "יתר לחץ דם", "לחץ דם"]],
  ["pregnancy", ["pregnant", "pregnancy", "postpartum", "post-partum", "הריון", "היריון", "בהריון", "בהיריון", "הרה", "אחרי לידה"]],
  ["heart", ["heart condition", "heart disease", "heart problem", "cardiac", "arrhythmia", "מחלת לב", "בעיית לב", "בעיות לב", "הפרעת קצב", "הפרעות קצב"]],
  ["diabetes", ["diabetes", "diabetic", "סוכרת", "סכרת"]],
  ["osteoporosis", ["osteoporosis", "אוסטאופורוזיס", "בריחת סידן"]],
  ["epilepsy", ["epilepsy", "epileptic", "seizure", "אפילפסיה", "פרכוסים"]],
  ["concussion", ["concussion", "זעזוע מוח"]],
];

/** "14 year old", "aged 14", "age 14", "בן 14", "בת 14", "גיל 14", "U15" (under 15, so 14). */
function readAge(text: string): number | null {
  const m =
    text.match(/(?:^|[^a-z0-9])(\d{1,2})[\s-]*(?:years?|yrs?|y\/o|yo)(?:[\s-]*old)?(?![a-z])/) ??
    text.match(/(?:^|[^a-z])(?:aged?|age of)\s*(\d{1,2})(?!\d)/) ??
    text.match(/(?:^|[^\u0590-\u05ff])(?:ו)?(?:ל|ב)?(?:בן|בת|בני|בנות|גיל|לגיל|בגיל)\s*(\d{1,2})(?!\d)/);
  if (m) return Number(m[1]);
  const u = text.match(/(?:^|[^a-z0-9])u[\s-]?(\d{1,2})(?!\d)/);
  return u ? Number(u[1]) - 1 : null;
}

const HEBREW = /[\u0590-\u05ff]/;
const escape = (w: string) => w.replace(/[.*+?^${}()|[\]\\-]/g, "\\$&");
/** Hebrew attaches one-letter prefixes (ו, ש/כש, ב/כ/ל/מ, ה) in this order: "ולהימנע", "מהברך". */
const HE_PREFIX = "(?:ו)?(?:ש|כש)?(?:[בכלמ])?(?:ה)?";
/** A whole word or phrase, not a fragment of a longer word: "גב" does not match "גבוהה", "קל" does not match "משקל". */
function wordBody(word: string): string {
  const w = escape(word.trim());
  return HEBREW.test(word) ? `${HE_PREFIX}${w}(?![\u0590-\u05ff])` : `${w}(?:s|es|ed|ing|y|ies)?(?![a-z0-9])`;
}
export function wordPattern(word: string): string {
  return `${HEBREW.test(word) ? "(?:^|[^\u0590-\u05ff])" : "(?:^|[^a-z0-9])"}${wordBody(word)}`;
}
const wordCache = new Map<string, RegExp>();
const hasWord = (text: string, word: string) => {
  let re = wordCache.get(word);
  if (!re) wordCache.set(word, (re = new RegExp(wordPattern(word))));
  return re.test(text);
};
const has = (text: string, words: string[]) => words.some((w) => hasWord(text, w));
const AVOID_WORDS = ["avoid", "avoiding", "without", "no", "not", "skip", "spare", "ללא", "בלי", "להימנע", "להמנע", "לא לעבוד על", "לא להעמיס על", "לא להעמיס", "לשמור על", "לא"];

export function detectLanguage(text: string): "en" | "he" {
  const he = (text.match(/[֐-׿]/g) ?? []).length;
  const en = (text.match(/[a-z]/gi) ?? []).length;
  return he > en ? "he" : "en";
}

export function parseRequest(raw: string): WorkoutSpec {
  const text = norm(raw);
  const language = detectLanguage(text);

  let focus: Focus = "general";
  for (const [f, words] of FOCUS_WORDS) if (has(text, words)) { focus = f; break; }

  let region: Region = "full";
  if (has(text, ["lower body", "lower-body", "leg", "legs", "leg day", "פלג גוף תחתון", "רגליים", "רגל", "תחתון", "תחתונה"])) region = "lower";
  else if (has(text, ["upper body", "upper-body", "arms", "chest", "פלג גוף עליון", "ידיים", "עליון", "עליונה", "חזה"])) region = "upper";

  const m = text.match(/(\d{1,3})\s*(?:-|\s)?\s*(?:min|minutes|mins|דקות|דק')/) ?? text.match(/(?:דקות|min(?:utes)?)\s*(\d{2,3})/);
  const minutes = Math.min(120, Math.max(15, m ? Number(m[1]) : 60));

  let level: Level = "intermediate";
  if (has(text, ["beginner", "novice", "youth", "u12", "u13", "u14", "מתחיל", "מתחילה", "מתחילים", "מתחילות", "נוער צעיר"])) level = "beginner";
  else if (has(text, ["advanced", "elite", "professional", "מתקדם", "מתקדמת", "מתקדמים", "עלית", "מקצועי", "מקצועית", "מקצועיים"])) level = "advanced";

  const banned: string[] = [];
  let only: string[] | null = null;
  const bodyweightOnly = has(text, ["bodyweight only", "no equipment", "without equipment", "ללא ציוד", "בלי ציוד", "משקל גוף בלבד", "משקל גוף"]);
  if (bodyweightOnly) only = [];
  for (const [item, words] of EQUIPMENT_WORDS) {
    const named = words.filter((w) => hasWord(text, w));
    if (!named.length) continue;
    const negated = named.some((w) => new RegExp(`(?:no|without|avoid|ללא|בלי)\\s+(?:[a-z\\u0590-\\u05ff]+\\s+)?${w}`).test(text));
    const exclusive = named.some((w) => new RegExp(`${w}s?\\s+only|only\\s+${w}|${w}\\s+בלבד|רק\\s+${w}`).test(text));
    if (negated) banned.push(item);
    else if (exclusive) only = [...(only ?? []), item];
  }

  const avoid: Area[] = [];
  const injuryContext = focus === "rehab" || has(text, ["injur", "injury", "injured", "strain", "tear", "sprain", "pain", "painful", "sore", "soreness", "פציעה", "פציעות", "פציעת", "פצוע", "פצועה", "קרע", "נקע", "כאב", "כאבים", "מתיחה בשריר"]);
  const avoidContext = has(text, AVOID_WORDS);
  if (injuryContext || avoidContext) for (const [a, words] of AREA_WORDS) if (has(text, words)) avoid.push(a);
  // "Avoid" wins: an area named right after an avoid word (up to three words later) is never trained.
  const avoidAlt = AVOID_WORDS.map((w) => escape(w)).join("|");
  const exclude = AREA_WORDS.filter(([, words]) =>
    words.some((w) => new RegExp(`(?:^|[^a-z\\u0590-\\u05ff])${HE_PREFIX}(?:${avoidAlt})(?:\\s+\\S+){0,3}?\\s+${wordBody(w)}`).test(text)),
  ).map(([a]) => a);

  const lowFatigue = focus === "activation" || focus === "rehab" || has(text, ["pre-match", "prematch", "md-1", "md-2", "match day", "לפני משחק", "ערב משחק", "low fatigue", "easy", "light", "taper", "recovery day", "קל", "קלה", "קליל", "עייפות נמוכה", "ירידה בעומס"]);

  const conditions = CONDITION_WORDS.filter(([, words]) => has(text, words)).map(([c]) => c);
  const age = readAge(text);
  const youth = age !== null && age < YOUTH_AGE;
  if (youth) {
    level = "beginner";
    if (!banned.includes("barbell")) banned.push("barbell");
  }

  return { focus, region, minutes, level, banned, only, avoid, exclude, lowFatigue, language, conditions, age, youth };
}
