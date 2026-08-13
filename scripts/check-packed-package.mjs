#!/usr/bin/env node
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const packageRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const temporaryRoot = mkdtempSync(
  join(tmpdir(), "react-review-overlay-package-"),
);
const packedDir = join(temporaryRoot, "packed");
const consumerDir = join(temporaryRoot, "consumer");

const run = (command, args, options = {}) => {
  const result = spawnSync(command, args, {
    cwd: options.cwd ?? packageRoot,
    encoding: "utf8",
    stdio: options.stdio ?? "pipe",
  });
  if (result.status !== 0) {
    process.stderr.write(result.stdout ?? "");
    process.stderr.write(result.stderr ?? "");
    throw new Error(
      `${command} ${args.join(" ")} failed (${result.status ?? "signal"})`,
    );
  }
  return result;
};

try {
  mkdirSync(packedDir);
  mkdirSync(consumerDir);
  run("pnpm", ["pack", "--pack-destination", packedDir]);
  const tarball = join(
    packedDir,
    readdirSync(packedDir).find((name) => name.endsWith(".tgz")) ?? "",
  );
  if (!tarball.endsWith(".tgz"))
    throw new Error("pnpm pack did not create a tarball");

  writeFileSync(
    join(consumerDir, "package.json"),
    JSON.stringify({
      name: "react-review-overlay-package-smoke",
      private: true,
      type: "module",
    }),
  );
  run(
    "npm",
    ["install", "--ignore-scripts", "--no-audit", "--no-fund", tarball],
    {
      cwd: consumerDir,
      stdio: "inherit",
    },
  );
  run(
    process.execPath,
    [
      "--input-type=commonjs",
      "--eval",
      "require('react-review-overlay')",
    ],
    {
      cwd: consumerDir,
    },
  );
  run(
    process.execPath,
    [
      "--input-type=module",
      "--eval",
      "await import('react-review-overlay')",
    ],
    { cwd: consumerDir },
  );

  const installedRoot = join(consumerDir, "node_modules", "react-review-overlay");
  const manifest = JSON.parse(
    readFileSync(join(installedRoot, "package.json"), "utf8"),
  );
  if (!manifest.exports["./styles.css"]) {
    throw new Error("CSS export is missing from the packed manifest");
  }
  // CSS はソース同梱なので、実体が解決できることも確かめる。
  readFileSync(join(installedRoot, "src", "styles.css"), "utf8");
  for (const entry of ["dist/index.js", "dist/esm/index.js"]) {
    if (
      !readFileSync(join(installedRoot, entry), "utf8").includes("use client")
    ) {
      throw new Error(`${entry} is missing the Client Component directive`);
    }
  }
  console.log("✓ review-overlay packed package: CJS / ESM / CSS export");
} finally {
  rmSync(temporaryRoot, { recursive: true, force: true });
}
