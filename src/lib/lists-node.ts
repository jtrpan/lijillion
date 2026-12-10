// Node only (tests, scripts): register every generated list from disk.
import { readdirSync, readFileSync } from "node:fs";
import { registerList, setCommon, type ListFile } from "./lists.ts";

const DIR = new URL("../data/lists/", import.meta.url);
for (const f of readdirSync(DIR)) if (f.endsWith(".json")) registerList(JSON.parse(readFileSync(new URL(f, DIR), "utf8")) as ListFile);
setCommon(JSON.parse(readFileSync(new URL("../data/common.json", import.meta.url), "utf8")));
