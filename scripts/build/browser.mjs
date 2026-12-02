import { execFileSync } from "node:child_process";
import { copyFileSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";

const tsc = fileURLToPath(import.meta.resolve("typescript/bin/tsc"));
rmSync("dist", { recursive: true, force: true });
execFileSync(process.execPath, [tsc, "-p", "tsconfig.browser.json"], { stdio: "inherit" });

for (const asset of ["index.html", "style.css", "favicon.png", "gym-header.webp", "cloud-sync/cloud-sync.css"]) {
  copyFileSync("src/" + asset, "dist/" + asset);
}
