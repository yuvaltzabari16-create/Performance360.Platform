import type { Locale } from "./types";

/**
 * Hebrew names and instructions for the built-in fitness tests (the 19 rows the reference data adds).
 * The database keeps one English name per test; Hebrew screens show these instead.
 * Tests a coach creates are shown exactly as the coach wrote them.
 */
const HE: Record<string, { name: string; protocol: string }> = {
  "Countermovement Jump": { name: "קפיצה עם תנועה נגדית (CMJ)", protocol: "ידיים על המותניים, כפיפה מהירה וקפיצה אנכית מרבית. רושמים את גובה הקפיצה ואת המכשיר שבו נמדדה (משטח כוח, משטח מגע, אפליקציה), כי השיטות לא ניתנות להשוואה." },
  "Squat Jump": { name: "קפיצה מכריעה (SJ)", protocol: "מחזיקים כריעה סטטית (ברך בכ-90°) 2-3 שניות, וקופצים בלי תנועה נגדית. ידיים על המותניים." },
  "Single-Leg Countermovement Jump": { name: "קפיצה עם תנועה נגדית על רגל אחת", protocol: "קפיצה עם תנועה נגדית על רגל אחת, ידיים על המותניים. בודקים כל צד." },
  "Drop Jump (RSI)": { name: "קפיצת נחיתה (RSI)", protocol: "ירידה מקופסה בגובה קבוע, זמן מגע קצר ככל האפשר וקפיצה מרבית. רושמים את מדד הכוח הריאקטיבי (גובה קפיצה חלקי זמן מגע) ואת גובה הקופסה." },
  "Drop Jump Height": { name: "גובה קפיצת נחיתה", protocol: "קפיצת נחיתה מקופסה בגובה קבוע; רושמים את גובה הקפיצה ואת גובה הקופסה." },
  "Repeated Jump Test (10/5)": { name: "מבחן קפיצות חוזרות (10/5)", protocol: "ניתורים מרביים רצופים; רושמים את ממוצע ה-RSI של 5 הקפיצות הטובות מתוך 10." },
  "5 m Sprint": { name: "ספרינט 5 מ'", protocol: "ספרינט מזינוק קבוע. רושמים את שיטת הזינוק (למשל 0.5 מ' לפני השער הראשון) ואת מערכת המדידה." },
  "10 m Sprint": { name: "ספרינט 10 מ'", protocol: "ספרינט מזינוק קבוע. רושמים את שיטת הזינוק ואת מערכת המדידה." },
  "20 m Sprint": { name: "ספרינט 20 מ'", protocol: "ספרינט מזינוק קבוע. רושמים את שיטת הזינוק ואת מערכת המדידה." },
  "30 m Sprint": { name: "ספרינט 30 מ'", protocol: "ספרינט מזינוק קבוע. רושמים את שיטת הזינוק ואת מערכת המדידה." },
  "Flying 10 m Sprint": { name: "ספרינט 10 מ' מתנופה", protocol: "מודדים קטע של 10 מ' אחרי מרחק תאוצה קבוע (רושמים אותו)." },
  "505 Change of Direction": { name: "שינוי כיוון 505", protocol: "ספרינט 10 מ' עד קו, עוד 5 מ', סיבוב של 180° וספרינט חזרה דרך שער המדידה. בודקים את שני צדי הסיבוב." },
  "5-10-5 Shuttle (Pro Agility)": { name: "ריצת הלוך-חזור 5-10-5 (Pro Agility)", protocol: "מתחילים באמצע, ספרינט 5 יארד לצד אחד, 10 יארד לצד השני ו-5 יארד חזרה דרך נקודת ההתחלה." },
  "Yo-Yo Intermittent Recovery Test Level 1": { name: "מבחן יו-יו התאוששות לסירוגין, רמה 1", protocol: "ריצות הלוך-חזור של 2 × 20 מ' לפי צלילים, עם 10 שניות התאוששות פעילה. רושמים את המרחק הכולל." },
  "Yo-Yo Intermittent Recovery Test Level 2": { name: "מבחן יו-יו התאוששות לסירוגין, רמה 2", protocol: "גרסה של מבחן היו-יו במהירות התחלתית גבוהה יותר. רושמים את המרחק הכולל." },
  "Estimated 1RM (repetition test)": { name: "הערכת 1RM (מבחן חזרות)", protocol: "רושמים את המשקל שהורם במבחן חזרות תת-מרבי; מציינים בשדה השיטה את התרגיל ואת נוסחת ההערכה." },
  "Single-Leg Squat to Box (reps)": { name: "כריעה על רגל אחת לקופסה (חזרות)", protocol: "מספר מרבי של כריעות מבוקרות על רגל אחת לקופסה בגובה קבוע. בודקים כל צד." },
  "Weight-Bearing Lunge Test": { name: "מבחן לאנג' בנשיאת משקל", protocol: "לאנג' ברך-לקיר; רושמים את המרחק המרבי בין הבוהן לקיר כשהעקב על הרצפה." },
  "Isometric Mid-Thigh Pull": { name: "משיכה איזומטרית באמצע הירך (IMTP)", protocol: "דורש משטח כוח. רושמים את הכוח המרבי ואת המכשיר והגדרות הניתוח." },
};

export function testName(name: string, locale: Locale): string {
  return locale === "he" ? HE[name]?.name ?? name : name;
}

export function testProtocol(name: string, protocol: string | null, locale: Locale): string | null {
  return locale === "he" && HE[name] ? HE[name].protocol : protocol;
}

export const BUILT_IN_TEST_NAMES = Object.keys(HE);
