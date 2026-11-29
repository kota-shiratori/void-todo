// このファイルは何？
// → テンプレートに付いているサンプルの API エンドポイント（docs/guide/server-routing.md）
//   - routes/ に置いたファイルは、パスがそのまま URL になる
//     routes/api/hello.ts → /api/hello
//   - pages/ は画面用、routes/ は API 用として併用できる
//   - Todo アプリでは使っていないので、消しても問題ない
//     （ページの変更処理は index.server.ts の action / actions で書ける）
import { defineHandler } from "void";

// export する定数名が HTTP メソッドになる。GET なので GET /api/hello を処理する
// （GET は HEAD リクエストにも自動で応答する。POST などを export すればそのメソッドも受け付ける）
// オブジェクトを return すると、JSON レスポンスとして返される
export const GET = defineHandler(() => {
  return {
    message: "Hello from Void",
    framework: "React",
    database: "D1",
  };
});
