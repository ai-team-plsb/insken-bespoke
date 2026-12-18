// Fakes for tests and local.mjs. No network.

// Fake Bedrock: "reads" the documents by echoing the declared values, with two deliberate differences
// (jumlahHasil is 10% lower, liputan/tahunKewangan not found) so the screening shows every meta status.
export function createFakeAi({ failReason = false, extractOverride } = {}) {
  return {
    calls: { extract: 0, reason: 0 },
    async extract({ docs, declared }) {
      this.calls.extract++;
      if (extractOverride) return extractOverride({ docs, declared });
      // Auto-fill sends nothing declared: return a fixed example so local mode shows filled fields.
      const auto = !declared?.profil || !Object.keys(declared.profil).length;
      const profil = auto ? { nama: 'Contoh Isian Automatik Sdn. Bhd.', badanPendaftaran: 'SSM', noPendaftaran: '201901000123', tarikhMula: '2019-01-10' } : { ...(declared?.profil || {}) };
      const kewangan = { ...(declared?.kewangan || {}) };
      delete profil.negeri; delete profil.bidang; delete profil.liputan; delete kewangan.tahunKewangan;
      if (typeof kewangan.jumlahHasil === 'number') kewangan.jumlahHasil = Math.round(kewangan.jumlahHasil * 0.9);
      // Evidence for two values, and document dates that raise no flag.
      const bukti = {
        ...(profil.nama ? { nama: { slot: 'sijil', halaman: 1, petikan: 'Nama: ' + profil.nama } } : {}),
        ...(typeof kewangan.jumlahHasil === 'number' ? { jumlahHasil: { slot: 'akaun_beraudit', halaman: 4, petikan: 'Jumlah hasil RM ' + kewangan.jumlahHasil } } : {})
      };
      const dokumen = { tarikhTamatSijil: null, tahunAkhirAkaun: new Date().getUTCFullYear() - 1 };
      return '```json\n' + JSON.stringify({ profil, kewangan, dokumen, bukti }) + '\n```';
    },
    // Fake answers by task, recognised from the system prompt.
    async ask({ docs, system, text }) {
      this.calls.ask = (this.calls.ask || 0) + 1;
      if (/jenis dokumen/i.test(system)) {
        const salah = docs.some((d) => /salah|bank/i.test(d.name || ''));
        return JSON.stringify(salah ? { sepadan: false, dikesan: 'Penyata bank', sebab: 'Dokumen ini kelihatan seperti penyata bank, bukan dokumen yang diminta.' }
          : { sepadan: true, dikesan: docs[0]?.label || 'Dokumen', sebab: 'Dokumen sepadan dengan slot.' });
      }
      return 'Jawapan contoh (tempatan) untuk: ' + String(text).slice(0, 80) + ' [sijil, ms 1]';
    },
    async reason({ facts }) {
      this.calls.reason++;
      if (failReason) throw new Error('gagal');
      return facts.sesuai
        ? 'Maklumat anda menunjukkan organisasi anda memenuhi syarat asas. Anda boleh meneruskan permohonan.'
        : 'Maklumat anda belum memenuhi semua syarat asas. Sila semak semula kriteria yang belum dipenuhi.';
    }
  };
}

// Fake Quick: records calls.
export function createFakeQuick({ embedUrl = 'http://127.0.0.1:8787/_local/quick', fail = false } = {}) {
  return {
    embedded: [],
    async embedUrl(email) {
      if (fail) { const { HttpError } = await import('./validation.mjs'); throw new HttpError(503, 'Papan pemuka belum disediakan.'); }
      this.embedded.push(email); return embedUrl;
    }
  };
}

// Fake Cognito for tests and local.mjs. Users live in memory. In local mode (lenient) an email the fake has not seen,
// e.g. after a restart, logs in with any password, like the local email login.
export function createFakeCognito({ lenient = false } = {}) {
  const users = new Map();
  const err = (code) => Object.assign(new Error(code), { code });
  return {
    users,
    async signUp(email, pw) {
      if (users.has(email)) throw err('UsernameExistsException');
      if (!/[a-z]/.test(pw) || !/[A-Z]/.test(pw) || !/\d/.test(pw)) throw err('InvalidPasswordException');
      users.set(email, pw);
      return { UserSub: `local-${email}`, UserConfirmed: lenient };
    },
    async login(email, pw) {
      if (users.has(email) ? users.get(email) !== pw : !lenient) throw err('NotAuthorizedException');
      return { AuthenticationResult: { IdToken: `local:${email}`, RefreshToken: null } };
    }
  };
}
