#!/usr/bin/env node
import { build } from "esbuild";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

await build({
  entryPoints: { index: join(root, "src", "index.ts") },
  outdir: join(root, "dist", "esm"),
  bundle: true,
  packages: "external",
  format: "esm",
  platform: "neutral",
  target: "es2022",
  sourcemap: true,
  treeShaking: true,
  logLevel: "info",
});
