import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, rmSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const tsc = fileURLToPath(import.meta.resolve("typescript/bin/tsc"));
rmSync("dist", { recursive: true, force: true });
execFileSync(process.execPath, [tsc, "-p", "tsconfig.browser.json"], { stdio: "inherit" });

for (const asset of ["index.html", "style.css", "favicon.png", "gym-header.webp", "cloud-sync/cloud-sync.css", "auth/auth.css", "workout/reorder.css", "workout/mobile-controls.css", "workout/exercise.css", "rest-timer/rest-timer.css", "background/background.css", "background/animate-ui-LICENSE.txt"]) {
  mkdirSync(dirname("dist/" + asset), { recursive: true });
  copyFileSync("src/" + asset, "dist/" + asset);
}
