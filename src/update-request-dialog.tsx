// 未解決コメントを選んで修正依頼文にまとめ、クリップボードへコピーするダイアログ。

import { useState } from "react";
import { Check, Clipboard, ExternalLink } from "lucide-react";
import {
  Alert,
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Textarea,
} from "./primitives";
import { buildUpdateRequestPrompt } from "./request-prompt";
import type { CommentThread, CommentThreadId } from "./types";

const MAX_COMMENTS = 30;

export function UpdateRequestDialog({
  open,
  onOpenChange,
  target,
  threads,
  headline,
  shareUrl,
  shareLabel = "共有先を開く",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  target: string;
  threads: CommentThread[];
  /** 依頼文の冒頭行を差し替える（依頼先のツールに合わせたい場合）。 */
  headline?: string;
  /** 指定すると「コピーして開く」ボタンを出す（チャットや Issue 作成画面の URL）。 */
  shareUrl?: string;
  shareLabel?: string;
}) {
  const unresolved = threads.filter((thread) => thread.state === "open");
  const [selected, setSelected] = useState<CommentThreadId[]>([]);
  const [instruction, setInstruction] = useState("");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  const [previousOpen, setPreviousOpen] = useState(open);
  if (open !== previousOpen) {
    setPreviousOpen(open);
    if (open) {
      setSelected(unresolved.map((thread) => thread.id));
      setInstruction("");
      setCopied(false);
      setError("");
    }
  }

  const chosen = unresolved.filter((thread) => selected.includes(thread.id));
  const prompt = buildUpdateRequestPrompt({
    target,
    threads: chosen,
    instruction,
    headline,
  });

  const toggle = (id: CommentThreadId) => {
    setSelected((current) =>
      current.includes(id)
        ? current.filter((value) => value !== id)
        : [...current, id],
    );
    setCopied(false);
    setError("");
  };

  const copyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      setError("");
    } catch {
      setCopied(false);
      setError("コピーできませんでした。依頼文を選択してコピーしてください");
    }
  };

  const copyAndOpenShare = () => {
    void copyPrompt();
    if (shareUrl) window.open(shareUrl, "_blank", "noopener,noreferrer");
  };

  const tooMany = selected.length > MAX_COMMENTS;
  const empty = selected.length === 0 && !instruction.trim();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>コメントから修正依頼を作成</DialogTitle>
          <DialogDescription>
            選んだコメントを共有用の依頼文にまとめます。
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <Alert
            variant="info"
            description="コメントはこのブラウザにだけ保存されています。共有や修正依頼は生成した文面を貼り付けてください。"
          />

          <section className="flex flex-col gap-2">
            <h3 className="ro-typo-label-sm text-[var(--ro-text-medium)]">
              未解決のコメント（{unresolved.length}）
            </h3>
            {unresolved.length === 0 ? (
              <p className="ro-typo-body-sm text-[var(--ro-text-low)]">
                未解決コメントはありません。追加指示だけでも依頼できます。
              </p>
            ) : (
              <div className="flex flex-col gap-1">
                {unresolved.map((thread) => (
                  <Checkbox
                    key={thread.id}
                    checked={selected.includes(thread.id)}
                    onCheckedChange={() => toggle(thread.id)}
                    containerClassName="items-start"
                    label={
                      <span className="flex min-w-0 flex-col gap-0.5">
                        <span className="ro-typo-label-sm text-[var(--ro-text-high)]">
                          {thread.anchor?.layer ?? "コメント"}
                        </span>
                        <span className="ro-typo-body-sm line-clamp-2 whitespace-pre-wrap break-words text-[var(--ro-text-medium)]">
                          {thread.body}
                        </span>
                      </span>
                    }
                  />
                ))}
              </div>
            )}
          </section>

          <label className="flex flex-col gap-1">
            <span className="ro-typo-label-sm text-[var(--ro-text-medium)]">
              追加指示（任意）
            </span>
            <Textarea
              value={instruction}
              onChange={(event) => {
                setInstruction(event.target.value);
                setCopied(false);
                setError("");
              }}
              placeholder="コメント以外に直したいことがあれば書いてください"
              rows={3}
              maxLength={10000}
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="ro-typo-label-sm text-[var(--ro-text-medium)]">
              修正依頼文
            </span>
            <Textarea
              aria-label="生成された修正依頼文"
              readOnly
              rows={12}
              value={prompt}
              className="font-mono"
            />
          </label>

          {tooMany && (
            <Alert
              variant="caution"
              description={`一度に選べるコメントは${MAX_COMMENTS}件までです`}
            />
          )}
          {error && <Alert variant="error" description={error} />}
          {copied && (
            <Alert
              variant="success"
              title="コピーしました"
              description="依頼先へ貼り付けてください"
            />
          )}
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            閉じる
          </Button>
          <Button
            variant="secondary"
            onClick={() => void copyPrompt()}
            disabled={empty || tooMany}
          >
            {copied ? (
              <Check className="size-4" />
            ) : (
              <Clipboard className="size-4" />
            )}
            コピー
          </Button>
          {shareUrl && (
            <Button onClick={copyAndOpenShare} disabled={empty || tooMany}>
              <ExternalLink className="size-4" />
              コピーして{shareLabel}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
