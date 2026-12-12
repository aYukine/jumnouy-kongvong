export const EV_ICON: Record<string, string> = { FLOOD: "flood", JOB_LOSS: "job", RETURNEE: "return", OTHER: "other" };
export const FIELD_ICON: Record<string, string> = { coverage: "shield", shock: "flood", identity: "card", payment: "pay" };
export type Tone = "teal" | "amber" | "grey" | "brand" | "";
/** status -> [icon, tone]. Never colour alone: icon + colour + word. */
export const ST: Record<string, [string, Tone]> = {
  ELIGIBLE: ["check", "teal"], PENDING: ["clock", "amber"], EXPIRED: ["clock", "amber"],
  NOT_ELIGIBLE: ["x", "grey"], NONE: ["minus", "grey"], UNKNOWN: ["minus", "grey"],
};
export const KIND_ICON: Record<string, string> = { clinic: "clinic", social: "family", planning: "map", nssf: "pay", identity: "card", hospital: "pulse", school: "book", business: "store", transport: "car", commune: "home", counter: "doc", flood: "flood" };
export const ITEM_ICON: Record<string, string> = { IDPOOR: "family", HEF: "clinic", NSSF: "job", FAMILY_PACKAGE: "heart", shock: "flood", identity: "card", payment: "pay" };
