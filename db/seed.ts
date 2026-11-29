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
