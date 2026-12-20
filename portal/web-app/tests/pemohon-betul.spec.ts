// Ruang pemohon, staff side through the API: give back for correction, the correction flow with the AI document check,
// the status list and the offer letter. Ported from the old browser test, section "F10: give back, pemohon corrects".
import fs from 'node:fs';
import path from 'node:path';
import { test, expect, api, signIn, sampleFiles, submitApplication, checkNoSidewaysScroll, checkNames, STAF } from './support/fixtures';

const bearer = { bearer: STAF.bearer };
const EMAIL = 'betul@example.my';

test('pemohon.html: correction flow, flagged document, resubmit, status list and offer letter', async ({ page, stack }, testInfo) => {
  const files = sampleFiles(testInfo.outputPath('files'));
  const id = await submitApplication(stack, { email: EMAIL });
  const detail = async () => (await api(stack, 'GET', '/api/admin/applications/' + id, bearer)).body;

  // Staff screen it (local mode finishes by itself) and give it back.
  expect((await api(stack, 'POST', `/api/admin/applications/${id}/screen`, bearer)).status).toBe(202);
  await expect.poll(async () => (await detail()).record.status, { timeout: 60_000 }).toBe('DISARING');
  const back = await api(stack, 'POST', `/api/admin/applications/${id}/kembalikan`, { ...bearer, body: { catatan: 'Sijil tidak jelas. Muat naik semula.' } });
  expect(back.status, 'give back: 200').toBe(200);
  expect((await detail()).record.status).toBe('PERLU_PEMBETULAN');

  // The list shows the staff note and the status help.
  await signIn(page, 'pemohon', EMAIL);
  await page.goto('/pemohon.html#saya');
  await expect(page.locator('#saya-rows tr[data-id]')).toHaveCount(1);
  await expect(page.locator('#saya-rows'), 'list shows the staff note').toContainText('Catatan pegawai: Sijil tidak jelas');
  await expect(page.locator('#saya-rows .pill'), 'status Perlu pembetulan is a warning pill').toHaveClass(/bg-warn-bg/);
  await expect(page.locator('#saya-rows .st-help')).toHaveText('Lihat catatan pegawai, betulkan dan hantar semula.');
  await page.locator(`#saya-rows button[aria-label="Butiran ${id}"]`).click();
  await expect(page.locator('#sd-betul')).toBeVisible();
  await expect(page.locator('#sd-help')).toHaveText('Lihat catatan pegawai, betulkan dan hantar semula.');
  await expect(page.locator('#saya-detail .fixnote')).toHaveText('Catatan pegawai: Sijil tidak jelas. Muat naik semula.');
  await expect(page.locator('#sd-sejarah li').last()).toContainText('Sijil tidak jelas');
  await expect(page.locator('#sd-surat'), 'no offer letter before approval').toHaveCount(0);

  // Correct: the form keeps the saved values and names the stored files.
  await page.locator('#sd-betul').click();
  await expect(page.locator('#betul-nota')).toBeVisible();
  await expect(page.locator('#betul-nota'), 'correction: note shown').toHaveText(`Pembetulan permohonan ${id}. Catatan pegawai: Sijil tidak jelas. Muat naik semula.`);
  await expect(page.locator('#pp-nama'), 'the form keeps the saved values').toHaveValue('Kafe Harapan Sdn. Bhd.');
  await expect(page.locator('#isi'), 'no auto-fill on a correction').toBeHidden();
  await expect(page.locator('#b-hantar')).toHaveText('Hantar Semula');
  await expect(page.locator('#h-p1'), 'a correction starts on page 1').toBeFocused();
  await page.locator('#b-next').click(); await expect(page.locator('#p2')).toBeVisible();
  await page.locator('#b-next').click(); await expect(page.locator('#p3')).toBeVisible();
  await expect(page.locator('#doc-sijil-warn'), 'existing files are named on the slots').toContainText('Fail sedia ada');
  const penyata = path.join(testInfo.outputPath('files'), 'penyata-bank.pdf');
  fs.copyFileSync(files.pdf, penyata);
  await page.setInputFiles('#doc-sijil', penyata);
  await page.locator('#akuan').check();
  await page.locator('#b-hantar').click();
  await expect(page.locator('#b-hantar')).toHaveText('Hantar Juga', { timeout: 20_000 });
  await expect(page.locator('#doc-semak')).toContainText('Dokumen mungkin tidak sepadan');
  await expect(page.locator('#doc-sijil-warn')).toContainText('nampak seperti: Penyata bank');
  await expect(page.locator('#hantar-err')).toBeHidden();
  await expect(page.locator('#b-tukar')).toBeVisible();
  await expect(page.locator('#f-slots .slot[data-slot="sijil"]')).toHaveClass(/slot--semak/);
  await expect(page.locator('#doc-sijil-warn svg.ai-ico'), 'the AI icon').toHaveCount(1);
  await expect(page.locator('#b-back'), 'back is gone once the correction is saved').toBeHidden();
  await expect(page.locator('#pp-nama'), 'the form is locked').toBeDisabled();
  await checkNames(page, 'pemohon correction');
  await checkNoSidewaysScroll(page, 'pemohon correction');

  // Tukar Fail: focus goes to the picker, the slot flashes; a new file resets the button.
  await page.locator('#b-tukar').click();
  await expect(page.locator('#doc-sijil'), 'Tukar Fail: focus goes to the flagged file picker').toBeFocused();
  await expect(page.locator('#f-slots .slot[data-slot="sijil"]'), 'and the slot flashes').toHaveClass(/slot--flash/);
  const baharu = path.join(testInfo.outputPath('files'), 'bank-baharu.pdf');
  fs.copyFileSync(files.pdf, baharu);
  await page.setInputFiles('#doc-sijil', baharu);
  await expect(page.locator('#b-hantar'), 'replaced file: button reads Semak & Hantar').toHaveText('Semak & Hantar');
  await expect(page.locator('#b-tukar')).toBeHidden();
  await expect(page.locator('#doc-semak')).toBeHidden();
  await expect(page.locator('#f-slots .slot[data-slot="sijil"]')).not.toHaveClass(/slot--semak/);
  await page.locator('#b-hantar').click();
  await expect(page.locator('#b-hantar')).toHaveText('Hantar Juga', { timeout: 20_000 });
  await expect(page.locator('#b-tukar')).toBeVisible();
  await expect(page.locator('#b-hantar'), 'checked again: no spinner left').not.toHaveAttribute('aria-busy', /.+/);
  await page.locator('#b-hantar').click();
  await expect(page.locator('#v-selesai')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('[data-sonner-toaster]'), 'correction sent: a toast confirms it').toContainText('Pembetulan dihantar');
  const rec = (await detail()).record;
  expect(rec.status === 'DIHANTAR' && rec.saringan === null && rec.dokumen.sijil.name === 'bank-baharu.pdf' && rec.dokumen.sijil.semakan.sepadan === false,
    "resubmitted: DIHANTAR, old screening cleared, the replaced file's name and its check stored").toBe(true);
  expect(rec.sejarah.map((x: { catatan?: string }) => x.catatan).join('|')).toContain('Dihantar semula selepas pembetulan.');

  // "Permohonan Baru" after a send reloads the page: an empty form.
  await page.locator('#nav-baru').click();
  await page.waitForURL('**/pemohon.html');
  await expect(page.locator('#pp-nama')).toHaveValue('');

  // Staff screen again and approve; the pemohon sees the status and the offer letter.
  expect((await api(stack, 'POST', `/api/admin/applications/${id}/screen`, bearer)).status).toBe(202);
  await expect.poll(async () => (await detail()).record.status, { timeout: 60_000 }).toBe('DISARING');
  const dec = await api(stack, 'POST', `/api/admin/applications/${id}/decision`, { ...bearer, body: { kategori: 'seb', catatan: 'Lulus saringan', jumlahDisalurkan: 2500 } });
  expect(dec.status, 'decision saved').toBe(200);
  await page.locator('#nav-saya').click();
  await expect(page.locator('#saya-rows tr[data-id] .pill')).toHaveText('Selesai disemak');
  await expect(page.locator('#saya-rows tr[data-id] .pill')).toHaveClass(/bg-ok-bg/);
  await expect(page.locator('#saya-rows .st-help')).toHaveText('Keputusan telah dibuat. Lihat butiran untuk maklumat lanjut.');
  await page.locator(`#saya-rows button[aria-label="Butiran ${id}"]`).click();
  await expect(page.locator('#sd-surat'), 'offer letter button after approval').toHaveText('Muat Turun Surat Tawaran');
  await expect(page.locator('#sd-betul')).toHaveCount(0);
  await expect(page.locator('#sd-sejarah li').last(), 'history ends with the decision').toContainText('Selesai disemak');
  const surat = await api(stack, 'GET', `/api/applications/${id}/surat`, { bearer: 'Bearer local:' + EMAIL });
  const pdf = Buffer.from(await (await fetch(surat.body.url)).arrayBuffer());
  expect(pdf.subarray(0, 4).toString(), 'offer letter: PDF for the pemohon after approval').toBe('%PDF');
  // The button asks for the letter and sends the browser to its address.
  const asked = page.waitForResponse((r) => r.url().endsWith(`/api/applications/${id}/surat`) && r.status() === 200);
  await page.locator('#sd-surat').click();
  await asked;
});
