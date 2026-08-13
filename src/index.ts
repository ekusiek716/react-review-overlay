"use client";

// 画面上の位置に紐づくレビューコメント機能の公開 API。
// スタイルは `react-review-overlay/styles.css` を別途 import すること。

export { CommentShell } from "./comment-shell";
export { CommentLayer } from "./comment-layer";
export { CommentSidebar } from "./comment-sidebar";
export { CommentPin } from "./comment-pin";
export { CommentThread as CommentThreadView } from "./comment-thread";
export { ReviewToolbar, type ReviewToolbarDock } from "./review-toolbar";
export { UpdateRequestDialog } from "./update-request-dialog";

export {
  useComments,
  type CommentsApi,
  type MutationResult,
} from "./use-comments";
export {
  useCommentShell,
  OPEN_COMMENTS_EVENT,
  type CommentShellState,
} from "./use-comment-shell";

export {
  buildAnchor,
  resolveAnchor,
  layerCandidates,
  layerLabel,
  layerSize,
} from "./anchor";
export {
  buildUpdateRequestPrompt,
  type UpdateRequestPromptInput,
} from "./request-prompt";

export type { CommentAnchor, CommentAuthor, CommentThread } from "./types";
