// Fakes for tests and local.mjs. No network.

// Fake Bedrock: "reads" the documents by echoing the declared values, with two deliberate differences
// (jumlahHasil is 10% lower, liputan/tahunKewangan not found) so the screening shows every meta status.
export function createFakeAi({ failReason = false, extractOverride } = {}) {
  return {
    calls: { extract: 0, reason: 0 },
    async extract({ docs, declared }) {
      this.calls.extract++;
      if (extractOverride) return extractOverride({ docs, declared });
      const profil = { ...(declared?.profil || {}) };
      const kewangan = { ...(declared?.kewangan || {}) };
      delete profil.negeri; delete profil.bidang; delete profil.liputan; delete kewangan.tahunKewangan;
      if (typeof kewangan.jumlahHasil === 'number') kewangan.jumlahHasil = Math.round(kewangan.jumlahHasil * 0.9);
      return '```json\n' + JSON.stringify({ profil, kewangan }) + '\n```';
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
