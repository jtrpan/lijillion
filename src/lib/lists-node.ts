// Node only (tests, scripts): register every generated list from disk.
import { readdirSync, readFileSync } from "node:fs";
import { registerList, setCommon, type ListFile } from "./lists.ts";

const DIR = new URL("../data/lists/", import.meta.url);
for (const f of readdirSync(DIR)) if (f.endsWith(".json")) registerList(JSON.parse(readFileSync(new URL(f, DIR), "utf8")) as ListFile);
const words = (f: string) => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url), "utf8"));
setCommon({ ...words("generic.json"), ...words("common.json") });
