// 画面の隅に浮かべるレビュー操作ツールバー。
// コメントモードの切り替え・ピンの表示/非表示・コメント一覧・修正依頼の作成をまとめる。
// ホストアプリのヘッダー構造に依存させないため、独立したフローティング UI にしてある。
//
// ホストアプリの UI と混ざらないよう、面の色はツールクローム専用の `--ro-chrome-*` 変数
// （既定は暗色）を使う。また Clerk の開発ウィジェット等の常駐 UI と物理的に衝突するため、
// 4 隅へのドック移動と極細ストリップへの折りたたみを備える（どちらも localStorage に永続化）。
//
// ただし移動・折りたたみボタンは「他の常駐 UI に覆われている」状況ではクリックが届かない
// （Clerk の開発ウィジェットは z-index: 2147483647 = 32bit int 最大値を使うため、z-index の
// 引き上げでは原理的に前面へ出られない）。そのため覆われていても確実に届く操作経路として
// キーボードショートカットを用意している。z-index の引き上げ（--ro-z-chrome）は
// 「アプリ本体の UI に埋もれない」ための対策で、第三者ウィジェット対策はこちらが担う。

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  LogIn,
  MessageSquare,
  MessageSquarePlus,
  Move,
  Send,
} from "lucide-react";
import { Button } from "./primitives";
import { UpdateRequestDialog } from "./update-request-dialog";
import type { CommentShellState } from "./use-comment-shell";

/** ツールバーをドックできる画面の 4 隅。 */
export type ReviewToolbarDock =
  "bottom-right" | "bottom-left" | "top-right" | "top-left";

const DOCKS: ReviewToolbarDock[] = [
  "bottom-right",
  "bottom-left",
  "top-left",
  "top-right",
];

/** 折りたたみのトグル: Ctrl + Alt + Shift + R。 */
const SHORTCUT_TOGGLE_CODE = "KeyR";
/** ドック位置の巡回: Ctrl + Alt + Shift + D。 */
const SHORTCUT_DOCK_CODE = "KeyD";
const SHORTCUT_TOGGLE_LABEL = "Ctrl + Alt + Shift + R";
const SHORTCUT_DOCK_LABEL = "Ctrl + Alt + Shift + D";
/** ショートカット操作のフィードバックを表示し続ける時間（ms）。 */
const HINT_DURATION = 1800;

const COLLAPSED_KEY = "review-overlay:collapsed";
const DOCK_KEY = "review-overlay:dock";

const DOCK_LABEL: Record<ReviewToolbarDock, string> = {
  "bottom-right": "右下",
  "bottom-left": "左下",
  "top-right": "右上",
  "top-left": "左上",
};

/** 展開時のツールバー本体の配置。 */
const BAR_POSITION: Record<ReviewToolbarDock, string> = {
  "bottom-right": "bottom-4 right-4",
  "bottom-left": "bottom-4 left-4",
  "top-right": "top-4 right-4",
  "top-left": "top-4 left-4",
};

/** 折りたたみストリップの配置。画面端に密着させ、常駐 UI と重なりにくくする。 */
const STRIP_POSITION: Record<ReviewToolbarDock, string> = {
  "bottom-right": "bottom-0 right-6 rounded-t-[var(--ro-radius-sm)]",
  "bottom-left": "bottom-0 left-6 rounded-t-[var(--ro-radius-sm)]",
  "top-right": "top-0 right-6 rounded-b-[var(--ro-radius-sm)]",
  "top-left": "top-0 left-6 rounded-b-[var(--ro-radius-sm)]",
};

/**
 * ショートカットの押下判定。
 *
 * 修飾キーは Ctrl + Alt + Shift の 3 つを要求する。ブラウザ標準（Ctrl/Cmd+Shift+R 等）・
 * OS 標準（Windows の Alt+Shift 単体でのレイアウト切替は文字キーを伴うと発火しない）・
 * IME の変換操作（Ctrl+Space / 変換キー等）のいずれとも重ならず、ホストアプリ側の
 * ショートカットとも衝突しにくい組み合わせを選んでいる。
 *
 * キーの識別には `event.key` ではなく `event.code`（物理キー）を使う。`event.key` は修飾キー
 * やレイアウトによって別の文字になるため、日本語（JIS）キーボードでも同じ物理キーで押せる
 * ようにするには `code` の比較が必要。
 */
function matchesShortcut(event: KeyboardEvent, code: string): boolean {
  return (
    event.code === code &&
    event.ctrlKey &&
    event.altKey &&
    event.shiftKey &&
    // Cmd（mac）/ Win キーとの同時押しは別のショートカットなので拾わない。
    !event.metaKey
  );
}

/**
 * 入力中かどうか。テキスト入力・IME 変換中はショートカットを発火させない。
 *
 * - `event.isComposing`（および未対応環境向けの keyCode 229）で IME 変換中を除外する
 * - フォーカスが input / textarea / select / contenteditable の中にある場合は除外する。
 *   `closest()` で祖先も見るので、本パッケージのコメント入力欄（contenteditable な
 *   ラッパー内も含む）でも誤爆しない
 */
function isTypingTarget(event: KeyboardEvent): boolean {
  if (event.isComposing || event.keyCode === 229) return true;
  const target = event.target as HTMLElement | null;
  if (!target || typeof target.closest !== "function") return false;
  return Boolean(
    target.closest(
      'input, textarea, select, [contenteditable=""], [contenteditable="true"]',
    ),
  );
}

function isDock(value: unknown): value is ReviewToolbarDock {
  return typeof value === "string" && (DOCKS as string[]).includes(value);
}

function readCollapsed(): boolean {
  try {
    return window.localStorage.getItem(COLLAPSED_KEY) === "1";
  } catch {
    return false;
  }
}

function readDock(fallback: ReviewToolbarDock): ReviewToolbarDock {
  try {
    const stored = window.localStorage.getItem(DOCK_KEY);
    return isDock(stored) ? stored : fallback;
  } catch {
    return fallback;
  }
}

export function ReviewToolbar({
  shell,
  className,
  headline,
  shareUrl,
  shareLabel,
  dock: dockProp = "top-right",
}: {
  shell: CommentShellState;
  className?: string;
  /** 修正依頼文の冒頭行を差し替える。 */
  headline?: string;
  /** 指定すると修正依頼ダイアログに「コピーして開く」ボタンを出す。 */
  shareUrl?: string;
  shareLabel?: string;
  /**
   * ドック位置の初期値（既定は右上）。開発時は右下を Clerk の開発ウィジェット、
   * 左下を Next.js の開発インジケータが占有するため、空いている右上を既定にしている。
   * 画面上の移動ボタンで変更でき、その場合はユーザーの選択が永続化されて優先される。
   */
  dock?: ReviewToolbarDock;
}) {
  // 未解決件数・折りたたみ状態は localStorage 由来なので、サーバー描画と食い違わないようマウント後に出す。
  const [mounted, setMounted] = useState(false);
  const [requestOpen, setRequestOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [dock, setDock] = useState<ReviewToolbarDock>(() => readDock(dockProp));
  useEffect(() => setMounted(true), []);

  useEffect(() => {
    try {
      window.localStorage.setItem(COLLAPSED_KEY, collapsed ? "1" : "0");
    } catch {
      // localStorage 不可の環境は無視
    }
  }, [collapsed]);

  useEffect(() => {
    try {
      window.localStorage.setItem(DOCK_KEY, dock);
    } catch {
      // localStorage 不可の環境は無視
    }
  }, [dock]);

  // ショートカット操作の結果を短時間だけ画面に出す（どこへ移動したか分からなくならないように）。
  const [hint, setHint] = useState<{ id: number; text: string } | null>(null);
  const hintTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showHint = useCallback((text: string) => {
    setHint({ id: Date.now(), text });
    if (hintTimer.current) clearTimeout(hintTimer.current);
    hintTimer.current = setTimeout(() => setHint(null), HINT_DURATION);
  }, []);
  useEffect(
    () => () => {
      if (hintTimer.current) clearTimeout(hintTimer.current);
    },
    [],
  );

  const cycleDock = useCallback(() => {
    setDock((current) => {
      const next = DOCKS[(DOCKS.indexOf(current) + 1) % DOCKS.length]!;
      showHint(`レビューツールバーを${DOCK_LABEL[next]}へ移動しました`);
      return next;
    });
  }, [showHint]);

  // 覆われていても操作できる経路。capture 段で拾い、ホスト側のハンドラより先に判定する。
  useEffect(() => {
    if (!shell.available) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget(event)) return;
      if (matchesShortcut(event, SHORTCUT_TOGGLE_CODE)) {
        event.preventDefault();
        setCollapsed((current) => {
          showHint(
            current
              ? "レビューツールバーを開きました"
              : `レビューツールバーを畳みました（${SHORTCUT_TOGGLE_LABEL} で復帰）`,
          );
          return !current;
        });
        return;
      }
      if (matchesShortcut(event, SHORTCUT_DOCK_CODE)) {
        event.preventDefault();
        cycleDock();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [shell.available, cycleDock, showHint]);

  // ホバー/フォーカス中のボタンの説明チップ。native の title だと表示が遅く
  // スタイルも環境依存なので、ツールクロームと同じ様式のチップを自前で出す。
  const [tip, setTip] = useState<string | null>(null);
  const tipProps = (text: string) => ({
    onMouseEnter: () => setTip(text),
    onMouseLeave: () => setTip((current) => (current === text ? null : current)),
    onFocus: () => setTip(text),
    onBlur: () => setTip((current) => (current === text ? null : current)),
  });

  if (!mounted || !shell.available) return null;

  const isTop = dock === "top-right" || dock === "top-left";
  const hasUnresolved = shell.unresolvedCount > 0;
  // 共有サーバー利用時、未ログインだと読み書きできない。コメント操作の代わりに
  // ログイン導線だけを出す（localStorage 保存では signInUrl が null なので出ない）。
  const signInHref =
    shell.comments.viewer === null ? shell.comments.signInUrl : null;
  // ghost ボタンの色はホスト向けの `--ro-*` 既定（明色前提）なので、クローム面用に上書きする。
  const chromeGhost =
    "text-[var(--ro-chrome-text)] hover:bg-[var(--ro-chrome-surface-hover)] hover:text-[var(--ro-chrome-text-strong)]";

  // ショートカットのフィードバック。ツールバー自身より前面（--ro-z-hint）に出し、
  // 覆われている状況でも「押せた / どこへ移動したか」が分かるようにする。
  const hintNode = (
    <div
      data-comment-ui
      // 空の待機中にホスト画面のstatus検索へ混ざらないよう、通知中だけstatusとして公開する。
      role={hint ? "status" : undefined}
      aria-live="polite"
      className={[
        "pointer-events-none fixed left-1/2 z-[var(--ro-z-hint)] -translate-x-1/2",
        "rounded-full border border-[var(--ro-chrome-border)] bg-[var(--ro-chrome-surface)]",
        "px-3 py-1.5 text-[var(--ro-chrome-text-strong)] shadow-[var(--ro-shadow-lg)] ro-typo-body-sm",
        isTop ? "top-16" : "bottom-16",
        // aria-live領域は常に残し、通知中だけroleと表示を有効にする。
        hint ? "opacity-100" : "opacity-0",
      ].join(" ")}
    >
      {hint?.text ?? ""}
    </div>
  );

  if (collapsed) {
    return (
      <>
        {hintNode}
        <button
          type="button"
          data-comment-ui
          aria-label={`レビューツールバーを開く（${DOCK_LABEL[dock]} / ${SHORTCUT_TOGGLE_LABEL}）`}
          title={`レビューツールバーを開く（${SHORTCUT_TOGGLE_LABEL}）`}
          onClick={() => setCollapsed(false)}
          className={[
            "fixed z-[var(--ro-z-chrome)] h-1.5 w-16 bg-[var(--ro-chrome-surface)]",
            "hover:bg-[var(--ro-chrome-accent-strong)]",
            STRIP_POSITION[dock],
            className ?? "",
          ].join(" ")}
        >
          {/* 折りたたみ中でも未解決コメントの存在が分かるよう、帯からわずかに出るドットを置く。 */}
          {hasUnresolved && (
            <span
              aria-hidden
              className={[
                "absolute right-1 size-2 rounded-full bg-[var(--ro-chrome-alert)]",
                isTop ? "-bottom-1" : "-top-1",
              ].join(" ")}
            />
          )}
          <span className="sr-only">
            {hasUnresolved ? `未解決 ${shell.unresolvedCount} 件` : ""}
          </span>
        </button>
      </>
    );
  }

  return (
    <>
      {hintNode}
      <div
        data-comment-ui
        className={[
          "fixed z-[var(--ro-z-chrome)] flex items-center gap-1 rounded-full border",
          "border-[var(--ro-chrome-border)] bg-[var(--ro-chrome-surface)] p-1 shadow-[var(--ro-shadow-lg)]",
          BAR_POSITION[dock],
          className ?? "",
        ].join(" ")}
      >
        {/* ボタン説明チップ。ツールバーの上下（画面端の反対側）へ、ドック側の端に寄せて出す。 */}
        {tip && (
          <div
            aria-hidden
            className={[
              "pointer-events-none absolute whitespace-nowrap rounded-full border",
              "border-[var(--ro-chrome-border)] bg-[var(--ro-chrome-surface)]",
              "px-3 py-1.5 text-[var(--ro-chrome-text-strong)] shadow-[var(--ro-shadow-lg)] ro-typo-body-sm",
              isTop ? "top-full mt-2" : "bottom-full mb-2",
              dock === "top-right" || dock === "bottom-right"
                ? "right-0"
                : "left-0",
            ].join(" ")}
          >
            {tip}
          </div>
        )}
        {signInHref ? (
          <Button
            variant="ghost"
            size="icon"
            className={["rounded-full", chromeGhost].join(" ")}
            aria-label="GitHub でログインしてレビューに参加する"
            {...tipProps("GitHub でログインするとコメントを共有できます")}
            onClick={() => {
              window.location.href = signInHref;
            }}
          >
            <LogIn className="size-4" />
          </Button>
        ) : (
        <Button
          variant="ghost"
          size="icon"
          className={[
            "rounded-full",
            shell.mode
              ? "bg-[var(--ro-chrome-accent)] text-[var(--ro-chrome-text-on-accent)] hover:bg-[var(--ro-chrome-accent)] hover:text-[var(--ro-chrome-text-on-accent)]"
              : chromeGhost,
          ].join(" ")}
          aria-pressed={shell.mode}
          aria-label={
            shell.mode ? "コメントモードを終了" : "コメントモードを開始"
          }
          {...tipProps(
            shell.mode
              ? "コメントモードを終了（Esc）"
              : "クリックした箇所にコメントする",
          )}
          onClick={shell.toggleMode}
        >
          <MessageSquarePlus className="size-4" />
        </Button>
        )}

        <Button
          variant="ghost"
          size="icon"
          className={["rounded-full", chromeGhost].join(" ")}
          aria-pressed={shell.visible}
          aria-label={
            shell.visible ? "コメントピンを隠す" : "コメントピンを表示"
          }
          {...tipProps(
            shell.visible ? "コメントピンを隠す" : "コメントピンを表示",
          )}
          onClick={shell.toggleVisible}
        >
          {shell.visible ? (
            <Eye className="size-4" />
          ) : (
            <EyeOff className="size-4" />
          )}
        </Button>

        <Button
          variant="ghost"
          size="icon"
          className={["relative rounded-full", chromeGhost].join(" ")}
          aria-label="コメント一覧を開く"
          {...tipProps("コメント一覧を開く")}
          onClick={shell.openSidebar}
        >
          <MessageSquare className="size-4" />
          {hasUnresolved && (
            <span className="absolute -right-0.5 -top-0.5 flex min-w-4 items-center justify-center rounded-full bg-[var(--ro-chrome-alert)] px-1 text-[0.625rem] font-semibold leading-4 text-[var(--ro-chrome-text-on-accent)]">
              {shell.unresolvedCount}
            </span>
          )}
        </Button>

        <Button
          variant="ghost"
          size="icon"
          className={["rounded-full", chromeGhost].join(" ")}
          aria-label="コメントから修正依頼を作成"
          {...tipProps("コメントから修正依頼を作成")}
          onClick={() => setRequestOpen(true)}
        >
          <Send className="size-4" />
        </Button>

        {/* ここから先はツールバー自体の操作（アプリ操作と区別するため区切る）。 */}
        <span
          aria-hidden
          className="mx-0.5 h-5 w-px bg-[var(--ro-chrome-border)]"
        />

        <Button
          variant="ghost"
          size="icon"
          className={["rounded-full", chromeGhost].join(" ")}
          aria-label={`ツールバーの位置を変える（現在: ${DOCK_LABEL[dock]} / ${SHORTCUT_DOCK_LABEL}）`}
          {...tipProps(
            `ツールバーの位置を変える（現在: ${DOCK_LABEL[dock]} / ${SHORTCUT_DOCK_LABEL}）`,
          )}
          onClick={cycleDock}
        >
          <Move className="size-4" />
        </Button>

        <Button
          variant="ghost"
          size="icon"
          className={["rounded-full", chromeGhost].join(" ")}
          aria-label={`レビューツールバーを畳む（${SHORTCUT_TOGGLE_LABEL}）`}
          {...tipProps(`レビューツールバーを畳む（${SHORTCUT_TOGGLE_LABEL}）`)}
          onClick={() => setCollapsed(true)}
        >
          {isTop ? (
            <ChevronUp className="size-4" />
          ) : (
            <ChevronDown className="size-4" />
          )}
        </Button>
      </div>

      <UpdateRequestDialog
        open={requestOpen}
        onOpenChange={setRequestOpen}
        target={shell.target}
        threads={shell.comments.threads}
        headline={headline}
        shareUrl={shareUrl}
        shareLabel={shareLabel}
      />
    </>
  );
}
