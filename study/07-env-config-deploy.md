# 07. 環境変数・設定・リソース推論・デプロイ

---

## 環境変数

### 3つの場所

```mermaid
flowchart LR
    SCHEMA["env.ts<br/>名前・型・デフォルト値<br/>(Git に入れる)"]
    LOCAL[".env<br/>ローカルの値<br/>(Git に入れない)"]
    PROD["void secret put<br/>本番の値<br/>(暗号化して保存)"]
    SCHEMA --> CODE["import { env } from 'void/env'<br/>env.STRIPE_KEY（型付き）"]
    LOCAL -- "開発中" --> CODE
    PROD -- "本番" --> CODE
```

### スキーマ（`env.ts`）

```ts
// env.ts（プロジェクトのルート）
import { defineEnv, number, string, url } from "void/env";

export default defineEnv({
  STRIPE_KEY: string(),
  PORT: number().default(3000),
  VITE_API_ORIGIN: url(),
});
```

- ヘルパー：`string()` `number()` `boolean()` `url()` `email()` `oneOf([...])` `json<T>()`
- `.optional()` と `.default(value)` が使える
- **デフォルト値に秘密情報を書かない**（ソースコードに残るため）
- `env.ts` の中ではパスエイリアス（`@schema` など）を使えない

### サーバーの値とクライアントの値

| | サーバーの値 | クライアントの値 |
|---|---|---|
| 名前 | `VITE_` 以外 | `VITE_` で始まる |
| 秘密情報 | OK | **NG**（ブラウザの JS に埋め込まれる） |
| 本番での設定 | `void secret put NAME` | ビルド時のシェル（`VITE_X=... void deploy`）かデフォルト値 |
| `.env` の値 | ローカルで使われる | **ビルドでは無視される** |

### ローカル（`.env`）

```ini
STRIPE_KEY=sk_test_example
VITE_API_ORIGIN=http://localhost:5173
```

- ルートの `.env` **1つだけ**。`.env.local`、`.env.production`、`.dev.vars` などは**使えない**
- 値の中の `#` はコメント扱いなので、`#` を含む値はクォートする
- `__VOID_` で始まる名前は予約されている
- シェルの環境変数が `.env` より優先される

### 確認コマンド

```sh
pnpm void env check            # ローカルの .env を検証
pnpm void env check --remote   # 本番の値を検証
pnpm void env types            # .void/env.d.ts を作り直す
```

> `void deploy` は、必須のサーバー値が本番に設定されていないと失敗する。`.env` は絶対にアップロードされない。

📖 出典: `docs/guide/env-vars.md`

---

## リソース推論（Resource Inference）

Void は起動時にソースを読み、**使っている Cloudflare のリソースを自動で検出する**。設定ファイルを書かなくても、ローカル開発用のバインディングが用意され、デプロイ時に本番のリソースが作られる。

| こう書くと | バインディング | 型 |
|---|---|---|
| `import { db } from "void/db"` | `DB` | `D1Database` |
| `import { kv } from "void/kv"` | `KV` | `KVNamespace` |
| `import { storage } from "void/storage"` | `STORAGE` | `R2Bucket` |
| `import { ai } from "void/ai"` | `AI` | `Ai` |
| `import { queues } from "void/queues"` | `QUEUE_*` | `Queue` |
| `import { ... } from "void/auth"` | 認証機能 | — |
| `durable-objects/shopping-cart.ts` | `SHOPPING_CART` | `DurableObjectNamespace` |

`c.env.DB` や `env.KV` のように env から読んでも検出される。

### 検出のために読まれるフォルダ

`routes/` `middleware/` `queues/` `pages/` `crons/` `email/` `src/`
（`void.config.ts` の `inference.scanDirs` で変更できる）

```mermaid
flowchart LR
    CODE["import { db } from 'void/db'"] --> SCAN["Void がソースを読む"]
    SCAN --> LOCALR["ローカル：D1 を用意<br/>(.void/v3/d1)"]
    SCAN --> DEPLOY["void deploy：<br/>本番の D1 を作成"]
    DEPLOY --> LOCK["void.lock.json に<br/>リソース ID を記録"]
```

📖 出典: `docs/reference/resource-inference.md`

---

## 設定ファイル（`void.config.ts`）

```ts
import { defineConfig } from "void/config";

export default defineConfig({
  routing: { typedRoutes: true },
  worker: { compatibility_date: "2026-02-24" },
  // 以下は必要なときに追加する例
  // head: { titleTemplate: "%s | Void Todo", htmlAttrs: { lang: "ja" } },
  // database: { readReplication: false },
  // cloudflare: { /* 独自のバインディング、vars など */ },
});
```

| キー | 用途 |
|---|---|
| `routing.typedRoutes` | URL 文字列を型チェック（`void init` で有効になる。デフォルトは `false`） |
| `routing.prerender` | ビルド時に HTML を作るパス |
| `worker.compatibility_date` | Workers ランタイムの仕様の日付 |
| `worker.limits.cpu_ms` | リクエストあたりの CPU 時間の上限 |
| `head` | サイト共通の `<title>` テンプレート、`<meta>`、`<html lang>` |
| `database` | DB の種類（`"pg"`、`"mysql"`）、`readReplication`、`casing` |
| `cloudflare` | Cloudflare Worker の設定をそのまま書く（独自バインディング、`name`、`vars` など） |
| `inference.scanDirs` | リソース推論で読むフォルダ |

**`void.config.ts` と `void.lock.json` はコミットする。**
`void.lock.json` は作ったリソースの ID とマイグレーションの履歴を記録している。

📖 出典: `docs/reference/config.md`

---

## デプロイ

### `void deploy` がやること

```mermaid
flowchart LR
    A["ビルド"] --> B["リソースを作る<br/>(D1 など)"]
    B --> C["復元ポイントを保存<br/>(D1・直接 Cloudflare の場合)"]
    C --> D["マイグレーションを適用"]
    D --> E["公開して URL を表示"]
```

### 初回

```sh
pnpm void deploy --platform cloudflare
```

ブラウザでサインインし、Cloudflare アカウントを選ぶ。2回目以降は保存された設定が使われるので `pnpm void deploy` だけでよい。
Workers Free プランの範囲内で動く。

### デプロイ前のチェックリスト

- [ ] スキーマを変えたら `void db generate` でマイグレーションを作り、コミットした（ないとデプロイが止まる）
- [ ] 必須のサーバー環境変数を `void secret put` で設定した
- [ ] `void.config.ts` と `void.lock.json` をコミットした
- [ ] CLI（`void`）とアダプター（`@void/react`）のバージョンが揃っている

### GitHub Actions で自動デプロイ（`.github/workflows/void-deploy.yml`）

このプロジェクトにはすでにワークフローがある。**`main` に push すると自動でデプロイされる。**

```mermaid
flowchart LR
    P["git push (main)"] --> I["pnpm install<br/>--frozen-lockfile"]
    I --> D["pnpm exec void deploy<br/>--platform cloudflare"]
```

必要な準備：GitHub の Settings → Secrets and variables → Actions に `CLOUDFLARE_API_TOKEN` を登録する
（`DATABASE_URL` は PostgreSQL / MySQL のときだけ必要）。

> CI で型チェックを先に行う場合は、install の後に `void prepare` を実行する。
> ワークフローは `void init --github` で作り直せる。

### 失敗したとき

| やりたいこと | コマンド |
|---|---|
| コードを前のバージョンに戻す | `void project rollback` |
| DB をマイグレーション前に戻す | `void db restore --bookmark <デプロイ時に表示された値>` |
| マイグレーションを適用せずにデプロイ | `void deploy --skip-migrations` |
| 本番のログを見る | `void project logs` |

> ⚠️ `rollback` は DB のマイグレーションを戻さない。
> ⚠️ `db restore` はその時点より後の書き込みをすべて捨てる。
> D1 の Time Travel の保存期間は Workers Free で 7 日、Paid で 30 日。

📖 出典: `docs/guide/deployment.md`, `docs/reference/cli/database.md`（void db restore）
