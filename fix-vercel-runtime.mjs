// Nuxt 3.0.0 hard-codes the retired nodejs16.x runtime in its Vercel output.
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const file = ".vercel/output/functions/__nitro.func/.vc-config.json";
if (existsSync(file)) {
  const config = JSON.parse(readFileSync(file, "utf8"));
  config.runtime = "nodejs24.x";
  writeFileSync(file, JSON.stringify(config, null, 2));
  console.log("Vercel runtime set to nodejs24.x");
}
