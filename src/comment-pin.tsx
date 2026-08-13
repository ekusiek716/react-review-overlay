// コメントピン。resolveAnchor で得た絶対座標へ吹き出し型で配置する。
// クリックで Popover を開きスレッドを表示する。

import { Monitor } from "lucide-react";
import { Button, Popover, PopoverContent, PopoverTrigger } from "./primitives";
import { CommentThread } from "./comment-thread";
import type { CommentThread as CommentThreadData } from "./types";
import type { CommentsApi } from "./use-comments";

export function CommentPin({
  thread,
  x,
  y,
  resolved,
  maxX,
  open,
  onOpenChange,
  comments,
}: {
  thread: CommentThreadData;
  x: number;
  y: number;
  resolved: boolean;
  maxX: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  comments: CommentsApi;
}) {
  const clampedX = Math.min(Math.max(x, 8), Math.max(8, maxX - 8));
  const isClosed = thread.state === "closed";
  return (
    <div
      data-comment-ui
      className="absolute"
      style={{
        left: clampedX,
        top: y,
        transform: "translate(-50%, -100%)",
        pointerEvents: "auto",
      }}
    >
      <Popover open={open} onOpenChange={onOpenChange}>
        <PopoverTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            aria-label={`コメント: ${thread.author.login}`}
            className={`flex h-auto items-center gap-1 rounded-full rounded-bl-none bg-[var(--ro-surface)] py-1 pl-1 pr-2 shadow-[var(--ro-shadow-md)] transition-transform hover:scale-105 ${
              resolved
                ? "border border-[var(--ro-border-accent)]"
                : "border border-dashed border-[var(--ro-border-caution)]"
            } ${isClosed ? "opacity-60" : ""}`}
          >
            <Monitor className="size-4" />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="start"
          sideOffset={8}
          className="max-h-[70vh] w-[340px] max-w-[calc(100vw-24px)] overflow-y-auto p-4"
        >
          <CommentThread thread={thread} comments={comments} />
        </PopoverContent>
      </Popover>
    </div>
  );
}
