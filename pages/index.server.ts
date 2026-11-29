// 主に2種類の関数を export する
// loader: GET リクエストで実行され、戻り値がページコンポーネントの props になる
// action/actions: フォームの送信などの変更処理を担当する。ページに複数の変更処理がある場合は、actions オブジェクトで名前付きのアクションとして定義する
// → 正しい。補足（docs/guide/pages-routing/actions-and-forms.md）:
//   - action は POST / PUT / PATCH / DELETE を受け付ける
//   - action が何も返さない → loader が再実行され、新しい props でページが再描画される
//   - action が c.redirect(url) を返す → 別のページへ移動する
//   - action と actions は同じファイルで併用できない
//   - 名前付き actions は「/?create」のように ?アクション名 を付けた URL で呼ばれる
//     （@void/react の useForm を使えば自動で付く）

import { defineHandler } from "void";
import type { InferProps } from "void";
import { db, desc } from "void/db";
// @schema は Void の Vite プラグインが自動で設定するエイリアスで、db/schema.ts を指す
import { todos } from "@schema";
// ↓ 今は使っていない import。action で入力を検証するときに使う
//   （例: createInsertSchema(todos) で insert 用の Zod スキーマを作り、withValidator に渡す。
//    docs/guide/database.md の "Schema-derived validators" を参照）
import { createInsertSchema } from "void/drizzle-zod";

//  loader の戻り値の型を取り出し、ページコンポーネントの props の型として export する
// → 正しい。これで index.tsx の props の型が loader と常に一致する
export type Props = InferProps<typeof loader>;

// defineHandler は何？
// → リクエストを処理する関数を包むラッパー（docs/reference/api/handlers.md）
//   - ハンドラーは引数 c（型は CloudContext = Hono の Context に Void の型を付けたもの）を受け取る
//     例: c.req でリクエスト、c.status() / c.header() / c.redirect() でレスポンスを操作できる
//   - オブジェクトなどの普通の値を return すると、自動でレスポンスに変換される
//   - loader / action / routes/ の GET・POST は、すべて同じ defineHandler で書く
//   - defineHandler(mw1, mw2, handler) でミドルウェアを最大5個まで前に挟める
//   - defineHandler.withValidator({ body: schema })(handler) で入力を検証できる
//     （検証済みの値はハンドラーの第2引数 { body } で受け取る）
export const loader = defineHandler(async () => {
  // db でデータベースと接続してるイメージ？
  // → 方向性は合っているが、正確には「接続」ではない
  //   - db は db/schema.ts の型付きの Drizzle ORM インスタンス（docs/reference/api/database.md）
  //   - D1 には TCP のような接続はなく、Workers の「DB バインディング」を通して D1 にアクセスする
  //   - 実装（node_modules/void/dist/runtime/db/index.mjs）では db は Proxy になっていて、
  //     db.select などに初めて触れたときに、そのリクエスト用の D1 インスタンスが作られる
  //     → だからファイルの先頭で import するだけで、リクエストごとに正しく動く
  // desc(todos.id) は id の降順（新しいものが先）。desc などの演算子は void/db から import できる
  const rows = await db.select().from(todos).orderBy(desc(todos.id));
  return { todos: rows };
});
