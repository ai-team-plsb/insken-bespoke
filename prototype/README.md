# SEMy2030 prototype + SEMY 2030 agent

A clone of [semy.com.my](https://semy.com.my/) (Penarafan Perusahaan Sosial, INSKEN) with an added
**SEMY 2030** self-assessment agent. Prototype only: no real AI and no backend.

## Run it

```bash
python3 prototype/serve.py
```

Open http://localhost:8080/. The pages load the original CSS, JS, fonts and images from
`https://semy.com.my/wp-content/...`, so an internet connection is needed for the site to look right.

| Path | What it is |
|---|---|
| `/` | Homepage (identical to the live site, plus a "SEMY 2030" menu item, hero button and floating launcher) |
| `/log-masuk/`, `/pendaftaran/`, `/lupa-kata-laluan/` | Login / register / forgot password. Forms are mocked and never check fields: login goes straight to SEMY 2030, register shows the "Tahniah!" success panel, forgot password shows a "sent" message |
| `/permohonan/` | Redirects to `/log-masuk/`, as on the live site |
| `/semy-2030/` | The SEMY 2030 agent |
| `/semy-360/` | Old address, redirects to `/semy-2030/` |
| `/semy-2030/?mode=pegawai` | Officer view: also shows the Secretariat remark for the Surat Syor |

## Run it in GitHub Codespaces (works from a phone)

The repo has a `.devcontainer/` setup that starts the server automatically whenever the codespace starts.

1. Open https://github.com/codespaces (a phone browser works) and tap the codespace for this branch, or create one on `claude/affectionate-feynman-ixn7cw`.
2. Wait for it to open. The server starts by itself on port 8080; there's no command to type.
3. Open the **Ports** tab and use the address for port 8080, then add `/semy-2030/`. To share it with people outside GitHub, set the port's visibility to **Public** (right-click or long-press the port).

Step-by-step guide for non-technical users (PDF): [`docs/SEMY2030-restart-server-guide.pdf`](docs/SEMY2030-restart-server-guide.pdf). To edit it, change `docs/make_restart_guide.py` and run `python3 prototype/docs/make_restart_guide.py prototype/docs/SEMY2030-restart-server-guide.pdf` (needs `reportlab`).

A codespace stops after 30 minutes without editor activity (up to 4 hours in your GitHub Codespaces settings).
If the server didn't start, run `bash .devcontainer/start-server.sh` in the terminal.

## Public link on GitHub Pages

`.github/workflows/pages.yml` builds the site with `--base /insken-bespoke` and publishes it to
**https://ai-team-plsb.github.io/insken-bespoke/** (agent: `/insken-bespoke/semy-2030/`).
It runs on every push to `claude/affectionate-feynman-ixn7cw` that touches `prototype/`, and can be started by hand from **Actions → Publish prototype to GitHub Pages → Run workflow**.

One-time setup by a repository admin:
1. **Settings → Pages → Build and deployment → Source: GitHub Actions.** For a private repository on a personal account this needs GitHub Pro; otherwise the repository must be public.
2. **Settings → Environments → github-pages → Deployment branches and tags**: add `claude/affectionate-feynman-ixn7cw`.
3. **Actions** tab → open the failed "Publish prototype to GitHub Pages" run → **Re-run all jobs**, or use **Run workflow**.

The Pages site is public: anyone with the address can open it. Every page has a yellow **PROTOTAIP — bukan laman rasmi SEMy2030 / INSKEN** bar and a `noindex` tag, and the forms send nothing anywhere.
To build the Pages version locally: `python3 prototype/build.py --base /insken-bespoke --out _site`.

## How the clone is built

`prototype/build.py` turns the page snapshots in `prototype/snapshot/` into `prototype/site/`:

- removes Google Tag Manager and reCAPTCHA (replaced by a stub);
- adds the yellow PROTOTAIP bar to every page;
- decodes Cloudflare-protected emails to plain `mailto:` links;
- rewrites page links to local paths (asset URLs stay pointing at semy.com.my);
- injects the SEMY 2030 files from `prototype/src/semy-360/`.

After editing anything in `src/`, run `python3 prototype/build.py`. To refresh a snapshot, save the
live page's HTML over the file in `snapshot/` and rebuild.

## SEMY 2030 agent

The agent follows the *SEMy2030 Accreditation Assessment — Workflow Notes*. Everything the user sees is in Bahasa Malaysia.

| Step | Function (`semy360-agent.js`) | What it does |
|---|---|---|
| Dokumen | — | Upload the 4 required documents (+ optional impact report), or pick a demo organisation |
| 1 Profil Organisasi | `extractor.extractProfile` | Name, registration, start date, status, mission, target groups, products, coverage |
| 2 Data Kewangan | `extractor.extractFinancials` | Revenue, % trading income, profit, % profit / operating costs to mission, coop membership; cross-check with step 1; audited vs management account |
| 3 Kad Skor Kriteria | `scoreCriteria` | LULUS / GAGAL / T/B / TIADA DATA per criterion per tier, % compliance per tier, SEMY 2030 score |
| 4 Syor Penarafan | `recommend` | Recommended tier, strengths, gaps with exact thresholds, ranked actions |
| Laporan | `consolidatedReport` | Bahagian 1–4 in fixed order; printable; stamped *PENILAIAN KENDIRI — ANGGARAN, BUKAN KEPUTUSAN RASMI* |

Rules from the notes that are encoded:

- Thresholds come from the live site's "Tahap Penarafan" table (Aspiring SE / SE.B / SE.Ac).
- SE.Ac penyaluran is **AND** (profit ≥51% *and* one operations criterion ≥51%). Aspiring SE and SE.B are **OR**.
- Kriteria Keahlian applies only to koperasi (SKM); for everyone else it is T/B.
- Missing data is flagged as `TIADA DATA` and never guessed. Step 3 refuses to run until steps 1 and 2 are confirmed.
- Tier 1 is named "Tunas Perusahaan Sosial (Aspiring SE)", as on the live site. SE.B shows RM0 (promotion until 31 Dec 2026, normally RM50).
- The public view hides the Secretariat remark. `?mode=pegawai` shows it.
- **No login and nothing stored.** The public use SEMY 2030 without logging in. Assessments stay in memory only. Leaving, reloading or going Back to the page starts fresh, so a finished assessment can't be viewed again. The browser warns before the user leaves mid-assessment, and the results page tells them to print or save the PDF first. **Reset Permohonan** (above the form at every step, and on the results page) clears everything at any step.

**SEMY 2030 score** = the average compliance % across the three tiers. This is a placeholder until INSKEN provides an official rubric.

### Past approved applications and citations

- `src/semy-360/semy360-cases.js` holds **9 fictional approved applications** (3 per tier) in `SEMY360.CASES`, labelled *Contoh rekaan untuk prototaip*. Each has the full application, approval details (date, certificate number such as `SEMy/SE.B/2026/0142`, valid-until date), its first self-assessment and the improvement steps (`perjalanan`) it took before approval.
- **Gallery:** "Contoh Permohonan Diluluskan" on the documents step. Clicking a card opens a read-only slide-in view in Bahagian 1–4 format with a horizontal **DILULUS** stamp; its scorecard is calculated as at the approval date.
- **Citations:** in Syor Penarafan, each recommended action cites up to 2 examples as numbered references **[1] [2]**, with a one-line evidence note and a "Rujukan" list. They appear in the printed report too. `citeCases()` in `semy360-agent.js` only cites an example that met the same criterion at the target tier or above (waiting-period citations: same tier only). It then ranks by a similar starting figure, the same metric, the same registration body, shared target groups and recency. Actions with no valid example get no citation.
- **Swapping in real data:** put INSKEN's anonymised approved applications into `SEMY360.CASES` in the same shape, or replace the ranking in `citeCases()` with a search step that returns the same `{ no, kesId, nota }` items.

### Demo organisations

| Demo | Expected result |
|---|---|
| Kafe Harapan Sdn. Bhd. | SE.Ac, score 100 |
| Koperasi Wanita Tani Kuala Pilah Berhad | SE.B, score 89, gaps to SE.Ac (includes Kriteria Keahlian) |
| Pertubuhan Hijau Lestari Komuniti | Aspiring SE, score 60, missing data and a registration-number mismatch flagged |

With real uploads the prototype cannot read files. Fields are marked "Perlu diisi" and the user types them in.

### Plugging in real AI

Only `MockExtractor` in `src/semy-360/semy360-agent.js` needs replacing. It must return
`{ values, meta }` for `PROFILE_FIELDS` / `FINANCIAL_FIELDS`, where `meta[key].status` is
`diekstrak` | `tiada` | `perlu_isi`. For example, send the files to an LLM and ask for those fields as JSON,
with `null` for anything not found. Scoring and recommendations are deterministic and can stay
as they are. An LLM could optionally rewrite the `recommend()` text.

## Files

```
prototype/
  build.py                 snapshot -> site
  snapshot/                pages fetched from semy.com.my
  src/semy-360/
    app.html               SEMY 2030 page body
    semy360-agent.js       agent: criteria, scoring, recommendations, citations, mock extraction
    semy360-cases.js       9 fictional past approved applications (SEMY360.CASES)
    semy360-app.js         SEMY 2030 page UI
    semy360.css            styles (site colours, Open Sans)
    launcher.js            menu item, hero button, floating launcher, PROTOTAIP badge
    mock-forms.js          local mock of login/register/forgot-password forms
  site/                    built output (serve this)
```
