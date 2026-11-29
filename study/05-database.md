# 05. データベース（`db/`・`void/db`）

Void には [Drizzle ORM](https://orm.drizzle.team) が組み込まれていて、接続の設定も Void がやる。
デフォルトの DB は **Cloudflare D1（SQLite）**。PostgreSQL / MySQL も選べる。

| | D1（このプロジェクト） | PostgreSQL | MySQL |
|---|---|---|---|
| 接続 | D1 バインディング（自動） | Hyperdrive | Hyperdrive |
| スキーマの import 元 | `void/schema-d1` | `void/schema-pg` | `void/schema-mysql` |

📖 出典: `docs/guide/database.md`

---

## 全体の流れ

```mermaid
flowchart LR
    S["db/schema.ts<br/>テーブル定義を書く"] -->|"void db generate"| M["db/migrations/*.sql<br/>差分 SQL ができる"]
    M -->|"void db migrate"| LDB[("ローカル D1<br/>.void/v3/")]
    M -->|"void deploy"| RDB[("本番 D1<br/>Cloudflare")]
    S -.->|"void db push<br/>(試作中だけ。SQL ファイルを作らない)"| LDB
    SEED["db/seed.ts"] -->|"void db seed<br/>(リセット → 全マイグレーション → seed)"| LDB
```

---

## スキーマ定義（`db/schema.ts`）

`db/schema.ts` は **DB の型の「正」**（source of truth）。ここから型が全部生まれる。

```ts
// db/schema.ts（このプロジェクト）
import { sql } from "void/db";
import { integer, sqliteTable, text } from "void/schema-d1";

export const todos = sqliteTable("todos", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  content: text("content").default(""),
  completed: integer("completed", { mode: "boolean" }).notNull().default(false),
  createdAt: text("created_at").notNull().default(sql`(datetime('now'))`),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`(datetime('now'))`)
    .$onUpdateFn(() => sql`(datetime('now'))`),
});
```

### D1（SQLite）で気をつけること

`void/schema-d1` は `drizzle-orm/sqlite-core` をそのまま再エクスポートしている。

| やりたいこと | 書き方 | 理由 |
|---|---|---|
| boolean | `integer("x", { mode: "boolean" })` | SQLite に boolean 型はない（`boolean` は export されていない） |
| 日時 | `text(...)` ＋ `sql\`(datetime('now'))\`` | SQLite の日時は文字列で保存するのが一般的 |
| 自動採番 | `integer("id").primaryKey({ autoIncrement: true })` | |
| 更新時刻 | `.$onUpdateFn(() => sql\`...\`)` | **Drizzle 側の機能**。DB のトリガーではないので、Drizzle 経由の `update` のときだけ効く |

### スキーマを複数ファイルに分ける

```ts
// db/schema/users.ts, db/schema/posts.ts にテーブルを書いて…
// db/schema.ts（まとめるファイル）
export * from "./schema/users";
export * from "./schema/posts";
```

### `@schema` エイリアス

`@schema` は Void の Vite プラグインが自動で設定するエイリアスで、`db/schema.ts`（または `db/schema/`）を指す。

```ts
import { todos } from "@schema";
```

📖 出典: `docs/guide/database.md`（Schema Definition / Querying）, `docs/reference/api.md`

---

## クエリ（`db` from `void/db`）

`db` は**あなたのスキーマの型が付いた Drizzle のインスタンス**。
演算子（`eq`、`desc` など）も `void/db` から import できるので、`drizzle-orm` を別にインストールする必要はない。

### `db` の正体

- D1 では、Workers の `DB` バインディングを使う（TCP のような「接続」はない）
- 実装では `db` は `Proxy` になっていて、`db.select` などに**初めて触れたときに、そのリクエスト用の D1 インスタンスが作られる**
  （`node_modules/void/dist/runtime/db/index.mjs`）
- だからファイルの先頭で import するだけで、リクエストごとに正しく動く

### よく使うクエリ

```ts
import { todos } from "@schema";
import { db, eq, and, desc } from "void/db";

// SELECT
const all = await db.select().from(todos);
const one = await db.select().from(todos).where(eq(todos.id, 1));
const page = await db.select().from(todos).orderBy(desc(todos.createdAt)).limit(10).offset(20);
const titles = await db.select({ title: todos.title }).from(todos);  // 列を選ぶ

// INSERT
await db.insert(todos).values({ title: "牛乳を買う" });
const [created] = await db.insert(todos).values({ title: "A" }).returning();  // 挿入した行を受け取る
await db.insert(todos).values([{ title: "A" }, { title: "B" }]);              // 複数行

// UPDATE
await db.update(todos).set({ completed: true }).where(eq(todos.id, 1));

// DELETE
await db.delete(todos).where(eq(todos.id, 1));
```

### D1 だけの機能：バッチ

複数の文を1回の往復でまとめて実行する：

```ts
await db.batch([
  db.delete(posts).where(eq(posts.userId, userId)),
  db.delete(users).where(eq(users.id, userId)),
]);
```

### JOIN とリレーション

```ts
// JOIN
await db.select({ title: posts.title, author: users.name })
  .from(posts)
  .innerJoin(users, eq(posts.userId, users.id));

// スキーマに relations を定義していれば
await db.query.users.findMany({ with: { posts: true } });
```

📖 出典: `docs/guide/database.md`（Querying）, `docs/reference/api/database.md`, `docs/guide/database/d1.md`

---

## マイグレーション

### 本番に向けた正しい手順

```mermaid
flowchart TB
    A["① db/schema.ts を編集"] --> B["② pnpm void db generate<br/>差分の SQL が db/migrations/ にできる"]
    B --> C["③ 生成された SQL を目で確認"]
    C --> D["④ pnpm void db migrate<br/>ローカル DB に適用"]
    D --> E["⑤ git commit<br/>(schema.ts + migrations/)"]
    E --> F["⑥ pnpm void deploy<br/>本番に適用して公開"]
```

### コマンドの違い

| コマンド | 何をする | データ |
|---|---|---|
| `void db push` | スキーマを**ファイルを作らずに**ローカル DB へ直接反映 | 試作中だけに使う |
| `void db generate` | 前回のスナップショットと比べて SQL を生成 | DB は触らない |
| `void db migrate` | 未適用のマイグレーションだけローカルに適用 | **残る** |
| `void db migrate --remote` | 未適用のマイグレーションを本番に適用 | 残る |
| `void db reset` | ローカル DB を消して全マイグレーションを再適用 | **消える** |
| `void db seed` | `reset` ＋ seed を実行 | **消える** |
| `void db status` | 適用済み / 未適用を表示（ローカルと本番） | — |

### 大事なルール

- `db/migrations/meta/` は次の差分計算に使うスナップショット。**消さない・コミットする**
- `void deploy` は、スキーマに変更があるのにマイグレーションがないと**止まる**
- デプロイのロールバック（`void project rollback`）は**マイグレーションを戻さない**
- 直接 Cloudflare の D1 にデプロイすると、マイグレーション前に復元ポイントが保存される（`void db restore` で戻せる）
- データを壊すマイグレーションを `void db migrate` で通すには、SQL ファイルに `-- void:allow-destructive` の行を入れる

📖 出典: `docs/reference/cli/database.md`, `docs/guide/deployment.md`（Migrations）, `docs/guide/database/d1.md`

---

## Seed（初期データ）

`void db seed` は **ローカル DB をリセット → 全マイグレーションを再適用 → seed ファイルを実行** する。

```ts
// db/seed.ts（このプロジェクト）
import { defineSeed } from "void/seed";
import type { todos } from "./schema";

const SAMPLE_TODOS = [
  { title: "牛乳を買う", content: "低脂肪のもの" },
  { title: "Void のドキュメントを読む" },
  { title: "Todo アプリをデプロイする", completed: true },
];

export default defineSeed<{ todos: typeof todos }>(async ({ db, schema }) => {
  await db.insert(schema.todos).values(SAMPLE_TODOS);
});
```

- seed ファイルは `db/seed.ts` → `.mts` → `.js` → `.mjs` → `db/seed.sql` の順に探される（複数あるとエラー。`--file` で指定）
- 引数：`db`（ローカル DB の Drizzle）、`schema`（`db/schema.ts` の export）、`dialect`
- default export か、名前付きの `seed` 関数を export する
- 新しく clone した直後は `void prepare` を先に実行する

📖 出典: `docs/guide/database.md`（Seeding）, `docs/reference/cli/database.md`（void db seed）

---

## スキーマからバリデーターを作る

`void/drizzle-zod`（または `drizzle-valibot`、`drizzle-arktype`）で、テーブル定義から入力チェック用のスキーマを作れる。

```ts
// db/schema.ts のテーブル定義の後に
import { createInsertSchema, createUpdateSchema } from "void/drizzle-zod";

export const insertTodoSchema = createInsertSchema(todos, {
  title: (schema) => schema.min(1),   // 列ごとに条件を追加できる
});
export const updateTodoSchema = createUpdateSchema(todos);
```

| 関数 | 用途 |
|---|---|
| `createInsertSchema` | 挿入用。デフォルト値や自動採番の列は省略可能、`NOT NULL` の列は必須 |
| `createSelectSchema` | 取得した行の形 |
| `createUpdateSchema` | 更新用。全部の列が省略可能 |

作ったスキーマは `withValidator({ body: insertTodoSchema })` に渡す。
すると **DB・バリデーション・ハンドラーの入力型・フォームの型** が全部同じ定義から作られる。

📖 出典: `docs/guide/database.md`（Schema-Derived Validators）

---

## ローカル DB の中身を見る

```sh
pnpm void db studio                      # Drizzle Studio（ブラウザの GUI）を開く
pnpm void db execute "select * from todos"
pnpm void db execute --remote "select count(*) from todos"   # 本番（D1）
pnpm void db export --output backup.sql  # ローカル DB を SQL で書き出す
```

> D1 の本番 DB は `db studio --remote` ではなく `db execute --remote` で見る。

📖 出典: `docs/reference/cli/database.md`

---

## 雛形を作る：`void gen model`

```sh
pnpm void gen model posts title:string body:text published:boolean
```

作られるもの：
1. `db/schema/posts.ts`（`id`、`createdAt`、`updatedAt` ＋ 指定した列）
2. `db/schema.ts` に `export * from "./schema/posts"` を追加
3. `routes/api/posts/index.ts`（一覧の GET、作成の POST）
4. `routes/api/posts/[id].ts`（1件取得の GET、404 対応）

列の型：`string` `text` `datetime` `integer` `boolean` `real` `blob`（末尾に `?` で NULL 許容）。
既存のファイルは上書きされない。

📖 出典: `docs/reference/cli/generate.md`
