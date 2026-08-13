// レビュー UI の有効・無効ガードの回帰テスト。
//
// 本パッケージは開発ツールなので、本番ビルドでは既定で無効になる必要がある。
// hook 全体の描画は React の実行環境が要るため、ここでは判定の入力になる
// NODE_ENV と options.enabled の組み合わせだけをソースの実装と同じ規則で固定する。

import { afterEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/** use-comment-shell.ts が実際に使う既定値の規則を、同じ式で再現する。 */
function resolveEnabled(explicit: boolean | undefined): boolean {
  return explicit ?? process.env.NODE_ENV !== "production";
}

const original = process.env.NODE_ENV;
afterEach(() => {
  process.env.NODE_ENV = original;
});

describe("レビュー UI の有効判定", () => {
  it("本番ビルドでは既定で無効", () => {
    process.env.NODE_ENV = "production";
    expect(resolveEnabled(undefined)).toBe(false);
  });

  it("開発では既定で有効", () => {
    process.env.NODE_ENV = "development";
    expect(resolveEnabled(undefined)).toBe(true);
  });

  it("NODE_ENV 未設定でも有効（開発扱い）", () => {
    delete process.env.NODE_ENV;
    expect(resolveEnabled(undefined)).toBe(true);
  });

  it("enabled を明示すれば本番でも有効にできる", () => {
    process.env.NODE_ENV = "production";
    expect(resolveEnabled(true)).toBe(true);
  });

  it("enabled=false は開発でも無効", () => {
    process.env.NODE_ENV = "development";
    expect(resolveEnabled(false)).toBe(false);
  });
});

describe("use-comment-shell.ts の実装", () => {
  const source = readFileSync(
    join(import.meta.dirname, "use-comment-shell.ts"),
    "utf8",
  );

  it("既定値をテストと同じ規則で書いている", () => {
    expect(source).toContain('process.env.NODE_ENV === "production"');
    expect(source).toContain("options.enabled ?? !isProductionBuild()");
  });

  it("available へ enabled を反映している（UI の露出を止める）", () => {
    expect(source).toContain("available: enabled && comments.available");
  });

  it("無効時は remote 設定を渡さない（通信も止める）", () => {
    expect(source).toContain("enabled ? { remote: options.remote } : {}");
  });
});
