# SEMy Portal POC: build contract

This file is the single source of truth for the three parts of the portal. If code and this file disagree, this file wins.

## 1. What is being built

A new portal for INSKEN's SEMy2030 social enterprise accreditation. One flow:

1. Pemohon checks suitability (types key numbers). Result: sesuai or tidak, with a short reason.
2. Pemohon picks the documents, logs in or registers, confirms details, submits.
3. Documents and the record are stored for the admin side.
4. Staff screen the application: AI reads the documents, fixed code works out the tier, staff confirm.
5. Staff generate a report (PPTX and PDF) for an internal presentation.
6. An Amazon Quick dashboard, shown inside the staff page, reflects the stored data.

Everything the user sees is in Bahasa Malaysia. Every page carries a bar: `POC - untuk ujian sahaja, bukan laman rasmi SEMy2030 / INSKEN.`

Hosting: AWS account 141287515082 (CLI profile `kuskop`), region `ap-southeast-2`, one CloudFormation stack `semy-portal-poc`. The site is served by CloudFront. The API is behind the same CloudFront address at `/api/*`.

## 2. Folders and owners

| Folder | Owner | Contents |
|---|---|---|
| `portal/api/` | API worker | Node.js Lambda (one function), tests, local server |
| `portal/web/` | Web worker | Static pages, plain JS and CSS, no build step, no framework |
| `portal/infra/`, `portal/*.cmd` | Infra worker | CloudFormation template, deploy scripts |
| `portal/api/src/rules/semy360-agent.js` | nobody | Copied as is from the prototype branch. Do not edit. |

Nobody edits files outside their own folder. Nobody runs git commands that change state (no commit, no push, no branch). Nobody deploys.

## 3. Rules file

`portal/api/src/rules/semy360-agent.js` is a browser-style IIFE that sets `globalThis.SEMY360`. Load it with `import './rules/semy360-agent.js'` and read `globalThis.SEMY360`.

Used exports: `TIERS`, `PROFILE_FIELDS`, `FINANCIAL_FIELDS`, `DOC_SLOTS`, `KUMPULAN_SASAR`, `STATUS`, `validateProfile`, `validateFinancials`, `crossCheck`, `scoreCriteria`, `recommend`, `consolidatedReport`, `util`.

Not used: `extractor` (mock), `SCENARIOS`, `CASES`, `citeCases` (fake examples). Pass no cases to `recommend`.

`scoreCriteria(state)` needs `state = { profil, kewangan, profilDisahkan: true, kewanganDisahkan: true }`. Percent and money fields must be numbers or `null`.

Tier ids: `aspiring`, `seb`, `seac`. Labels: `Aspiring SE`, `SE.B`, `SE.Ac`.

## 4. Extra lists (owned by the API, served through `/api/config`)

- `NEGERI`: Johor, Kedah, Kelantan, Melaka, Negeri Sembilan, Pahang, Perak, Perlis, Pulau Pinang, Sabah, Sarawak, Selangor, Terengganu, W.P. Kuala Lumpur, W.P. Labuan, W.P. Putrajaya.
- `BIDANG` (placeholder until INSKEN gives the official list): Makanan dan Minuman, Pertanian dan Agromakanan, Kraf dan Tekstil, Pendidikan dan Latihan, Kesihatan dan Kebajikan, Alam Sekitar dan Kitar Semula, Pelancongan, Teknologi dan Digital, Peruncitan, Perkhidmatan, Lain-lain.

Two extra profile fields, both `select`, both required: `negeri` (label `Negeri`) and `bidang` (label `Bidang perniagaan`).

## 5. Data in S3 (bucket from env `DATA_BUCKET`)

| Key | Content |
|---|---|
| `applications/{id}/record.json` | The application record (below) |
| `applications/{id}/docs/{slot}` | One uploaded document per slot. Slot ids come from `DOC_SLOTS`. |
| `reports/{id}/laporan.pptx`, `reports/{id}/laporan.pdf` | Generated report |
| `config/budget.json` | `{ "jumlahBajet": number, "updatedAt": iso, "updatedBy": email }` |
| `quick/applications/applications.csv`, `quick/budget/budget.csv` | Flat tables for Quick (section 9), one folder per table |

Application id: `A-YYYYMMDD-XXXXXX` (6 random characters from `A-Z0-9`).

Record:

```json
{
  "id": "A-20261217-8F3K2Q",
  "status": "DRAF | DIHANTAR | SARINGAN_BERJALAN | DISARING | DISAHKAN",
  "createdAt": "iso", "updatedAt": "iso", "submittedAt": "iso or null",
  "pemohon": { "sub": "cognito sub", "email": "a@b.c" },
  "profil": { "...PROFILE_FIELDS keys": "...", "negeri": "Selangor", "bidang": "Peruncitan" },
  "kewangan": { "...FINANCIAL_FIELDS keys": "..." },
  "semakanKendiri": { "sesuai": true, "sebab": "..." },
  "dokumen": { "sijil": { "key": "applications/A-.../docs/sijil", "name": "sijil.pdf", "type": "application/pdf", "size": 12345 } },
  "saringan": null,
  "saringanRalat": null,
  "keputusan": null,
  "laporan": null
}
```

`saringan` after screening:

```json
{
  "at": "iso", "by": "staff email", "model": "model id",
  "ekstrak": { "profil": { "values": {}, "meta": {} }, "kewangan": { "values": {}, "meta": {} } },
  "perbezaan": [ { "medan": "jumlahHasil", "label": "Jumlah hasil tahunan (RM)", "diisytihar": 120000, "diekstrak": 98000 } ],
  "bendera": [ { "tahap": "amaran | info", "medan": "key", "teks": "..." } ],
  "kadSkor": {
    "tahapLayak": "seb or null", "skor": 89,
    "perTier": [ { "tierId": "aspiring", "ringkas": "Aspiring SE", "lulus": 4, "jumlah": 5, "pematuhan": 80, "layak": false,
      "rows": [ { "id": "U1", "kumpulan": "...", "label": "...", "ambang": "...", "nilai": "...", "status": "LULUS | GAGAL | T/B | TIADA DATA", "kira": true } ] } ]
  },
  "ringkasan": "short BM summary for staff"
}
```

`meta[key].status` is one of: `diekstrak` (read from a document), `diisytihar` (not found in documents, pemohon's own figure used), `tiada` (no value anywhere). Scoring uses the document value when found, otherwise the declared value. A value is never invented.

`keputusan`: `{ "at": iso, "by": email, "kategori": "aspiring | seb | seac | tidak_layak", "catatan": "text", "jumlahDisalurkan": number }`.

`laporan`: `{ "at": iso, "by": email, "pptxKey": "...", "pdfKey": "..." }`.

## 6. API

Base path `/api`. JSON in and out. Errors: `{ "error": "mesej dalam BM" }` with status 400, 401, 403, 404, 409, 500 or 503. API Gateway HTTP API, payload format 2.0, one Lambda for every route.

Auth: Cognito ID token in `Authorization: Bearer <idToken>`. API Gateway validates it. Claims arrive at `event.requestContext.authorizer.jwt.claims` with `sub`, `email` and `cognito:groups`. HTTP API passes the groups claim as a string such as `"[staf]"` or `"[staf admin]"`. Parse that form and a real array. Staff routes need the group `staf`, otherwise 403.

### Public

`GET /api/config`

```json
{
  "region": "ap-southeast-2", "userPoolId": "...", "userPoolClientId": "...",
  "tiers": [ { "id": "aspiring", "ringkas": "Aspiring SE", "nama": "..." } ],
  "docSlots": [ { "id": "sijil", "label": "...", "wajib": true } ],
  "profileFields": [ { "key": "nama", "label": "...", "type": "text | select | date | textarea | multi", "options": [] } ],
  "financialFields": [ { "key": "jumlahHasil", "label": "...", "type": "text | select | money | pct | bool", "options": [], "koperasiSahaja": false } ],
  "checkFields": { "profil": ["badanPendaftaran", "tarikhMula", "statusOperasi", "misi", "kumpulanSasar"],
                   "kewangan": ["hasilPerniagaanPct", "untungBersih", "untungMisiPct", "sokonganPct", "bahanMentahPct", "pekerjaanPct", "keahlianKoperasiPct", "komunitiManfaat"] },
  "kategori": [ { "id": "aspiring", "label": "Aspiring SE" }, { "id": "seb", "label": "SE.B" }, { "id": "seac", "label": "SE.Ac" }, { "id": "tidak_layak", "label": "Tidak layak" } ],
  "upload": { "maxBytes": 4194304, "types": ["application/pdf", "image/jpeg", "image/png"] }
}
```

`profileFields` is `PROFILE_FIELDS` plus `negeri` and `bidang`. `koperasiSahaja` fields apply only when `badanPendaftaran` is `SKM`.

`POST /api/check`, body `{ "profil": {}, "kewangan": {} }` (only the `checkFields` keys are needed)

```json
{ "sesuai": true, "sebab": "2 to 3 short BM sentences",
  "kriteria": [ { "id": "U1", "label": "...", "status": "LULUS | GAGAL | T/B | TIADA DATA" } ],
  "bendera": [ { "tahap": "amaran | info", "teks": "..." } ] }
```

`sesuai` is true when `scoreCriteria` returns a `tahapLayak`. `kriteria` is the counted rows of the lowest tier (Aspiring SE). The tier name is never sent to the pemohon. `sebab` is written by Bedrock from the result, with a fixed-text fallback if Bedrock fails. The result never depends on Bedrock.

### Signed in (any user)

`POST /api/applications`, body `{ "profil": {}, "kewangan": {}, "semakanKendiri": { "sesuai": true, "sebab": "" }, "dokumen": [ { "slot": "sijil", "name": "sijil.pdf", "type": "application/pdf", "size": 12345 } ] }`

Returns 201: `{ "id": "A-...", "uploads": [ { "slot": "sijil", "url": "https://...", "fields": { "key": "...", "...": "..." } } ] }`. Each upload is an S3 presigned POST: the browser sends `multipart/form-data` to `url` with every entry of `fields` first and the file last, in a form field named `file`. The policy limits size to `upload.maxBytes` and fixes the content type. Every `wajib` slot must be present, otherwise 400.

`POST /api/applications/{id}/submit` (owner only). Checks that each declared document exists in S3. Sets status `DIHANTAR`. Returns `{ "id": "...", "status": "DIHANTAR" }`. 409 if a document is missing.

`GET /api/applications/mine` returns `{ "items": [ { "id": "...", "status": "...", "statusLabel": "Draf | Dihantar | Dalam semakan | Selesai disemak", "nama": "...", "createdAt": "iso", "submittedAt": "iso" } ] }`. The pemohon never sees the tier, score or amount.

### Staff (group `staf`)

`GET /api/admin/applications` returns `{ "items": [ { "id", "status", "nama", "negeri", "bidang", "badanPendaftaran", "submittedAt", "kategori", "kategoriLabel", "skor", "jumlahDisalurkan" } ] }`. Drafts are left out. Newest first. `kategori` is the confirmed category if there is one, otherwise the screening tier, otherwise null.

`GET /api/admin/applications/{id}` returns `{ "record": { }, "dokumenUrl": { "sijil": "presigned GET" }, "laporanUrl": { "pptx": "...", "pdf": "..." } }` (`laporanUrl` is null before a report exists).

`POST /api/admin/applications/{id}/screen` returns 202 `{ "status": "SARINGAN_BERJALAN" }`. The Lambda invokes itself asynchronously with `{ "action": "screen", "id": "...", "by": "email" }`. When it finishes the record has `saringan` and status `DISARING`. On failure the record has `saringanRalat` (BM text) and status `DIHANTAR`. The page polls `GET /api/admin/applications/{id}` every 3 seconds. Screening can be run again at any time before a decision.

`POST /api/admin/applications/{id}/decision`, body `{ "kategori": "aspiring | seb | seac | tidak_layak", "catatan": "", "jumlahDisalurkan": 0 }`. Needs `saringan`, otherwise 409. Sets status `DISAHKAN`. Returns `{ "record": { } }`.

`POST /api/admin/applications/{id}/report`. Needs `saringan`, otherwise 409. Builds the PPTX and PDF, stores them, returns `{ "pptx": "presigned GET", "pdf": "presigned GET" }`.

`GET /api/admin/budget` returns `{ "jumlahBajet": 10000, "jumlahDisalurkan": 2500, "baki": 7500 }`. `PUT /api/admin/budget`, body `{ "jumlahBajet": 10000 }`, returns the same shape. `jumlahDisalurkan` is the sum of `keputusan.jumlahDisalurkan` over all records.

`GET /api/admin/dashboard` returns `{ "embedUrl": "https://..." }`. See section 8. 503 with a BM message when Quick is not set up yet.

### Direct invocations (no HTTP)

- `{ "action": "screen", "id": "...", "by": "..." }`: runs the screening.
- `{ "action": "rebuild-quick" }`: rewrites the files in section 9. Returns `{ "ok": true, "rows": n }`.

After every change to a record or the budget, the Lambda rewrites the section 9 files (best effort, errors are logged and never fail the request). Quick reads those files live through Athena, so there is no refresh step.

## 7. Lambda environment

| Variable | Meaning |
|---|---|
| `DATA_BUCKET` | Data bucket name |
| `USER_POOL_ID`, `USER_POOL_CLIENT_ID` | Cognito ids, returned by `/api/config` |
| `PORTAL_ORIGIN` | For example `https://d123.cloudfront.net`. May be empty on the first deploy. |
| `MODEL_ID_EXTRACT` | Bedrock model for reading documents. Default `au.anthropic.claude-sonnet-5-5` |
| `MODEL_ID_REASON` | Bedrock model for short texts. Default `au.anthropic.claude-haiku-5-5` |
| `QUICK_ACCOUNT_ID` | 12-digit account id |
| `QUICK_NAMESPACE` | `default` |
| `QUICK_DASHBOARD_ID` | `semy-portal-poc-dashboard` |
| `QUICK_GROUP` | `semy-portal-staf` |
| `QUICK_USER_ROLE_ARN` | IAM role used as the identity anchor for new Quick users |
| `QUICK_READER_ROLE` | `READER` |

Runtime `nodejs22.x`, ES modules, handler `src/index.handler`, region from `AWS_REGION`. Both models were tested in this account with the Bedrock Converse API on 2026-12-17.

## 8. Quick: automatic registration and embed

On `GET /api/admin/dashboard` for a staff user with email E:

1. Look for an existing Quick user for E in the namespace. Existing INSKEN staff are registered with identity type `QUICKSIGHT` and user name equal to their email. Try `DescribeUser` with user name `E`. If found and active, use its ARN.
2. Otherwise try `DescribeUser` with user name `<role name of QUICK_USER_ROLE_ARN>/E`. If found, use its ARN.
3. Otherwise `RegisterUser` with `IdentityType: IAM`, `IamArn: QUICK_USER_ROLE_ARN`, `SessionName: E`, `Email: E`, `UserRole: QUICK_READER_ROLE`.
4. `CreateGroupMembership` into `QUICK_GROUP` (ignore "already exists").
5. `GenerateEmbedUrlForRegisteredUser` with the user ARN, `ExperienceConfiguration.Dashboard.InitialDashboardId = QUICK_DASHBOARD_ID`, `AllowedDomains: [PORTAL_ORIGIN]` when set, `SessionLifetimeInMinutes: 600`.

Only users in the Cognito group `staf` reach this route. A pemohon is never registered in Quick.

## 9. Flat tables for Quick

`quick/applications/applications.csv` has a header row, UTF-8, comma separated, values quoted with `"`. Line breaks and backslashes inside a value are replaced by a space. One row per application that is not a draft:

`id, tarikh_mohon (YYYY-MM-DD), status, disemak (1 when status is DISARING or DISAHKAN, else 0), nama, negeri, bidang, badan_pendaftaran, kategori (Aspiring SE | SE.B | SE.Ac | Tidak layak | Belum disaring), skor (number or empty), jumlah_disalurkan (number), bilangan (always 1)`

`quick/budget/budget.csv` has a header row and exactly one data row: `jumlah_bajet, jumlah_disalurkan, baki, dikemaskini (YYYY-MM-DD)`.

Both files always exist after `rebuild-quick`, also with zero applications (header only for applications, zeros for budget).

Each table sits alone in its own folder because Athena reads a folder as one table. Quick uses direct query on Athena (database `semy_portal_poc`, tables `applications` and `budget`, defined in `infra/quick.yaml`), so the dashboard shows the stored data without a refresh and without the SPICE limit of 32 refreshes a day.

## 10. Web pages

Flat files, served from the site root:

| File | Who | What |
|---|---|---|
| `/index.html` | Pemohon | The whole pemohon flow in one page, so picked files stay in memory |
| `/program.html` | Public | Senarai Program SE, from `/data/program.json` |
| `/staf.html` | Staff | Login, list, application detail, bajet, dashboard |
| `/assets/*` | | CSS and JS |

Cognito is called straight from the browser with `fetch` (no library): `POST https://cognito-idp.<region>.amazonaws.com/` with headers `Content-Type: application/x-amz-json-1.1` and `X-Amz-Target: AWSCognitoIdentityProviderService.<Action>`. Actions: `SignUp`, `ConfirmSignUp`, `ResendConfirmationCode`, `InitiateAuth` (`USER_PASSWORD_AUTH`, and `REFRESH_TOKEN_AUTH`), `ForgotPassword`, `ConfirmForgotPassword`. The user name is the email. Tokens live in `sessionStorage`. Region and client id come from `GET /api/config`.

## 11. Local development

`portal/api/local.mjs` (API worker) runs the real handler on `http://127.0.0.1:8787` with a file-based store instead of S3, fake Bedrock, fake Quick, and serves `portal/web` as static files. In local mode `/api/config` returns `"local": true`. In local mode the web pages skip Cognito: the login form accepts any email and sends `Authorization: Bearer local:<email>` (pemohon) or `Bearer local-staf:<email>` (staff). The local server turns that into claims.
