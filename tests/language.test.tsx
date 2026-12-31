import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import NotFound from "@/app/not-found";
import Home from "@/app/page";
import ListingLayout from "@/app/listing/layout";
import AuthLayout from "@/app/(auth)/layout";
import { LanguageProvider } from "@/components/language";
import { AppError, errorText } from "@/lib/errors";
import { formatTime } from "@/lib/format";
import { agentNames, messagesFor, readLanguage } from "@/lib/i18n";
import { scriptedText } from "@/lib/agents/scripted-text";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh() {} }) }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));

/** Every text with its path. Functions only count as present. */
function texts(node: unknown, path = ""): [string, string][] {
  if (typeof node === "string") return [[path, node]];
  if (typeof node === "function" || node === null || typeof node !== "object") return [[path, "()"]];
  return Object.entries(node).flatMap(([key, value]) => texts(value, `${path}.${key}`));
}

describe("dictionaries", () => {
  it.each([
    ["interface", messagesFor("id"), messagesFor("en")],
    ["demo agents", scriptedText("id"), scriptedText("en")],
  ])("have the same non-empty texts in both languages: %s", (_, id, en) => {
    const [first, second] = [texts(id), texts(en)];
    expect(first.map(([path]) => path).sort()).toEqual(second.map(([path]) => path).sort());
    for (const [path, text] of [...first, ...second]) expect(text.trim(), path).not.toBe("");
  });

  it("leave no sentence untranslated", () => {
    const en = new Map(texts(messagesFor("en")));
    const same = texts(messagesFor("id")).filter(
      ([path, text]) => text !== "()" && text === en.get(path) && text.includes(" "),
    );
    // License names are proper names.
    expect(same.filter(([, text]) => !text.startsWith("CC BY"))).toEqual([]);
  });
});

describe("language choice", () => {
  it("is Indonesian unless the cookie names a known language", () => {
    expect(readLanguage("en")).toBe("en");
    for (const value of [undefined, "", "fr", "EN", "constructor"]) {
      expect(readLanguage(value)).toBe("id");
    }
  });

  it("is offered in the public headers, with the current one pressed", async () => {
    const pages = [await Home(), await NotFound(), AuthLayout({ children: null }), ListingLayout({ children: null })];
    for (const page of pages) {
      const html = renderToStaticMarkup(<LanguageProvider language="id">{page}</LanguageProvider>);
      const header = html.slice(html.indexOf("<header"), html.indexOf("</header>"));
      expect(header).toMatch(/aria-pressed="true"[^>]*>ID</);
      expect(header).toMatch(/aria-pressed="false"[^>]*>EN</);
    }
  });
});

describe("formatting", () => {
  it("follows the language", () => {
    expect(formatTime("2026-12-31T08:05:00Z", "en")).toBe("31/12/2026, 08:05 UTC");
    expect(formatTime("2026-12-31T08:05:00Z", "id")).toBe("31/12/2026, 08.05 UTC");
    expect(agentNames(["lumi", "rana"], "id", "disjunction")).toBe("Lumi atau Rana");
  });

  it("picks the text of an error when it is shown", () => {
    const error = new AppError((t) => t.fileType);
    expect(errorText(error, messagesFor("id"))).toBe("Gunakan file PNG, JPEG, atau WebP.");
    expect(errorText(error, messagesFor("en"))).toBe("Use a PNG, JPEG or WebP file.");
    expect(errorText(new Error("boom"), messagesFor("id"))).toContain("(boom)");
  });
});
