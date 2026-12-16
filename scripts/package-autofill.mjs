import { readFile, writeFile } from "node:fs/promises";
import { zipSync } from "fflate";

// Build only the reviewed extension files. No user profile is packaged.
const files = {};
for (const name of ["manifest.json", "popup.html", "popup.css", "popup.js", "fields.js", "profile.js"]) {
  files[name] = await readFile(new URL(`../extension/${name}`, import.meta.url));
}
files["favicon.png"] = await readFile(new URL("../public/favicon.png", import.meta.url));
await writeFile(new URL("../public/timley-autofill.zip", import.meta.url),
  zipSync(files, { mtime: new Date(2026, 0, 1) }));
