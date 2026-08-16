import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  CommentAnchor,
  CommentAuthor,
  CommentThread,
  CommentThreadId,
} from "./types";
import {
  RemoteError,
  createRemoteThread,
  deleteRemoteThread,
  fetchThreads,
  fetchViewer,
  signInUrl,
  updateRemoteThread,
  type RemoteConfig,
} from "./remote-store";

/** localStorage キーの接頭辞。ホストアプリの他のキーと衝突しないよう名前空間を切る。 */
const STORAGE_PREFIX = "review-overlay:threads:v1:";
const LOCAL_AUTHOR: CommentAuthor = {
  login: "このブラウザ",
  avatarUrl: "",
};

export interface MutationResult {
  error?: string;
}

function storageKey(target: string): string {
  return `${STORAGE_PREFIX}${target}`;
}

// author / state / createdAt まで検証する。
// これらが欠けたデータを通すと comment-sidebar の thread.author.login 等で
// TypeError になり、コメント欄どころか画面全体が落ちる。
function isCommentThread(value: unknown): value is CommentThread {
  if (!value || typeof value !== "object") return false;
  const thread = value as Partial<CommentThread>;
  const author = thread.author;
  return (
    typeof thread.id === "number" &&
    typeof thread.body === "string" &&
    typeof thread.createdAt === "string" &&
    (thread.state === "open" || thread.state === "closed") &&
    (thread.anchor === null || typeof thread.anchor === "object") &&
    Boolean(author) &&
    typeof author === "object" &&
    typeof author.login === "string" &&
    typeof author.avatarUrl === "string"
  );
}

// 壊れた内容をそのまま捨てると、次の保存で上書きされて復旧不能になる。
// 退避キーへ逃がしてから空で開始する。
function quarantine(target: string, raw: string, reason: string) {
  console.warn(
    `[review-overlay] ${target} の保存データを読み込めませんでした（${reason}）。` +
      `${storageKey(target)}:corrupt へ退避します。`,
  );
  try {
    window.localStorage.setItem(`${storageKey(target)}:corrupt`, raw);
  } catch {
    // 退避先も書けない（容量超過等）場合は諦める。元データはまだ消していない。
  }
}

function readThreads(target: string): CommentThread[] {
  let stored: string | null;
  try {
    stored = window.localStorage.getItem(storageKey(target));
  } catch {
    // localStorage 自体が使えない（サーバーサイドレンダリング・プライベートモード等）
    return [];
  }
  if (!stored) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(stored);
  } catch {
    quarantine(target, stored, "JSON として解釈できません");
    return [];
  }
  if (!Array.isArray(parsed)) {
    quarantine(target, stored, "配列ではありません");
    return [];
  }

  const threads = parsed.filter(isCommentThread);
  if (threads.length !== parsed.length) {
    quarantine(
      target,
      stored,
      `${parsed.length - threads.length}件が必要な項目を欠いています`,
    );
  }
  return threads;
}

function saveThreads(target: string, threads: CommentThread[]): string | null {
  try {
    window.localStorage.setItem(storageKey(target), JSON.stringify(threads));
    return null;
  } catch {
    return "コメントをこのブラウザへ保存できませんでした";
  }
}

/** remote 未設定時に useRemoteComments へ渡す、通信しないための番兵。 */
const DISABLED_REMOTE: RemoteConfig = { apiBaseUrl: "", projectKey: "" };

export interface UseCommentsOptions {
  /**
   * 共有レビューサーバーの設定。指定するとコメントの保存先が
   * サーバーになり、メンバー間で共有される。未指定なら従来どおり localStorage。
   */
  remote?: RemoteConfig;
}

/**
 * レビュー対象画面ごとのコメントを localStorage で読み書きする hook。
 *
 * @param target 画面を識別するキー（パス名など）。切り替わると読み直す。
 */
function useLocalComments(target: string) {
  const [store, setStore] = useState(() => ({
    target,
    threads: readThreads(target),
  }));
  if (store.target !== target) {
    setStore({ target, threads: readThreads(target) });
  }
  const threads = store.threads;
  const setThreads = useCallback(
    (
      update: CommentThread[] | ((current: CommentThread[]) => CommentThread[]),
    ) => {
      setStore((current) => ({
        target,
        threads:
          typeof update === "function" ? update(current.threads) : update,
      }));
    },
    [target],
  );

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === storageKey(target)) setThreads(readThreads(target));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [setThreads, target]);

  const mutate = useCallback(
    (update: (current: CommentThread[]) => CommentThread[]): MutationResult => {
      const next = update(store.threads);
      const error = saveThreads(target, next);
      if (!error) setThreads(next);
      return error ? { error } : {};
    },
    [setThreads, store.threads, target],
  );

  const refresh = useCallback(async () => {
    setThreads(readThreads(target));
  }, [setThreads, target]);

  const createThread = useCallback(
    async (body: string, anchor: CommentAnchor): Promise<MutationResult> => {
      const now = Date.now();
      const thread: CommentThread = {
        id: now,
        state: "open",
        anchor,
        author: LOCAL_AUTHOR,
        body: body.trim(),
        createdAt: new Date(now).toISOString(),
      };
      return mutate((current) => [...current, thread]);
    },
    [mutate],
  );

  const editThread = useCallback(
    async (id: CommentThreadId, body: string): Promise<MutationResult> =>
      mutate((current) =>
        current.map((thread) =>
          thread.id === id ? { ...thread, body: body.trim() } : thread,
        ),
      ),
    [mutate],
  );

  const deleteThread = useCallback(
    async (id: CommentThreadId): Promise<MutationResult> =>
      mutate((current) => current.filter((thread) => thread.id !== id)),
    [mutate],
  );

  const resolveThread = useCallback(
    async (id: CommentThreadId, resolved: boolean): Promise<MutationResult> =>
      mutate((current) =>
        current.map((thread) =>
          thread.id === id
            ? { ...thread, state: resolved ? "closed" : "open" }
            : thread,
        ),
      ),
    [mutate],
  );

  return {
    mode: "local" as const,
    available: true,
    viewer: LOCAL_AUTHOR as CommentAuthor | null,
    /** 共有モードでのみ使う。ローカル保存では常に null。 */
    signInUrl: null as string | null,
    loading: false,
    threads,
    refresh,
    createThread,
    editThread,
    deleteThread,
    resolveThread,
  };
}

/**
 * 共有レビューサーバーへ読み書きする hook。
 *
 * 楽観更新はせず、変更のたびにサーバーの内容で置き換える。複数人が同じ画面を
 * 同時に見る前提なので、手元の推測値より最新のサーバー状態を優先する。
 */
function useRemoteComments(input: RemoteConfig, target: string, enabled: boolean) {
  // 消費側は `{ remote: { apiBaseUrl, projectKey } }` をインラインで渡すのが自然なので、
  // オブジェクトの同一性に依存すると再レンダリングのたびに再取得してしまう。
  // 実際に効く値だけを依存に取り、設定は値から組み直す。
  const { apiBaseUrl, projectKey, signIn } = input;
  const config = useMemo<RemoteConfig>(
    () => ({ apiBaseUrl, projectKey, signIn }),
    [apiBaseUrl, projectKey, signIn],
  );
  const [threads, setThreads] = useState<CommentThread[]>([]);
  const [viewer, setViewer] = useState<CommentAuthor | null>(null);
  const [loading, setLoading] = useState(enabled);
  // 対象画面の切り替えや連続操作で、古い応答が新しい結果を上書きしないようにする。
  const requestId = useRef(0);

  const load = useCallback(async () => {
    // localStorage モードでも hook 数を揃えるために呼ばれる。通信はしない。
    if (!enabled) return;
    const current = ++requestId.current;
    setLoading(true);
    try {
      const [nextViewer, nextThreads] = await Promise.all([
        fetchViewer(config),
        fetchThreads(config, target).catch((error: unknown) => {
          // 未ログインでは一覧が 401 になる。ログイン導線を出せば足りるので空で扱う。
          if (error instanceof RemoteError && error.unauthorized) return [];
          throw error;
        }),
      ]);
      if (current !== requestId.current) return;
      setViewer(nextViewer);
      setThreads(nextThreads);
    } catch {
      if (current !== requestId.current) return;
      setThreads([]);
    } finally {
      if (current === requestId.current) setLoading(false);
    }
  }, [config, enabled, target]);

  useEffect(() => {
    void load();
  }, [load]);

  /** 変更系の共通処理。失敗時はメッセージを返し、成功時はサーバーから取り直す。 */
  const run = useCallback(
    async (action: () => Promise<unknown>): Promise<MutationResult> => {
      try {
        await action();
      } catch (error) {
        if (error instanceof RemoteError) return { error: error.message };
        return { error: "コメントを保存できませんでした" };
      }
      await load();
      return {};
    },
    [load],
  );

  const createThread = useCallback(
    async (body: string, anchor: CommentAnchor): Promise<MutationResult> =>
      run(() =>
        createRemoteThread(config, target, {
          body: body.trim(),
          anchor,
          pageUrl: window.location.href,
        }),
      ),
    [config, run, target],
  );

  const editThread = useCallback(
    async (id: CommentThreadId, body: string): Promise<MutationResult> =>
      run(() => updateRemoteThread(config, String(id), { body: body.trim() })),
    [config, run],
  );

  const deleteThread = useCallback(
    async (id: CommentThreadId): Promise<MutationResult> =>
      run(() => deleteRemoteThread(config, String(id))),
    [config, run],
  );

  const resolveThread = useCallback(
    async (id: CommentThreadId, resolved: boolean): Promise<MutationResult> =>
      run(() =>
        updateRemoteThread(config, String(id), { state: resolved ? "closed" : "open" }),
      ),
    [config, run],
  );

  return {
    mode: "shared" as const,
    available: true,
    viewer,
    signInUrl:
      !enabled || typeof window === "undefined"
        ? null
        : signInUrl(config, window.location.href),
    loading,
    threads,
    refresh: load,
    createThread,
    editThread,
    deleteThread,
    resolveThread,
  };
}

/**
 * レビューコメントの読み書き。既定はこのブラウザの localStorage、
 * `options.remote` を渡すと共有レビューサーバーへ保存する。
 */
export function useComments(target: string, options: UseCommentsOptions = {}) {
  // hook の数を分岐で変えないため、両方を必ず呼んで結果だけ選ぶ。
  // remote 未設定のときはダミー設定で呼び、fetch は実行させない。
  const local = useLocalComments(target);
  const remote = useRemoteComments(
    options.remote ?? DISABLED_REMOTE,
    target,
    Boolean(options.remote),
  );
  return options.remote ? remote : local;
}

export type CommentsApi = ReturnType<typeof useComments>;
