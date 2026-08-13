// レビューコメントの保存形式。
// 既定はブラウザの localStorage だけへ保存する。共有サーバーを
// 設定した場合は同じ形へ変換して扱う。

export interface CommentAnchor {
  v: 1;
  kind: "element" | "document";
  selector?: string;
  offsetX?: number;
  offsetY?: number;
  docX: number;
  docY: number;
  width: number;
  /** 指摘対象のレイヤー名（data-slot 値かタグ名）。既存アンカーには無いため optional。 */
  layer?: string;
}

export interface CommentAuthor {
  login: string;
  avatarUrl: string;
}

/**
 * スレッドの識別子。localStorage 保存では採番した number、共有サーバー保存では
 * サーバーの uuid（string）が入る。
 */
export type CommentThreadId = string | number;

export interface CommentThread {
  id: CommentThreadId;
  state: "open" | "closed";
  anchor: CommentAnchor | null;
  author: CommentAuthor;
  body: string;
  createdAt: string;
}
