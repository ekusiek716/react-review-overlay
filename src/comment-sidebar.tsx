// コメント一覧サイドバー（Sheet, side=right）。新着順の単一リストで、
// 各カードに未解決 / 解決済みの状態タグを出す。
// 現在の幅で位置を再現できないスレッドには注記を出す。

import { useMemo } from "react";
import { Monitor } from "lucide-react";
import {
  Badge,
  Button,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "./primitives";
import { resolveAnchor } from "./anchor";
import type { CommentThread as CommentThreadData } from "./types";

function SidebarCard({
  thread,
  onSelect,
}: {
  thread: CommentThreadData;
  onSelect: (thread: CommentThreadData) => void;
}) {
  const position = thread.anchor ? resolveAnchor(thread.anchor) : null;
  const locatable = position !== null;
  const resolved = thread.state === "closed";

  return (
    <div className="flex flex-col gap-1">
      <Button
        variant="ghost"
        className="h-auto w-full flex-col items-stretch gap-2 rounded-[var(--ro-radius-lg)] border border-[var(--ro-border-low)] p-3 text-left"
        onClick={() => onSelect(thread)}
      >
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[var(--ro-surface-muted)] text-[var(--ro-text-medium)]">
            <Monitor className="size-3.5" />
          </span>
          <span className="ro-typo-label-sm truncate text-[var(--ro-text-high)]">
            {thread.author.login}
          </span>
          <Badge
            variant={resolved ? "muted" : "warning"}
            className="ml-auto shrink-0"
          >
            {resolved ? "解決済み" : "未解決"}
          </Badge>
        </div>
        <p className="ro-typo-body-sm line-clamp-2 whitespace-pre-wrap break-words text-[var(--ro-text-medium)]">
          {thread.body}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {thread.anchor?.layer && (
            <Badge variant="muted">{thread.anchor.layer}</Badge>
          )}
          {thread.anchor && (
            <Badge variant="muted">{thread.anchor.width}px</Badge>
          )}
        </div>
        {!locatable && (
          <p className="ro-typo-body-xs text-[var(--ro-text-low)]">
            この幅では位置を表示できません
          </p>
        )}
      </Button>
    </div>
  );
}

export function CommentSidebar({
  open,
  onOpenChange,
  threads,
  onSelect,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  threads: CommentThreadData[];
  onSelect: (thread: CommentThreadData) => void;
}) {
  // 新着順（createdAt 降順）の単一リスト
  const sorted = useMemo(
    () =>
      [...threads].sort(
        (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt),
      ),
    [threads],
  );
  const unresolvedCount = threads.filter(
    (thread) => thread.state !== "closed",
  ).length;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full max-w-[380px] gap-0 overflow-y-auto"
      >
        <SheetHeader>
          <SheetTitle>コメント一覧</SheetTitle>
          <SheetDescription>
            コメント {threads.length}件（未解決 {unresolvedCount}件）
          </SheetDescription>
        </SheetHeader>

        <div className="flex flex-col gap-2 px-4 pb-6">
          {sorted.length === 0 ? (
            <p className="ro-typo-body-sm text-[var(--ro-text-low)]">
              コメントはまだありません
            </p>
          ) : (
            sorted.map((thread) => (
              <SidebarCard
                key={thread.id}
                thread={thread}
                onSelect={onSelect}
              />
            ))
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
