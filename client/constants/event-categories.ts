/** The seven worlds, as stored on Event.category. Client-safe (no mongoose). */
export const EVENT_CATEGORIES = [
  "Celeste",
  "Taal Tarang",
  "Anubhuti",
  "BakyaRongo",
  "Aetheria",
  "Cadence",
  "Brahmand",
] as const;

export type EventCategory = (typeof EVENT_CATEGORIES)[number];

/** What each category is in plain words, for screens used by people who don't know the fest's names. */
export const CATEGORY_PLAIN: Record<EventCategory, string> = {
  Celeste: "Art & Film",
  "Taal Tarang": "Dance",
  Anubhuti: "Theatre",
  BakyaRongo: "Recitation & Storytelling",
  Aetheria: "Fashion & Cosplay",
  Cadence: "Music",
  Brahmand: "Quiz, Debate & Literary",
};

/** "Cadence (Music)". Unknown names pass through unchanged. */
export const categoryLabel = (c: string) => (c in CATEGORY_PLAIN ? `${c} (${CATEGORY_PLAIN[c as EventCategory]})` : c);
