// 未解決コメントを、チャットや Issue へ貼り付けられる修正依頼文へまとめる。
// 特定のツール・リポジトリに依存しない汎用の文面にしてある。

import type { CommentThread } from "./types";

export interface UpdateRequestPromptInput {
  /** レビュー対象画面を識別するキー（パス名など）。 */
  target: string;
  /** 依頼に含めるコメント。 */
  threads: CommentThread[];
  /** コメント以外の追加指示。 */
  instruction: string;
  /** 冒頭に置く依頼文。省略時は汎用の 1 文を使う。 */
  headline?: string;
}

function defaultHeadline(target: string): string {
  return `${target} の画面を、以下のレビューコメントに沿って修正してください。`;
}

export function buildUpdateRequestPrompt({
  target,
  threads,
  instruction,
  headline,
}: UpdateRequestPromptInput): string {
  const comments =
    threads.length > 0
      ? threads
          .map((thread, index) => {
            const location = [
              thread.anchor?.layer ? `対象: ${thread.anchor.layer}` : "",
              thread.anchor?.selector
                ? `セレクター: ${thread.anchor.selector}`
                : "",
              thread.anchor ? `記録時の表示幅: ${thread.anchor.width}px` : "",
            ].filter(Boolean);
            return [
              `${index + 1}. ${thread.body}`,
              ...location.map((value) => `   - ${value}`),
            ].join("\n");
          })
          .join("\n")
      : "なし";

  return [
    headline ?? defaultHeadline(target),
    "修正後は該当画面で挙動を確認してから変更を反映してください。",
    "",
    "## コメント",
    comments,
    "",
    "## 追加指示",
    instruction.trim() || "なし",
  ].join("\n");
}
