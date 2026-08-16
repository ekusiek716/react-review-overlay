// 共有レビューサーバー（任意の HTTP バックエンド）との通信。
//
// ブラウザの localStorage 保存（既定）に対して、こちらはメンバー間でコメントを
// 共有するための保存先。セッションは HttpOnly Cookie なので、すべての呼び出しで
// credentials: "include" を付ける（サーバー側は許可オリジン限定の CORS）。

import type { CommentAnchor, CommentAuthor, CommentThread } from "./types";

/** サーバーが返すスレッド。overlay 側の CommentThread へ変換して使う。 */
interface RemoteThread {
  id: string;
  targetKey: string;
  pageUrl: string;
  state: "open" | "closed";
  anchor: CommentAnchor | null;
  body: string;
  author: { id: string; login: string; avatarUrl: string };
  createdAt: string;
  updatedAt: string;
}

export interface RemoteConfig {
  /** 共有サーバーの baseUrl（例: https://review.example.com）。 */
  apiBaseUrl: string;
  /** リポジトリ相当の識別子。消費プロダクトごとに固定する。 */
  projectKey: string;
  /**
   * ログイン開始 URL の組み立て方。未指定なら
   * `{apiBaseUrl}/api/auth/start?returnTo={戻り先}` を使う。
   *
   * - 文字列を渡すと、既定パス `/api/auth/start` の代わりに使う
   *   （`returnTo` クエリは付いたまま。例: `"/login"`）。
   * - 関数を渡すと URL 全体を自前で組み立てられる。クエリ名を変えたい・
   *   固定の認可エンドポイントへ飛ばしたい場合はこちら。
   */
  signIn?: string | ((input: { apiBaseUrl: string; returnTo: string }) => string);
}

export class RemoteError extends Error {
  constructor(
    message: string,
    /** 401 のときだけ true。呼び出し側はログイン導線を出す。 */
    readonly unauthorized = false,
  ) {
    super(message);
    this.name = "RemoteError";
  }
}

function threadsUrl(config: RemoteConfig, target: string): string {
  const project = encodeURIComponent(config.projectKey);
  const targetKey = encodeURIComponent(target);
  return `${config.apiBaseUrl}/api/v1/projects/${project}/targets/${targetKey}/threads`;
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      credentials: "include",
      headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
    });
  } catch {
    // ネットワーク断・CORS 拒否・サーバー停止はすべてここへ来る。
    throw new RemoteError("レビューサーバーへ接続できません");
  }

  if (response.status === 401) {
    throw new RemoteError("ログインが必要です", true);
  }
  if (!response.ok) {
    const message = await response
      .json()
      .then((body: unknown) =>
        body && typeof body === "object" && "error" in body
          ? String((body as { error: unknown }).error)
          : null,
      )
      .catch(() => null);
    throw new RemoteError(message ?? `レビューサーバーがエラーを返しました（${response.status}）`);
  }
  return (await response.json()) as T;
}

/** サーバー側 uuid をそのまま id に使う（overlay の id は string | number）。 */
function toThread(remote: RemoteThread): CommentThread {
  return {
    id: remote.id,
    state: remote.state,
    anchor: remote.anchor,
    author: { login: remote.author.login, avatarUrl: remote.author.avatarUrl },
    body: remote.body,
    createdAt: remote.createdAt,
  };
}

/** 現在のログインユーザー。未ログインなら null。 */
export async function fetchViewer(config: RemoteConfig): Promise<CommentAuthor | null> {
  const payload = await request<{ user: { login: string; avatarUrl: string } | null }>(
    `${config.apiBaseUrl}/api/auth/me`,
  );
  return payload.user ? { login: payload.user.login, avatarUrl: payload.user.avatarUrl } : null;
}

export async function fetchThreads(
  config: RemoteConfig,
  target: string,
): Promise<CommentThread[]> {
  const payload = await request<{ threads: RemoteThread[] }>(threadsUrl(config, target));
  return payload.threads.map(toThread);
}

export async function createRemoteThread(
  config: RemoteConfig,
  target: string,
  input: { body: string; anchor: CommentAnchor | null; pageUrl: string },
): Promise<CommentThread> {
  const payload = await request<{ thread: RemoteThread }>(threadsUrl(config, target), {
    method: "POST",
    body: JSON.stringify(input),
  });
  return toThread(payload.thread);
}

export async function updateRemoteThread(
  config: RemoteConfig,
  id: string,
  input: { body?: string; state?: "open" | "closed" },
): Promise<CommentThread> {
  const payload = await request<{ thread: RemoteThread }>(
    `${config.apiBaseUrl}/api/v1/threads/${encodeURIComponent(id)}`,
    { method: "PATCH", body: JSON.stringify(input) },
  );
  return toThread(payload.thread);
}

export async function deleteRemoteThread(config: RemoteConfig, id: string): Promise<void> {
  await request<{ ok: true }>(`${config.apiBaseUrl}/api/v1/threads/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

/** 既定のログイン開始パス。認証方式は問わない（GitHub 固有ではない）。 */
export const DEFAULT_SIGN_IN_PATH = "/api/auth/start";

/** ログインを開始する URL。戻り先には今見ている画面を渡す。 */
export function signInUrl(config: RemoteConfig, returnTo: string): string {
  const { apiBaseUrl, signIn } = config;
  if (typeof signIn === "function") {
    return signIn({ apiBaseUrl, returnTo });
  }
  const path = signIn ?? DEFAULT_SIGN_IN_PATH;
  return `${apiBaseUrl}${path}?returnTo=${encodeURIComponent(returnTo)}`;
}
