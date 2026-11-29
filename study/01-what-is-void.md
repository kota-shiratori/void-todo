# 01. Void とは何か

## ひとことで

> **Void は、Vite で動く Cloudflare Workers 向けのフルスタックフレームワーク。**
> UI（React / Vue / Svelte / Solid）とサーバーのコードを同じプロジェクトに書き、
> ルーティング・データアクセス・デプロイをつなげて、型をアプリ全体で共有する。

公式のキャッチコピーは「Build with Vite. Deploy with Void.」。
Void は次の3つの顔を持つ：

| 顔 | 中身 |
|---|---|
| **SDK（フレームワーク）** | `defineHandler`、`void/db`、`@void/react` など、コードで使う API |
| **CLI** | `void deploy`、`void db generate` などのコマンド |
| **プラットフォーム** | チームで使う Void の管理基盤（このプロジェクトでは使わず、自分の Cloudflare アカウントに直接デプロイする） |

📖 出典: `docs/guide/index.md`, `docs/index.md`

---

## 全体像

```mermaid
flowchart TB
    subgraph DEV["あなたが書くもの"]
        direction TB
        SCHEMA["db/schema.ts<br/>テーブル定義"]
        PAGES["pages/<br/>画面 + .server.ts"]
        ROUTES["routes/<br/>API"]
        MW["middleware/<br/>共通処理"]
    end

    subgraph VOID["Void がやってくれること"]
        direction TB
        ROUTING["ファイル → URL の<br/>ルーティング"]
        TYPES["型の自動生成<br/>(.void/)"]
        RES["リソースの推論<br/>(DB, KV, R2...)"]
        LOCAL["ローカルで Cloudflare の<br/>ランタイムを再現"]
    end

    subgraph CF["Cloudflare（本番）"]
        direction TB
        WORKER["Workers<br/>(あなたのアプリ)"]
        D1[("D1<br/>SQLite DB")]
        OTHERS["KV / R2 / Queues..."]
    end

    DEV --> VOID
    VOID -- "void deploy" --> CF
    WORKER --> D1
    WORKER --> OTHERS
```

### ポイント1：ファイルがそのまま URL になる

| ファイル | URL |
|---|---|
| `routes/api/users.ts` | `/api/users`（API） |
| `pages/users/index.tsx` | `/users`（画面） |

### ポイント2：import したものが、そのままインフラになる

`import { db } from "void/db"` と書くだけで：
- ローカル開発中 → Void がローカル DB を用意する
- `void deploy` 時 → Cloudflare に D1 データベースを作る（プロビジョニング）

KV（`void/kv`）、ストレージ（`void/storage`）、キュー（`void/queues`）なども同じ仕組み。
これを **リソース推論（Resource Inference）** という（詳しくは [07](./07-env-config-deploy.md)）。

### ポイント3：型が DB から UI まで自動でつながる

```mermaid
flowchart LR
    S["db/schema.ts<br/>(Drizzle)"] --> L["loader の戻り値"]
    L --> P["ページの props"]
    S --> V["バリデーター<br/>(createInsertSchema)"]
    V --> A["action / useForm"]
    S --> H["routes の戻り値"]
    H --> F["typed fetch<br/>(void/client)"]
```

カラムを1つ変えると、影響する箇所が TypeScript のエラーとして全部見える（詳しくは [06](./06-type-safety.md)）。

📖 出典: `docs/guide/index.md`, `docs/guide/type-safety.md`

---

## 土台になっている技術

Void はゼロから全部作っているわけではなく、既存の技術を組み合わせている。
**それぞれの技術の知識はそのまま Void で使える。**

| 技術 | Void での役割 | 例 |
|---|---|---|
| **Vite**（このプロジェクトでは Vite+） | 開発サーバー・ビルド | `pnpm dev` = `vp dev` |
| **Cloudflare Workers** | 本番の実行環境 | 世界中のエッジで動く |
| **Hono** | ルーティングとミドルウェアの基盤 | `c.req`, `c.json()`, `c.redirect()` |
| **Drizzle ORM** | DB のスキーマとクエリ | `db.select().from(todos)` |
| **React**（`@void/react`） | UI | ページコンポーネント |
| **Standard Schema**（Zod など） | 入力のバリデーション | `withValidator({ body })` |

📖 出典: `docs/guide/server-routing.md`（Hono）, `docs/guide/database.md`（Drizzle）

---

## リクエストが処理される流れ

ブラウザから `/` にアクセスしたとき、何が起きるか。

```mermaid
sequenceDiagram
    autonumber
    participant B as ブラウザ
    participant W as Worker<br/>(.void/entry.ts)
    participant M as middleware/
    participant L as pages/index.server.ts<br/>(loader)
    participant DB as D1
    participant C as pages/index.tsx<br/>(コンポーネント)

    B->>W: GET /
    W->>M: グローバルミドルウェアを順に実行
    M->>L: loader を実行
    L->>DB: db.select().from(todos)
    DB-->>L: 行データ
    L-->>C: 戻り値 = props
    C-->>W: サーバーで HTML を描画（SSR）
    W-->>B: HTML を返す
    Note over B: ブラウザで JS が読み込まれ<br/>操作できる状態になる（ハイドレーション）
```

### 2回目以降のページ移動は違う

`<Link>` で別ページに移動するときは、HTML を丸ごと取り直さない。

```mermaid
sequenceDiagram
    participant B as ブラウザ
    participant S as サーバー
    B->>S: 移動先の loader を実行してほしい
    S-->>B: props（データ）だけ返す
    Note over B: ページを再読み込みせずに<br/>画面だけ更新する
```

### フォーム送信（action）の流れ

```mermaid
sequenceDiagram
    participant B as ブラウザ
    participant A as action
    participant L as loader
    B->>A: POST（フォーム送信）
    A->>A: DB を更新
    alt action が何も返さない
        A->>L: loader を再実行
        L-->>B: 新しい props で画面を更新
    else action が c.redirect(url) を返す
        A-->>B: 別ページへ移動
    end
```

📖 出典: `docs/guide/pages-routing/overview.md`（How Navigation Works）, `docs/guide/pages-routing/actions-and-forms.md`

---

## 「サーバーのコード」と「ブラウザのコード」

Void で最初に混乱しやすいのがここ。

| ファイル | どこで動く？ |
|---|---|
| `*.server.ts`（loader / action） | **サーバーだけ**。ブラウザには送られない |
| `routes/**` | **サーバーだけ** |
| `middleware/**` | **サーバーだけ** |
| `pages/*.tsx`（コンポーネント） | 最初はサーバーで描画し、その後は**ブラウザでも**動く |

だから：
- `db` や秘密の環境変数は `.server.ts` / `routes/` で使う
- コンポーネントでは `db` を直接触らない（loader から props でもらう）

> "Server code stays on the server; components render there initially and run in the browser
> for navigation and interaction." — `docs/guide/index.md`

---

## ローカル開発から本番まで

```mermaid
flowchart LR
    A["pnpm dev<br/>ローカル開発<br/>(Cloudflare のランタイムで動く)"] --> B["pnpm void db generate<br/>マイグレーション作成"]
    B --> C["git commit"]
    C --> D["pnpm void deploy<br/>ビルド → リソース作成 →<br/>マイグレーション適用 → 公開"]
```

- ローカルでも Cloudflare のランタイム（workerd）で動くので、本番との差が少ない
- `void deploy` が「ビルド・リソースのプロビジョニング・DB マイグレーション・公開」を全部やる

📖 出典: `docs/guide/index.md`（From local development to production）, `docs/guide/deployment.md`
