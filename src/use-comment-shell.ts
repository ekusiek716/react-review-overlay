// コメント UI の状態（コメントモード / 表示トグル / サイドバー開閉）をまとめる hook。
// ホストアプリがこの hook を呼び、ReviewToolbar の操作と CommentShell の描画へ同じ状態を配る。
// コンポーネントファイルと分離しているのは、Fast Refresh の都合（hook と component を混在させない）。

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  useComments,
  type CommentsApi,
  type UseCommentsOptions,
} from "./use-comments";

const VISIBLE_KEY = "review-overlay:visible";

/** ホスト側から任意のタイミングでコメント一覧を開くためのカスタムイベント名。 */
export const OPEN_COMMENTS_EVENT = "review-overlay:open-comments";

function readVisible(): boolean {
  try {
    return window.localStorage.getItem(VISIBLE_KEY) !== "0";
  } catch {
    return true;
  }
}

export interface CommentShellState {
  /** レビュー対象画面を識別するキー。修正依頼文の生成にも使う。 */
  target: string;
  comments: CommentsApi;
  /** ブラウザ内コメントが利用できるか。v1 では常に true。 */
  available: boolean;
  mode: boolean;
  setMode: (mode: boolean) => void;
  toggleMode: () => void;
  exitMode: () => void;
  visible: boolean;
  setVisible: (visible: boolean) => void;
  toggleVisible: () => void;
  sidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;
  openSidebar: () => void;
  unresolvedCount: number;
}

// ブラウザ向けパッケージなので @types/node は入れず、参照する形だけを局所宣言する。
// 実行時に process が無い環境では ReferenceError になるが、下の try で拾う。
declare const process: { env: { NODE_ENV?: string } };

/**
 * 本番ビルドかどうか。バンドラ（Next / Vite）は `process.env.NODE_ENV` を
 * 静的置換するため、本番では条件が定数に畳まれ、レビュー UI ごと dead code
 * 除去されうる（置換されるのはこの字面なので、書き換えない）。
 * `process` が無い環境（一部の worker 等）でも落ちないように try で包む。
 */
function isProductionBuild(): boolean {
  try {
    return process.env.NODE_ENV === "production";
  } catch {
    return false;
  }
}

export interface UseCommentShellOptions extends UseCommentsOptions {
  /**
   * レビュー UI を有効にするか。既定は**本番ビルド以外で有効**。
   *
   * 本パッケージはデザイン確認用の開発ツールで、本番の利用者に見せるものではない。
   * ただし組み込み方はホスト側の自由なので、既定で本番を落とす安全側に倒す。
   * ステージングなど本番ビルドのまま使いたい場合だけ `true` を明示する。
   */
  enabled?: boolean;
}

/**
 * @param target レビュー対象画面を識別するキー（パス名など）。
 * @param options `remote` を渡すと共有レビューサーバーへ保存する（既定は localStorage）。
 *   `enabled` で有効・無効を明示できる（既定は本番ビルド以外で有効）。
 */
export function useCommentShell(
  target: string,
  options: UseCommentShellOptions = {},
): CommentShellState {
  const enabled = options.enabled ?? !isProductionBuild();
  // 無効時は共有サーバーへの通信も止める（UI を隠すだけでは fetch が走ってしまう）。
  const commentsOptions = useMemo<UseCommentsOptions>(
    () => (enabled ? { remote: options.remote } : {}),
    [enabled, options.remote],
  );
  const comments = useComments(target, commentsOptions);
  const [mode, setMode] = useState(false);
  const [visible, setVisible] = useState(readVisible);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(VISIBLE_KEY, visible ? "1" : "0");
    } catch {
      // localStorage 不可の環境は無視
    }
  }, [visible]);

  // ホスト側のメニュー等から発火するイベントを受けてサイドバーを開く。
  useEffect(() => {
    const open = () => setSidebarOpen(true);
    window.addEventListener(OPEN_COMMENTS_EVENT, open);
    return () => window.removeEventListener(OPEN_COMMENTS_EVENT, open);
  }, []);

  const toggleMode = useCallback(() => setMode((value) => !value), []);
  const exitMode = useCallback(() => setMode(false), []);
  const toggleVisible = useCallback(() => setVisible((value) => !value), []);
  const openSidebar = useCallback(() => setSidebarOpen(true), []);

  const unresolvedCount = comments.threads.filter(
    (thread) => thread.state !== "closed",
  ).length;

  return useMemo(
    () => ({
      target,
      comments,
      available: enabled && comments.available,
      mode,
      setMode,
      toggleMode,
      exitMode,
      visible,
      setVisible,
      toggleVisible,
      sidebarOpen,
      setSidebarOpen,
      openSidebar,
      unresolvedCount,
    }),
    [
      target,
      comments,
      enabled,
      mode,
      setMode,
      toggleMode,
      exitMode,
      visible,
      setVisible,
      toggleVisible,
      sidebarOpen,
      openSidebar,
      unresolvedCount,
    ],
  );
}
