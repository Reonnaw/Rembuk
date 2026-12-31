import type { Messages } from "@/lib/i18n";

/** Product limits. The texts are in lib/i18n, and tests check they stay next to their feature. */
export type LimitationId = keyof Messages["limitations"];
