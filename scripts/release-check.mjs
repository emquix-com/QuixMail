import { readFile } from "node:fs/promises";
import { parse } from "jsonc-parser";
const manifest = parse(await readFile("emdash-plugin.jsonc", "utf8"));
const failures = [];
if (!manifest.publisher || manifest.publisher.includes(".invalid"))
  failures.push(
    "Replace the local review publisher with Webtaculos’s verified Atmosphere DID.",
  );
const evidence = JSON.parse(
  await readFile("docs/release-evidence.json", "utf8"),
);
for (const [name, done] of Object.entries(evidence))
  if (!done) failures.push(`Release evidence missing: ${name}`);
if (failures.length) {
  console.error(failures.join("\n"));
  process.exitCode = 1;
} else
  console.log(
    "Recorded release gates satisfied. Publication still requires explicit approval.",
  );
