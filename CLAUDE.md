# Byggvir conventions

- TypeScript everywhere, pnpm workspace. The backend runs on Node's type stripping, so no enums, no
  parameter properties, and imports carry the `.ts` extension.
- Functional style: no classes, dependencies passed in as a `deps` object, no type casting, no comments.
- Field names are snake_case from database to API to web.
- Schemas live in `packages/shared/src/schemas.ts` (Zod). The web app imports types only, never Zod at
  runtime.
- Patch schemas are built from the field maps without defaults (`recipeFields`), never with
  `.partial()` on a schema that has defaults, or omitted fields get reset.
- Every function exposed over REST should also exist as an MCP tool, and the other way round, backed by
  the same service function.
- Database queries are synchronous (`.all()`, `.get()`, `.run()`); new migrations come from
  `pnpm --filter byggvir-backend db:generate`.
- Before pushing: `pnpm fix`, `pnpm check`, `pnpm test`, and `node tryouts/first-run.mjs` when a user flow
  changed.
