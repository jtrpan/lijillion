// Where the answers come from. This is the dev server's version: lists straight from src/data, and prompts.ts has its answers in it already.
// A build swaps this module for files-built.ts (vite.config.ts).
import type { Prompt } from "../data/prompts.ts";
import type { ListFile } from "./lists.ts";
import type { Slices } from "./slices.ts";

/** A prompt without the part that a build keeps in the category's own file. */
export type Body = Omit<Prompt, "id" | "category" | "rules" | "sources" | "placeholder">;

/** common.json's words, and generic.json's four lists. */
export interface Common { words: string; names: string; lasts: string; firsts: string; proper: string }

const lists = import.meta.glob<ListFile>("../data/lists/*.json", { import: "default" });
export const late: Record<string, number> = {}; // a build knows them
export const askAgain = () => undefined;
export const readList = (name: string, _s: Slices): Promise<ListFile> => lists[`../data/lists/${name}.json`]();
export const readAnswers = async (_category: string, _s: Slices): Promise<[id: string, body: Body][]> => [];
export const readCommon = async (_s: Slices): Promise<Common> => ({ ...(await import("../data/generic.json")).default, ...(await import("../data/common.json")).default });
