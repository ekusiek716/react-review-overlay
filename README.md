# react-review-overlay

画面上の位置に紐づくレビューコメントを、React アプリへ重ねて表示する開発ツール。
デザインレビューや動作確認のフィードバックを、実物の画面の上に直接残せる。

- コメントモードで画面をクリックすると、その要素にアンカーされたコメントを作れる
- DevTools 風のレイヤーピッカー（`↑` `↓` / `Alt + ホイール` で親子レイヤーを選択）
- ピンは要素セレクタ + ドキュメント比率で復元する（要素が見つからない場合はドキュメント比率で
  概算配置し、破線ピンとして常に表示する）
- 解決 / 再オープン / 編集 / 削除、未解決コメントの一覧
- 未解決コメントをまとめた「修正依頼文」の生成とコピー
- 保存先は既定でブラウザの localStorage（共有しない）。任意の HTTP バックエンドを設定すると
  メンバー間で共有できる（→ [共有サーバーを使う](#共有サーバーを使う任意)）

ホストアプリのデザインシステムには依存しない。UI プリミティブ（Button / Badge / Textarea /
Popover / Sheet / Dialog / AlertDialog / Checkbox / Alert / Separator）は `src/primitives/` に
Radix + Tailwind で最小実装を同梱している。

## 導入

### 1. 依存を追加する

```bash
pnpm add -D react-review-overlay
```

本番機能ではなくレビュー時の開発ツールなので、通常は `devDependencies` に追加する。
**本番ビルド（`NODE_ENV=production`）では既定で自動的に無効**になり、ツールバーもコメント
レイヤーも描画されず、共有サーバーへの通信も発生しない。ステージング等で本番ビルドのまま
使いたい場合だけ `useCommentShell(target, { enabled: true })` で明示的に有効化する。

React / React DOM の 18.2 以降（18 系・19 系）が peer 依存。

### 2. Tailwind のスキャン対象に含める

レイアウトは Tailwind ユーティリティで書かれているため、**利用側に Tailwind が必要**。
ホストの `content` にこのパッケージの `src` を追加する。

```ts
// tailwind.config.ts
const config: Config = {
  content: [
    "./src/**/*.{ts,tsx}",
    "./node_modules/react-review-overlay/src/**/*.{ts,tsx}",
  ],
};
```

Tailwind v4（CSS 設定）の場合は、グローバル CSS で `@source` を指定する。

```css
@import "tailwindcss";
@source "../node_modules/react-review-overlay/src";
```

### 3. スタイルを読み込む

```ts
// app/layout.tsx（グローバル CSS より前に読み込むと上書きしやすい）
import "react-review-overlay/styles.css";
import "./globals.css";
```

### 4. 組み込む

`useCommentShell` の状態を `CommentShell`（描画レイヤ）と `ReviewToolbar`（操作 UI）で共有する。
localStorage / DOM に触るのでクライアントコンポーネントとして扱うこと。

```tsx
"use client";

import { usePathname } from "next/navigation";
import {
  CommentShell,
  ReviewToolbar,
  useCommentShell,
} from "react-review-overlay";

export function ReviewOverlayClient({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  // 画面ごとにコメントを分けるキー。パス名でよい。
  const shell = useCommentShell(pathname);

  return (
    <>
      <CommentShell shell={shell}>{children}</CommentShell>
      <ReviewToolbar shell={shell} />
    </>
  );
}
```

Next.js 以外でも、`target` に「画面を一意に表す文字列」を渡せば同じように使える。

### 5. ツールバーの位置と折りたたみ

ツールバーは他の常駐 UI と重なりやすいので、画面の 4 隅へ移動できる。初期値は `dock` prop で
指定する（省略時は右上）。

```tsx
<ReviewToolbar shell={shell} dock="bottom-left" />
```

ツールバー上の移動ボタン（Move アイコン）で 右下 → 左下 → 左上 → 右上 の順に巡回でき、
選んだ位置は localStorage に永続化されて `dock` prop より優先される。

畳むボタン（Chevron アイコン）を押すと、ドック位置の画面端に沿った高さ 6px の細い帯だけが
残る。帯自体がクリック可能で、押すと元に戻る。未解決コメントがあるときは帯に小さなドットが
付くので、畳んだままでも見落とさない。折りたたみ状態も永続化される。

任意の場所からコメント一覧を開きたいときは、カスタムイベントを発火する:

```ts
import { OPEN_COMMENTS_EVENT } from "react-review-overlay";

window.dispatchEvent(new CustomEvent(OPEN_COMMENTS_EVENT));
```

## キーボードショートカット

| キー                     | 動作                                          |
| ------------------------ | --------------------------------------------- |
| `Ctrl + Alt + Shift + R` | ツールバーの折りたたみ / 展開のトグル         |
| `Ctrl + Alt + Shift + D` | ドック位置の巡回（右下 → 左下 → 左上 → 右上） |

押すと画面中央寄りに「◯◯へ移動しました」等の短いフィードバックが 1.8 秒だけ出るので、
移動先を見失わない。

判定は物理キー（`event.code`）で行うため、日本語（JIS）配列でも同じキーで押せる。
テキスト入力中（`input` / `textarea` / `select` / `contenteditable` にフォーカスがある間）と
IME 変換中（`isComposing`）は発火しないので、コメント入力欄で誤爆しない。

コメントモード中は、マウスを使わずキーボードだけでもピンを置ける（モード開始で画面中央の
要素を自動的に対象化し、`Enter` / `Space` で配置、`↑` `↓` でレイヤー選択）。

## ブラウザ内保存の挙動

既定ではコメントは**そのブラウザの localStorage だけ**に保存され、他の人には見えない。

| キー                                         | 内容                           |
| -------------------------------------------- | ------------------------------ |
| `review-overlay:threads:v1:<target>`         | 画面ごとのコメント配列         |
| `review-overlay:threads:v1:<target>:corrupt` | 読み込めなかったデータの退避先 |
| `review-overlay:visible`                     | ピン表示トグルの状態           |
| `review-overlay:collapsed`                   | ツールバーの折りたたみ状態     |
| `review-overlay:dock`                        | ツールバーのドック位置         |

`<target>` は `useCommentShell(target)` に渡すキー。壊れたデータは破棄せず `:corrupt` へ退避して
から空で開始するので、復旧の余地を残せる。

共有モード（`remote` 指定）では `threads:v1:*` は使わず、コメントはサーバーに保存される。
表示トグル・ドック位置など UI の状態は共有モードでも localStorage に残る。

## 共有サーバーを使う（任意）

`remote` を渡すと、保存先が localStorage から **任意の HTTP バックエンド**へ切り替わり、
同じ画面を見る全員でコメントを共有できる。特定のサービスに依存しないので、下記の API 契約を
満たすサーバーを自前で用意すればよい。

```tsx
const shell = useCommentShell(pathname, {
  remote: {
    // 自前のレビュー API のベース URL
    apiBaseUrl: process.env.NEXT_PUBLIC_REVIEW_API_URL!,
    // リポジトリ相当の識別子。プロダクトごとに固定する
    projectKey: "my-app",
  },
});
```

`remote` を渡さなければ通信は一切発生しない。

### 共通の約束

- すべてのリクエストは `credentials: "include"`（Cookie セッション前提）で送られ、
  `content-type: application/json` が付く。**サーバー側は許可オリジン限定の CORS 設定
  （`Access-Control-Allow-Credentials: true`）が必要**
- `401` を返すと「ログインが必要」と解釈され、ツールバーの先頭がログインボタンに変わる
- それ以外の非 2xx では、本文が `{ "error": "メッセージ" }` ならその文言がそのまま表示される
- 応答はすべて JSON

### スレッドの形（`RemoteThread`）

```ts
{
  id: string;                    // サーバー側の識別子（uuid 等）
  targetKey: string;             // useCommentShell に渡した target
  pageUrl: string;               // 記録時の画面 URL
  state: "open" | "closed";      // 未解決 / 解決済み
  anchor: CommentAnchor | null;  // 画面上の位置情報（そのまま保存・返却すればよい）
  body: string;                  // コメント本文
  author: { id: string; login: string; avatarUrl: string };
  createdAt: string;             // ISO8601
  updatedAt: string;             // ISO8601
}
```

`anchor` はこのライブラリが組み立てる JSON。サーバーは中身を解釈せず、そのまま保存・返却する
だけでよい。

### エンドポイント

| メソッド | パス                                                            | リクエスト                                                  | レスポンス                     |
| -------- | --------------------------------------------------------------- | ----------------------------------------------------------- | ------------------------------ |
| `GET`    | `/api/auth/me`                                                  | —                                                           | `{ "user": { "login": string, "avatarUrl": string } \| null }` |
| `GET`    | `/api/v1/projects/{projectKey}/targets/{targetKey}/threads`     | —                                                           | `{ "threads": RemoteThread[] }` |
| `POST`   | `/api/v1/projects/{projectKey}/targets/{targetKey}/threads`     | `{ "body": string, "anchor": CommentAnchor \| null, "pageUrl": string }` | `{ "thread": RemoteThread }`   |
| `PATCH`  | `/api/v1/threads/{id}`                                          | `{ "body"?: string, "state"?: "open" \| "closed" }`         | `{ "thread": RemoteThread }`   |
| `DELETE` | `/api/v1/threads/{id}`                                          | —                                                           | `{ "ok": true }`               |

`{projectKey}` と `{targetKey}` は `encodeURIComponent` 済みの値が入る（`targetKey` はパス名を
そのまま渡すことが多いので、`/products` → `%2Fproducts` のようにエスケープされる）。

### ログイン導線

未ログイン（`/api/auth/me` が `user: null`、または `401`）のときは、ツールバーの先頭が
ログインボタンに変わる。押すと次の URL へ遷移する。

```
{apiBaseUrl}/api/auth/start?returnTo={現在の画面 URL}
```

サーバーはこのパスで認証を開始し（認証方式は問わない。GitHub OAuth でも社内 IdP でもよい）、
完了後に `returnTo` のオリジンが許可済みであることを確認したうえでそこへ戻し、Cookie
セッションを張ればよい。

この URL は `remote.signIn` で上書きできる。

```tsx
// パスだけ差し替える（returnTo クエリはそのまま付く）
remote={{ apiBaseUrl, projectKey, signIn: "/login" }}

// URL 全体を自前で組み立てる（クエリ名を変えたい場合など）
remote={{
  apiBaseUrl,
  projectKey,
  signIn: ({ apiBaseUrl, returnTo }) =>
    `${apiBaseUrl}/oauth/authorize?next=${encodeURIComponent(returnTo)}`,
}}
```

## 見た目のカスタマイズ

色・角丸・影・タイポは全て `--ro-*` の CSS 変数を経由している。`styles.css` にはニュートラルな
デフォルト値が入っているので、ホスト側のグローバル CSS で上書きする。

```css
:root {
  --ro-accent: #4f46e5;
  --ro-surface: #ffffff;
  --ro-text-high: #0f172a;
  --ro-border-low: #e2e8f0;
}
```

主な変数:

| 変数                                                          | 用途                                 |
| ------------------------------------------------------------- | ------------------------------------ |
| `--ro-surface` / `--ro-surface-muted`                         | パネル・カードの背景                 |
| `--ro-surface-accent` / `--ro-surface-accent-soft`            | レイヤーハイライトのラベル・塗り     |
| `--ro-surface-overlay`                                        | モーダルの背面オーバーレイ           |
| `--ro-text-high` / `--ro-text-medium` / `--ro-text-low`       | 本文・補足・注記                     |
| `--ro-text-on-accent`                                         | アクセント面上の文字色               |
| `--ro-border-low` / `--ro-border-medium`                      | 枠線                                 |
| `--ro-border-accent` / `--ro-border-caution`                  | 解決済み / 未解決ピンの枠線          |
| `--ro-accent` / `--ro-accent-strong`                          | 主要ボタン・フォーカスリング         |
| `--ro-danger` / `--ro-success` / `--ro-warning` / `--ro-info` | 状態表示（`*-surface` は背景）       |
| `--ro-chrome-*`（下表）                                       | ツールバー・折りたたみ帯の面         |
| `--ro-z-chrome` / `--ro-z-panel` / `--ro-z-hint`              | 重ね順（ツールバー / パネル / 通知） |
| `--ro-radius-sm` / `-md` / `-lg`、`--ro-shadow-md` / `-lg`    | 形状                                 |
| `--ro-font-sans` / `--ro-font-mono`                           | フォント                             |

### ツールクロームの色

常時画面に出るツールバーと折りたたみ帯だけは、ホストアプリの面と見分けが付くよう
専用変数 `--ro-chrome-*` を持ち、既定で暗色（DevTools のツールバー相当）にしている。
コメント入力欄・サイドバー・修正依頼ダイアログは「読む面」なので明色のまま。

| 変数                                                | 既定                  | 用途                               |
| --------------------------------------------------- | --------------------- | ---------------------------------- |
| `--ro-chrome-surface` / `--ro-chrome-surface-hover` | `#1e293b` / `#334155` | 面・ホバー面                       |
| `--ro-chrome-border`                                | `#475569`             | 枠線・区切り                       |
| `--ro-chrome-text` / `--ro-chrome-text-strong`      | `#e2e8f0` / `#f8fafc` | アイコン色                         |
| `--ro-chrome-accent` / `--ro-chrome-accent-strong`  | `#818cf8` / `#6366f1` | アクティブ・帯のホバー             |
| `--ro-chrome-text-on-accent`                        | `#0f172a`             | アクセント/バッジ面上の文字色      |
| `--ro-chrome-alert`                                 | `#fbbf24`             | 未解決バッジ・折りたたみ時のドット |

既定値のコントラスト比は WCAG AA（4.5:1）を満たす。ホスト側で上書きするときは同等の比を保つこと。

タイポは `.ro-typo-body-xs` / `.ro-typo-body-sm` / `.ro-typo-label-sm` / `.ro-typo-title-sm` の
4 クラスだけを使っている。これらも `styles.css` で上書きできる。

### 第三者ウィジェットに覆われるとき

ツールバーとストリップは `--ro-z-chrome`（既定 `2147483000`）で、ホストアプリの通常 UI より
前面に出る。ただし `z-index: 2147483647` を使う第三者ウィジェットには z-index では勝てない。
覆われて移動ボタンが押せなくなった場合の逃げ道:

1. `Ctrl + Alt + Shift + D` で別の隅へ移動する（覆われていても効く）
2. `dock` prop で初期位置を空いている隅にしておく
3. ホスト側の CSS で `:root { --ro-z-chrome: 60; }` のように重ね順を上書きする
   （パネル類は `--ro-z-panel`、ショートカットのフィードバックは `--ro-z-hint`）

## 公開 API

- `CommentShell` — 対象画面を包み、コメント描画レイヤを差し込む
- `ReviewToolbar` — フローティングの操作 UI（モード / 表示 / 一覧 / 修正依頼 / 位置 / 折りたたみ）。
  props: `shell` / `className` / `headline` / `shareUrl` / `shareLabel` / `dock`（任意）
- 型 `ReviewToolbarDock` — `'bottom-right' | 'bottom-left' | 'top-right' | 'top-left'`
- `useCommentShell(target, options?)` — 状態のまとめ役。`CommentShellState` を返す
- `useComments(target, options?)` — 永続化と CRUD だけを扱う下位 hook
- `CommentLayer` / `CommentPin` / `CommentSidebar` / `CommentThreadView` — 個別の描画部品
- `UpdateRequestDialog` / `buildUpdateRequestPrompt` — 修正依頼文の生成
- `buildAnchor` / `resolveAnchor` / `layerCandidates` / `layerLabel` / `layerSize` — アンカー解決
- `OPEN_COMMENTS_EVENT` — コメント一覧を開くカスタムイベント名
- 型: `CommentThread` / `CommentAnchor` / `CommentAuthor` / `CommentsApi` / `CommentShellState`

## 開発

```bash
pnpm install
pnpm typecheck
pnpm test
pnpm build
pnpm check:package   # pack して CJS / ESM / CSS の解決を確認する
```

## ライセンス

MIT © Keisuke Okuno
