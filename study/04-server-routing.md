# 04. サーバールーティング（`routes/`）・`defineHandler`・ミドルウェア

`routes/` にファイルを置くと API エンドポイントになる。
ルーティングとミドルウェアの基盤は [Hono](https://hono.dev)。

📖 出典: `docs/guide/server-routing.md`

---

## 基本

```ts
// routes/api/hello.ts  →  GET /api/hello
import { defineHandler } from "void";

export const GET = defineHandler((c) => {
  return { message: "Hello!", timestamp: Date.now() };
});
```

**export する定数名 = HTTP メソッド**。1つのファイルに複数書ける：

```ts
// routes/api/users/index.ts  →  GET /api/users と POST /api/users
export const GET = defineHandler(async () => {
  return await db.select().from(users);
});

export const POST = defineHandler(async (c) => {
  const body = await c.req.json();
  await db.insert(users).values({ name: body.name });
  return { created: true };
});
```

- `GET` は `HEAD` リクエストにも自動で応答する
- `.tsx` にすると JSX を使える（React なら `renderToStaticMarkup` で HTML にして `c.html()`）

### ルートが重なったときの優先順位

左のセグメントから順に比べて、**固定の文字列 > パラメータ > キャッチオール**。

```
routes/
  users/[id].ts        →  /users/about を処理（users が [lang] に勝つ）
  [lang]/about.ts      →  /fr/about を処理（about が [slug] に勝つ）
  [lang]/[slug].ts     →  /fr/contact を処理
  [...path].ts         →  どれにもマッチしない URL
```

> `[id].ts` と `[slug].ts` は同じ URL にマッチする。パラメータ名を変えても優先順位は変わらないので、1パターンにつき1ルートにする。

📖 出典: `docs/guide/server-routing.md`（Route Files / Overlapping routes）

---

## `defineHandler`：すべてのハンドラーの共通部品

`routes/` の `GET`/`POST`、`pages/` の `loader`/`action` は、**全部同じ `defineHandler`** で書く。

```mermaid
flowchart LR
    DH["defineHandler"] --> R["routes/ の GET・POST..."]
    DH --> L["pages/*.server.ts の loader"]
    DH --> A["pages/*.server.ts の action・actions"]
```

### 引数 `c`（Context）

`c` は `CloudContext` 型 = **Hono の `Context` に Void の型を付けたもの**。Hono の API がそのまま使える。

| よく使うもの | 用途 |
|---|---|
| `c.req.param()` | パスパラメータ（`[id]`） |
| `c.req.query()` | クエリ文字列 |
| `c.req.json()` / `c.req.parseBody()` | リクエストボディ |
| `c.env` | Cloudflare のバインディング（`DB` など。型付き） |
| `c.json()` / `c.text()` / `c.html()` | レスポンスを作る |
| `c.status()` / `c.header()` | ステータス・ヘッダー |
| `c.redirect(url)` | リダイレクト |
| `c.notFound()` | 404 |
| `c.set()` / `c.get()` | ミドルウェアとハンドラーでデータを共有 |

### 戻り値は自動でレスポンスに変換される

| 戻り値 | レスポンス |
|---|---|
| オブジェクト / 配列 / 数値 / boolean | JSON |
| 文字列 | `text/html; charset=utf-8` |
| `null` / `undefined` | `204 No Content` |
| `Response` | そのまま |

### 3つの書き方

```ts
// 1. 基本
defineHandler((c) => { ... });

// 2. ミドルウェアを前に挟む（最大5個）
defineHandler(authMiddleware, rateLimiter, (c) => { ... });

// 3. 入力をバリデーションする
defineHandler.withValidator({ body: schema, query: schema, params: schema })(
  (c, { body, query, params }) => { ... }
);
```

📖 出典: `docs/reference/api/handlers.md`, `docs/guide/server-routing.md`（defineHandler）

---

## バリデーション：`withValidator`

`body`・`query`・`params` を検証できる。[Standard Schema](https://standardschema.dev/) 対応のライブラリ（Zod、Valibot、ArkType など）なら何でも使える。

### おすすめ：DB スキーマから作る

```ts
// db/schema.ts
import { createInsertSchema } from "void/drizzle-zod";

export const insertTodoSchema = createInsertSchema(todos, {
  title: (schema) => schema.min(1),
});
```

```ts
// routes/api/todos/index.ts
import { todos, insertTodoSchema } from "@schema";

export const POST = defineHandler.withValidator({
  body: insertTodoSchema,
})(async (c, { body }) => {
  const [created] = await db.insert(todos).values(body).returning();
  return created;
});
```

### 手書きのスキーマ

```ts
import { z } from "zod";

export const GET = defineHandler.withValidator({
  query: z.object({ q: z.string(), page: z.string().optional() }),
})((c, { query }) => {
  return { term: query.q };
});
```

### バリデーションに失敗すると

自動で `400` が返る：

```json
{
  "error": "Validation failed",
  "issues": [
    { "slot": "body", "issues": [{ "message": "Invalid email", "path": "email" }] }
  ]
}
```

> バリデーターのスキーマは typed fetch の型にもなる（呼び出し側で body の型がチェックされる）。

📖 出典: `docs/guide/server-routing.md`（Validation）, `docs/guide/database.md`（Schema-Derived Validators）

---

## ミドルウェア

### リクエストの流れ

```mermaid
flowchart LR
    REQ["リクエスト"] --> G1["middleware/01.logger.ts"]
    G1 --> G2["middleware/02.auth.ts"]
    G2 --> R1["ルートごとの<br/>ミドルウェア"]
    R1 --> H["ハンドラー<br/>(GET / loader / action)"]
    H -. "await next() の後" .-> R1
    R1 -.-> G2
    G2 -.-> G1
    G1 --> RES["レスポンス"]
```

ミドルウェアは `await next()` の**前**で前処理、**後**で後処理（レスポンスの加工）ができる。
`next()` を呼ばずにレスポンスを返すと、そこで処理を打ち切れる（認証失敗など）。

### グローバルミドルウェア（全リクエスト）

```ts
// middleware/01.logger.ts
import { defineMiddleware } from "void";

export default defineMiddleware(async (c, next) => {
  console.log(c.req.method, c.req.path);
  await next();
});
```

ファイル名の先頭の数字（`01.`、`02.`）で実行順が決まる。

### ルートごとのミドルウェア

```ts
import { cors } from "hono/cors";

export const GET = defineHandler(cors({ origin: "https://app.example.com" }), (c) => ({
  stats: "...",
}));
```

- `defineMiddleware()` で作ったものも、Hono のミドルウェア（`hono/cors` など）も使える
- `hono/*` を import するには `hono` をインストールしておく（このプロジェクトは導入済み）

### ミドルウェアからデータを渡す（型付き）

```ts
declare module "void" {
  interface CloudContextVariables {
    requestId: string;
  }
}

export default defineMiddleware(async (c, next) => {
  c.set("requestId", crypto.randomUUID());
  await next();
});
// どこでも c.get("requestId") が string 型になる
```

### Basic 認証（一時的なサイトのロック）

```ts
// middleware/01.basic-auth.ts
import { basicAuth } from "void";
import { env } from "void/env";

export default basicAuth({
  username: () => env.BASIC_AUTH_USERNAME,   // 関数で渡す（リクエストごとに読む）
  password: () => env.BASIC_AUTH_PASSWORD,
});
```

📖 出典: `docs/guide/server-routing.md`（Middleware）, `docs/reference/api/handlers.md`, `docs/guide/type-safety.md`（Context Variables）

---

## Typed Fetch：型付きで API を呼ぶ

`void/client` の `fetch` を使うと、ルートの URL・メソッド・body・レスポンスがすべて型チェックされる。

```ts
import { fetch, FetchError } from "void/client";

const data = await fetch("/api/hello");              // 戻り値の型 = ハンドラーの戻り値
await fetch("/api/users", { method: "POST", body: { name: "Alice" } });
const user = await fetch("/api/users/[id]", { params: { id: "42" } });

try {
  await fetch("/api/users/[id]", { params: { id: "999" } });
} catch (e) {
  if (e instanceof FetchError) console.log(e.status, e.data);   // 2xx 以外は throw
}
```

| チェックされるもの | 内容 |
|---|---|
| パス | `routes/` に存在するルートだけ |
| メソッド | そのファイルが export しているメソッドだけ |
| body / query / params | `withValidator` のスキーマの型 |
| 戻り値 | ハンドラーの戻り値を **JSON 変換した後** の型（`Date` → `string` など） |

> サーバー側（SSR やハンドラー内）で呼ぶと、HTTP を経由せず直接ルートが実行される。

📖 出典: `docs/guide/typed-fetch.md`

---

## `pages/` の action と `routes/` の API、どちらを使う？

```mermaid
flowchart TB
    Q{"誰が呼ぶ？"}
    Q -- "自分のページのフォーム・ボタン" --> A["pages/*.server.ts の action<br/>→ 送信後に自動でページが更新される"]
    Q -- "外部サービス・Webhook・<br/>別のフロントエンド・モバイルアプリ" --> R["routes/ の API<br/>→ typed fetch や curl で呼ぶ"]
```
