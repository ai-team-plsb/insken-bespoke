# SEMy Portal web pages

React 19, Vite 8, TypeScript, Tailwind 4, shadcn/ui (Radix), TanStack Query, Playwright. The build output is plain
static files, served from S3 behind CloudFront like the old pages. These pages replace `portal/web` (plain HTML and
JavaScript), which stays in the repo until the `poc` environment has moved over.

`portal/CONTRACT.md` is still the source of truth for the API, the data shapes and the page addresses.

## Commands (in `portal/web-app`)

| Command | What |
|---|---|
| `npm ci` | Install packages |
| `npm run dev` | Vite dev server with hot reload. Start `npm run local -- --seed` in `portal/api` first: `/api`, `/_local` and `/samples` are forwarded to it on port 8787 |
| `npm run typecheck` | TypeScript check of pages and tests |
| `npm run build` | Type check, then build to `dist/` |
| `npm test` | Playwright tests against the built pages. Build first |

After `npm run build`, `npm run local` in `portal/api` serves `dist/` itself on http://127.0.0.1:8787.

Tests use the browser already installed (Edge on Windows, Chrome elsewhere; `PW_CHANNEL` overrides). `WEB_DIST=<folder>`
makes the tests serve another build folder, for example after `npx vite build --outDir dist-mine`.

## Layout

| Path | What |
|---|---|
| `*.html` | One file per page, at the old addresses: `index`, `login`, `pemohon`, `contoh`, `admin-login`, `admin` |
| `public/` | Copied as is: `staf.html` (old address, redirects), `data/program.json`, `assets/brand/*` |
| `src/pages/<page>/main.tsx` | Entry of a page: `mount(<Page />)` |
| `src/pages/<page>/*` | Everything that only that page uses |
| `src/lib/` | `api.ts` (request, config, query client), `auth.ts` (Cognito and local mode), `format.ts`, `types.ts` |
| `src/components/ui/` | shadcn/ui components, restyled for the SEMy brand |
| `src/components/shell/` | `mount`, `PocBar`, `SiteHeader`, `PublicHeader`, `SplitLayout` |
| `src/components/shared/` | `bits.tsx` (Note, Chip, AiMark, EmptyState, Field, PasswordInput, notify), `confirm.tsx` |
| `src/components/form/` | `ConfigForm` (fields from `/api/config`), `DocSlots` (file pickers), `ResultCards` |
| `src/styles/globals.css` | Tailwind theme: SEMy colours, type scale, Open Sans |
| `tests/*.spec.ts` | Playwright tests, one file per page or flow |
| `tests/support/` | `fixtures.ts` (test setup and shared checks), `stack.ts` (local API and page server) |

## Rules

1. **Keep the ids.** Every `id` of the old pages stays on the matching element. Tests, labels and links use them.
2. **Text is Bahasa Malaysia**, copied word for word from the old pages unless the owner asked for a change.
3. **Style with Tailwind classes and the theme tokens** (`bg-brand`, `text-ink-2`, `border-line`, `bg-ok-bg`,
   `text-h1` ...). No `style` attribute for static styles, no new CSS file per page. A plain marker class without
   styles is fine when a test needs one (`pocbar`, `slot`, `rowf`).
4. **Use the shadcn/ui components** in `src/components/ui` for buttons, inputs, dialogs, sheets, tables, tabs and
   toasts. Forms use native controls (`Input`, `Textarea`, `NativeSelect`, plain checkbox and radio inputs), so labels,
   the keyboard and the tests work without extra code.
5. **Server data goes through TanStack Query** (`useQuery`, `useMutation`) with `request()` from `src/lib/api.ts`.
   A signed-in call passes the `Auth` object as the fourth argument.
6. **Never trust text from the API as markup.** No `dangerouslySetInnerHTML`.
7. **The tier is never worked out in the browser.** It comes from the API (CONTRACT decision 7).
8. **Accessibility:** every field has a label, every button and link a name, errors use `role="alert"`, status notes
   `role="status"`, a heading that receives focus has `tabIndex={-1}`. No visible text below 12 px.
9. **Tests:** import `test` and `expect` from `tests/support/fixtures.ts`. Every test starts with its own empty data. A test fails on any console error or
   Content-Security-Policy violation it did not declare with `expectErrors(/.../)`.

## Content Security Policy

Scripts are limited to the portal's own files. Styles allow `'unsafe-inline'`, because the UI libraries add `<style>`
elements at run time (CONTRACT section 15).
