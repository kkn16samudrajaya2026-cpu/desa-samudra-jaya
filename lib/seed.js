'use strict';

/**
 * Data awal website. Hanya dipakai saat data/db.json belum ada.
 * Semua data ini bisa diubah lewat panel staff (/admin).
 */
function createSeed(hashPassword, adminPassword = 'desa2026') {
  const now = new Date().toISOString();

  return {
    meta: {
      version: 1,
      updatedAt: now,
      createdAt: now
    },

    village: {
      nama: 'Desa Samudra Jaya',
      kecamatan: 'Tarumajaya',
      kabupaten: 'Bekasi',
      provinsi: 'Jawa Barat',
      kodePos: '17217',
      alamat: 'Jl. Raya Tarumajaya No. 12, Samudra Jaya, Kec. Tarumajaya, Kab. Bekasi',
      telepon: '(021) 8899-0123',
      whatsapp: '0812-3456-7890',
      email: 'pemerintahandesasamudrajaya@gmail.com',
      tiktok: 'samudrajayabangkit',
      jamLayanan: 'Senin – Jumat, 08.00 – 15.00 WIB',
      kepalaDesa: 'Lili Sumambi',
      fotoKades: '',
      fotoHero: '',
      fotoSekilas: '',
      fotoSambutan: '',
      periode: '2026 – 2034',
      perangkat: [
        { nama: 'Romelih HA.', jabatan: 'Sekretaris Desa', tingkat: 1 },
        { nama: 'Abdul Hakim Sani', jabatan: 'Kaur Tata Usaha & Umum', tingkat: 2 },
        { nama: 'Abdurrahman Hakim', jabatan: 'Kaur Keuangan', tingkat: 2 },
        { nama: 'Yusuf', jabatan: 'Kaur Perencanaan', tingkat: 2 },
        { nama: 'Ahmad', jabatan: 'Kasi Pemerintahan', tingkat: 2 },
        { nama: 'Ahmad Gojali', jabatan: 'Kasi Kesejahteraan', tingkat: 2 },
        { nama: 'Purnomo Wiyanto Jaya, S.M.', jabatan: 'Kasi Pelayanan', tingkat: 2 },
        { nama: 'Abdul Rozak', jabatan: 'Kepala Dusun I', tingkat: 3 },
        { nama: 'Syamsul Bahri', jabatan: 'Kepala Dusun II', tingkat: 3 },
        { nama: 'Heriyansah', jabatan: 'Kepala Dusun III', tingkat: 3 },
        { nama: 'Surya', jabatan: 'Kepala Dusun IV', tingkat: 3 },
        { nama: 'Rian Hadi Nur Hidayat', jabatan: 'Kepala Dusun V', tingkat: 3 }
      ],
      tagline: 'Harmoni pesisir, guyub warga, maju bersama.',
      sambutan:
        'Assalamu\u2019alaikum warahmatullahi wabarakatuh. Selamat datang di website resmi Desa Samudra Jaya. Website ini kami hadirkan sebagai jembatan informasi antara pemerintah desa dan seluruh warga. Mari bersama membangun desa yang transparan, tertata, dan berdaya. Apabila ada pertanyaan atau kebutuhan layanan, silakan hubungi kami melalui kanal helpdesk yang tersedia.',
      pengantar:
        'Terletak di pesisir utara Kabupaten Bekasi, Desa Samudra Jaya dikenal dengan hamparan tambak, dermaga nelayan, dan warga yang guyub. Dari perikanan hingga UMKM olahan laut, denyut kehidupan desa tumbuh di atas tradisi gotong royong yang dijaga lintas generasi.',
      visi:
        'Terwujudnya Desa Samudra Jaya yang mandiri, sejahtera, dan berbudaya melalui tata kelola pemerintahan yang transparan serta pelayanan publik yang prima.',
      misi: [
        'Meningkatkan kualitas pelayanan administrasi dan verifikasi data kependudukan yang cepat, mudah, dan tanpa pungutan.',
        'Mengembangkan ekonomi desa berbasis perikanan, tambak, UMKM, dan potensi wisata pesisir yang berkelanjutan.',
        'Membangun infrastruktur dasar yang merata, termasuk jalan produksi tambak, air bersih, dan sanitasi layak.',
        'Meningkatkan derajat kesehatan dan pendidikan warga melalui posyandu, PAUD, serta beasiswa desa.',
        'Melestarikan nilai budaya, adat, serta ekosistem pesisir dan mangrove sebagai identitas Desa Samudra Jaya.'
      ],
      sejarah:
        'Nama Samudra Jaya berasal dari kata \u201csamudra\u201d (laut) dan \u201cjaya\u201d (berkembang, sejahtera). Menurut cerita para sesepuh, kawasan ini dibuka pada awal abad ke-20 oleh sekelompok nelayan yang mencari tempat tinggal dekat laut. Mereka membangun rumah panggung, membuat tambak, lalu menetap bersama keluarga.\n\nSeiring waktu, permukiman tumbuh menjadi beberapa dusun. Pada tahun 1979, wilayah ini resmi ditata sebagai desa definitif dengan pusat pemerintahan di Dusun Krajan. Pembangunan sarana pendidikan, ibadah, dan kesehatan berjalan bertahap sejak dekade 1980-an.\n\nHari ini Desa Samudra Jaya menaungi 1.489 kepala keluarga dengan semangat baru: memadukan kearifan lokal dan layanan digital. Kini warga dapat mengurus verifikasi data hingga memantau pengumuman desa tanpa harus bolak-balik ke kantor.',
      batas: {
        utara: 'Desa Hurip Jaya',
        selatan: 'Desa Kedung Pengawas',
        timur: 'Desa Buni Bakti',
        barat: 'Desa Segara Jaya'
      },
      ketinggian: '0 – 5 mdpl',
      jarakKecamatan: '2,5 km',
      peta: {
        kantor: {
          link: 'https://maps.app.goo.gl/qYzNn4rrqMpQWkZP9',
          embed: 'https://www.google.com/maps?q=-6.1095916,107.0240043&z=17&output=embed'
        },
        wilayah: {
          link: 'https://maps.app.goo.gl/UU5NtAHFJ2wkvmrK7',
          embed: 'https://www.google.com/maps?q=-6.1061104,107.0273695&z=14&output=embed'
        }
      },
      fasilitas: [
        { nama: 'Sekolah Dasar', jumlah: 3, ikon: 'school' },
        { nama: 'SMP / MTs', jumlah: 1, ikon: 'school' },
        { nama: 'Posyandu', jumlah: 6, ikon: 'heart' },
        { nama: 'Puskesmas Pembantu', jumlah: 1, ikon: 'health' },
        { nama: 'Masjid & Musala', jumlah: 9, ikon: 'mosque' },
        { nama: 'Lapangan Olahraga', jumlah: 2, ikon: 'field' }
      ]
    },

    stats: {
      penduduk: 622,
      lakiLaki: 325,
      perempuan: 274,
      kk: 172,
      rt: 15,
      rw: 7,
      luas: 512.4,
      usia: [
        { label: '0 – 14 tahun', value: 144 },
        { label: '15 – 29 tahun', value: 148 },
        { label: '30 – 44 tahun', value: 146 },
        { label: '45 – 59 tahun', value: 132 },
        { label: '60 tahun ke atas', value: 29 }
      ],
      pendidikan: [
        { label: 'Tidak / belum sekolah', value: 178 },
        { label: 'SD / sederajat', value: 142 },
        { label: 'SMP / sederajat', value: 84 },
        { label: 'SMA / SMK', value: 175 },
        { label: 'Diploma & Sarjana', value: 20 },
        { label: 'Pascasarjana', value: 0 }
      ],
      pekerjaan: [
        { label: 'Petani & pekebun', value: 12 },
        { label: 'Buruh', value: 6 },
        { label: 'Pedagang / UMKM', value: 56 },
        { label: 'Karyawan swasta', value: 107 },
        { label: 'PNS / TNI / Polri', value: 14 },
        { label: 'Jasa & lainnya', value: 5 },
        { label: 'Belum / tidak bekerja', value: 398 }
      ],
      dusun: [
        { nama: 'RT 001 / RW 001', penduduk: 226, kk: 67 },
        { nama: 'RT 002 / RW 001', penduduk: 5, kk: 2 },
        { nama: 'RT 001 / RW 002', penduduk: 4, kk: 1 },
        { nama: 'RT 007 / RW 003', penduduk: 3, kk: 1 },
        { nama: 'RT 008 / RW 003', penduduk: 5, kk: 1 },
        { nama: 'RT 001 / RW 006', penduduk: 5, kk: 1 },
        { nama: 'RT 013 / RW 009', penduduk: 2, kk: 1 },
        { nama: 'RT 001 / RW 010', penduduk: 19, kk: 5 },
        { nama: 'RT 002 / RW 010', penduduk: 58, kk: 17 },
        { nama: 'RT 003 / RW 010', penduduk: 47, kk: 12 },
        { nama: 'RT 004 / RW 010', penduduk: 23, kk: 6 },
        { nama: 'RT 005 / RW 010', penduduk: 79, kk: 20 },
        { nama: 'RT 006 / RW 010', penduduk: 38, kk: 10 },
        { nama: 'RT 007 / RW 010', penduduk: 70, kk: 18 },
        { nama: 'RT 006 / RW 013', penduduk: 8, kk: 2 },
        { nama: 'Belum diketahui', penduduk: 30, kk: 8 }
      ]
    },

    news: [
      {
        id: 'n1',
        title: 'Musyawarah Desa Penyusunan RKPDes 2027',
        category: 'Pengumuman',
        date: '2026-12-05',
        excerpt:
          'Seluruh perwakilan RT, RW, dan tokoh masyarakat diundang hadir dalam musyawarah penyusunan Rencana Kerja Pemerintah Desa tahun 2027.',
        body:
          'Pemerintah Desa Samudra Jaya akan menyelenggarakan Musyawarah Desa (Musdes) untuk menyusun Rencana Kerja Pemerintah Desa (RKPDes) tahun anggaran 2027.\n\nKegiatan akan dilaksanakan pada hari Selasa, 15 Desember 2026, pukul 08.00 WIB di Aula Kantor Desa Samudra Jaya. Peserta yang diundang meliputi perwakilan setiap RT dan RW, Badan Permusyawaratan Desa (BPD), lembaga kemasyarakatan, tokoh agama, tokoh perempuan, serta perwakilan pemuda.\n\nAgenda musyawarah mencakup pemaparan rancangan prioritas pembangunan, penetapan kegiatan yang didanai APBDes, dan penyepakatan tim verifikasi usulan warga. Warga yang memiliki usulan dapat menyampaikannya melalui ketua RT masing-masing paling lambat 12 Desember 2026.\n\nMari hadir dan berkontribusi agar pembangunan desa benar-benar sesuai kebutuhan warga.',
        image: null,
        pinned: true
      },
      {
        id: 'n2',
        title: 'Posyandu Melati Gelar Pemeriksaan Kesehatan Gratis',
        category: 'Kesehatan',
        date: '2026-12-02',
        excerpt:
          'Layanan pemeriksaan ibu hamil, balita, dan lansia digelar serentak di enam posyandu desa sepanjang pekan ini.',
        body:
          'Posyandu Melati bekerja sama dengan Puskesmas Tarumajaya menggelar pemeriksaan kesehatan gratis bagi ibu hamil, balita, dan lansia.\n\nLayanan meliputi penimbangan berat badan, pengukuran tinggi badan, pemeriksaan tekanan darah, pemberian vitamin A, serta konsultasi gizi. Kader posyandu juga menyediakan makanan tambahan bagi balita yang membutuhkan.\n\nJadwal layanan: Senin di Posyandu Melati 1–2, Rabu di Posyandu Melati 3–4, dan Jumat di Posyandu Melati 5–6, mulai pukul 08.00 hingga 11.00 WIB.\n\nWarga cukup membawa buku KIA atau KTP. Untuk lansia, disarankan datang dalam keadaan sudah sarapan. Informasi lebih lanjut dapat ditanyakan kepada kader posyandu di lingkungan masing-masing.',
        image: null,
        pinned: false
      },
      {
        id: 'n3',
        title: 'Pengaspalan Jalan Produksi Tambak Dusun Tambaksari Tahap II Dimulai',
        category: 'Pembangunan',
        date: '2026-11-28',
        excerpt:
          'Pekerjaan sepanjang 850 meter ini menghubungkan area tambak Tambaksari dengan jalan desa dan ditargetkan rampung akhir Desember.',
        body:
          'Pemerintah Desa Samudra Jaya memulai pengaspalan jalan produksi tambak Dusun Tambaksari tahap II sepanjang 850 meter dengan lebar 3 meter.\n\nPekerjaan menggunakan dana APBDes tahun 2026 dan melibatkan tenaga kerja warga setempat. Jalur ini menjadi akses utama pembudidaya mengangkut hasil tambak ke jalan desa.\n\nSelama pengerjaan, kendaraan roda empat dimohon menggunakan jalur alternatif melalui Jalan Tambak Sari. Pemerintah desa mengucapkan terima kasih atas kesabaran dan dukungan warga.\n\nPengawasan pekerjaan dilakukan oleh tim pelaksana kegiatan bersama BPD dan masyarakat. Laporan progres akan diperbarui secara berkala di papan informasi desa.',
        image: null,
        pinned: false
      },
      {
        id: 'n4',
        title: 'Pendaftaran Bantuan Benih Udang Musim Tebar 2026/2027',
        category: 'Pengumuman',
        date: '2026-11-24',
        excerpt:
          'Kelompok pembudidaya yang belum terdaftar dapat mengajukan bantuan benih udang unggul melalui kantor desa hingga 20 Desember 2026.',
        body:
          'Dinas Perikanan Kabupaten Bekasi bersama Pemerintah Desa Samudra Jaya membuka pendaftaran bantuan benih udang untuk musim tebar 2026/2027.\n\nSyarat pendaftaran: merupakan anggota kelompok pembudidaya aktif, memiliki luas tambak minimal 500 m\u00b2, dan melampirkan fotokopi KTP serta kartu keluarga. Pendaftaran dilakukan di kantor desa pada jam layanan.\n\nKuota benih terbatas dan akan dialokasikan berdasarkan urutan pendaftaran serta hasil verifikasi petugas. Benih akan disalurkan melalui kelompok pembudidaya masing-masing pada awal Januari 2027.\n\nUntuk informasi dan pendampingan, hubungi Penyuluh Perikanan Desa atau ajukan pertanyaan melalui helpdesk website ini.',
        image: null,
        pinned: false
      },
      {
        id: 'n5',
        title: 'Festival Pesisir & Pasar UMKM Desa Samudra Jaya',
        category: 'Kegiatan',
        date: '2026-11-18',
        excerpt:
          'Ratusan warga memadati lapangan desa dalam festival pesisir yang dimeriahkan pasar UMKM, seni tradisional, dan lomba antar-RW.',
        body:
          'Lapangan Desa Samudra Jaya dipenuhi ratusan warga dalam Festival Pesisir yang digelar akhir pekan lalu. Acara diawali dengan kirab hasil laut dari tiga dusun, dilanjutkan doa bersama dan penyajian seni tradisional.\n\nSebanyak 28 pelaku UMKM desa membuka stan, menawarkan produk mulai dari terasi, kerupuk ikan, olahan bandeng, hingga anyaman pandan. Transaksi tercatat mencapai lebih dari 12 juta rupiah dalam satu hari.\n\nFestival juga menjadi ajang lomba antar-RW seperti tarik tambang, balap karung, dan memasak olahan pangan lokal. Pemenang mendapat hadiah peralatan usaha yang diserahkan langsung oleh Kepala Desa.\n\nTerima kasih kepada seluruh warga, panitia, dan pelaku UMKM yang telah membuat acara ini berjalan meriah dan tertib.',
        image: null,
        pinned: false
      }
    ],

    helpdesk: [
      {
        id: 'h1',
        ticket: 'HD-2026-0001',
        nama: 'Siti Aminah',
        nik: '3216234567890001',
        telepon: '081234567801',
        alamat: 'RT 03 / RW 01, Dusun Krajan',
        jenis: 'Verifikasi Data Kependudukan',
        pesan:
          'Nama pada KK tertulis Siti Aminah, tetapi pada KTP tertulis Siti Amina. Mohon dibantu verifikasi dan perbaikan data.',
        status: 'selesai',
        note: 'Data telah diperbaiki di sistem desa dan diteruskan ke Disdukcapil. Silakan ambil salinan KK di kantor desa.',
        file: null,
        createdAt: '2026-12-06T09:12:00.000Z',
        updatedAt: '2026-12-07T08:05:00.000Z'
      },
      {
        id: 'h2',
        ticket: 'HD-2026-0002',
        nama: 'Budi Santoso',
        nik: '3216234567890002',
        telepon: '081234567802',
        alamat: 'RT 07 / RW 02, Dusun Tambaksari',
        jenis: 'Verifikasi Data Bantuan Sosial',
        pesan:
          'Saya terdaftar sebagai penerima bantuan pangan, namun nama saya tidak muncul saat pengecekan di kelurahan. Mohon dibantu verifikasi.',
        status: 'diproses',
        note: 'Sedang dicek dengan data DTKS kabupaten.',
        file: 'contoh-dokumen.pdf',
        fileOriginal: 'Contoh Dokumen Pendukung.pdf',
        createdAt: '2026-12-06T13:40:00.000Z',
        updatedAt: '2026-12-07T02:15:00.000Z'
      },
      {
        id: 'h3',
        ticket: 'HD-2026-0003',
        nama: 'Rina Marlina',
        nik: '3216234567890003',
        telepon: '081234567803',
        alamat: 'RT 11 / RW 03, Dusun Muara',
        jenis: 'Perubahan Data Kartu Keluarga',
        pesan:
          'Anak kami baru lahir dan belum masuk ke KK. Kami ingin menambahkan data kelahiran. Berkas akta lahir terlampir.',
        status: 'baru',
        note: '',
        file: 'contoh-akta-lahir.pdf',
        fileOriginal: 'Contoh Akta Kelahiran.pdf',
        createdAt: '2026-12-07T01:25:00.000Z',
        updatedAt: '2026-12-07T01:25:00.000Z'
      }
    ],

    staff: [
      {
        username: 'admin',
        name: 'Admin Desa',
        role: 'Operator Desa',
        password: hashPassword(adminPassword)
      }
    ],

    counter: { ticket: 3 }
  };
}

module.exports = { createSeed };
