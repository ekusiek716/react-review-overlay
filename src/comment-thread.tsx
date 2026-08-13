import { useState } from "react";
import { Check, Monitor, Pencil, RotateCcw, Trash2 } from "lucide-react";
import {
  Alert,
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
  Badge,
  Button,
  Separator,
  Textarea,
} from "./primitives";
import type { CommentThread as CommentThreadData } from "./types";
import type { CommentsApi } from "./use-comments";

function relativeTime(iso: string): string {
  const then = new Date(iso).getTime();
  if (!Number.isFinite(then)) return "";
  const minutes = Math.floor((Date.now() - then) / 60000);
  if (minutes < 1) return "たった今";
  if (minutes < 60) return `${minutes}分前`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}時間前`;
  return `${Math.floor(hours / 24)}日前`;
}

export function CommentThread({
  thread,
  comments,
  onResolvedChange,
}: {
  thread: CommentThreadData;
  comments: CommentsApi;
  onResolvedChange?: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(thread.body);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const resolved = thread.state === "closed";

  const save = async () => {
    const body = draft.trim();
    if (!body) return;
    setBusy(true);
    const result = await comments.editThread(thread.id, body);
    setBusy(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setEditing(false);
    setError("");
  };

  const toggleResolved = async () => {
    setBusy(true);
    const result = await comments.resolveThread(thread.id, !resolved);
    setBusy(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setError("");
    onResolvedChange?.();
  };

  const remove = async () => {
    setBusy(true);
    const result = await comments.deleteThread(thread.id);
    setBusy(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    onResolvedChange?.();
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[var(--ro-surface-muted)] text-[var(--ro-text-medium)]">
            <Monitor className="size-3.5" />
          </span>
          <span className="ro-typo-label-sm truncate">このブラウザ</span>
          <span className="ro-typo-body-xs shrink-0 text-[var(--ro-text-low)]">
            {relativeTime(thread.createdAt)}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {thread.anchor?.layer && (
            <Badge variant="muted">{thread.anchor.layer}</Badge>
          )}
          <Badge variant={resolved ? "muted" : "info"}>
            {resolved ? "解決済み" : "未解決"}
          </Badge>
        </div>
      </div>

      {editing ? (
        <div className="flex flex-col gap-2">
          <Textarea
            aria-label="コメントを編集"
            rows={4}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => {
                setDraft(thread.body);
                setEditing(false);
              }}
            >
              キャンセル
            </Button>
            <Button
              size="sm"
              disabled={busy || !draft.trim()}
              onClick={() => void save()}
            >
              保存
            </Button>
          </div>
        </div>
      ) : (
        <p className="ro-typo-body-sm whitespace-pre-wrap break-words text-[var(--ro-text-high)]">
          {thread.body}
        </p>
      )}

      {error && <Alert variant="error" description={error} />}

      <Separator />

      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          disabled={busy}
          onClick={() => void toggleResolved()}
        >
          {resolved ? (
            <>
              <RotateCcw className="size-3.5" />
              再オープン
            </>
          ) : (
            <>
              <Check className="size-3.5" />
              解決
            </>
          )}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          disabled={busy || editing}
          onClick={() => {
            setDraft(thread.body);
            setEditing(true);
          }}
        >
          <Pencil className="size-3.5" />
          編集
        </Button>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="ghost" size="sm" disabled={busy}>
              <Trash2 className="size-3.5" />
              削除
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>コメントを削除しますか？</AlertDialogTitle>
              <AlertDialogDescription>
                このブラウザから削除すると元に戻せません。
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>キャンセル</AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                onClick={() => void remove()}
              >
                削除する
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>

      <p className="ro-typo-body-xs text-[var(--ro-text-low)]">
        このコメントは、この端末のこのブラウザにだけ保存されています。
      </p>
    </div>
  );
}
