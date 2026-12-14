import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const files = ["rules-smoke.mjs", "features.test.mjs", "load-smoke.mjs", "v07.test.mjs", "v08.test.mjs", "v09.test.mjs", "official.test.mjs", "ux.test.mjs", "render-sheet.mjs"];
let failed = 0;
for (const file of files) {
  const result = spawnSync(process.execPath, [fileURLToPath(new URL(`./${file}`, import.meta.url))], { encoding: "utf8" });
  const ok = result.status === 0;
  console.log(`${ok ? "OK   " : "FALHA"} ${file}${ok ? "" : `\n${result.stdout}${result.stderr}`}`);
  if (!ok) failed++;
}
process.exit(failed ? 1 : 0);
