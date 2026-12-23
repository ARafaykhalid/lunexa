import { expect, it } from "vitest";
import { buildComponentRelationships } from "./componentRelationships";

it("links JSX tags to retained local default and aliased named imports", () => {
  const relationships = buildComponentRelationships([
    { path: "tsconfig.json", content: '{"compilerOptions":{"paths":{"@/*":["./src/*"]}}}' },
    { path: "src/app.tsx", content: 'import Card from "@/card";\nimport { Panel as Box } from "./panel";\nimport { helper } from "./util";\nexport function App() { return <><Card /><Box title="x" /></>; }' },
    { path: "src/card.tsx", content: "export default function Card() {}" },
    { path: "src/panel.tsx", content: "export function Panel() {}" },
    { path: "src/util.ts", content: "export function helper() {}" },
  ]);
  expect(relationships).toEqual([
    { from: "src/app.tsx", to: "src/card.tsx", line: 4, importLine: 1, component: "Card" },
    { from: "src/app.tsx", to: "src/panel.tsx", line: 4, importLine: 2, component: "Box" },
  ]);
});
it("omits external, unused, type-only, comments, generic types and excluded targets", () => {
  const relationships = buildComponentRelationships([
    { path: "src/a.tsx", content: 'import Local from "./local"; import External from "react";\nimport type Hidden from "./hidden";\nimport { type TypeOnly, Item } from "./items";\n// <Local />\nconst label = "<Local />";\nconst generic = identity<Local>(value);\nexport const App = () => <><External /><Hidden /><TypeOnly /><Item /></>;' },
    { path: "src/local.tsx", content: "" },
    { path: "src/hidden.tsx", content: "" },
    { path: "src/items.tsx", content: "" },
  ]);
  expect(relationships).toEqual([{ from: "src/a.tsx", to: "src/items.tsx", line: 7, importLine: 3, component: "Item" }]);
  expect(buildComponentRelationships([{ path: "a.tsx", content: 'import Item from "./item";\nconst App = () => <Item />;' }, { path: "item.tsx", content: "", excluded: "sensitive" }])).toEqual([]);
  expect(buildComponentRelationships([{ path: "plain.ts", content: 'import Card from "./card";\nconst value = <Card>input;' }, { path: "card.ts", content: "" }])).toEqual([]);
});
it("does not choose between ambiguous imports or create self edges", () => {
  expect(buildComponentRelationships([
    { path: "src/a.tsx", content: 'import Thing from "./one";\nimport Thing from "./two";\nconst App = () => <Thing />;' },
    { path: "src/one.tsx", content: "" },
    { path: "src/two.tsx", content: "" },
  ])).toEqual([]);
  expect(buildComponentRelationships([{ path: "src/self.tsx", content: 'import Self from "./self";\nconst App = () => <Self />;' }])).toEqual([]);
  expect(buildComponentRelationships([{ path: "src/shadow.tsx", content: 'import Card from "./card";\nfunction App() { const Card = other; return <Card />; }' }, { path: "src/card.tsx", content: "" }])).toEqual([]);
});
