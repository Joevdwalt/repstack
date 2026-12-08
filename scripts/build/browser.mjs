import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const tsc = fileURLToPath(import.meta.resolve("typescript/bin/tsc"));
rmSync("dist", { recursive: true, force: true });
execFileSync(process.execPath, [tsc, "-p", "tsconfig.browser.json"], { stdio: "inherit" });

for (const asset of ["index.html", "manifest.webmanifest", "style.css", "favicon.png", "gym-header.webp", "cloud-sync/cloud-sync.css", "auth/auth.css", "workout/reorder.css", "workout/mobile-controls.css", "workout/exercise.css", "rest-timer/rest-timer.css", "background/background.css", "background/animate-ui-LICENSE.txt"]) {
  mkdirSync(dirname("dist/" + asset), { recursive: true });
  copyFileSync("src/" + asset, "dist/" + asset);
}
copyFileSync("src/sw.js", "dist/sw.js");
const assets = [];
function collect(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = `${directory}/${entry.name}`;
    if (entry.isDirectory()) collect(path);
    else if (path !== "dist/sw.js") assets.push(`/${path.slice("dist/".length)}`);
  }
}
collect("dist");
const version = createHash("sha256").update(assets.map(asset => readFileSync(`dist${asset}`)).join()).digest("hex").slice(0, 12);
const worker = readFileSync("dist/sw.js", "utf8")
  .replace("self.__REPSTACK_ASSETS__", JSON.stringify(assets))
  .replace("self.__REPSTACK_CACHE_NAME__", JSON.stringify(`repstack-app-${version}`));
writeFileSync("dist/sw.js", worker);
