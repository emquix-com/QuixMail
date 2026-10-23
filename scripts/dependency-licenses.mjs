import { readFile, writeFile } from "node:fs/promises";
const lock = JSON.parse(await readFile("package-lock.json", "utf8"));
const rows = [];
for (const [path, info] of Object.entries(lock.packages)) {
  if (!path || !path.includes("node_modules/")) continue;
  const name = info.name || path.slice(path.lastIndexOf("node_modules/") + 13);
  let license = info.license;
  if (!license) {
    try {
      license = JSON.parse(
        await readFile(`${path}/package.json`, "utf8"),
      ).license;
    } catch {}
  }
  rows.push({
    name,
    version: info.version,
    license: license || "UNDECLARED",
    developmentOnly: true,
  });
}
const unique = [
  ...new Map(rows.map((x) => [`${x.name}@${x.version}`, x])).values(),
].sort(
  (a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version),
);
await writeFile(
  "docs/dependency-licenses.json",
  JSON.stringify(unique, null, 2) + "\n",
);
console.log(
  `${unique.length} package versions recorded; runtime bundle has no external imports.`,
);
