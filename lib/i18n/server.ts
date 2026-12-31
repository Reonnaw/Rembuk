import type { Metadata } from "next";
import { cookies } from "next/headers";
import { LANGUAGE_COOKIE, messagesFor, readLanguage, type Messages } from "./index";

export const getLanguage = async () => readLanguage((await cookies()).get(LANGUAGE_COOKIE)?.value);

export const getText = async () => messagesFor(await getLanguage());

/** Use as `export const generateMetadata = pageTitle("login")`. */
export const pageTitle = (page: keyof Messages["titles"]) => async (): Promise<Metadata> => ({
  title: (await getText()).titles[page],
});
