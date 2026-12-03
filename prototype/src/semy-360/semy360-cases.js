/*!
 * SEMY 2030 — contoh permohonan yang telah diluluskan (prototaip)
 *
 * Contoh rekaan untuk prototaip. Semua organisasi, nombor pendaftaran, angka
 * kewangan dan nombor sijil di bawah adalah rekaan semata-mata dan tidak
 * mewakili mana-mana organisasi sebenar.
 *
 * SEMY360.CASES ialah titik tukar ganti (swap-in point): kemudian, senarai ini
 * boleh digantikan dengan pangkalan data sebenar permohonan yang diluluskan
 * oleh INSKEN (dianonimkan), dengan bentuk objek yang sama.
 *
 * Mesti dimuatkan SELEPAS semy360-agent.js.
 */
(function (global) {
  'use strict';

  var S = global.SEMY360;
  if (!S) return;

  S.CASES = [
    // -------------------------------------------------------------------------
    // Aspiring SE
    // -------------------------------------------------------------------------
    {
      id: 'C01',
      tajuk: 'Pertubuhan Kraf Rimba Kinabatangan',
      ringkasan: 'Kraf tangan rotan dan manik oleh komuniti Orang Asal di Kinabatangan, Sabah',
      sektor: 'Kraf tangan & cenderamata',
      tier: 'aspiring',
      tarikhLulus: '2024-05-20',
      noSijil: 'SEMy/ASP/2024/0037',
      dokumen: {
        sijil: 'Sijil_ROS_KrafRimba.pdf', tujuan: 'Perlembagaan_KrafRimba.pdf',
        akaun_pengurusan: 'Akaun_Pengurusan_2023.pdf'
      },
      profil: {
        nama: 'Pertubuhan Kraf Rimba Kinabatangan', badanPendaftaran: 'ROS', noPendaftaran: 'PPM-021-12-01022023',
        tarikhMula: '2023-02-01', statusOperasi: 'Beroperasi',
        misi: 'Memelihara warisan kraf rotan dan manik masyarakat Orang Asal serta menjana pendapatan tambahan bagi isi rumah di kampung pedalaman.',
        kumpulanSasar: ['Masyarakat Orang Asli/ Asal'],
        produk: 'Bakul rotan, aksesori manik dan cenderamata untuk pelancong', liputan: 'Daerah Kinabatangan, Sabah'
      },
      kewangan: {
        tahunKewangan: '2023', jenisAkaun: 'Pengurusan', namaDalamAkaun: 'Pertubuhan Kraf Rimba Kinabatangan', noDalamAkaun: 'PPM-021-12-01022023',
        jumlahHasil: 86000, hasilPerniagaanPct: 19, untungBersih: 7500, untungMisiPct: 14,
        sokonganPct: 6, bahanMentahPct: 22, pekerjaanPct: 4, keahlianKoperasiPct: null, komunitiManfaat: null
      },
      sebelum: { tarikh: '2023-09-12', tahap: null, catatan: 'Penilaian kendiri pertama: hasil hampir sepenuhnya daripada derma dan geran program, belum memenuhi ambang pendapatan 10%.' },
      perjalanan: [
        { kriteria: 'U4', metrik: 'hasilPerniagaanPct', dari: 6, ke: 19, langkah: 'Membuka gerai cenderamata tetap di jeti pelancongan dan menerima tempahan daripada inap desa berhampiran.' },
        { kriteria: 'POPS', metrik: 'bahanMentahPct', dari: 8, ke: 22, langkah: 'Membeli rotan dan manik terus daripada pengumpul Orang Asal di kampung sekitar dengan harga adil.' },
        { kriteria: 'P1', metrik: 'untungMisiPct', dari: 4, ke: 14, langkah: 'Menetapkan dalam minit mesyuarat agar sebahagian lebihan disalurkan kepada kelas kraf untuk belia kampung.' },
        { kriteria: 'KURSUS', langkah: 'Mengikuti Kursus Asas Keusahawanan Sosial anjuran INSKEN pada Februari 2024.' }
      ],
      ulasanSekretariat: 'Berdasarkan semakan dokumen dan data kewangan, Pertubuhan Kraf Rimba Kinabatangan memenuhi semua kriteria penarafan Tunas Perusahaan Sosial (Aspiring SE). Penarafan ini sah laku selama 1 tahun. Pemohon digalakkan meningkatkan hasil daripada aktiviti perniagaan ke ≥25% bagi kemajuan ke tahap SE.B.'
    },
    {
      id: 'C02',
      tajuk: 'Koperasi Nelayan Pesisir Tumpat Berhad',
      ringkasan: 'Pemprosesan hasil laut oleh nelayan pesisir berpendapatan rendah di Tumpat, Kelantan',
      sektor: 'Perikanan & pemprosesan makanan',
      tier: 'aspiring',
      tarikhLulus: '2025-02-12',
      noSijil: 'SEMy/ASP/2025/0118',
      dokumen: {
        sijil: 'Sijil_SKM_KoperasiNelayanPesisir.pdf', tujuan: 'UndangUndangKecil_KoperasiNelayan.pdf',
        akaun_pengurusan: 'Akaun_Pengurusan_Jan2025.xlsx'
      },
      profil: {
        nama: 'Koperasi Nelayan Pesisir Tumpat Berhad', badanPendaftaran: 'SKM', noPendaftaran: 'D-3-0482',
        tarikhMula: '2024-11-01', statusOperasi: 'Beroperasi',
        misi: 'Meningkatkan pendapatan nelayan pesisir miskin melalui pemprosesan dan pemasaran hasil laut secara kolektif.',
        kumpulanSasar: ['Golongan miskin dan miskin tegar'],
        produk: 'Keropok lekor, ikan masin dan budu', liputan: 'Jajahan Tumpat, Kelantan'
      },
      kewangan: {
        tahunKewangan: 'Nov 2024 – Jan 2025', jenisAkaun: 'Pengurusan', namaDalamAkaun: 'Koperasi Nelayan Pesisir Tumpat Bhd', noDalamAkaun: 'D-3-0482',
        jumlahHasil: 54000, hasilPerniagaanPct: 40, untungBersih: 5200, untungMisiPct: 20,
        sokonganPct: 15, bahanMentahPct: 9, pekerjaanPct: 7, keahlianKoperasiPct: 45, komunitiManfaat: false
      },
      sebelum: { tarikh: '2024-12-02', tahap: null, catatan: 'Penilaian kendiri pertama sebulan selepas penubuhan: keahlian daripada kumpulan sasar hanya 18%, di bawah ambang 25%.' },
      perjalanan: [
        { kriteria: 'K1', metrik: 'keahlianKoperasiPct', dari: 18, ke: 45, langkah: 'Menjalankan kempen keahlian di jeti nelayan dan mengecualikan yuran masuk bagi isi rumah miskin tegar berdaftar.' },
        { kriteria: 'U4', metrik: 'hasilPerniagaanPct', dari: 22, ke: 40, langkah: 'Memulakan jualan keropok lekor dan budu secara borong kepada kedai runcit sekitar Kota Bharu.' },
        { kriteria: 'KURSUS', langkah: 'Mengikuti Kursus Asas Keusahawanan Sosial anjuran INSKEN pada Januari 2025.' }
      ],
      ulasanSekretariat: 'Berdasarkan semakan dokumen dan data kewangan, Koperasi Nelayan Pesisir Tumpat Berhad memenuhi semua kriteria penarafan Tunas Perusahaan Sosial (Aspiring SE) dengan tempoh sah laku 1 tahun. Koperasi perlu beroperasi sekurang-kurangnya 6 bulan dan meningkatkan keahlian daripada kumpulan sasar ke ≥51% sebelum memohon SE.B.'
    },
    {
      id: 'C03',
      tajuk: 'Kelab Bola Sepak Belia Bersatu Kangar',
      ringkasan: 'Akademi bola sepak dan kedai jersi untuk belia kurang bernasib baik di Kangar, Perlis',
      sektor: 'Sukan & pembangunan belia',
      tier: 'aspiring',
      tarikhLulus: '2025-11-18',
      noSijil: 'SEMy/ASP/2025/0391',
      dokumen: {
        sijil: 'Sijil_PesuruhjayaSukan_KelabBelia.pdf', tujuan: 'Perlembagaan_KelabBelia.pdf',
        akaun_pengurusan: 'Penyata_Kewangan_2025.pdf'
      },
      profil: {
        nama: 'Kelab Bola Sepak Belia Bersatu Kangar', badanPendaftaran: 'Pesuruhjaya Sukan', noPendaftaran: 'PS/PLS/0217/2025',
        tarikhMula: '2025-01-10', statusOperasi: 'Beroperasi',
        misi: 'Menjauhkan belia kurang bernasib baik daripada gejala sosial melalui latihan bola sepak berstruktur dan peluang pekerjaan sambilan.',
        kumpulanSasar: ['Belia Kurang Bernasib Baik'],
        produk: 'Kelas bola sepak berbayar, sewaan padang dan jualan jersi', liputan: 'Kangar dan Arau, Perlis'
      },
      kewangan: {
        tahunKewangan: 'Jan – Okt 2025', jenisAkaun: 'Pengurusan', namaDalamAkaun: 'Kelab Bola Sepak Belia Bersatu Kangar', noDalamAkaun: 'PS/PLS/0217/2025',
        jumlahHasil: 72000, hasilPerniagaanPct: 28, untungBersih: 6100, untungMisiPct: 12,
        sokonganPct: 9, bahanMentahPct: 3, pekerjaanPct: 18, keahlianKoperasiPct: null, komunitiManfaat: null
      },
      sebelum: { tarikh: '2025-06-03', tahap: null, catatan: 'Penilaian kendiri pertama: tiada penyaluran keuntungan atau kos operasi yang mencapai 10% untuk kumpulan sasar.' },
      perjalanan: [
        { kriteria: 'POPS', metrik: 'pekerjaanPct', dari: 5, ke: 18, langkah: 'Menggaji belia kelab sebagai jurulatih pembantu dan petugas padang secara sambilan berbayar.' },
        { kriteria: 'P1', metrik: 'untungMisiPct', dari: 3, ke: 12, langkah: 'Menyalurkan sebahagian lebihan sewaan padang untuk menaja yuran kelas belia daripada keluarga B40.' },
        { kriteria: 'KURSUS', langkah: 'Mengikuti Kursus Asas Keusahawanan Sosial anjuran INSKEN pada Ogos 2025.' }
      ],
      ulasanSekretariat: 'Berdasarkan semakan dokumen dan data kewangan, Kelab Bola Sepak Belia Bersatu Kangar memenuhi semua kriteria penarafan Tunas Perusahaan Sosial (Aspiring SE) dan disyorkan untuk dianugerahkan penarafan tersebut dengan tempoh sah laku 1 tahun. Bagi tahap SE.B, kelab perlu meningkatkan penyaluran keuntungan atau kos operasi kepada kumpulan sasar ke ≥30%.'
    },

    // -------------------------------------------------------------------------
    // SE.B
    // -------------------------------------------------------------------------
    {
      id: 'C04',
      tajuk: 'Roti Peluang Kedua Sdn. Bhd.',
      ringkasan: 'Bakeri yang menggaji bekas banduan di Bayan Lepas, Pulau Pinang',
      sektor: 'Makanan & minuman',
      tier: 'seb',
      tarikhLulus: '2024-09-10',
      noSijil: 'SEMy/SE.B/2024/0086',
      dokumen: {
        sijil: 'Sijil_SSM_RotiPeluangKedua.pdf', tujuan: 'Perlembagaan_RotiPeluangKedua.pdf',
        akaun_pengurusan: 'Akaun_Pengurusan_FY2024.pdf', akaun_beraudit: 'Akaun_Beraudit_FY2024.pdf'
      },
      profil: {
        nama: 'Roti Peluang Kedua Sdn. Bhd.', badanPendaftaran: 'SSM', noPendaftaran: '202301021587 (1512309-T)',
        tarikhMula: '2023-06-01', statusOperasi: 'Beroperasi',
        misi: 'Memberi peluang pekerjaan tetap dan latihan kemahiran bakeri kepada bekas banduan bagi membantu mereka kembali ke masyarakat.',
        kumpulanSasar: ['Bekas Banduan'],
        produk: 'Roti, pastri dan bekalan bakeri kepada kafe dan hotel', liputan: 'Pulau Pinang dan Seberang Perai'
      },
      kewangan: {
        tahunKewangan: 'Jun 2023 – Mei 2024', jenisAkaun: 'Beraudit', namaDalamAkaun: 'Roti Peluang Kedua Sendirian Berhad', noDalamAkaun: '202301021587 (1512309-T)',
        jumlahHasil: 640000, hasilPerniagaanPct: 72, untungBersih: 58000, untungMisiPct: 18,
        sokonganPct: 11, bahanMentahPct: 6, pekerjaanPct: 55, keahlianKoperasiPct: null, komunitiManfaat: null
      },
      sebelum: { tarikh: '2024-01-15', tahap: 'aspiring', catatan: 'Penilaian kendiri awal layak Aspiring SE sahaja: kos gaji kumpulan sasar 22% dan tiada Akaun Beraudit.' },
      perjalanan: [
        { kriteria: 'POPS', metrik: 'pekerjaanPct', dari: 22, ke: 55, langkah: 'Mengambil 9 bekas banduan sebagai pekerja tetap melalui program penempatan semula bersama agensi pemulihan.' },
        { kriteria: 'DOC', dokumen: 'akaun_beraudit', langkah: 'Melantik juruaudit bertauliah untuk menyediakan Akaun Beraudit Disatukan bagi tahun kewangan pertama.' }
      ],
      ulasanSekretariat: 'Berdasarkan semakan dokumen dan data kewangan, Roti Peluang Kedua Sdn. Bhd. memenuhi semua kriteria penarafan Perusahaan Sosial Asas (SE.B) dan disyorkan untuk dianugerahkan penarafan tersebut dengan tempoh sah laku 3 tahun. Kriteria penyaluran dipenuhi melalui kos pekerjaan kumpulan sasar sebanyak 55%.'
    },
    {
      id: 'C05',
      tajuk: 'Koperasi Tani Lada Serian Berhad',
      ringkasan: 'Penanaman dan pemasaran lada oleh pekebun kecil Orang Asal di Serian, Sarawak',
      sektor: 'Pertanian',
      tier: 'seb',
      tarikhLulus: '2025-10-06',
      noSijil: 'SEMy/SE.B/2025/0207',
      dokumen: {
        sijil: 'Sijil_SKM_KoperasiTaniLada.pdf', tujuan: 'UndangUndangKecil_KoperasiTaniLada.pdf',
        akaun_pengurusan: 'Akaun_Pengurusan_Sep2025.pdf'
      },
      profil: {
        nama: 'Koperasi Tani Lada Serian Berhad', badanPendaftaran: 'SKM', noPendaftaran: 'Q-13-0391',
        tarikhMula: '2025-03-01', statusOperasi: 'Beroperasi',
        misi: 'Memperkasakan pekebun kecil lada masyarakat Orang Asal melalui pemprosesan, penggredan dan pemasaran bersama bagi harga yang lebih adil.',
        kumpulanSasar: ['Masyarakat Orang Asli/ Asal', 'Golongan miskin dan miskin tegar'],
        produk: 'Lada hitam dan lada putih gred eksport, serbuk lada berbungkus', liputan: 'Bahagian Serian, Sarawak'
      },
      kewangan: {
        tahunKewangan: 'Mac – Sep 2025', jenisAkaun: 'Pengurusan', namaDalamAkaun: 'Koperasi Tani Lada Serian Bhd', noDalamAkaun: 'Q-13-0391',
        jumlahHasil: 158000, hasilPerniagaanPct: 33, untungBersih: 14500, untungMisiPct: 31,
        sokonganPct: 12, bahanMentahPct: 24, pekerjaanPct: 8, keahlianKoperasiPct: 58, komunitiManfaat: false
      },
      sebelum: { tarikh: '2025-07-14', tahap: 'aspiring', catatan: 'Permohonan awal pada bulan keempat operasi dinilai Aspiring SE: tempoh operasi belum mencapai 6 bulan dan keahlian kumpulan sasar 40%.' },
      perjalanan: [
        { kriteria: 'U1', langkah: 'Meneruskan operasi sehingga mencapai tempoh minimum 6 bulan sebelum memohon SE.B.' },
        { kriteria: 'U4', metrik: 'hasilPerniagaanPct', dari: 18, ke: 33, langkah: 'Membuka pusat penggredan lada sendiri dan menjual terus kepada pengeksport, mengurangkan kebergantungan pada geran agensi.' },
        { kriteria: 'P1', metrik: 'untungMisiPct', dari: 15, ke: 31, langkah: 'Meluluskan dasar dalam Mesyuarat Agung agar lebihan disalurkan kepada bantuan baja dan anak benih untuk ahli miskin tegar.' },
        { kriteria: 'K1', metrik: 'keahlianKoperasiPct', dari: 40, ke: 58, langkah: 'Mendaftarkan pekebun kecil Orang Asal dari enam kampung baharu sebagai ahli koperasi.' }
      ],
      ulasanSekretariat: 'Berdasarkan semakan dokumen dan data kewangan, Koperasi Tani Lada Serian Berhad memenuhi semua kriteria penarafan Perusahaan Sosial Asas (SE.B) dengan tempoh sah laku 3 tahun. Koperasi digalakkan menyediakan Akaun Beraudit Disatukan dan meningkatkan hasil daripada aktiviti perniagaan ke ≥51% bagi kemajuan ke tahap SE.Ac.'
    },
    {
      id: 'C06',
      tajuk: 'Dobi Komuniti Ibu Mithali Kemaman',
      ringkasan: 'Perkhidmatan dobi dan jahitan yang diusahakan oleh ibu tunggal di Kemaman, Terengganu',
      sektor: 'Perkhidmatan dobi & jahitan',
      tier: 'seb',
      tarikhLulus: '2026-03-14',
      noSijil: 'SEMy/SE.B/2026/0142',
      dokumen: {
        sijil: 'Lesen_PBT_DobiKomuniti.pdf', tujuan: 'Dokumen_Tujuan_DobiKomuniti.pdf',
        akaun_pengurusan: 'Akaun_Pengurusan_2025.pdf', laporan_impak: 'Laporan_Impak_2025.pdf'
      },
      profil: {
        nama: 'Dobi Komuniti Ibu Mithali Kemaman', badanPendaftaran: 'PBT', noPendaftaran: 'MPK/LP/2024/00871',
        tarikhMula: '2024-02-15', statusOperasi: 'Beroperasi',
        misi: 'Menyediakan pendapatan tetap dan waktu kerja fleksibel kepada ibu tunggal melalui perkhidmatan dobi dan jahitan komuniti.',
        kumpulanSasar: ['Keluarga Rentan: Ibu Tunggal dan Bapa Tunggal'],
        produk: 'Dobi layan diri, cucian linen untuk inap desa dan klinik, jahitan dan alterasi', liputan: 'Daerah Kemaman, Terengganu'
      },
      kewangan: {
        tahunKewangan: '2025', jenisAkaun: 'Pengurusan', namaDalamAkaun: 'Dobi Komuniti Ibu Mithali Kemaman', noDalamAkaun: 'MPK/LP/2024/00871',
        jumlahHasil: 212000, hasilPerniagaanPct: 46, untungBersih: 19800, untungMisiPct: 34,
        sokonganPct: 38, bahanMentahPct: 7, pekerjaanPct: 26, keahlianKoperasiPct: null, komunitiManfaat: null
      },
      sebelum: { tarikh: '2024-10-21', tahap: 'aspiring', catatan: 'Penilaian kendiri pertama: hasil perniagaan hanya 12% kerana operasi bergantung pada sumbangan zakat dan geran mesin dobi.' },
      perjalanan: [
        { kriteria: 'U4', metrik: 'hasilPerniagaanPct', dari: 12, ke: 46, langkah: 'Memeterai kontrak cucian linen bulanan dengan inap desa dan klinik swasta di Kemaman.' },
        { kriteria: 'POPS', metrik: 'sokonganPct', dari: 14, ke: 38, langkah: 'Menyediakan ruang jagaan kanak-kanak dan elaun pengangkutan untuk ibu tunggal yang bekerja di dobi.' },
        { kriteria: 'P1', metrik: 'untungMisiPct', dari: 20, ke: 34, langkah: 'Menyalurkan sebahagian lebihan kepada tabung pendidikan anak-anak ibu tunggal.' },
        { kriteria: 'KURSUS', langkah: 'Mengikuti Kursus Asas Keusahawanan Sosial anjuran INSKEN pada Mei 2025.' },
        { kriteria: 'DOC', dokumen: 'laporan_impak', langkah: 'Menyediakan laporan impak pertama yang merekod pendapatan bulanan setiap ibu tunggal sebelum dan selepas menyertai dobi.' }
      ],
      ulasanSekretariat: 'Berdasarkan semakan dokumen dan data kewangan, Dobi Komuniti Ibu Mithali Kemaman memenuhi semua kriteria penarafan Perusahaan Sosial Asas (SE.B) dan disyorkan untuk dianugerahkan penarafan tersebut dengan tempoh sah laku 3 tahun. Bagi tahap SE.Ac, hasil daripada aktiviti perniagaan perlu ditingkatkan ke ≥51% dan Akaun Beraudit Disatukan perlu dikemukakan.'
    },

    // -------------------------------------------------------------------------
    // SE.Ac
    // -------------------------------------------------------------------------
    {
      id: 'C07',
      tajuk: 'Batik Tangan Seri Ilham Sdn. Bhd.',
      ringkasan: 'Batik dan tekstil yang dihasilkan oleh artisan OKU di Muar, Johor',
      sektor: 'Tekstil & fesyen',
      tier: 'seac',
      tarikhLulus: '2026-06-22',
      noSijil: 'SEMy/SE.Ac/2026/0031',
      dokumen: {
        sijil: 'Sijil_SSM_BatikSeriIlham.pdf', tujuan: 'Perlembagaan_BatikSeriIlham.pdf',
        akaun_pengurusan: 'Akaun_Pengurusan_2025.pdf', akaun_beraudit: 'Akaun_Beraudit_2025.pdf',
        laporan_impak: 'Laporan_Impak_Sosial_2025.pdf'
      },
      profil: {
        nama: 'Batik Tangan Seri Ilham Sdn. Bhd.', badanPendaftaran: 'SSM', noPendaftaran: '201901013376 (1322458-H)',
        tarikhMula: '2019-04-01', statusOperasi: 'Beroperasi',
        misi: 'Membina kerjaya artisan batik dalam kalangan Orang Kelainan Upaya dan memperolehi kain serta pewarna daripada pengusaha kecil tempatan.',
        kumpulanSasar: ['Orang Kelainan Upaya'],
        produk: 'Batik canting, pakaian siap dan cenderamata korporat', liputan: 'Johor dan jualan dalam talian seluruh Malaysia'
      },
      kewangan: {
        tahunKewangan: '2025', jenisAkaun: 'Beraudit', namaDalamAkaun: 'Batik Tangan Seri Ilham Sendirian Berhad', noDalamAkaun: '201901013376 (1322458-H)',
        jumlahHasil: 1480000, hasilPerniagaanPct: 78, untungBersih: 162000, untungMisiPct: 58,
        sokonganPct: 14, bahanMentahPct: 62, pekerjaanPct: 41, keahlianKoperasiPct: null, komunitiManfaat: null
      },
      sebelum: { tarikh: '2022-08-30', tahap: 'seb', catatan: 'Dianugerahkan SE.B pada 2022; hasil perniagaan 35% dan penyaluran keuntungan 40% belum mencapai ambang SE.Ac.' },
      perjalanan: [
        { kriteria: 'U4', metrik: 'hasilPerniagaanPct', dari: 35, ke: 78, langkah: 'Melancarkan kedai dalam talian dan kontrak cenderamata korporat, menggantikan geran latihan sebagai sumber hasil utama.' },
        { kriteria: 'POPS', metrik: 'bahanMentahPct', dari: 30, ke: 62, langkah: 'Memindahkan perolehan kain dan pewarna kepada bengkel milik usahawan OKU dan pengusaha kecil tempatan.' },
        { kriteria: 'P1', metrik: 'untungMisiPct', dari: 40, ke: 58, langkah: 'Menetapkan dasar syarikat agar sekurang-kurangnya separuh keuntungan bersih dilabur semula ke akademi latihan artisan OKU.' },
        { kriteria: 'DOC', dokumen: 'laporan_impak', langkah: 'Menerbitkan laporan impak sosial tahunan yang mengukur pendapatan dan pengekalan artisan OKU.' }
      ],
      ulasanSekretariat: 'Berdasarkan semakan dokumen dan data kewangan, Batik Tangan Seri Ilham Sdn. Bhd. memenuhi semua kriteria penarafan Perusahaan Sosial Diakreditasi (SE.Ac) dan disyorkan untuk dianugerahkan penarafan tersebut dengan tempoh sah laku 5 tahun. Penyaluran keuntungan sebanyak 58% dan kos perolehan bahan mentah sebanyak 62% disokong oleh Akaun Beraudit Disatukan.'
    },
    {
      id: 'C08',
      tajuk: 'Koperasi Sejahtera Warga Emas Taiping Berhad',
      ringkasan: 'Pusat jagaan harian dan katering yang dianggotai warga emas di Taiping, Perak',
      sektor: 'Penjagaan & katering',
      tier: 'seac',
      tarikhLulus: '2024-03-05',
      noSijil: 'SEMy/SE.Ac/2024/0012',
      dokumen: {
        sijil: 'Sijil_SKM_KoperasiSejahtera.pdf', tujuan: 'UndangUndangKecil_KoperasiSejahtera.pdf',
        akaun_pengurusan: 'Akaun_Pengurusan_2023.pdf', akaun_beraudit: 'Akaun_Beraudit_2023.pdf',
        laporan_impak: 'Laporan_Impak_2023.pdf'
      },
      profil: {
        nama: 'Koperasi Sejahtera Warga Emas Taiping Berhad', badanPendaftaran: 'SKM', noPendaftaran: 'A-8-1127',
        tarikhMula: '2022-01-10', statusOperasi: 'Beroperasi',
        misi: 'Menyediakan penjagaan harian, makanan berkhasiat dan peluang pendapatan kepada warga emas yang tinggal bersendirian.',
        kumpulanSasar: ['Warga Emas', 'Golongan miskin dan miskin tegar'],
        produk: 'Pusat jagaan harian warga emas, katering makanan diet dan kraf hasil ahli', liputan: 'Daerah Larut, Matang dan Selama, Perak'
      },
      kewangan: {
        tahunKewangan: '2023', jenisAkaun: 'Beraudit', namaDalamAkaun: 'Koperasi Sejahtera Warga Emas Taiping Bhd', noDalamAkaun: 'A-8-1127',
        jumlahHasil: 468000, hasilPerniagaanPct: 63, untungBersih: 41000, untungMisiPct: 55,
        sokonganPct: 57, bahanMentahPct: 10, pekerjaanPct: 18, keahlianKoperasiPct: 80, komunitiManfaat: true
      },
      sebelum: { tarikh: '2023-02-20', tahap: 'seb', catatan: 'Dianugerahkan SE.B pada 2023; tempoh operasi belum mencapai 2 tahun dan keahlian kumpulan sasar 60%.' },
      perjalanan: [
        { kriteria: 'U1', langkah: 'Meneruskan operasi sehingga mencapai 2 tahun sebelum memohon SE.Ac.' },
        { kriteria: 'K1', metrik: 'keahlianKoperasiPct', dari: 60, ke: 80, langkah: 'Membuka keahlian bersubsidi kepada warga emas penerima bantuan kebajikan di setiap mukim.' },
        { kriteria: 'U4', metrik: 'hasilPerniagaanPct', dari: 45, ke: 63, langkah: 'Memperluas katering makanan diet kepada hospital swasta dan rumah kebajikan sebagai pelanggan tetap.' },
        { kriteria: 'POPS', metrik: 'sokonganPct', dari: 44, ke: 57, langkah: 'Menambah program pemeriksaan kesihatan berkala dan pengangkutan percuma ke pusat jagaan untuk ahli.' },
        { kriteria: 'P1', metrik: 'untungMisiPct', dari: 47, ke: 55, langkah: 'Menyalurkan dividen yang tidak dituntut ke tabung rawatan warga emas miskin tegar.' },
        { kriteria: 'DOC', dokumen: 'akaun_beraudit', langkah: 'Melantik juruaudit bertauliah yang diluluskan SKM untuk menyediakan Akaun Beraudit Disatukan.' }
      ],
      ulasanSekretariat: 'Berdasarkan semakan dokumen dan data kewangan, Koperasi Sejahtera Warga Emas Taiping Berhad memenuhi semua kriteria penarafan Perusahaan Sosial Diakreditasi (SE.Ac), termasuk keahlian koperasi daripada kumpulan sasar sebanyak 80%. Sekretariat mengesyorkan penarafan tersebut dianugerahkan dengan tempoh sah laku 5 tahun.'
    },
    {
      id: 'C09',
      tajuk: 'Persatuan Kebajikan Haiwan Teduhan Melaka',
      ringkasan: 'Klinik haiwan komuniti dan rumah perlindungan yang menggaji belia di Melaka',
      sektor: 'Kebajikan haiwan & veterinar',
      tier: 'seac',
      tarikhLulus: '2026-10-08',
      noSijil: 'SEMy/SE.Ac/2026/0074',
      dokumen: {
        sijil: 'Sijil_ROS_TeduhanMelaka.pdf', tujuan: 'Perlembagaan_TeduhanMelaka.pdf',
        akaun_pengurusan: 'Akaun_Pengurusan_2025.pdf', akaun_beraudit: 'Akaun_Beraudit_2025.pdf',
        laporan_impak: 'Laporan_Impak_2025.pdf'
      },
      profil: {
        nama: 'Persatuan Kebajikan Haiwan Teduhan Melaka', badanPendaftaran: 'ROS', noPendaftaran: 'PPM-004-04-01082018',
        tarikhMula: '2018-08-01', statusOperasi: 'Beroperasi',
        misi: 'Melindungi haiwan terbiar melalui rawatan, pemandulan dan pengambilan angkat, sambil melatih belia kurang bernasib baik sebagai pembantu penjagaan haiwan.',
        kumpulanSasar: ['Perlindungan Haiwan', 'Belia Kurang Bernasib Baik'],
        produk: 'Klinik haiwan kos rendah, penginapan haiwan peliharaan dan dandanan', liputan: 'Negeri Melaka'
      },
      kewangan: {
        tahunKewangan: '2025', jenisAkaun: 'Beraudit', namaDalamAkaun: 'Persatuan Kebajikan Haiwan Teduhan Melaka', noDalamAkaun: 'PPM-004-04-01082018',
        jumlahHasil: 734000, hasilPerniagaanPct: 56, untungBersih: 66000, untungMisiPct: 52,
        sokonganPct: 21, bahanMentahPct: 12, pekerjaanPct: 53, keahlianKoperasiPct: null, komunitiManfaat: null
      },
      sebelum: { tarikh: '2024-04-16', tahap: 'seb', catatan: 'Pemegang SE.B; penilaian kendiri menunjukkan hasil perniagaan hanya 22% kerana bergantung pada derma awam.' },
      perjalanan: [
        { kriteria: 'U4', metrik: 'hasilPerniagaanPct', dari: 22, ke: 56, langkah: 'Membuka perkhidmatan penginapan dan dandanan haiwan berbayar untuk membiayai rawatan haiwan terbiar.' },
        { kriteria: 'POPS', metrik: 'pekerjaanPct', dari: 25, ke: 53, langkah: 'Menggaji belia lepasan program latihan sebagai pembantu veterinar dan pendandan sepenuh masa.' },
        { kriteria: 'P1', metrik: 'untungMisiPct', dari: 30, ke: 52, langkah: 'Menyalurkan lebihan hasil penginapan kepada program pemandulan percuma haiwan terbiar.' },
        { kriteria: 'DOC', dokumen: 'akaun_beraudit', langkah: 'Melantik juruaudit bertauliah untuk menyediakan Akaun Beraudit Disatukan.' },
        { kriteria: 'DOC', dokumen: 'laporan_impak', langkah: 'Menyediakan laporan impak yang merekod bilangan haiwan dirawat dan belia yang mendapat pekerjaan tetap.' }
      ],
      ulasanSekretariat: 'Berdasarkan semakan dokumen dan data kewangan, Persatuan Kebajikan Haiwan Teduhan Melaka memenuhi semua kriteria penarafan Perusahaan Sosial Diakreditasi (SE.Ac) dan disyorkan untuk dianugerahkan penarafan tersebut dengan tempoh sah laku 5 tahun. Peralihan daripada kebergantungan pada derma kepada hasil perniagaan sebanyak 56% adalah ketara.'
    }
  ];
})(typeof window !== 'undefined' ? window : globalThis);
