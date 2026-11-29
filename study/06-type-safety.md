# 06. 型安全（Type Safety）

Void は **DB のスキーマ・ルートのハンドラー・ページの loader から型を推論する**。
フィールドを1つ変えると、直すべきクエリ・リクエスト・コンポーネントが TypeScript のエラーとして見える。

📖 出典: `docs/guide/type-safety.md`

---

## 型のパイプライン

```mermaid
flowchart TB
    S["db/schema.ts<br/>(Drizzle のスキーマ)"]
    S --> DBT["DB の型<br/>(列の型が決まる)"]
    S --> VAL["バリデーター<br/>createInsertSchema"]

    DBT --> RH["① routes/ のハンドラー<br/>戻り値の型"]
    RH --> RM[".void/ の RouteMap"]
    RM --> TF["typed fetch<br/>(void/client)"]

    DBT --> LD["② loader の戻り値"]
    LD --> IP["InferProps #lt;typeof loader#gt;"]
    IP --> PP["ページの props"]

    VAL --> AC["③ action の withValidator"]
    AC --> UF["useForm / action()<br/>data・errors・URL"]

    VAL --> RH
```

1. **DB の型**：Drizzle のスキーマから。列の型がコンパイル時に分かる
2. **ルートのハンドラー**：戻り値とバリデーターが `RouteMap` という型になり、typed fetch が使う
3. **ページの loader**：戻り値が `InferProps` でコンポーネントの props になる
4. **ページの action**：バリデーターのスキーマが `useForm` / `action()` の型になる

**生成された型はすべて `.void/` にあり、ソースやスキーマを変えると自動で更新される。**

---

## 具体例：スキーマを変えるとどうなるか

```mermaid
sequenceDiagram
    participant S as db/schema.ts
    participant L as index.server.ts
    participant P as index.tsx
    S->>S: title を name にリネーム
    S-->>L: todos.title が存在しない → エラー
    L-->>P: Props の型が変わる
    P-->>P: todo.title が存在しない → エラー
    Note over S,P: 直すべき場所が全部わかる
```

---

## 型をつなぐための書き方まとめ

| つなぎたいもの | 書き方 |
|---|---|
| loader → ページ | `export type Props = InferProps<typeof loader>` を `.server.ts` で export し、ページで `import type { Props }` |
| action → フォーム | action に `defineHandler.withValidator({ body: schema })` を使う（ないと body は `Record<string, unknown>`） |
| routes → クライアント | `void/client` の `fetch` を使う |
| 動的パラメータ（ページ） | `useParams<"/users/[id]">()` |
| 動的パラメータ（サーバー） | `c.req.param() as PageParams<"/users/[id]">` |
| URL を組み立てる | `routeUrl("/users/[id]", { params: { id } })` |
| ミドルウェアのデータ | `declare module "void" { interface CloudContextVariables { ... } }` |
| 独自の Cloudflare バインディング | `void.config.ts` の `cloudflare` に書いて `void prepare` |

---

## 何がチェックされるか

| 層 | チェック内容 |
|---|---|
| DB | テーブルの列、値の型、insert / update の形 |
| ハンドラー | `c.env` のバインディング、バリデーターの入力、戻り値 |
| fetch クライアント | ルートのパス、HTTP メソッド、body / query / params、レスポンス |
| ナビゲーション | `routeUrl()` のパターンと必須パラメータ |
| リンク | `typedRoutes` 有効時、`Link` や `router` の URL 文字列 |
| `c.redirect` | `typedRoutes` 有効時、リダイレクト先の URL |
| `useParams` | ページのパターンとパラメータ名 |
| `useForm` | action の URL、`data` のフィールド、`errors` のキー、`reset()` の引数、`params` |
| `action()` | action の URL、`data`、`params` |

> このプロジェクトは `void.config.ts` で `routing.typedRoutes: true`。
> 存在しない URL を `<Link href>` に書くと型エラーになる（実行時の動きは変わらない）。
> TypeScript がチェックできない文字列は `as Href` でキャストする。

---

## シリアライズ：loader と typed fetch で型の扱いが違う

ここは間違えやすい。

| 戻り値 | loader → ページの props | routes → typed fetch |
|---|---|---|
| `string` / `number` / `boolean` / `null` | そのまま | そのまま |
| `Date` | **`Date` のまま** | **`string` になる** |
| `Map` / `Set` / `bigint` | **そのまま** | JSON にできない |
| オブジェクトの値が `undefined` | そのまま | プロパティが消える（型では省略可能になる） |
| 関数 | 送れない | 消える |

理由：
- **loader** は Void 独自の形式で値を送るので、リッチな型を保てる
- **typed fetch** は JSON なので、JSON 変換後の型になる

---

## 型が古いとき

```sh
pnpm void prepare     # .void/ の型を作り直す（開発サーバーを起動しなくてよい）
```

- `pnpm dev` やビルドでも自動で更新される
- 新しく clone した直後や、CI で型チェックする前には `void prepare` を実行する

### tsconfig の設定

`tsconfig.json` は `.void/tsconfig.json` を `extends` する（このプロジェクトは設定済み）。
既存の tsconfig がある場合は `void init --tsconfig` で追加できる。

📖 出典: `docs/guide/type-safety.md`（What Gets Checked / Serialization / Setup）
