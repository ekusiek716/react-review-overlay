// コメントの描画レイヤ。document.body へ portal し、ピン再配置・コメントモードの
// クリック捕捉・作成フォーム・サイドバーをまとめて扱う。

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Send } from "lucide-react";
import {
  Alert,
  Button,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Textarea,
} from "./primitives";
import {
  buildAnchor,
  layerCandidates,
  layerLabel,
  layerSize,
  resolveAnchor,
} from "./anchor";
import { CommentPin } from "./comment-pin";
import { CommentSidebar } from "./comment-sidebar";
import type {
  CommentAnchor,
  CommentThread as CommentThreadData,
  CommentThreadId,
} from "./types";
import type { CommentsApi } from "./use-comments";

interface PinPos {
  thread: CommentThreadData;
  x: number;
  y: number;
  resolved: boolean;
}

interface Layout {
  height: number;
  scrollWidth: number;
  pins: PinPos[];
}

interface Draft {
  anchor: CommentAnchor;
  x: number;
  y: number;
}

// 選択中レイヤーのハイライト（ビューポート座標）。
interface Highlight {
  top: number;
  left: number;
  width: number;
  height: number;
  label: string;
  size: string;
  index: number;
  total: number;
}

// コメント UI 自身を除いた、その座標の最前面の要素。
function elementAtPoint(clientX: number, clientY: number): Element | null {
  const stack = document.elementsFromPoint(clientX, clientY);
  const found = stack.find((element) => {
    if (element === document.documentElement || element === document.body) {
      return false;
    }
    return !element.closest("[data-comment-ui]");
  });
  return found ?? null;
}

// 既定はカーソル直下の要素（DevTools と同じ）。↑ で親、↓ で子へたどる。
function defaultLayerIndex(): number {
  return 0;
}

function CommentCreateForm({
  anchor,
  comments,
  onDone,
}: {
  anchor: CommentAnchor;
  comments: CommentsApi;
  onDone: () => void;
}) {
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = useCallback(async () => {
    const trimmed = body.trim();
    if (!trimmed) return;
    setBusy(true);
    setError(null);
    const result = await comments.createThread(trimmed, anchor);
    setBusy(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    onDone();
  }, [body, anchor, comments, onDone]);

  return (
    <div className="flex flex-col gap-2">
      <Textarea
        aria-label="コメントを入力"
        placeholder="コメントを入力..."
        rows={3}
        autoFocus
        value={body}
        onChange={(event) => setBody(event.target.value)}
      />
      {error && <Alert variant="error" description={error} />}
      <div className="flex justify-end">
        <Button
          size="sm"
          disabled={busy || !body.trim()}
          onClick={() => void submit()}
        >
          <Send className="size-3.5" />
          コメントする
        </Button>
      </div>
    </div>
  );
}

export function CommentLayer({
  comments,
  mode,
  onExitMode,
  visible,
  sidebarOpen,
  onSidebarOpenChange,
}: {
  comments: CommentsApi;
  mode: boolean;
  onExitMode: () => void;
  visible: boolean;
  sidebarOpen: boolean;
  onSidebarOpenChange: (open: boolean) => void;
}) {
  const { threads } = comments;
  // サーバーレンダリング時は document が無いため portal できない。
  // マウント後にだけ描画してハイドレーション不一致も避ける。
  const [mounted, setMounted] = useState(false);
  const [layout, setLayout] = useState<Layout>({
    height: 0,
    scrollWidth: 0,
    pins: [],
  });
  const [openThread, setOpenThread] = useState<CommentThreadId | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const frameRef = useRef<number | null>(null);
  const captureButtonRef = useRef<HTMLButtonElement | null>(null);
  // レイヤーピッカーの候補と選択位置（内側→外側）。描画は highlight 側で行う。
  const candidatesRef = useRef<Element[]>([]);
  const indexRef = useRef(0);
  // 直近にホバーしていた「カーソル直下の要素」。変わったら選択位置をリセットする。
  const hoveredRef = useRef<Element | null>(null);
  const [highlight, setHighlight] = useState<Highlight | null>(null);

  useEffect(() => setMounted(true), []);

  const syncHighlight = useCallback(() => {
    const element = candidatesRef.current[indexRef.current];
    if (!element || !element.isConnected) {
      setHighlight(null);
      return;
    }
    const rect = element.getBoundingClientRect();
    setHighlight({
      top: rect.top,
      left: rect.left,
      width: rect.width,
      height: rect.height,
      label: layerLabel(element),
      size: layerSize(element),
      index: indexRef.current,
      total: candidatesRef.current.length,
    });
  }, []);

  const updateTargetAtPoint = useCallback(
    (clientX: number, clientY: number): Element | null => {
      const target = elementAtPoint(clientX, clientY);
      if (!target) {
        hoveredRef.current = null;
        candidatesRef.current = [];
        indexRef.current = 0;
        setHighlight(null);
        return null;
      }
      if (target !== hoveredRef.current) {
        hoveredRef.current = target;
        candidatesRef.current = layerCandidates(target);
        indexRef.current = defaultLayerIndex();
      }
      syncHighlight();
      return target;
    },
    [syncHighlight],
  );

  const viewportCenter = useCallback(
    () => ({
      clientX: window.innerWidth / 2,
      clientY: window.innerHeight / 2,
    }),
    [],
  );

  // キーボード操作の起点。ポインタが無くても画面中央の要素を対象にできる。
  const updateTargetAtViewportCenter = useCallback(() => {
    const center = viewportCenter();
    updateTargetAtPoint(center.clientX, center.clientY);
  }, [updateTargetAtPoint, viewportCenter]);

  const startDraftAtPoint = useCallback(
    (clientX: number, clientY: number, useCachedTarget: boolean) => {
      let target = useCachedTarget
        ? (candidatesRef.current[indexRef.current] ?? null)
        : null;
      if (!target || !target.isConnected) {
        const hovered = updateTargetAtPoint(clientX, clientY);
        if (!hovered) return;
        // updateTargetAtPoint はカーソル直下の要素が変わらない限り candidatesRef と
        // 選択位置を保つので、矢印キーで選んだレイヤーがクリック確定でも尊重される。
        target = candidatesRef.current[indexRef.current] ?? null;
        if (!target) return;
      }
      const anchor = buildAnchor(target, clientX, clientY, layerLabel(target));
      setHighlight(null);
      setDraft({
        anchor,
        x: clientX + window.scrollX,
        y: clientY + window.scrollY,
      });
    },
    [updateTargetAtPoint],
  );

  // コメントモードに入ったら、フォーカスをキャプチャ用ボタンへ移して Enter で確定できる
  // ようにし、画面中央の要素を自動で対象にする（マウスなしでもピンを置ける）。
  useEffect(() => {
    if (!mode || draft) return;
    captureButtonRef.current?.focus({ preventScroll: true });
    const frame = window.requestAnimationFrame(updateTargetAtViewportCenter);
    return () => window.cancelAnimationFrame(frame);
  }, [mode, draft, updateTargetAtViewportCenter]);

  const recompute = useCallback(() => {
    const root = document.documentElement;
    const pins: PinPos[] = [];
    for (const thread of threads) {
      if (!thread.anchor) continue;
      const position = resolveAnchor(thread.anchor);
      if (!position) continue;
      pins.push({
        thread,
        x: position.x,
        y: position.y,
        resolved: position.resolved,
      });
    }
    setLayout({
      height: root.scrollHeight,
      scrollWidth: root.scrollWidth,
      pins,
    });
  }, [threads]);

  // scroll / resize / body の寸法変化で rAF スロットルしつつ再計算する
  useEffect(() => {
    if (!mounted) return;
    const schedule = () => {
      if (frameRef.current !== null) return;
      frameRef.current = window.requestAnimationFrame(() => {
        frameRef.current = null;
        recompute();
      });
    };
    schedule();
    window.addEventListener("scroll", schedule, {
      capture: true,
      passive: true,
    });
    window.addEventListener("resize", schedule);
    const observer = new ResizeObserver(schedule);
    observer.observe(document.body);
    return () => {
      window.removeEventListener("scroll", schedule, { capture: true });
      window.removeEventListener("resize", schedule);
      observer.disconnect();
      if (frameRef.current !== null) {
        window.cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      }
    };
  }, [mounted, recompute]);

  // コメントモード中の Escape 解除と、レイヤーの上下移動
  useEffect(() => {
    if (!mode) return;
    const move = (delta: number) => {
      const total = candidatesRef.current.length;
      if (total === 0) return;
      indexRef.current = Math.min(
        total - 1,
        Math.max(0, indexRef.current + delta),
      );
      syncHighlight();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setDraft(null);
        onExitMode();
        return;
      }
      if (draft) return;
      // ホバー前でも矢印キーからレイヤー選択を始められるよう、候補が無ければ
      // 画面中央の要素から候補を作る。
      if (candidatesRef.current.length === 0) {
        updateTargetAtViewportCenter();
      }
      // ArrowUp = 外側（親）へ / ArrowDown = 内側へ。ページスクロールは止める。
      if (event.key === "ArrowUp") {
        event.preventDefault();
        move(1);
      } else if (event.key === "ArrowDown") {
        event.preventDefault();
        move(-1);
      }
    };
    const onWheel = (event: WheelEvent) => {
      if (!event.altKey || draft) return;
      event.preventDefault();
      move(event.deltaY > 0 ? -1 : 1);
    };
    const onScroll = () => syncHighlight();
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("scroll", onScroll, {
      capture: true,
      passive: true,
    });
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("wheel", onWheel);
      window.removeEventListener("scroll", onScroll, { capture: true });
      // モードを抜けた（または draft へ移った）らピッカーの状態を捨てる
      hoveredRef.current = null;
      candidatesRef.current = [];
      indexRef.current = 0;
      setHighlight(null);
    };
  }, [mode, draft, onExitMode, syncHighlight, updateTargetAtViewportCenter]);

  // ホバー中はマウス下のレイヤー候補を作り直す。
  // 選択位置はカーソル直下の要素が変わったらリセットする（DevTools と同じ）。
  // レイヤー名で引き継ぐ方式は、どの要素の祖先にも含まれる div#root 等に一度乗ると
  // 以降ずっとその最外側へ張り付き、選択範囲が全画面のままになるため使わない。
  const handleCaptureMove = useCallback(
    (event: React.MouseEvent) => {
      if (draft) return;
      updateTargetAtPoint(event.clientX, event.clientY);
    },
    [draft, updateTargetAtPoint],
  );

  const handleCaptureClick = useCallback(
    (event: React.MouseEvent) => {
      if (draft) return;
      startDraftAtPoint(event.clientX, event.clientY, false);
    },
    [draft, startDraftAtPoint],
  );

  // Enter / Space はその時点で選択中のレイヤー（無ければ画面中央）にピンを置く。
  const handleCaptureKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLButtonElement>) => {
      if (draft) return;
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      const center = viewportCenter();
      startDraftAtPoint(center.clientX, center.clientY, true);
    },
    [draft, startDraftAtPoint, viewportCenter],
  );

  const handleSelect = useCallback(
    (thread: CommentThreadData) => {
      onSidebarOpenChange(false);
      if (!thread.anchor) return;
      const position = resolveAnchor(thread.anchor);
      if (!position) return;
      window.scrollTo({
        top: Math.max(0, position.y - window.innerHeight / 2),
        behavior: "smooth",
      });
      window.setTimeout(() => setOpenThread(thread.id), 120);
    },
    [onSidebarOpenChange],
  );

  const finishDraft = useCallback(() => {
    setDraft(null);
    onExitMode();
  }, [onExitMode]);

  if (!mounted) return null;

  return createPortal(
    <>
      {mode && (
        // キーボードでもピンを置けるよう、キャプチャ面はフォーカス可能なボタンにする。
        // クリックでその位置に、Enter / Space で画面中央（またはレイヤー選択中の要素）に配置する。
        <button
          ref={captureButtonRef}
          type="button"
          data-comment-ui
          aria-label="コメントを配置。クリックでその位置に配置、Enterで画面中央に配置、上下矢印で対象レイヤーを切り替えます"
          className="fixed inset-0 z-[var(--ro-z-layer)] cursor-crosshair rounded-none border-0 bg-transparent p-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--ro-accent)]"
          style={{ pointerEvents: "auto" }}
          onMouseMove={handleCaptureMove}
          onClick={handleCaptureClick}
          onKeyDown={handleCaptureKeyDown}
        />
      )}

      {mode && !draft && highlight && (
        <>
          <div
            data-comment-ui
            aria-hidden
            className="pointer-events-none fixed z-[var(--ro-z-layer)] rounded-sm border-2 border-[var(--ro-border-accent)]"
            style={{
              top: highlight.top,
              left: highlight.left,
              width: highlight.width,
              height: highlight.height,
            }}
          >
            <div className="size-full bg-[var(--ro-surface-accent-soft)] opacity-40" />
          </div>
          <div
            data-comment-ui
            className="pointer-events-none fixed z-[var(--ro-z-layer)] flex max-w-[320px] items-center gap-1.5 rounded-sm bg-[var(--ro-surface-accent)] px-1.5 py-0.5"
            style={{
              top: highlight.top >= 22 ? highlight.top - 22 : highlight.top + 2,
              left: Math.max(4, highlight.left),
            }}
          >
            <span className="ro-typo-body-xs truncate text-[var(--ro-text-on-accent)]">
              {highlight.label}
            </span>
            {/* DevTools と同じ寸法表記。どの範囲が選ばれているかを数値でも確認できる。 */}
            <span className="ro-typo-body-xs shrink-0 text-[var(--ro-text-on-accent)] opacity-80">
              {highlight.size}
            </span>
            <span className="ro-typo-body-xs shrink-0 text-[var(--ro-text-on-accent)] opacity-80">
              {highlight.index + 1}/{highlight.total}
            </span>
          </div>
        </>
      )}

      <div
        data-comment-ui
        className="absolute left-0 top-0 z-[var(--ro-z-layer)] overflow-clip"
        style={{
          width: "100%",
          height: layout.height,
          pointerEvents: "none",
        }}
      >
        {visible &&
          layout.pins.map((pin) => (
            <CommentPin
              key={pin.thread.id}
              thread={pin.thread}
              x={pin.x}
              y={pin.y}
              resolved={pin.resolved}
              maxX={layout.scrollWidth}
              comments={comments}
              open={openThread === pin.thread.id}
              onOpenChange={(next) =>
                setOpenThread(next ? pin.thread.id : null)
              }
            />
          ))}

        {draft && (
          <Popover
            open
            onOpenChange={(next) => {
              if (!next) setDraft(null);
            }}
          >
            <PopoverTrigger asChild>
              <span
                className="absolute size-0"
                style={{ left: draft.x, top: draft.y }}
              />
            </PopoverTrigger>
            <PopoverContent
              align="start"
              sideOffset={8}
              className="w-[320px] max-w-[calc(100vw-24px)] p-4"
            >
              <CommentCreateForm
                anchor={draft.anchor}
                comments={comments}
                onDone={finishDraft}
              />
            </PopoverContent>
          </Popover>
        )}
      </div>

      <CommentSidebar
        open={sidebarOpen}
        onOpenChange={onSidebarOpenChange}
        threads={threads}
        onSelect={handleSelect}
      />
    </>,
    document.body,
  );
}
