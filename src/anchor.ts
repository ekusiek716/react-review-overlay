// DOM 要素とアンカーの相互変換（純関数）。
// buildAnchor: クリック位置から安定セレクタ + ドキュメント比率を持つアンカーを生成する。
// resolveAnchor: アンカーを現在の DOM 上の絶対座標へ復元する。

import type { CommentAnchor } from "./types";

const SELECTOR_DEPTH = 8;
const LAYER_LIMIT = 8;

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0.5;
  return Math.min(1, Math.max(0, value));
}

// 兄弟の中で data-slot がユニークなときだけその値を返す
function uniqueDataSlot(element: Element): string | null {
  const slot = element.getAttribute("data-slot");
  if (!slot) return null;
  const parent = element.parentElement;
  if (!parent) return null;
  const tag = element.tagName.toLowerCase();
  const matches = Array.from(parent.children).filter(
    (child) =>
      child.tagName.toLowerCase() === tag &&
      child.getAttribute("data-slot") === slot,
  );
  return matches.length === 1 ? slot : null;
}

function nthOfType(element: Element): number {
  const tag = element.tagName.toLowerCase();
  let index = 1;
  let sibling = element.previousElementSibling;
  while (sibling) {
    if (sibling.tagName.toLowerCase() === tag) index += 1;
    sibling = sibling.previousElementSibling;
  }
  return index;
}

// 要素から親方向へ最大 SELECTOR_DEPTH 段。id があればそこで打ち切る。
function buildSelector(element: Element): string | null {
  const parts: string[] = [];
  let current: Element | null = element;
  let depth = 0;
  while (current && depth < SELECTOR_DEPTH) {
    const tag = current.tagName.toLowerCase();
    if (current.id) {
      parts.unshift(`#${CSS.escape(current.id)}`);
      return parts.join(" > ");
    }
    const slot = uniqueDataSlot(current);
    if (slot) {
      parts.unshift(`${tag}[data-slot="${CSS.escape(slot)}"]`);
    } else {
      parts.unshift(`${tag}:nth-of-type(${nthOfType(current)})`);
    }
    current = current.parentElement;
    depth += 1;
  }
  return parts.length > 0 ? parts.join(" > ") : null;
}

function matches(selector: string, element: Element): boolean {
  try {
    return document.querySelector(selector) === element;
  } catch {
    return false;
  }
}

/**
 * 指摘対象になりうる「レイヤー」の候補を内側→外側の順で返す。
 * - 先頭は必ずクリックした要素そのもの（生テキストにも当てられるように）
 * - 以降は data-slot（コンポーネント境界）とセマンティック要素
 * - コメント UI 自身と html / body は除外する
 */
export function layerCandidates(element: Element): Element[] {
  const candidates: Element[] = [];
  const seen = new Set<Element>();
  const push = (node: Element) => {
    if (seen.has(node)) return;
    seen.add(node);
    candidates.push(node);
  };

  // DevTools と同じく祖先チェーンを丸ごと候補にする。data-slot やセマンティック要素だけに
  // 絞ると、間にある素の div（子・孫レイヤー）を選べなくなるため間引かない。
  let current: Element | null = element;
  while (current && candidates.length < LAYER_LIMIT) {
    if (
      current === document.documentElement ||
      current === document.body ||
      current.closest("[data-comment-ui]")
    ) {
      break;
    }
    push(current);
    current = current.parentElement;
  }
  return candidates;
}

/**
 * レイヤー名。コンポーネントは data-slot、それ以外は tag + 主要クラスで
 * DevTools のセレクタ表示に近づける（例: div.flex.items-center）。
 */
export function layerLabel(element: Element): string {
  const slot = element.getAttribute("data-slot");
  const tag = element.tagName.toLowerCase();
  if (slot) return `${slot}（${tag}）`;
  if (element.id) return `${tag}#${element.id}`;
  const classes =
    typeof element.className === "string"
      ? element.className
          .split(/\s+/)
          .filter((name) => name && !name.includes("[") && !name.includes(":"))
          .slice(0, 3)
      : [];
  return classes.length > 0 ? `${tag}.${classes.join(".")}` : tag;
}

/** ラベル脇に出す寸法表記（DevTools の "952 × 24" 相当）。 */
export function layerSize(element: Element): string {
  const rect = element.getBoundingClientRect();
  return `${Math.round(rect.width)} × ${Math.round(rect.height)}`;
}

export function buildAnchor(
  element: Element,
  clientX: number,
  clientY: number,
  layerName?: string,
): CommentAnchor {
  const root = document.documentElement;
  const scrollWidth = root.scrollWidth || window.innerWidth || 1;
  const scrollHeight = root.scrollHeight || window.innerHeight || 1;
  const docX = clamp01((clientX + window.scrollX) / scrollWidth);
  const docY = clamp01((clientY + window.scrollY) / scrollHeight);
  const width = Math.round(Math.min(4000, Math.max(200, window.innerWidth)));
  const layer =
    typeof layerName === "string" && layerName.length > 0
      ? { layer: layerName.slice(0, 100) }
      : {};
  const base = { v: 1 as const, docX, docY, width, ...layer };

  let target: Element | null = element;
  let selector = buildSelector(element);
  if (!selector || !matches(selector, element)) {
    // 一致しなければ親要素で 1 回だけ再試行する
    target = element.parentElement;
    selector = target ? buildSelector(target) : null;
    if (!target || !selector || !matches(selector, target)) {
      return { ...base, kind: "document", offsetX: 0.5, offsetY: 0.5 };
    }
  }

  const rect = target.getBoundingClientRect();
  const offsetX =
    rect.width > 0 ? clamp01((clientX - rect.left) / rect.width) : 0.5;
  const offsetY =
    rect.height > 0 ? clamp01((clientY - rect.top) / rect.height) : 0.5;
  return { ...base, kind: "element", selector, offsetX, offsetY };
}

export function resolveAnchor(
  anchor: CommentAnchor,
): { x: number; y: number; resolved: boolean } | null {
  const root = document.documentElement;
  const scrollWidth = root.scrollWidth || 1;
  const scrollHeight = root.scrollHeight || 1;

  if (anchor.kind === "element" && anchor.selector) {
    let element: Element | null;
    try {
      element = document.querySelector(anchor.selector);
    } catch {
      element = null;
    }
    if (element) {
      const rect = element.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const offsetX = anchor.offsetX ?? 0.5;
        const offsetY = anchor.offsetY ?? 0.5;
        return {
          x: rect.left + window.scrollX + rect.width * offsetX,
          y: rect.top + window.scrollY + rect.height * offsetY,
          resolved: true,
        };
      }
    }
  }

  // 要素を復元できないときは比率で概算配置する。
  // かつては記録時と表示幅バンド（SP/PC）が違うと非表示にしていたが、それでは
  // コメントが特定の表示幅でしか見えなくなる。どのモードでも破線ピンとして
  // 常に表示し、正確な位置はサイドバーからのジャンプで補う。
  return {
    x: clamp01(anchor.docX) * scrollWidth,
    y: clamp01(anchor.docY) * scrollHeight,
    resolved: false,
  };
}
