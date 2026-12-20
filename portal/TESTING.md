# Testing the SEMy Portal test site

## 1. What this is

- This is a test copy of the SEMy2030 portal. It is not the official site.
- All data in it is made up. Do not upload real documents.
- Every page shows this bar at the top: `PERSEKITARAN UJIAN - data rekaan sahaja. Jangan muat naik dokumen sebenar.`
- You can break things. Use `RESET TEST DATA.cmd` to start over (section 7).

## 2. Address and logins

- The address is https://d390ghsfdv5g9h.cloudfront.net (deployed 17 Dec 2026). `DEPLOY TEST.cmd` prints it again each time it finishes. In this guide it is written `<alamat ujian>`.
- The two shared logins are saved in `portal\infra\.build\test-logins.txt` on the computer that did the deploy. Ask that person, or open the file there.
- Pemohon (applicant) login: `pemohon.ujian@example.com`
- Staff login: `staf.ujian@example.com`
- Never copy a password into an email, a chat or a screenshot.

## 3. Pemohon flow

Open `<alamat ujian>` in Chrome or Edge.

1. Open the page `Dokumen Contoh` (link in the menu, or `<alamat ujian>/contoh.html`). Download the files of the set you want to try.
2. Go back to the first page, section `Semak Kelayakan`. Type the figures of that set. The page `Dokumen Contoh` lists the figures for each set. The same list is in `portal\samples\ANGKA.md`. You may also pick the first three documents of the set.
3. Read the result: `Layak: <tahap>` with validity and fee, or `Belum layak`, the criteria ticks and a short reason.
4. Press the `Mohon` button. Log in with the pemohon login, or register a new account. Register in one of two ways:
   - Tab `No. Pendaftaran`: type of registration, a made-up organisation number, your own email and a password. Confirm with the code sent to your email. Later you can log in with the organisation number and password, or with the email and password.
   - Tab `E-mel`: email and password only (for organisations with no registration).
5. Page 1 and 2: the figures from the check are filled in already. Fill the rest.
6. Page 3: choose the five files of the same set (`sijil`, `tujuan`, `akaun_pengurusan`, `akaun_beraudit`, `laporan_impak`), tick the declaration, submit.
7. Check that the application shows in `Permohonan Saya` with the status `Dihantar`.

Which set gives which result (staff will see this after screening):

| Set | Expected result |
|---|---|
| `kafe-harapan` | `SE.Ac` |
| `koperasi-wanita-tani` | `SE.B`, and the keahlian criterion is counted |
| `hijau-lestari` | `Aspiring SE`, with missing figures and a registration number that differs between the sijil and the accounts |

Also try once: upload `imbasan/sijil-imbasan.png` (a picture of a sijil) in place of `sijil.pdf`.

Check that the pemohon sees the tier only in the self-check result, and never sees the staff score or an amount.

## 4. Staff flow

1. Open `<alamat ujian>/admin-login.html` (link `Admin` on the first page) and log in with the staff login.
2. Tab `Permohonan`. Pick an application with the status `Dihantar` and press `Buka`.
3. Screening: press the screening button. Wait. The page checks every 3 seconds. When it is done, the status is `Disaring`. Read the differences, the flags and the score card. Check them against the table in section 3.
4. Decision: choose a category (`Aspiring SE`, `SE.B`, `SE.Ac` or `Tidak layak`), write a note, type the amount given, then confirm. The status becomes `Disahkan`.
5. Report: press the report button. Download the PPTX and the PDF. Open both. Check that they match the application.
6. Bajet: open the `Bajet` tab. Check the total, the amount given and the balance. Change the total, save, and check the balance changes.
7. Dashboard: open the `Dashboard` tab (section 6 says what to look for).

## 5. Seed data

- The test site starts with 40 made-up applications. Their names start with `Contoh NN - `.
- 8 are `DIHANTAR`, 10 are `DISARING` and 22 are `DISAHKAN`.
- You can run a real screening on any `DIHANTAR` one.

## 6. What to look for on the dashboard

1. The dashboard opens inside the staff page and shows no error.
2. It covers all 40 applications. Every negeri and every bidang shows at least once.
3. The categories shown are `Aspiring SE`, `SE.B`, `SE.Ac`, `Tidak layak` and `Belum disaring`.
4. The budget is RM 500,000. The amount given is the sum of the confirmed applications (RM 5,000 to RM 20,000 each).
5. Confirm one more application. Reload the dashboard. The numbers must change by themselves, with no refresh button.

If it says Quick is not ready (error 503), write that down (section 8).

## 7. Start over

1. Double-click `RESET TEST DATA.cmd` in the `portal` folder, on a computer that can deploy.
2. Type `YES` when asked.
3. Wait for it to say it is done. All applications go and the 40 made-up ones come back.

## 8. Report a problem

Write down:

1. The time (date, hour and minute).
2. Which login you used.
3. The step (use the numbers in this guide).
4. What you expected.
5. What happened. Copy the message on screen word for word.
6. A screenshot of the whole window. Hide any password first.

Send it to the person who gave you this guide.

## 9. For developers

Run from the folder shown.

| Folder | Command | What it does |
|---|---|---|
| `portal/api` | `npm test` | Unit and API tests |
| `portal/api` | `npm run test:lambda` | Same tests with the Lambda Node.js 22 module settings |
| `portal/api` | `npm run samples` | Rebuild `portal/samples/` |
| `portal/api` | `npm run local` | Local server on 127.0.0.1:8787 (add `-- --seed` for seed data) |
| `portal/api` | `node test/live.mjs` | Real handler against the `test` environment on AWS |
| `portal/web-app` | `npm run build`, then `npm test` | Browser tests of every page (Playwright, with the installed Edge or Chrome) |
| `portal` | `npm run lint` | ESLint over `api` and `web` |
| `portal` | `DEPLOY.cmd`, `DEPLOY TEST.cmd` | Deploy `poc` or `test` |
| `portal` | `RESET TEST DATA.cmd` | Reset the `test` data |

GitHub runs the same checks on every change under `portal/` (`.github/workflows/portal-ci.yml`).

## Dashboard assistant on test

Open Dashboard as staff. Choose Pembantu SEMy at bottom right. With no Quick agent configured, the panel says “Ringkasan tanpa AI” and answers a limited set of questions from a snapshot. Check the balance against Bajet. Minimise and reopen to retain the conversation. Close and reopen to refresh the figures. Leaving Dashboard clears the panel.

### Native Quick Chat setup

1. In Sydney, use a dedicated Quick space containing only `semy-portal-test-dashboard`. Publish an embeddable agent called Pembantu SEMy using just that space. Disable web search, actions and unrelated knowledge sources. Use the following instructions.

   > Jawab dalam Bahasa Melayu menggunakan data agregat dashboard SEMy ujian sahaja. Nyatakan tempoh dan penapis yang digunakan. Jangan andaikan penapis pada skrin pengguna digunakan. Paparkan nilai wang dalam RM. Jika maklumat tiada, beritahu pengguna. Jangan dedahkan data individu, menukar rekod atau membuat keputusan penarafan.

2. Set suggested prompts to “Ringkaskan permohonan”, “Berapakah baki bajet?” and “Negeri mana menerima permohonan terbanyak?”. Grant usage and viewing access only to the test staff group. Confirm the portal IAM Reader has no unrelated grants. The SDK's fixed agent and hidden controls alone cannot enforce access.
3. Save only the published agent ID in `portal/infra/.build/quick-chat-test.txt`. The owner runs `DEPLOY TEST.cmd`. The deployment checks the agent and its space before updating the stack. Removing the ID and deploying test again restores summary mode.
4. With made-up data, confirm “AWS Quick” appears. Verify the answers against the dashboard and try unrelated questions. Check that the agent cannot access other dashboards or change records. Check that a new session cannot see the prior chat. Never paste a signed embed URL into a ticket.

The portal self-hosts the Apache-2.0 AWS embedding SDK from npm package `amazon-quicksight-embedding-sdk@2.12.1` under `web/assets/vendor` with its license. The browser suite simulates the Quick handoff. A live test is still required.

## New document features (2026-12-18)

Use made-up data only. Sample files are on `/contoh.html`.

1. **Auto-fill.** As pemohon, open Permohonan Baru. Open "Isi borang daripada dokumen", pick the sample SSM certificate and accounts, and choose Isi Borang. Empty fields fill in; typed fields stay. The files also appear in the Dokumen slots.
2. **Wrong document.** Put the accounts PDF in the SSM certificate slot and submit. After the upload the slot turns amber with an AI icon, a yellow notice lists the slot and what the file looks like, "Tukar Fail" appears and the submit button changes to "Hantar Juga". "Tukar Fail" jumps to the slot. After a new file is picked, the notice goes and the button reads "Semak & Hantar".
3. **Evidence.** As staff, screen the application. The "Bukti dokumen" table shows a quote and a page for each value read. Open the link and check the page.
4. **Date and duplicate checks.** Submit a second application with the same files or number. After screening, Bendera shows "sama dengan permohonan A-…".
5. **Ask the documents.** In the drawer, open "Tanya dokumen (AI)" and ask, for example, "Berapakah jumlah hasil?". The answer cites the slot and page.
6. **Return for correction.** In the drawer, open "Kembalikan untuk pembetulan", write a note and send. As pemohon, Permohonan Saya shows the note; choose Butiran, then Betulkan Permohonan, change one file and choose Hantar Semula. The staff list shows it as Dihantar again, and the history in both views keeps every step.
7. **Screen all.** In the staff list, "Saring Semua yang Dihantar (N)" screens every submitted application, two at a time.
8. **Offer letter.** Confirm an application as SE.B or another approved category. As pemohon, Butiran shows "Muat Turun Surat Tawaran". The PDF is marked CONTOH until INSKEN gives the real template.

E-mail on status change is built but off: it needs a verified SES sender (`SES_FROM`).
