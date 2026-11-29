# 08. CLI 早見表

## 実行のしかた

`void` は**プロジェクトにインストールされたローカルのコマンド**。グローバルにはないので、そのまま `void` と打つと `command not found` になる。

```sh
pnpm void <コマンド>        # おすすめ
pnpm exec void <コマンド>   # 同じ意味
```

- Node.js 24.22 以上 または 26.12 以上が必要
- `./node_modules/.bin` を PATH に足せば `void` だけで打てる
- ヘルプ：`pnpm void --help`、`pnpm void db --help`、`pnpm void help deploy`

📖 出典: `docs/reference/cli.md`（Binary Invocation / Help）

---

## 毎日使う

| コマンド | 内容 |
|---|---|
| `pnpm dev` | 開発サーバーを起動（`vp dev`）→ http://localhost:5173 |
| `pnpm build` | ビルド（`vp build`） |
| `pnpm void prepare` | `.void/` の型を作り直す（clone 直後や CI でも使う） |

## データベース

| コマンド | 内容 | ローカルのデータ |
|---|---|---|
| `pnpm void db generate` | スキーマの差分から SQL のマイグレーションを作る | 変わらない |
| `pnpm void db migrate` | 未適用のマイグレーションをローカルに適用 | 残る |
| `pnpm void db migrate --remote` | 未適用のマイグレーションを本番に適用 | — |
| `pnpm void db push` | マイグレーションを作らずにスキーマを直接反映（試作用） | 残る |
| `pnpm void db status` | 適用済み・未適用の一覧（ローカルと本番） | — |
| `pnpm void db reset` | DB を消して全マイグレーションを再適用 | **消える** |
| `pnpm void db seed` | reset ＋ seed ファイルを実行 | **消える** |
| `pnpm void db studio` | Drizzle Studio（GUI）を開く | — |
| `pnpm void db execute "<SQL>"` | SQL を実行（`--remote` で本番） | — |
| `pnpm void db export` | ローカル DB を SQL で書き出す | — |
| `pnpm void db restore --bookmark <b>` | 本番の D1 を復元ポイントに戻す | — |

## コード生成

| コマンド | 内容 |
|---|---|
| `pnpm void gen model <名前> <列:型>...` | テーブル定義 ＋ API ルートの雛形 |
| `pnpm void gen route <パス> --methods get,post` | API ルートのファイル |
| `pnpm void gen migration <名前>` | 空のマイグレーションファイル |

## 環境変数・シークレット

| コマンド | 内容 |
|---|---|
| `pnpm void env check` | `.env` を `env.ts` に照らして検証 |
| `pnpm void env check --remote` | 本番の値を検証 |
| `pnpm void env types` | `.void/env.d.ts` を作り直す |
| `pnpm void secret put NAME` | 本番のシークレットを設定 |
| `pnpm void secret list` | 本番のシークレットの一覧 |
| `pnpm void secret sync <ファイル>` | dotenv 形式のファイルからまとめて登録 |

## デプロイ・運用

| コマンド | 内容 |
|---|---|
| `pnpm void deploy` | ビルド → リソース作成 → マイグレーション → 公開 |
| `pnpm void deploy --platform cloudflare` | 自分の Cloudflare アカウントにデプロイ（初回） |
| `pnpm void deploy --skip-migrations` | マイグレーションを適用せずにデプロイ |
| `pnpm void project logs` | 本番のログ |
| `pnpm void project requests` | リクエスト単位のログ（ステータス、時間） |
| `pnpm void project rollback` | 前のデプロイに戻す（DB は戻らない） |
| `pnpm void info` | 永続リソースの名前を確認 |

## セットアップ

| コマンド | 内容 |
|---|---|
| `pnpm void init` | プロジェクトのセットアップ |
| `pnpm void init --github` | GitHub Actions のワークフローを生成 |
| `pnpm void init --tsconfig` | 既存の tsconfig に Void の型を追加 |
| `pnpm void migrate` | 古い設定ファイルを新しい形式に更新 |

📖 出典: `docs/reference/cli.md`（Cheat Sheet）, `docs/reference/cli/database.md`, `docs/reference/cli/generate.md`

---

## よくある作業の手順

### テーブルや列を追加・変更した

```sh
# 1. db/schema.ts を編集
pnpm void db generate     # 2. マイグレーションを作る（SQL を確認する）
pnpm void db migrate      # 3. ローカルに適用
git add db/ && git commit # 4. コミット
pnpm void deploy          # 5. 本番へ（GitHub Actions を使うなら push だけ）
```

### ローカル DB を初期データの状態に戻したい

```sh
pnpm void db seed         # リセット → 全マイグレーション → db/seed.ts
```

### 型がおかしい・古い

```sh
pnpm void prepare
```

### clone した直後

```sh
pnpm install              # postinstall で void prepare が自動で実行される（package.json）
pnpm void db migrate      # ローカル DB を作る
pnpm void db seed         # （任意）初期データを入れる
pnpm dev
```
