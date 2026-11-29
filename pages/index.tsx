// ここがルート（/）で表示される画面
// → 正しい。pages/ に置いたコンポーネントがそのままルートになり、index.tsx は / に対応する
//   （docs/guide/pages-routing/overview.md）

import type { Props } from "./index.server";
// CSS を import しても型エラーにならないのは、vite-env.d.ts が読み込む vite/client に
// `declare module '*.css' {}` という宣言があるから
import "./style.css";

// index.server.ts から props が渡ってくる
// → 正しい。同じ名前の .server.ts にある loader の戻り値が、そのままページの props になる
//   （docs/guide/pages-routing/loaders.md）
// - props は JSON 変換されず、Date / Map / Set などの型を保ったまま渡る
//   （loader で Response.json() を返した場合だけ JSON 変換になる）
// - todo.createdAt は schema で text カラムにしているので、型は string
export default function HomePage({ todos }: Props) {
  return (
    <>
      <h1>Hello World</h1>
      <ul>
        {todos.map((todo) => (
          <li key={todo.id}>
            {todo.title} <small>{todo.createdAt}</small>
          </li>
        ))}
      </ul>
    </>
  );
}
