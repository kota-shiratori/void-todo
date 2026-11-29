# 03. Pages ルーティング（`pages/`）

`pages/` に UI コンポーネントを置くとルートになる。
ページのサーバー側の処理は、**同じ名前の `.server.ts`** に書く。
この仕組みは [Inertia.js](https://inertiajs.com/) を参考にしている。

📖 出典: `docs/guide/pages-routing/overview.md`

---

## ページ = コンポーネント ＋ `.server.ts`

```mermaid
flowchart LR
    subgraph SERVER["index.server.ts（サーバーだけで動く）"]
        LOADER["loader<br/>GET で実行"]
        ACTION["action / actions<br/>POST・PUT・PATCH・DELETE"]
        HEAD["head()<br/>title・meta"]
    end
    subgraph COMP["index.tsx（サーバーでもブラウザでも動く）"]
        PAGE["export default function Page(props)"]
    end
    LOADER -- "戻り値 = props" --> PAGE
    PAGE -- "useForm / action() で送信" --> ACTION
    ACTION -- "何も返さない → loader 再実行" --> LOADER
```

`.server.ts` から export できるもの：

| export | 役割 |
|---|---|
| `loader` | GET で実行。戻り値がページの props になる |
| `action` | 変更処理が1つのとき |
| `actions` | 変更処理が複数のとき（名前付き） |
| `head` | `<title>` や `<meta>` を設定（`defineHead`） |
| `ssr = false` | サーバーでの HTML 描画をやめ、ブラウザで描画する |
| `prerender` | ビルド時に HTML を作る（SSG） |

> `.server.ts` 以外に `.server.tsx` `.server.js` `.server.mts` なども使える。

---

## URL の対応

```
pages/
├── index.tsx              → /
├── about.tsx              → /about
├── about/index.tsx        → /about（↑と同じ。どちらか一方だけにする）
├── users/
│   ├── index.tsx          → /users
│   └── [id].tsx           → /users/1, /users/abc ...
├── docs/[...slug].tsx     → /docs/a, /docs/a/b/c ...
├── (marketing)/
│   └── pricing.tsx        → /pricing（(marketing) は URL に出ない）
├── debug.dev.tsx          → /debug（開発サーバーだけ）
└── stats.prod.tsx         → /stats（本番だけ）
```

📖 出典: `docs/guide/pages-routing/overview.md`（Directory Structure / Environment-only pages）

---

## loader：データを取ってきて props にする

```ts
// pages/index.server.ts
import { todos } from "@schema";
import { defineHandler } from "void";
import type { InferProps } from "void";
import { db, desc } from "void/db";

export type Props = InferProps<typeof loader>;   // ← 戻り値の型を取り出す

export const loader = defineHandler(async (c) => {
  const rows = await db.select().from(todos).orderBy(desc(todos.id));
  return { todos: rows };                         // ← これが props になる
});
```

```tsx
// pages/index.tsx
import type { Props } from "./index.server";

export default function HomePage({ todos }: Props) {
  return <ul>{todos.map((t) => <li key={t.id}>{t.title}</li>)}</ul>;
}
```

### loader の重要ポイント

- **GET リクエストで実行される**
- `InferProps<typeof loader>` で、コンポーネントの props の型が loader と常に一致する
- loader から**直接返した値**は、`Date`・`Map`・`Set`・`bigint`・`RegExp`・`URL`・`undefined` も型を保ったまま渡る
  - `Response.json()` で返すと JSON 変換になる
  - 関数やクラスのインスタンスは渡せない
- `c.status(503)` で、ページを描画しつつ HTTP ステータスだけ変えられる
- **prefetch（後述）でも loader が実行される** → loader に「閲覧数を数える」などの副作用を書かない

### 遅いデータは `defer()` で後から送る

```ts
import { defineHandler, defer } from "void";

export const loader = defineHandler(async () => {
  return {
    projects: await db.select().from(projects),   // すぐ返す
    usage: defer(async () => fetchUsageMetrics()), // 準備できたら送る（ストリーミング）
  };
});
```

React では `<Suspense>` の中で `use(usage)` で読む。

```tsx
import { Suspense, use } from "react";

function Usage({ usage }: Pick<Props, "usage">) {
  const resolved = use(usage);
  return <p>{resolved.requests} requests</p>;
}

export default function Dashboard({ projects, usage }: Props) {
  return (
    <Suspense fallback={<p>Loading...</p>}>
      <Usage usage={usage} />
    </Suspense>
  );
}
```

> action の後、deferred の props は次のページ読み込みまで前の値のまま。他の props はすぐ更新される。

📖 出典: `docs/guide/pages-routing/loaders.md`

---

## action / actions：データを変更する

action は `POST` / `PUT` / `PATCH` / `DELETE` を受け付ける。

### action が1つのとき

```ts
// pages/index.server.ts
import { todos, insertTodoSchema } from "@schema";

export const action = defineHandler.withValidator({
  body: insertTodoSchema,
})(async (c, { body }) => {
  await db.insert(todos).values(body);
  // 何も返さない → loader が再実行され、新しいデータで再描画される
});
```

### action が複数のとき（名前付き actions）

```ts
// pages/users/[id].server.ts
import type { PageParams } from "void/routes";

export const actions = {
  update: defineHandler.withValidator({ body: updateUserSchema })(async (c, { body }) => {
    const { id } = c.req.param() as PageParams<"/users/[id]">;
    await db.update(users).set(body).where(eq(users.id, Number(id)));
  }),
  delete: defineHandler(async (c) => {
    const { id } = c.req.param() as PageParams<"/users/[id]">;
    await db.delete(users).where(eq(users.id, Number(id)));
  }),
};
```

| ルール | 内容 |
|---|---|
| 呼び出し URL | `/users/42?update`、`/users/42?delete`（`?アクション名`） |
| `actions.default` | `?名前` なしの素の POST で実行される |
| 併用不可 | 1ファイルに `action` と `actions` を両方書けない |

### action の戻り値で動きが変わる

| 戻り値 | 動き |
|---|---|
| なし（void） | loader を再実行 → 新しい props で再描画 |
| `c.redirect(url)` | 別ページへ移動 |

> ⚠️ action の後、ミドルウェアは再実行されない。共有データ（shared）を変えたいなら action の中で更新するか、リダイレクトする。

### セキュリティ

ブラウザからの送信は**同じオリジン**（スキーム・ホスト・ポート）からでないと `403` で拒否される。
ただし認証・認可は自分で書く必要がある。

📖 出典: `docs/guide/pages-routing/actions-and-forms.md`

---

## フォームから action を呼ぶ

3つの方法がある：

| 方法 | ページ更新 | フォームの状態管理 | 向いている用途 |
|---|---|---|---|
| `useForm` + `Form` | ○ | ○（エラー、変更有無、リセット） | 入力フォーム |
| `action()` | ○ | × | ボタン1つの操作（削除、完了切り替え） |
| 普通の `fetch()` | × | × | — |

### `useForm` ＋ `Form`

```tsx
import { Form, useForm } from "@void/react";

export default function NewTodo() {
  // 第1引数の URL は型チェックされ、データの型は action の validator から推論される
  const form = useForm("/", { title: "" }, { resetOnSuccess: true });

  return (
    <Form form={form}>
      <input
        name="title"
        value={form.data.title}
        onChange={(e) => form.setData("title", e.target.value)}
      />
      <button disabled={form.pending}>追加</button>
    </Form>
  );
}
```

`useForm` が返すもの（主なもの）：

| プロパティ | 意味 |
|---|---|
| `data` / `setData` | 入力値 |
| `errors` | フィールドごとのバリデーションエラー |
| `error` | action 全体のエラー |
| `pending` | 送信中なら `true` |
| `hasChanges` | 入力が初期値から変わっているか |
| `wasSuccessful` / `recentlySuccessful` | 成功したか / 成功後 2 秒間だけ `true` |
| `reset()` | 入力をリセット |
| `post` / `put` / `patch` / `delete` | そのメソッドで送信（React では form の action に渡せる） |

オプション（第3引数）：`resetOnSuccess`、`throwOnError`、`params`（動的ルート用）、`onSuccess` / `onError`（React）、`preserveScroll`

名前付き actions を呼ぶときは URL に `?名前` を付ける：

```ts
const form = useForm("/users/[id]?update", { name: "" }, { params: { id } });
```

### `action()`：ボタン1つの操作

```ts
import { action } from "@void/react";

const result = await action("/users/[id]?delete", {
  params: { id: "42" },
  method: "DELETE",
});
if (!result.ok) alert(result.error.message);
```

- デフォルトは `POST`。`data`、`params`、`method` を渡せる
- 成功：`{ ok: true, pageData }`／想定内のエラー：`{ ok: false, error }`

### エラーの扱い

```mermaid
flowchart TB
    E["action でエラー"] --> Q{"ステータス"}
    Q -- "400 / 404 / 409 / 422 / 429<br/>(想定内のエラー)" --> F["form.errors / form.error に入る<br/>action() は { ok: false }"]
    Q -- "401 / 403 / 500 / 502" --> T["throw される<br/>→ エラーバウンダリで処理"]
```

- `throwOnError: false` にすると、401 / 500 なども `form.error` に入る
- サーバー側で `throw new ValidationError({ email: "使用済み" })` とすると `form.errors.email` に入る

### フォームから届く値の注意

`withValidator({ body })` に届く値は文字列：
- boolean → `'1'` か `'0'`
- 数値・日付 → 文字列
- `null` → `''`

→ スキーマ側で変換（coerce）する必要がある。

📖 出典: `docs/guide/pages-routing/actions-and-forms.md`

---

## ナビゲーション

### `<Link>`

```tsx
import { Link } from "@void/react";
import { routeUrl } from "void/routes";

<Link href="/users">Users</Link>
<Link href={routeUrl("/users/[id]", { params: { id } })}>詳細</Link>
<Link href="/dashboard" prefetch>Dashboard</Link>     // ホバーなどで事前に読み込む
<Link href="/logout" reloadDocument>Sign out</Link>   // ページを丸ごと読み込み直す
```

- 現在のページへのリンクには `aria-current="page"` と `data-void-active` が付く（CSS でスタイルを付けられる）
- 読み込み中のリンクには `data-void-pending` が付く
- `routing.typedRoutes: true`（このプロジェクトは有効）なら、存在しない URL は型エラーになる

### プログラムで移動：`useRouter()`

```ts
import { useRouter } from "@void/react";
const router = useRouter();

await router.visit("/users");
router.refresh();                                // 今のページの loader を再実行
router.visit("/logout", { method: "POST" });
```

### 動的パラメータ：`useParams()`

```tsx
// pages/posts/[id].tsx
import { useParams } from "@void/react";
const { id } = useParams<"/posts/[id]">();   // id: string
```

### スクロール

- 戻る / 進む → スクロール位置を復元
- 新しいページへ → 一番上へ
- action で同じページを更新 → スクロール位置を維持

📖 出典: `docs/guide/pages-routing/overview.md`（Typed navigation / Prefetching / Scroll Restoration）

---

## レイアウト

`layout.tsx` を置くと、そのフォルダ以下のページを包む。**ページを移動してもレイアウトの state は保たれる。**

```
pages/
├── layout.tsx          ← 全ページを包む（ナビ、フッター）
├── index.tsx
└── users/
    ├── layout.tsx      ← /users 以下を包む
    ├── index.tsx
    └── [id].tsx
```

```mermaid
flowchart TB
    subgraph L1["pages/layout.tsx"]
        subgraph L2["pages/users/layout.tsx"]
            P["pages/users/[id].tsx"]
        end
    end
```

```tsx
// pages/layout.tsx
import { Link } from "@void/react";

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <nav><Link href="/">Home</Link></nav>
      <main>{children}</main>
    </>
  );
}
```

### 名前付きレイアウト

`pages/_layouts/landing.tsx` を作り、ページで `export const layout = "landing"` と書く。

| 値 | 動き |
|---|---|
| `"landing"` | 一番内側のレイアウトだけ置き換える |
| `"!landing"` | レイアウトのチェーン全体を置き換える |
| `false` | レイアウトなし |

### 共有データ（全ページで使うデータ）

ミドルウェアで `c.set("shared", {...})` し、コンポーネントで `useShared()` で読む。

```ts
// middleware/01.auth.ts
declare module "void" {
  interface CloudContextVariables {
    shared: { auth: { user: AuthUser | null } };
  }
}
export default defineMiddleware(async (c, next) => {
  c.set("shared", { auth: { user: getUser() } });
  await next();
});
```

📖 出典: `docs/guide/pages-routing/layouts.md`

---

## エラー画面と 404

| ファイル | いつ表示される |
|---|---|
| `pages/_not-found.tsx` | どのページにも API にもマッチしない URL／loader が `c.notFound()` を返したとき |
| `pages/_error.tsx` | loader や描画で想定外のエラー／`HTTPException` を throw したとき |

```tsx
// pages/_error.tsx
import type { ErrorPageProps } from "@void/react";

export default function ErrorPage({ error }: ErrorPageProps) {
  return <h1>{error.status}: {error.message}</h1>;
}
```

```ts
// 存在しない Todo → 404
export const loader = defineHandler((c) => c.notFound());

// 任意のエラー
import { HTTPException } from "hono/http-exception";
throw new HTTPException(403, { message: "Your account is suspended" });
```

- 本番では想定外のエラーの詳細は隠され、サーバーログに出る
- サブフォルダに `_error.tsx` を置くと、そのセクション専用のエラー画面になる

📖 出典: `docs/guide/pages-routing/errors.md`

---

## `<title>` と `<meta>`：`head()`

```ts
// pages/posts/[slug].server.ts
import { defineHandler, defineHead } from "void";

export const head = defineHead<Props>((c, props) => ({
  title: props.post.title,
  meta: [{ name: "description", content: props.post.excerpt }],
}));
```

- `head()` はサーバーだけで、loader の後に実行される
- サイト共通の設定は `void.config.ts` の `head`（`titleTemplate: "%s | My Site"` など）

📖 出典: `docs/guide/pages-routing/head.md`

---

## そのほかの機能（必要になったら読む）

| 機能 | 概要 | ドキュメント |
|---|---|---|
| Islands | サーバー描画のページに、操作できる部品だけ JS を送る（`index.island.tsx`） | `pages-routing/islands.md` |
| Markdown ページ | `.md` ファイルをページにする（frontmatter 対応） | `pages-routing/markdown.md` |
| View Transitions | ページ遷移のアニメーション | `pages-routing/view-transitions.md` |
| `ssr = false` | サーバーで HTML を描画しない（loader は動く） | `pages-routing/overview.md` |
| SSG | ビルド時に HTML を生成（`prerender`、`output: "static"`） | `guide/ssg.md` |
