// Texts and field checks of the pemohon login page. A failed check throws an Error with the BM message to show.
export type Mode = 'masuk' | 'daftar' | 'sah' | 'lupa' | 'reset';
export type Tab = 'org' | 'email';

export const TAJUK: Record<Mode, string> = { masuk: 'Log Masuk', daftar: 'Daftar Akaun', sah: 'Sahkan E-mel', lupa: 'Lupa Kata Laluan', reset: 'Tetapkan Kata Laluan Baharu' };
export const PW_HINT = 'Sekurang-kurangnya 8 aksara, dengan huruf besar, huruf kecil dan nombor.';
export const GUIDE: Record<'masuk' | 'daftar', Record<Tab, string>> = {
  masuk: {
    org: 'Gunakan nombor organisasi yang anda daftarkan di portal ini. Kali pertama di sini? Pilih Daftar di bawah.',
    email: 'Gunakan e-mel yang disahkan semasa pendaftaran, termasuk jika anda mendaftar dengan nombor organisasi.',
  },
  daftar: {
    org: 'Gunakan nombor organisasi dan e-mel aktif untuk menerima kod pengesahan. Selepas pengesahan, anda boleh log masuk dengan nombor ini atau e-mel.',
    email: 'Untuk organisasi tanpa nombor pendaftaran. Gunakan e-mel aktif untuk menerima kod pengesahan dan log masuk.',
  },
};

export function need(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}
export function validateOrg(jenis: string, no: string) {
  need(jenis, 'Pilih jenis pendaftaran organisasi.');
  need(/^[A-Z0-9./]{3,30}$/i.test(no.replace(/[\s-]+/g, '')),
    'Masukkan 3 hingga 30 aksara untuk nombor pendaftaran. Gunakan huruf, angka, titik atau garis miring. Ruang dan sengkang diabaikan.');
}
/** browserValid: what the e-mail input's own validity check says. */
export function validateEmail(email: string, browserValid: boolean) {
  need(email && browserValid && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), 'Masukkan e-mel yang sah, contohnya nama@organisasi.my.');
}
/** baru: a new password must also mix upper case, lower case and digits. */
export function validatePassword(pw: string, baru: boolean) {
  need(pw.length >= 8, 'Kata laluan perlu mengandungi sekurang-kurangnya 8 aksara.');
  if (baru) need(/[A-Z]/.test(pw) && /[a-z]/.test(pw) && /[0-9]/.test(pw), 'Gunakan huruf besar, huruf kecil dan nombor dalam kata laluan.');
}
