import { expect, it } from "vitest";
import { buildPrismaRelationships } from "./prismaRelationships";
it("links local PrismaClient model operations to retained schema declarations", () => {
  const edges = buildPrismaRelationships([
    { path: "prisma/schema.prisma", content: '// model Fake {}\nmodel User {\n id Int @id\n}\nmodel Post {\n id Int @id\n}' },
    { path: "src/db.ts", content: 'import { PrismaClient as Client } from "@prisma/client";\nconst db = new Client();\nawait db.user.findMany();\nawait db.post.create({ data: {} });' },
  ]);
  expect(edges).toEqual([
    { from: "src/db.ts", line: 3, client: "db", constructorLine: 2, model: "User", schema: "prisma/schema.prisma", modelLine: 2, operation: "findMany" },
    { from: "src/db.ts", line: 4, client: "db", constructorLine: 2, model: "Post", schema: "prisma/schema.prisma", modelLine: 5, operation: "create" },
  ]);
});
it("omits comments, raw queries, unbound clients, other ORMs and excluded schemas", () => {
  const files = [
    { path: "schema.prisma", content: 'model User { id Int @id }\n/* model Fake { id Int } */' },
    { path: "hidden.prisma", excluded: "sensitive", content: "model Hidden { id Int }" },
    { path: "src/a.ts", content: 'import { PrismaClient } from "@prisma/client";\nconst db = new PrismaClient();\n// db.user.findMany()\nconst s = "db.user.findMany()";\ndb.$queryRaw("select *");\ndb.hidden.findMany();\nother.user.findMany();' },
    { path: "src/b.ts", content: 'import { PrismaClient } from "other";\nconst db = new PrismaClient();\ndb.user.findMany();' },
  ];
  expect(buildPrismaRelationships(files)).toEqual([]);
});
it("omits ambiguous schema names and shadowed, reassigned or duplicate clients", () => {
  const schema = { path: "schema.prisma", content: "model User { id Int @id }" };
  const file = { path: "src/a.ts", content: 'import { PrismaClient } from "@prisma/client";\nconst db = new PrismaClient();\ndb.user.findMany();' };
  expect(buildPrismaRelationships([schema, { path: "other.prisma", content: "model User { id Int @id }" }, file])).toEqual([]);
  expect(buildPrismaRelationships([schema, { ...file, content: file.content + '\nfunction f(db) { return db.user.findMany(); }' }])).toEqual([]);
  expect(buildPrismaRelationships([schema, { ...file, content: file.content + '\ndb = other;' }])).toEqual([]);
  expect(buildPrismaRelationships([schema, { ...file, content: file.content + '\nconst db = new PrismaClient();' }])).toEqual([]);
  expect(buildPrismaRelationships([schema, { ...file, content: file.content + '\nfunction use(PrismaClient) { const db = new PrismaClient(); db.user.findMany(); }' }])).toEqual([]);
});
