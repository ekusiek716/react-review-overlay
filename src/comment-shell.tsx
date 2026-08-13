// レビュー対象画面を包み、コメント機能が利用可能な環境でのみ描画レイヤを差し込む。
// 状態は useCommentShell（ホストアプリ側で呼ぶ）が保持し、操作 UI は ReviewToolbar が担う。

import type { ReactNode } from "react";
import { CommentLayer } from "./comment-layer";
import type { CommentShellState } from "./use-comment-shell";

export function CommentShell({
  shell,
  children,
}: {
  shell: CommentShellState;
  children: ReactNode;
}) {
  return (
    <>
      {children}
      {shell.available && (
        <CommentLayer
          comments={shell.comments}
          mode={shell.mode}
          onExitMode={shell.exitMode}
          visible={shell.visible}
          sidebarOpen={shell.sidebarOpen}
          onSidebarOpenChange={shell.setSidebarOpen}
        />
      )}
    </>
  );
}
