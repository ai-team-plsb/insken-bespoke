# SEMy Portal POC: API

One Lambda (Node.js 22, ES modules) behind API Gateway HTTP API. Routes and data layout:
`portal/CONTRACT.md` sections 3 to 9. Rules (tier decision) come from `src/rules/semy360-agent.js`, never from the model.

## Install and test

```
cmd /c npm install
cmd /c npm test
```

Tests use a memory store, fake Bedrock and fake Quick. No AWS access needed.

## Local server

```
cmd /c npm run local        # same as: node local.mjs
```

- http://127.0.0.1:8787 (loopback only). Serves `portal/web` and `/api/*`.
- Data is kept as files in `portal/api/.local-data/` (git-ignored). Delete it to reset.
- Fake Bedrock reads the declared values back (jumlahHasil 10% lower, liputan missing).
- Login: `Authorization: Bearer local:<email>` (pemohon) or `Bearer local-staf:<email>` (staff).

End-to-end run over HTTP (starts its own server on port 8799):

```
node test/e2e-local.mjs
```

## Layout

- `src/index.mjs`: `handler` and `createHandler({ store, ai, quick, invokeSelf, env })`
- `src/store.mjs` S3, memory and file stores. `src/ai.mjs` Bedrock Converse. `src/quick.mjs` Quick.
- `src/screening.mjs`, `src/check.mjs`, `src/report.mjs`, `src/tables.mjs`, `src/validation.mjs`

Runtime dependencies are bundled in the zip (`npm ci --omit=dev`). The AWS SDK v3 clients are
devDependencies because the Lambda runtime provides them.
