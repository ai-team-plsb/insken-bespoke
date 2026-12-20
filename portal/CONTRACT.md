# SEMy Portal POC: build contract

This file is the single source of truth for the three parts of the portal. If code and this file disagree, this file wins.

## 1. What is being built

A new portal for INSKEN's SEMy2030 social enterprise accreditation. One flow:

1. Pemohon checks suitability (types key numbers). Result: sesuai or tidak, the tier the numbers reach (name, validity, fee), and a short reason.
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
| `portal/web-app/` | Web worker | The web pages since 2026-12-20: React, Vite, TypeScript, Tailwind, shadcn/ui. Builds to static files in `dist/`. See `portal/web-app/README.md` |
| `portal/web/` | nobody | The old pages (plain JS and CSS, no build step). Kept until `poc` runs the new pages; do not change them |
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
| `reports/{id}/surat.pdf` | Offer letter for the pemohon (placeholder wording marked CONTOH), rebuilt on each download |
| `isi/{sub}/{id}/{slot}`, `isi/{sub}/{id}/meta.json` | Auto-fill uploads, read once. Removed by a 1-day lifecycle rule. |
| `akaun/isi/{sub}.json` | `{ "tarikh": "YYYY-MM-DD", "n": 3 }`: auto-fill uses today (limit 5 a day) |
| `akaun/org/{JENIS}/{NO}.json` | `{ "email", "sub", "at" }`: the account behind an organisation number (section 6, Auth). `JENIS` and `NO` have every run of characters other than `A-Z a-z 0-9` replaced by `_`. Never deleted by `reset-test`. |
| `akaun/sub/{sub}.json` | `{ "jenis", "no" }`: the organisation of a Cognito user who registered by number |
| `config/budget.json` | `{ "jumlahBajet": number, "updatedAt": iso, "updatedBy": email }` |
| `quick/applications/applications.csv`, `quick/budget/budget.csv` | Flat tables for Quick (section 9), one folder per table |

Application id: `A-YYYYMMDD-XXXXXX` (6 random characters from `A-Z0-9`).

Record:

```json
{
  "id": "A-20261217-8F3K2Q",
  "status": "DRAF | DIHANTAR | SARINGAN_BERJALAN | DISARING | PERLU_PEMBETULAN | DISAHKAN",
  "createdAt": "iso", "updatedAt": "iso", "submittedAt": "iso or null",
  "pemohon": { "sub": "cognito sub", "email": "a@b.c", "jenis": "SSM (only when registered by number)", "no": "202001012345" },
  "profil": { "...PROFILE_FIELDS keys": "...", "negeri": "Selangor", "bidang": "Peruncitan" },
  "kewangan": { "...FINANCIAL_FIELDS keys": "..." },
  "semakanKendiri": { "sesuai": true, "sebab": "..." },
  "dokumen": { "sijil": { "key": "applications/A-.../docs/sijil", "name": "sijil.pdf", "type": "application/pdf", "size": 12345,
    "semakan": { "sepadan": false, "dikesan": "Penyata bank", "sebab": "...", "at": "iso" }, "semakanKali": 1 } },
  "sejarah": [ { "at": "iso", "status": "DIHANTAR", "oleh": "pemohon | staf | sistem", "by": "staff email (staf only)", "catatan": "optional" } ],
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
  "ringkasan": "short BM summary for staff",
  "hash": { "sijil": "sha256 hex of the file" }
}
```

`ekstrak.*.meta[key].bukti` (when the model gives it): `{ "slot": "akaun_beraudit", "halaman": 4, "petikan": "quote, at most 200 characters" }`. Kept only for a real slot id.

Extra `bendera` added after the rules file (fixed code in `screening.mjs`, not in `semy360-agent.js`): certificate expired (`tarikhTamatSijil` before today), accounts older than `HAD_UMUR_AKAUN` (2) years (`tahunAkhirAkaun`), the same registration number or the same document file (`hash`) as another non-draft application. Both dates are read by the model with the other values; they are not stored as fields.

`sejarah` gets one entry on every status change. Repeated decisions each add a `DISAHKAN` entry with category and amount in `catatan`, so earlier decisions stay visible.

`meta[key].status` is one of: `diekstrak` (read from a document), `diisytihar` (not found in documents, pemohon's own figure used), `tiada` (no value anywhere). Scoring uses the document value when found, otherwise the declared value. A value is never invented.

`keputusan`: `{ "at": iso, "by": email, "kategori": "aspiring | seb | seac | tidak_layak", "catatan": "text", "jumlahDisalurkan": number }`.

`laporan`: `{ "at": iso, "by": email, "pptxKey": "...", "pdfKey": "..." }`.

## 6. API

Base path `/api`. JSON in and out. Errors: `{ "error": "mesej dalam BM" }` with status 400, 401, 403, 404, 409, 429, 500 or 503. Some errors add a machine `code` (only `UserNotConfirmed` today). API Gateway HTTP API, payload format 2.0, one Lambda for every route.

Auth: Cognito ID token in `Authorization: Bearer <idToken>`. API Gateway validates it. Claims arrive at `event.requestContext.authorizer.jwt.claims` with `sub`, `email` and `cognito:groups`. HTTP API passes the groups claim as a string such as `"[staf]"` or `"[staf admin]"`. Parse that form and a real array. Staff routes need the group `staf`, otherwise 403.

### Public

`GET /api/config`

```json
{
  "region": "ap-southeast-2", "userPoolId": "...", "userPoolClientId": "...",
  "tiers": [ { "id": "aspiring", "ringkas": "Aspiring SE", "nama": "...", "sah": "1 tahun", "yuran": "Percuma" } ],
  "badanLogin": ["SSM", "SKM", "ROS", "PBT", "Pesuruhjaya Sukan"],
  "hadSalur": 20000,
  "docSlots": [ { "id": "sijil", "label": "...", "wajib": true } ],
  "profileFields": [ { "key": "nama", "label": "...", "type": "text | select | date | textarea | multi", "options": [] } ],
  "financialFields": [ { "key": "jumlahHasil", "label": "...", "type": "text | select | money | pct | bool", "options": [], "koperasiSahaja": false } ],
  "checkFields": { "profil": ["badanPendaftaran", "tarikhMula", "statusOperasi", "misi", "kumpulanSasar"],
                   "kewangan": ["hasilPerniagaanPct", "untungBersih", "untungMisiPct", "sokonganPct", "bahanMentahPct", "pekerjaanPct", "keahlianKoperasiPct", "komunitiManfaat"] },
  "kategori": [ { "id": "aspiring", "label": "Aspiring SE" }, { "id": "seb", "label": "SE.B" }, { "id": "seac", "label": "SE.Ac" }, { "id": "tidak_layak", "label": "Tidak layak" } ],
  "upload": { "maxBytes": 4194304, "types": ["application/pdf", "image/jpeg", "image/png"] }
}
```

`hadSalur` is the usual upper limit of one payout (RM); above it the staff decision form asks for an extra tick. It is not enforced by the API. `profileFields` is `PROFILE_FIELDS` plus `negeri` and `bidang`. `koperasiSahaja` fields apply only when `badanPendaftaran` is `SKM`.

`POST /api/check`, body `{ "profil": {}, "kewangan": {} }` (only the `checkFields` keys are needed)

```json
{ "sesuai": true,
  "tahap": { "id": "seb", "ringkas": "SE.B", "nama": "...", "sah": "3 tahun", "yuran": "..." },
  "semua": [ { "id": "aspiring", "ringkas": "Aspiring SE", "layak": true }, { "id": "seb", "ringkas": "SE.B", "layak": true }, { "id": "seac", "ringkas": "SE.Ac", "layak": false } ],
  "sebab": "2 to 3 short BM sentences",
  "kriteria": [ { "id": "U1", "label": "...", "status": "LULUS | GAGAL | T/B | TIADA DATA" } ],
  "bendera": [ { "tahap": "amaran | info", "teks": "..." } ] }
```

`sesuai` is true when `scoreCriteria` returns a `tahapLayak`; `tahap` is that tier (null otherwise), with `sah` and `yuran` from the rules file. `kriteria` is the counted rows of that tier, or of the lowest tier (Aspiring SE) when none is reached. The tier is shown to the pemohon (owner decision, 2026-12-17); it is a guide only, the final category is the staff decision. `sebab` is written by Bedrock from the result, with a fixed-text fallback if Bedrock fails or its text contains "disahkan", "diluluskan" or "dijamin" (it must not sound like an approval). The result never depends on Bedrock.

### Auth by organisation number (public)

The user pool keeps the email as the user name. A pemohon can also register and log in with the organisation's registration body and number; the API maps that to the email (section 5, `akaun/`). Email login, confirm code, resend and forgot password stay in the browser (section 10).

`POST /api/auth/daftar`, body `{ "jenis": "SSM", "no": "2020-0101 2345", "email": "a@b.c", "password": "..." }`. `jenis` must be one of `badanLogin`. `no` is upper-cased with spaces and `-` removed, then must match `[A-Z0-9./]{3,30}`. Calls Cognito `SignUp`, then writes the mapping with a conditional put. Returns 201 `{ "email": "a@b.c", "perluSah": true }`; the browser then asks for the code (`ConfirmSignUp`). 409 if the organisation or the email is already registered.

`POST /api/auth/masuk`, body `{ "jenis", "no", "password" }`. Calls Cognito `InitiateAuth` (`USER_PASSWORD_AUTH`) with the mapped email. Returns `{ "idToken", "refreshToken", "email" }`. An unknown number and a wrong password give the same 401. An unconfirmed account gives 403 with `code: "UserNotConfirmed"`. The email is returned only after the right password. Request bodies of these routes are never logged. Both routes have their own API Gateway throttling.

### Signed in (any user)

`POST /api/applications`, body `{ "profil": {}, "kewangan": {}, "semakanKendiri": { "sesuai": true, "sebab": "" }, "dokumen": [ { "slot": "sijil", "name": "sijil.pdf", "type": "application/pdf", "size": 12345 } ] }`

Returns 201: `{ "id": "A-...", "uploads": [ { "slot": "sijil", "url": "https://...", "fields": { "key": "...", "...": "..." } } ] }`. Each upload is an S3 presigned POST: the browser sends `multipart/form-data` to `url` with every entry of `fields` first and the file last, in a form field named `file`. The policy limits size to `upload.maxBytes` and fixes the content type. Every `wajib` slot must be present, otherwise 400.

`POST /api/applications/{id}/submit` (owner only). Checks that each declared document exists in S3. Sets status `DIHANTAR`. Returns `{ "id": "...", "status": "DIHANTAR" }`. 409 if a document is missing.

`POST /api/applications/{id}/submit` also accepts status `PERLU_PEMBETULAN` (resubmission): it clears `saringan`, `saringanRalat` and `laporan` and adds the history note "Dihantar semula selepas pembetulan.".

`GET /api/applications/mine` returns `{ "items": [ { "id": "...", "status": "...", "statusLabel": "Draf | Dihantar | Dalam semakan | Perlu pembetulan | Selesai disemak", "nama": "...", "createdAt": "iso", "submittedAt": "iso", "catatanPembetulan": "staff note, only when PERLU_PEMBETULAN" } ] }`. The list never shows the screening tier, score or amount.

`GET /api/applications/{id}` (owner only) returns `{ id, status, statusLabel, profil, kewangan, dokumen: { slot: { name, size, type } }, sejarah: [ { at, status, statusLabel, oleh, catatan? } ], surat: bool }`. `sejarah` has no staff e-mails; `catatan` is shown only for the staff note that asks for a correction.

`POST /api/applications/{id}/kemaskini` (owner, status `PERLU_PEMBETULAN` only, else 409). Same body as create, but `dokumen` lists only the slots to replace (none required). Returns `{ id, uploads }`; then submit as usual.

`POST /api/applications/{id}/dokumen/{slot}/semak` (owner, status `DRAF` or `PERLU_PEMBETULAN`, file uploaded). Haiku compares the file with the slot label. Returns `{ sepadan, dikesan, sebab, at }` and stores it on the slot. At most 3 per slot (429). 502 when the model reply is not usable. Never blocks submit; the page asks the pemohon to confirm.

`POST /api/applications/isi-auto`, body `{ "dokumen": [ { slot, name, type, size } ] }` (slots `sijil`, `tujuan`, `akaun_pengurusan`, `akaun_beraudit`; limit 5 a day per user, 429). Returns 201 `{ id, uploads }` to `isi/…`. Then `POST /api/applications/isi-auto/{id}` reads them with Sonnet and returns `{ profil: {...}, kewangan: {...} }` with only the values found. Nothing is stored in the application. 504 after 25 s.

`GET /api/applications/{id}/surat` (owner; status `DISAHKAN` and kategori other than `tidak_layak`, else 409) returns `{ "url": "presigned GET" }` for the offer letter PDF.

### Staff (group `staf`)

`GET /api/admin/applications` returns `{ "items": [ { "id", "status", "nama", "negeri", "bidang", "badanPendaftaran", "submittedAt", "kategori", "kategoriLabel", "skor", "jumlahDisalurkan" } ] }`. Drafts are left out. Newest first. `kategori` is the confirmed category if there is one, otherwise the screening tier, otherwise null.

`GET /api/admin/applications/{id}` returns `{ "record": { }, "dokumenUrl": { "sijil": "presigned GET" }, "laporanUrl": { "pptx": "...", "pdf": "..." } }` (`laporanUrl` is null before a report exists).

`POST /api/admin/applications/{id}/screen` returns 202 `{ "status": "SARINGAN_BERJALAN" }`. The Lambda invokes itself asynchronously with `{ "action": "screen", "id": "...", "by": "email" }`. When it finishes the record has `saringan` and status `DISARING`. On failure the record has `saringanRalat` (BM text) and status `DIHANTAR`. The page polls `GET /api/admin/applications/{id}` every 3 seconds. Screening can be run again at any time before a decision.

`POST /api/admin/applications/{id}/decision`, body `{ "kategori": "aspiring | seb | seac | tidak_layak", "catatan": "", "jumlahDisalurkan": 0 }`. Needs `saringan`, otherwise 409. Optional `bakiDiunjur`: the budget balance after this save as the staff page showed it; if current figures give a different balance (to the sen), 409 "Bajet atau jumlah disalurkan telah berubah...". A negative balance is allowed; the page asks staff to acknowledge it first. Sets status `DISAHKAN`. Returns `{ "record": { } }`.

`POST /api/admin/applications/{id}/kembalikan`, body `{ "catatan": "what to correct" }` (required). From `DIHANTAR` or `DISARING` only, else 409. Sets `PERLU_PEMBETULAN`; the pemohon sees the note.

`POST /api/admin/applications/{id}/tanya`, body `{ "soalan": "1 to 300 characters" }`. Sonnet reads the documents (plus the extracted values) and answers with slot and page references. Not stored; the question text is not logged. 504 after 25 s.

`POST /api/admin/applications/{id}/report`. Needs `saringan`, otherwise 409. Builds the PPTX and PDF, stores them, returns `{ "pptx": "presigned GET", "pdf": "presigned GET" }`.

`GET /api/admin/budget` returns `{ "jumlahBajet": 10000, "jumlahDisalurkan": 2500, "baki": 7500 }`. `PUT /api/admin/budget`, body `{ "jumlahBajet": 10000, "bakiDiunjur": 7500 }` (`bakiDiunjur` optional, same 409 check as the decision), returns the same shape. `jumlahDisalurkan` is the sum of `keputusan.jumlahDisalurkan` over all records.

`GET /api/admin/dashboard` returns `{ "embedUrl": "https://..." }`. See section 8. 503 with a BM message when Quick is not set up yet.

`GET /api/admin/dashboard/chat` is staff-only in test. With `QUICK_CHAT_AGENT_ID` it returns `{ agentId, embedUrl }` for a separate 60-minute QuickChat session, restricted to an existing portal IAM Reader and the portal origin. Failures return 503. Without an agent it returns `{ summary: { total, pending, month, monthly, states, seb, seac, budget } }` for the labelled non-AI mode. The month uses the same UTC creation date as the Quick table. No chat route is available in poc.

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
| `SES_FROM` | Optional. A verified SES sender. When set, the pemohon gets an e-mail on `DIHANTAR`, `PERLU_PEMBETULAN` and `DISAHKAN`. Unset today: no e-mail is sent. Setting it also needs `ses:SendEmail` on the Lambda role (not in the template yet). |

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

Built by `portal/web-app` (one HTML file per page, with hashed CSS and JS files under `/assets/`). Flat files, served from the site root:

| File | Who | What |
|---|---|---|
| `/index.html` | Public | Landing page: Semak Kelayakan (`/api/check`), Senarai Program SE (from `/data/program.json`, 52 INSKEN programmes taken from insken.gov.my on 2026-12-17), about SEMy |
| `/login.html` | Pemohon | Log in or register by organisation number (`/api/auth/*`) or by email (Cognito), confirm code, forgot password |
| `/pemohon.html` | Pemohon | 3-page application (organisation, finance, documents), submit, Permohonan Saya. Picked files stay in memory on this page. Self-check values carry over from the landing page in `sessionStorage` key `semy_semak`. |
| `/contoh.html` | Public (test only) | Dokumen Contoh, from `/samples/index.json` |
| `/admin-login.html`, `/admin.html` | Staff | Login; Permohonan (list, filters, detail drawer: documents, screening, scorecard, decision, report), Bajet, Dashboard |
| `/staf.html` | | Old address; redirects to `/admin-login.html` |
| `/assets/*` | | CSS and JS |

Cognito is called straight from the browser with `fetch` (no library): `POST https://cognito-idp.<region>.amazonaws.com/` with headers `Content-Type: application/x-amz-json-1.1` and `X-Amz-Target: AWSCognitoIdentityProviderService.<Action>`. Actions: `SignUp`, `ConfirmSignUp`, `ResendConfirmationCode`, `InitiateAuth` (`USER_PASSWORD_AUTH`, and `REFRESH_TOKEN_AUTH`), `ForgotPassword`, `ConfirmForgotPassword`. The user name is the email. Tokens live in `sessionStorage`. Region and client id come from `GET /api/config`. Log-in by organisation number goes through `/api/auth/*` (section 6) and stores the returned tokens the same way.

## 11. Local development

`portal/api/local.mjs` (API worker) runs the real handler on `http://127.0.0.1:8787` with a file-based store instead of S3, fake Bedrock, fake Quick, and serves the built pages (`portal/web-app/dist`, after `npm run build` there) and `portal/samples` under `/samples/` as static files. Without a build it serves the old `portal/web`; `WEB_DIR` picks another folder. In local mode `/api/config` returns `"local": true`. In local mode the web pages skip Cognito: the email login form accepts any email and sends `Authorization: Bearer local:<email>` (pemohon) or `Bearer local-staf:<email>` (staff). The local server turns that into claims. `/api/auth/*` uses a fake Cognito held in memory; after a restart an organisation number already on disk logs in with any password, like the local email login.

## 12. Environments

Two environments come from the same templates. The parameter `EnvName` is `poc` or `test`.

| Thing | `poc` (already deployed, must not change) | `test` |
|---|---|---|
| Stacks | `semy-portal-poc`, `semy-portal-poc-quick` | `semy-portal-test`, `semy-portal-test-quick` |
| Name prefix of every resource | `semy-portal-poc` | `semy-portal-test` |
| Quick anchor role and Quick group | `semy-portal-staf` | `semy-portal-test-staf` |
| Glue database | `semy_portal_poc` | `semy_portal_test` |
| Athena workgroup | `semy-portal-poc` | `semy-portal-test` |
| Quick ids | `semy-portal-poc-athena`, `-applications`, `-budget`, `-dashboard` | same with `semy-portal-test` |
| Tag | `Project=semy-portal-poc` | `Project=semy-portal-test` |

For `poc` every physical name stays byte-identical to what is deployed today. An update of the live `poc` stacks must show zero replaced or removed resources.

The Lambda gets the environment variable `ENV_NAME` (`poc` or `test`). `GET /api/config` returns it as `"env"`. The local server reports `"env": "test"` and `"local": true`.

The bar on every page: for `poc` the text in section 1. For `test`: `PERSEKITARAN UJIAN - data rekaan sahaja. Jangan muat naik dokumen sebenar.` The pages ship with the `poc` text and switch after `/api/config` answers.

Two shared logins exist in `test` only: `pemohon.ujian@example.com` and `staf.ujian@example.com` (the second is in the group `staf`). The deploy script creates them and writes their generated passwords to `portal/infra/.build/test-logins.txt`, which is git-ignored. No password is ever written into the repo, a log, or a page.

## 13. Sample documents

`portal/samples/` holds made-up documents for manual testing. Every page of every document carries the line `DOKUMEN CONTOH - BUKAN DOKUMEN SEBENAR`.

Three sets, taken from the prototype's demo organisations (`SCENARIOS` in the rules file) and marked as examples:

| Folder | Organisation | Expected screening result |
|---|---|---|
| `kafe-harapan/` | a Sdn. Bhd. registered with SSM | `seac` |
| `koperasi-wanita-tani/` | a koperasi registered with SKM | `seb`, with the keahlian criterion counted |
| `hijau-lestari/` | a pertubuhan registered with ROS | `aspiring`, with missing figures and a registration number that differs between the sijil and the accounts |

Each set has `sijil.pdf`, `tujuan.pdf`, `akaun_pengurusan.pdf`, `akaun_beraudit.pdf`, `laporan_impak.pdf`. One extra file `imbasan/sijil-imbasan.png` is a scanned-looking picture of the first set's sijil, for testing picture uploads. `ANGKA.md` lists, per set, the values to type in step 1 and step 5.

`portal/samples/index.json`:

```json
{ "catatan": "Dokumen contoh. Bukan dokumen sebenar.",
  "sets": [ { "id": "kafe-harapan", "nama": "CONTOH - ...", "jangkaan": "SE.Ac", "penerangan": "one BM sentence",
    "fail": [ { "slot": "sijil", "label": "Salinan sijil pendaftaran organisasi", "path": "kafe-harapan/sijil.pdf", "type": "application/pdf" } ],
    "angka": { "profil": { }, "kewangan": { } } } ],
  "lain": [ { "label": "Sijil (imbasan PNG)", "path": "imbasan/sijil-imbasan.png", "type": "image/png" } ] }
```

`angka.profil` and `angka.kewangan` use the field keys of sections 4 and 6, so a page can show them with the field labels from `/api/config`.

The documents are produced by code, not by hand: `portal/api/src/sampledocs.mjs` exports `SAMPLE_SETS` and `buildDocs(set) -> { slot: Buffer }` (pdfkit). `npm run samples` in `portal/api` writes `portal/samples/`. The same `buildDocs` makes the documents of the seed data (section 14).

In the `test` environment the deploy script copies `portal/samples/` to the site bucket under `/samples/`. The page `/contoh.html` renders `/samples/index.json`. The nav link `Dokumen Contoh` is shown only when `env` is `test`.

## 14. Seed data (test only)

Direct invocations:

- `{ "action": "seed-test" }`: writes the seed data when no application exists yet. Returns `{ "ok": true, "applications": n, "skipped": false }`, or `"skipped": true` when data already exists.
- `{ "action": "reset-test" }`: deletes every object under `applications/`, `reports/`, `config/` and `quick/`, then seeds. Returns `{ "ok": true, "applications": n }`.

Both return `{ "ok": false, "error": "..." }` and change nothing unless `ENV_NAME` is exactly `test`.

The seed is deterministic (fixed pseudo-random seed, fixed reference date passed in or taken from `now`): the same call gives the same organisations, statuses and amounts. It writes 40 applications:

- names start with `Contoh NN - `; pemohon emails are `contohNN@example.com`; each record carries `"contoh": true`;
- every negeri and every bidang appears at least once; registration bodies are mixed, including some `SKM`;
- statuses: 8 `DIHANTAR`, 10 `DISARING`, 22 `DISAHKAN`; the confirmed ones cover `aspiring`, `seb`, `seac` and `tidak_layak`;
- `saringan` of screened records is computed by the fixed rules from the record's own values (never typed in by hand);
- confirmed and approved records have `jumlahDisalurkan` between RM 5,000 and RM 20,000; the budget is RM 500,000;
- application dates are spread over the 120 days before the reference date;
- every record has its four required documents, built with `buildDocs` from the record's own figures, so staff can run a real screening on a `DIHANTAR` record.

## 15. Content Security Policy

In environments where it is switched on (template parameter `Csp`, `on` or `off`), CloudFront adds this header to every response, next to the security headers already sent:

```
default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self';
connect-src 'self' https://cognito-idp.ap-southeast-2.amazonaws.com https://<data bucket>.s3.ap-southeast-2.amazonaws.com;
frame-src https://ap-southeast-2.quicksight.aws.amazon.com; frame-ancestors 'none';
base-uri 'self'; form-action 'self'; object-src 'none'
```

So the pages may hold no inline `<script>` and no inline event handler attributes. Scripts stay limited to the portal's own files. Styles allow `'unsafe-inline'` since 2026-12-20: the React UI libraries (sonner toasts, Radix) add `<style>` elements at run time, and the owner chose not to weigh the CSP in the framework choice. `test` gets `Csp=on` first; `poc` follows after it is proven on `test`.

## 16. Commands

| Where | Command | What |
|---|---|---|
| `portal/api` | `npm test` | Unit and API tests |
| `portal/api` | `npm run test:lambda` | The same tests with the module settings of the Lambda Node.js 22 runtime (`--no-experimental-detect-module --no-experimental-require-module`) |
| `portal/api` | `npm run samples` | Rebuild `portal/samples/` |
| `portal/api` | `npm run local` | Local server on 127.0.0.1:8787 (`PORT` overrides). `npm run local -- --seed` starts it with the seed data |
| `portal/api` | `node test/live.mjs` | Runs the real handler against the real AWS services of the `test` environment. Refuses any other environment |
| `portal/web-app` | `npm run dev` | Vite dev server with hot reload; needs `npm run local` running in `portal/api` |
| `portal/web-app` | `npm run build` | Type check, then build the pages to `dist/` |
| `portal/web-app` | `npm test` | Playwright tests of every page against the real local API (build first). Uses the installed Edge or Chrome |
| `portal` | `npm run lint` | ESLint over `api` and the old `web` |
| `portal` | `DEPLOY.cmd`, `DEPLOY TEST.cmd` | Deploy `poc` or `test` |
| `portal` | `RESET TEST DATA.cmd` | `reset-test` on the `test` environment, after typing YES |
