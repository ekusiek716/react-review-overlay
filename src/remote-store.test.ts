// 共有サーバークライアントの変換と失敗時の扱いを固定する。
// fetch はスタブし、実サーバーには接続しない。

import { afterEach, describe, expect, it, vi } from "vitest";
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

const config: RemoteConfig = {
  apiBaseUrl: "https://review.example.com",
  projectKey: "example-app",
};

function stubFetch(response: Partial<Response> & { json?: () => Promise<unknown> }) {
  const spy = vi.fn().mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => ({}),
    ...response,
  });
  vi.stubGlobal("fetch", spy);
  return spy;
}

const remoteThread = {
  id: "5f4d1d1a-0000-4000-8000-000000000000",
  targetKey: "/products",
  pageUrl: "http://localhost:3000/products",
  state: "open" as const,
  anchor: null,
  body: "余白が広い",
  author: { id: "u1", login: "octocat", avatarUrl: "https://example.com/a.png" },
  createdAt: "2026-08-07T00:00:00.000Z",
  updatedAt: "2026-08-07T00:00:00.000Z",
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("fetchThreads", () => {
  it("サーバー形式を overlay の CommentThread へ変換する", async () => {
    const spy = stubFetch({ json: async () => ({ threads: [remoteThread] }) });
    const threads = await fetchThreads(config, "/products");

    expect(threads).toEqual([
      {
        id: remoteThread.id,
        state: "open",
        anchor: null,
        author: { login: "octocat", avatarUrl: "https://example.com/a.png" },
        body: "余白が広い",
        createdAt: remoteThread.createdAt,
      },
    ]);
    const [url, init] = spy.mock.calls[0]!;
    expect(url).toBe(
      "https://review.example.com/api/v1/projects/example-app/targets/%2Fproducts/threads",
    );
    // Cookie セッションなので毎回 credentials を送る必要がある。
    expect(init.credentials).toBe("include");
  });

  it("401 は unauthorized 付きの RemoteError にする", async () => {
    stubFetch({ ok: false, status: 401 });
    await expect(fetchThreads(config, "/products")).rejects.toMatchObject({
      name: "RemoteError",
      unauthorized: true,
    });
  });

  it("サーバーの error 本文をそのままメッセージに使う", async () => {
    stubFetch({ ok: false, status: 403, json: async () => ({ error: "作成者のみ編集できます" }) });
    await expect(updateRemoteThread(config, "id", { body: "x" })).rejects.toThrow(
      "作成者のみ編集できます",
    );
  });

  it("通信できないときは接続エラーにする", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("failed")));
    await expect(fetchThreads(config, "/products")).rejects.toBeInstanceOf(RemoteError);
  });
});

describe("mutations", () => {
  it("作成は POST で本文とアンカーを送る", async () => {
    const spy = stubFetch({ json: async () => ({ thread: remoteThread }) });
    await createRemoteThread(config, "/products", {
      body: "余白が広い",
      anchor: null,
      pageUrl: "http://localhost:3000/products",
    });
    const [, init] = spy.mock.calls[0]!;
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({
      body: "余白が広い",
      anchor: null,
      pageUrl: "http://localhost:3000/products",
    });
  });

  it("解決状態の更新は PATCH で state を送る", async () => {
    const spy = stubFetch({ json: async () => ({ thread: { ...remoteThread, state: "closed" } }) });
    const thread = await updateRemoteThread(config, remoteThread.id, { state: "closed" });
    const [url, init] = spy.mock.calls[0]!;
    expect(url).toBe(`https://review.example.com/api/v1/threads/${remoteThread.id}`);
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(init.body)).toEqual({ state: "closed" });
    expect(thread.state).toBe("closed");
  });

  it("削除は DELETE を送る", async () => {
    const spy = stubFetch({ json: async () => ({ ok: true }) });
    await deleteRemoteThread(config, remoteThread.id);
    expect(spy.mock.calls[0]![1].method).toBe("DELETE");
  });
});

describe("fetchViewer", () => {
  it("未ログインは null を返す", async () => {
    stubFetch({ json: async () => ({ user: null }) });
    await expect(fetchViewer(config)).resolves.toBeNull();
  });

  it("ログイン済みは login と avatarUrl を返す", async () => {
    stubFetch({
      json: async () => ({ user: { login: "octocat", avatarUrl: "https://example.com/a.png" } }),
    });
    await expect(fetchViewer(config)).resolves.toEqual({
      login: "octocat",
      avatarUrl: "https://example.com/a.png",
    });
  });
});

describe("signInUrl", () => {
  it("既定は汎用パスで、戻り先を encode して付ける", () => {
    expect(signInUrl(config, "http://localhost:3000/products?q=1")).toBe(
      "https://review.example.com/api/auth/start?returnTo=http%3A%2F%2Flocalhost%3A3000%2Fproducts%3Fq%3D1",
    );
  });

  it("文字列を渡すとパスだけ差し替わる", () => {
    expect(signInUrl({ ...config, signIn: "/login" }, "http://localhost:3000/")).toBe(
      "https://review.example.com/login?returnTo=http%3A%2F%2Flocalhost%3A3000%2F",
    );
  });

  it("関数を渡すと URL 全体を組み立てられる", () => {
    const build = ({ apiBaseUrl, returnTo }: { apiBaseUrl: string; returnTo: string }) =>
      `${apiBaseUrl}/oauth?next=${encodeURIComponent(returnTo)}`;
    expect(signInUrl({ ...config, signIn: build }, "http://localhost:3000/")).toBe(
      "https://review.example.com/oauth?next=http%3A%2F%2Flocalhost%3A3000%2F",
    );
  });
});
