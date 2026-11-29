// このファイルは何？
// → TypeScript に Vite 特有の型を読み込ませるための宣言ファイル
//   下の /// <reference types="vite/client" /> は、「vite/client の型定義を読み込め」という指示
//   （実体: node_modules/vite/dist/vite/client.d.ts）
//   この型定義に入っている主なもの:
//   - declare module '*.css' {}      → import "./style.css" が型エラーにならない
//   - *.module.css の型             → CSS Modules の import で classes オブジェクトに型が付く
//   - *.png / *.svg などの画像の型   → 画像を import すると URL 文字列として扱える
//   - ImportMeta の型               → import.meta.env などが使える
//   .d.ts なので実行時のコードには何も影響しない。
//   消すと CSS の import などで型エラーが出る可能性があるので、残しておく
/// <reference types="vite/client" />
