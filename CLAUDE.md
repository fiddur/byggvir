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
- Every change a user can notice adds an entry at the top of `apps/backend/src/changelog.ts` in the same pull
  request, with the next id: a short title and one or two plain sentences on what it means for the user, in
  Swedish and English. No internal terms or pull request numbers.
- The Android app in `apps/android` (Kotlin, Compose) does everything the web app does, so a feature or a changed
  rule in the web app or `packages/shared` is also made there, in the same pull request. `core` mirrors the shared
  logic. Run `pnpm --filter byggvir-android write` after changing texts or shared logic. Details in
  `docs/ANDROID.md`.
- Before pushing: `pnpm fix`, `pnpm check`, `pnpm test`, and `node tryouts/first-run.mjs` when a user flow
  changed.
