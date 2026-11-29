# 02. プロジェクト構成（フォルダ・ファイルの役割）

Void は **「決まった名前のフォルダにファイルを置くと、決まった役割になる」** という規約ベース。
**すべてのフォルダは任意**で、使う機能のフォルダだけ作ればよい。

📖 出典: `docs/reference/structure.md`

---

## 全体マップ

```
void-todo/
│
├── pages/                 ★ 画面（URL になる）＋ .server.ts（loader / action）
├── routes/                ★ API エンドポイント（URL になる）
├── middleware/              全リクエスト共通の処理（今はまだない）
├── db/                    ★ DB スキーマ・マイグレーション・seed
├── src/                     共有コード（コンポーネント・ユーティリティなど、自由に使える）
├── public/                  静的ファイル（そのまま配信される）
│
├── crons/                   定期実行ジョブ（使うときだけ）
├── queues/                  キューの処理（使うときだけ）
├── email/                   受信メールの処理（使うときだけ）
├── durable-objects/         Durable State（使うときだけ）
│
├── vite.config.ts         ★ Vite 設定（voidPlugin() が必須）
├── void.config.ts           Void の設定
├── void.lock.json           Void が記録するロック（触らない・コミットする）
├── env.ts                   環境変数のスキーマ（使うときに作る）
├── .env                     ローカル用の環境変数（Git に入れない）
├── tsconfig.json            TypeScript 設定（.void/tsconfig.json を extends）
├── package.json
├── pnpm-lock.yaml
├── pnpm-workspace.yaml
├── AGENTS.md                AI エージェント向けの説明
├── .github/workflows/       GitHub Actions（自動デプロイ）
│
├── .void/                 ⚙ 自動生成（Git に入れない）
└── .void-wrangler.jsonc   ⚙ 自動生成（Git に入れない）
```

### 誰が管理するファイルか

```mermaid
flowchart TB
    subgraph YOU["✍️ あなたが書く（コミットする）"]
        pages["pages/"]
        routes["routes/"]
        middleware["middleware/"]
        db["db/schema.ts<br/>db/seed.ts"]
        src["src/"]
        public["public/"]
        cfg["vite.config.ts<br/>void.config.ts<br/>env.ts<br/>tsconfig.json"]
    end
    subgraph GEN_COMMIT["🤖 ツールが生成する（コミットする）"]
        mig["db/migrations/<br/>(void db generate)"]
        lock["void.lock.json<br/>(void が記録)"]
        pnpmlock["pnpm-lock.yaml<br/>(pnpm が記録)"]
    end
    subgraph GEN_IGNORE["⚙ ツールが生成する（Git に入れない）"]
        dotvoid[".void/"]
        wr[".void-wrangler.jsonc"]
        env[".env（自分で書くが秘密なので Git に入れない）"]
    end
```

---

## `pages/`：画面

UI コンポーネントを置くとルート（URL）になる。`pages/` が存在すると **Pages モード** になる。

```
pages/
├── index.tsx            → /
├── index.server.ts      → / の loader / action（サーバー側）
├── about.tsx            → /about
├── users/
│   ├── index.tsx        → /users
│   ├── [id].tsx         → /users/42 など（動的）
│   └── [id].server.ts   → /users/[id] の loader / action
├── layout.tsx           → 全ページを包むレイアウト
├── _error.tsx           → エラー時の画面
├── _not-found.tsx       → 404 の画面
└── style.css            ← コンポーネントから import するだけのファイル
```

| ルール | 意味 |
|---|---|
| `about.tsx` と `about/index.tsx` | どちらも `/about`（同じ URL に2つ置かない） |
| `xxx.server.ts` | 同じ名前のページの**サーバー側コード**（`loader` / `action` / `actions`） |
| `[param]` | 動的セグメント（`/users/[id]`） |
| `[...param]` | キャッチオール（残りのパス全部） |
| `(group)/` | URL に影響しないフォルダ分け |
| `_` で始まるファイル | ルートにならない（`_error`、`_not-found`、`_layouts/` などは特別扱い） |
| `.dev.tsx` / `.prod.tsx` | 開発時だけ / 本番だけ存在するページ |
| `layout.tsx` | そのフォルダ以下のページを包む |

👉 詳しくは [03-pages-routing.md](./03-pages-routing.md)

📖 出典: `docs/reference/structure.md`, `docs/guide/pages-routing/overview.md`

---

## `routes/`：API

ファイルを置くと HTTP エンドポイントになる。`export const GET = ...` のように、**export した名前が HTTP メソッドになる**。

```
routes/
├── api/
│   ├── hello.ts         → /api/hello
│   └── users/
│       ├── index.ts     → /api/users
│       └── [id].ts      → /api/users/:id
├── (admin)/
│   └── stats.ts         → /stats（(admin) は URL に出ない）
└── _helpers.ts          → ルートにならない（_ で始まる）
```

- 拡張子は `.ts` `.tsx` `.js` `.jsx` `.mts` `.mjs`
- `pages/` と同じ命名ルール（`[id]`、`[...slug]`、`(group)`、`_`、`.dev` / `.prod`）

`pages/` と `routes/` の使い分け：

| | `pages/` | `routes/` |
|---|---|---|
| 返すもの | HTML（画面） | JSON などのデータ |
| 用途 | ユーザーが見る画面 | API、Webhook、外部から呼ばれるもの |
| データの変更 | `action` / `actions` | `POST` / `PUT` / `DELETE` などをエクスポート |

> 画面のフォーム送信は `pages/` の `action` で完結できるので、`routes/` は必須ではない。

👉 詳しくは [04-server-routing.md](./04-server-routing.md)

📖 出典: `docs/reference/structure.md`, `docs/guide/server-routing.md`

---

## `middleware/`：全リクエスト共通の処理

**すべてのリクエスト**で実行される処理。ファイル名の先頭の数字で実行順が決まる。

```
middleware/
├── 01.logger.ts    ← 1番目に実行
└── 02.auth.ts      ← 2番目に実行
```

各ファイルは `defineMiddleware()` を `export default` する。認証、ログ、レート制限、全ページで使う共有データ（`c.set("shared", ...)`）などに使う。

📖 出典: `docs/reference/structure.md`, `docs/guide/server-routing.md`（Global middleware）

---

## `db/`：データベース

```
db/
├── schema.ts          ★ テーブル定義（DB の型の「正」）
├── schema/            （任意）テーブルを複数ファイルに分けるとき
├── migrations/        void db generate が作る SQL（コミットする）
│   ├── 20261128135230_xxx.sql
│   └── meta/          スナップショット（次の差分計算に使う。消さない）
└── seed.ts            void db seed で流す初期データ（seed.sql でも可）
```

- `db/schema.ts` は `@schema` というエイリアスで import できる（`import { todos } from "@schema"`）
- `migrations/` は **デプロイ時に順番に適用される**

👉 詳しくは [05-database.md](./05-database.md)

📖 出典: `docs/reference/structure.md`, `docs/guide/database.md`

---

## `src/`：共有コード

**特別なルールはない**。複数のページで使うコンポーネントや、ユーティリティ関数、型などを自由に置く。

```
src/
├── components/
│   └── TodoItem.tsx
└── lib/
    └── format-date.ts
```

📖 出典: `docs/reference/structure.md`（"This directory has no special convention"）

---

## `public/`：静的ファイル

ここに置いたファイルは **Vite で加工されず、ルートパスでそのまま配信される**。

| ファイル | URL |
|---|---|
| `public/void.svg` | `/void.svg` |
| `public/favicon.ico` | `/favicon.ico` |

`import` して使う画像（`pages/` や `src/` に置く）は Vite が処理する（ハッシュ付きのファイル名になるなど）。`public/` は「URL を固定したいもの」向け。

📖 出典: `docs/reference/structure.md`

---

## 使うときだけ作るフォルダ

| フォルダ | 役割 | 書き方 |
|---|---|---|
| `crons/` | 定期実行ジョブ | `cron` 式を export し、`defineScheduled()` を default export |
| `queues/` | 非同期キューの処理 | `defineQueue()` を default export |
| `email/` | 受信メールの処理 | ファイル名で宛先を選ぶ。`_default.ts` がその他の宛先 |
| `durable-objects/` | Durable State | `defineDurableState()` を default export |

📖 出典: `docs/reference/structure.md`

---

## 設定ファイル

### `vite.config.ts`（必須）

```ts
import { defineConfig } from "vite-plus";
import { voidPlugin } from "void";
import { voidReact } from "@void/react/plugin";

export default defineConfig({
  lint: { /* oxlint の設定（Vite+ の機能） */ },
  plugins: [
    voidPlugin(),                               // ← 必須。Void の本体
    voidReact({ react: { compiler: true } }),   // ← React アダプター（React Compiler 有効）
  ],
});
```

- `voidPlugin()`：ファイルルーティング、`@schema` などのエイリアス、Cloudflare 環境の再現
- `voidReact()`：`pages/` で React を使うためのアダプター。React の Vite プラグインも内包している

### `void.config.ts`（任意）

Void 自体の設定。このプロジェクトの内容：

```ts
export default defineConfig({
  routing: { typedRoutes: true },              // URL 文字列を型チェックする
  worker: { compatibility_date: "2026-02-24" } // Workers ランタイムの仕様日付
});
```

ほかにも `head`（サイト共通の `<title>` など）、`database`、`cloudflare`（独自バインディング）などを書ける。

### `void.lock.json`（触らない・コミットする）

Void が「作った Cloudflare リソースの ID」と「マイグレーションの履歴」を記録するファイル。
**変更されたら必ずコミットする**。

### `tsconfig.json`

`.void/tsconfig.json` を `extends` している。これで `@schema` や `void/routes` の型が使える。

### `env.ts` / `.env`

| ファイル | 中身 | Git |
|---|---|---|
| `env.ts` | 環境変数の **名前と型**（スキーマ） | 入れる |
| `.env` | ローカル用の **値** | 入れない |

👉 詳しくは [07-env-config-deploy.md](./07-env-config-deploy.md)

📖 出典: `docs/reference/structure.md`（Config Files）, `docs/reference/config.md`

---

## 自動生成されるもの（気にしなくていい）

### `.void/`

`void prepare` や `pnpm dev` / ビルドのたびに作り直される。

| 中身 | 役割 |
|---|---|
| `tsconfig.json` | `@schema` → `db/schema.ts` などのパスエイリアス |
| `routes.d.ts` | 型付きルート（`void/routes`）の型 |
| `db.d.ts` | `void/db` の型（あなたのスキーマ付き） |
| `drizzle.config.json` | `void db generate` が使う Drizzle の設定 |
| `entry.ts` | Cloudflare Worker の実際のエントリーポイント |
| `v3/` | **ローカル開発中の D1 / KV / R2 などのデータ**（ローカル DB の中身はここ） |

> ⚠️ `.void/v3/` を消すとローカル DB のデータも消える。
> 新しく clone した直後や CI では `void prepare` を実行して型を生成する。

### `.void-wrangler.jsonc`

Void が `void.config.ts` と `void.lock.json` から生成する Cloudflare（wrangler）用の設定。
**編集しない**。Cloudflare の設定を変えたいときは `void.config.ts` の `cloudflare` に書く。

📖 出典: `docs/reference/structure.md`（`.void/`）, `docs/reference/config.md`（`cloudflare`）, `docs/guide/database/d1.md`

---

## このプロジェクト（void-todo）の今の状態

```
void-todo/
├── pages/
│   ├── index.tsx          / の画面（Todo 一覧）
│   ├── index.server.ts    / の loader（todos を取得）
│   ├── style.css
│   └── vite-env.d.ts      Vite の型（CSS の import などに必要）
├── routes/api/hello.ts    サンプル API（GET /api/hello）
├── db/
│   ├── schema.ts          todos テーブル
│   ├── seed.ts            サンプルの Todo 3件
│   └── migrations/        todos テーブルを作る SQL ＋ meta/
└── public/                テンプレートの SVG 画像
```
