import { describe, expect, it } from "vitest";
import { buildUpdateRequestPrompt } from "./request-prompt";
import type { CommentThread } from "./types";

describe("buildUpdateRequestPrompt", () => {
  it("未解決コメントの対象情報を修正依頼文へ含める", () => {
    const thread: CommentThread = {
      id: 1,
      state: "open",
      body: "保存ボタンを目立たせる",
      author: { login: "reviewer", avatarUrl: "" },
      createdAt: "2026-08-03T00:00:00.000Z",
      anchor: {
        v: 1,
        kind: "element",
        selector: '[data-slot="button"]',
        layer: "button",
        offsetX: 0.5,
        offsetY: 0.5,
        docX: 0.5,
        docY: 0.5,
        width: 390,
      },
    };

    expect(
      buildUpdateRequestPrompt({
        target: "/orders",
        threads: [thread],
        instruction: "スマホ幅も確認する",
      }),
    ).toMatchInlineSnapshot(`
      "/orders の画面を、以下のレビューコメントに沿って修正してください。
      修正後は該当画面で挙動を確認してから変更を反映してください。

      ## コメント
      1. 保存ボタンを目立たせる
         - 対象: button
         - セレクター: [data-slot=\"button\"]
         - 記録時の表示幅: 390px

      ## 追加指示
      スマホ幅も確認する"
    `);
  });

  it("コメントと追加指示が空でも欠落しない", () => {
    const prompt = buildUpdateRequestPrompt({
      target: "/empty",
      threads: [],
      instruction: "   ",
    });
    expect(prompt).toContain("## コメント\nなし");
    expect(prompt).toContain("## 追加指示\nなし");
  });
});
