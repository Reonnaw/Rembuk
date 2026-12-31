import type { AgentId, Discussion, Language } from "@/lib/domain/types";
import { AGENTS } from "@/lib/domain/agents";
import { en, type Messages } from "./en";
import { id } from "./id";

export type { Messages };

export const LANGUAGES = ["id", "en"] as const satisfies readonly Language[];
export const DEFAULT_LANGUAGE: Language = "id";
export const LANGUAGE_COOKIE = "rembuk-language";

/** Reads a cookie value. The browser's own language is ignored on purpose. */
export const readLanguage = (value: unknown): Language =>
  LANGUAGES.find((language) => language === value) ?? DEFAULT_LANGUAGE;

export const messagesFor = (language: Language): Messages => ({ id, en })[language];

/** Discussions from before the language choice were held in English and stay that way. */
export const languageOf = (discussion: Pick<Discussion, "language">): Language =>
  discussion.language ?? "en";

export const agentNames = (
  agents: AgentId[],
  language: Language,
  type: Intl.ListFormatType = "conjunction",
) => new Intl.ListFormat(language, { type }).format(agents.map((agent) => AGENTS[agent].name));
