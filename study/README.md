# Void 学習ノート

Void（v1.12.2）を使いこなすための学習ノート。
内容はすべて、このプロジェクトにインストールされている公式ドキュメント（`node_modules/void/docs/`）と
Void 本体のソース（`node_modules/void/dist/`）を読んで確認したもの。
各セクションの末尾に **📖 出典** として元ドキュメントのパスを書いてある。

> 図は [Mermaid](https://mermaid.js.org/) で書いている。VS Code なら Markdown プレビュー
> （Mermaid 対応の拡張機能）、GitHub ならそのまま図として表示される。

---

## 目次

| # | ファイル | 内容 |
|---|---|---|
| 1 | [01-what-is-void.md](./01-what-is-void.md) | Void とは何か・全体像・リクエストの流れ |
| 2 | [02-project-structure.md](./02-project-structure.md) | フォルダ・ファイルの役割（すべて） |
| 3 | [03-pages-routing.md](./03-pages-routing.md) | `pages/`：ページ・loader・action・フォーム・レイアウト・エラー |
| 4 | [04-server-routing.md](./04-server-routing.md) | `routes/`：API・`defineHandler`・バリデーション・ミドルウェア・typed fetch |
| 5 | [05-database.md](./05-database.md) | DB：スキーマ・クエリ・マイグレーション・seed |
| 6 | [06-type-safety.md](./06-type-safety.md) | 型がどう流れるか（DB → サーバー → UI） |
| 7 | [07-env-config-deploy.md](./07-env-config-deploy.md) | 環境変数・設定ファイル・リソース推論・デプロイ |
| 8 | [08-cli-cheatsheet.md](./08-cli-cheatsheet.md) | CLI コマンド早見表 |

## おすすめの読む順番

```mermaid
flowchart LR
    A[01 全体像] --> B[02 ディレクトリ]
    B --> C[05 DB]
    C --> D[03 pages]
    D --> E[04 routes]
    E --> F[06 型安全]
    F --> G[07 デプロイ]
    G -.いつでも.-> H[08 CLI]
```

1. まず **01** で「Void が何をしてくれるのか」をつかむ
2. **02** で各フォルダの意味を知る
3. Todo アプリを作る順番どおり **05（DB）→ 03（ページ）→ 04（API）**
4. **06** で「なぜ型が勝手に付くのか」を理解する
5. **07** でデプロイまで
6. **08** は手元に置いておく辞書

## 公式ドキュメントの場所

困ったら最初にここを見る（ネットの情報より、インストール済みバージョンのドキュメントが正確）。

```
node_modules/void/docs/
├── guide/          ← 使い方の解説（まずここ）
│   ├── quickstart.md
│   ├── pages-routing/   ← ページ関連
│   ├── server-routing.md
│   ├── database.md
│   └── ...
├── reference/      ← API・CLI・設定の正確な仕様
│   ├── cli.md
│   ├── cli/
│   ├── config.md
│   ├── structure.md
│   └── api/
└── integrations/   ← Hono・Cloudflare・他フレームワークとの連携
```

CLI のヘルプも使える：`pnpm void --help`、`pnpm void db --help`
