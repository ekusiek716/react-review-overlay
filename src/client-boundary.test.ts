import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

describe("公開エントリのClient Component境界", () => {
  it("先頭に 'use client' を維持する", () => {
    const source = readFileSync(join(import.meta.dirname, "index.ts"), "utf8");
    expect(source.trimStart()).toMatch(/^["']use client["'];/);
  });
});
