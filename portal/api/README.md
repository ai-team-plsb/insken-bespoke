# SEMy Portal POC: API

One Lambda (Node.js 22, ES modules) behind API Gateway HTTP API. Routes and data layout:
`portal/CONTRACT.md` sections 3 to 9. Rules (tier decision) come from `src/rules/semy360-agent.js`, never from the model.

## Install and test

```
cmd /c npm install
cmd /c npm test
```

Tests use a memory store, fake Bedrock and fake Quick. No AWS access needed.

```
cmd /c npm run test:lambda   # same tests with the module flags of the Lambda Node.js 22 runtime
```

## Local server

```
cmd /c npm run local        # same as: node local.mjs
```

- http://127.0.0.1:8787 (loopback only). Serves the built pages of `portal/web-app` (run `npm run build` there first) and `/api/*`.
- Data is kept as files in `portal/api/.local-data/` (git-ignored). Delete it to reset.
- Fake Bedrock reads the declared values back (jumlahHasil 10% lower, liputan missing).
- Login: `Authorization: Bearer local:<email>` (pemohon) or `Bearer local-staf:<email>` (staff).


```
cmd /c npm run local -- --seed   # also loads the 40 test applications (skipped if data exists)
```

End-to-end run over HTTP (starts its own server on port 8799):

```
node test/e2e-local.mjs
```

## Sample documents and test data

- `cmd /c npm run samples` rebuilds `portal/samples/` (PDFs, `index.json`, `ANGKA.md`). The scanned picture comes from `python portal/samples/make-scan.py` (Pillow).
- `src/sampledocs.mjs` makes the PDFs. `src/seed.mjs` makes the 40 seed applications (CONTRACT 14). The direct invocations `seed-test` and `reset-test` only work when `ENV_NAME` is `test`.
- `node test/live.mjs` runs the real handler against the real `semy-portal-test` stack (needs the AWS CLI, profile `kuskop`). It refuses any other environment and is not part of `npm test`.

## Layout

- `src/index.mjs`: `handler` and `createHandler({ store, ai, quick, invokeSelf, env })`
- `src/store.mjs` S3, memory and file stores. `src/ai.mjs` Bedrock Converse. `src/quick.mjs` Quick.
- `src/screening.mjs`, `src/sampledocs.mjs`, `src/seed.mjs`, `src/check.mjs`, `src/report.mjs`, `src/tables.mjs`, `src/validation.mjs`

Runtime dependencies are bundled in the zip (`npm ci --omit=dev`). The AWS SDK v3 clients are
devDependencies because the Lambda runtime provides them.
