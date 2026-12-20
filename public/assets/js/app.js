'use strict';

/* =========================================================
   Desa Samudra Jaya — aplikasi halaman publik (SPA ringan)
   ========================================================= */

(function () {
  const app = document.getElementById('app');
  const header = document.getElementById('siteHeader');
  const navToggle = document.getElementById('navToggle');
  const dialog = document.getElementById('articleDialog');
  const toastEl = document.getElementById('toast');

  const state = {
    data: null,
    lastTracked: null
  };

  const ROUTES = {
    '/': { title: 'Beranda', nav: 'home' },
    '/profil': { title: 'Profil Desa', nav: 'profil' },
    '/warga': { title: 'Info Warga', nav: 'warga' },
    '/helpdesk': { title: 'Helpdesk', nav: 'helpdesk' }
  };

  const STATUS = {
    baru: { label: 'Menunggu verifikasi', cls: 'status-baru' },
    diproses: { label: 'Sedang diproses', cls: 'status-diproses' },
    selesai: { label: 'Selesai', cls: 'status-selesai' },
    ditolak: { label: 'Ditolak', cls: 'status-ditolak' }
  };

  const JENIS_LAYANAN = [
    'Verifikasi Data Kependudukan',
    'Perubahan Data Kartu Keluarga',
    'Surat Keterangan Domisili',
    'Verifikasi Data Bantuan Sosial',
    'Akta Kelahiran / Kematian',
    'Lainnya'
  ];

  /* ------------------------- utilitas ------------------------- */

  const icon = (name, size, cls) => window.Icons.get(name, size, cls);

  function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, (ch) => {
      switch (ch) {
        case '&': return '&amp;';
        case '<': return '&lt;';
        case '>': return '&gt;';
        case '"': return '&quot;';
        default: return '&#39;';
      }
    });
  }

  function num(value) {
    const n = Number(value);
    return Number.isFinite(n) ? n.toLocaleString('id-ID') : '0';
  }

  let configPromise = null;

  function getPublicConfig() {
    if (!configPromise) {
      configPromise = fetch('/api/config', { headers: { Accept: 'application/json' } })
        .then((response) => (response.ok ? response.json() : { cloudinary: null }))
        .catch(() => ({ cloudinary: null }));
    }
    return configPromise;
  }

  async function uploadToCloudinary(file, purpose) {
    const config = await getPublicConfig();
    if (!config.cloudinary) return null;

    const signResponse = await fetch('/api/uploads/sign', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ purpose, fileName: file.name, contentType: file.type })
    });
    const sign = await signResponse.json().catch(() => ({}));
    if (!signResponse.ok) {
      throw new Error(sign.error || 'Gagal menyiapkan unggahan berkas.');
    }

    const body = new FormData();
    body.append('file', file);
    body.append('api_key', sign.apiKey);
    body.append('timestamp', String(sign.timestamp));
    body.append('folder', sign.folder);
    body.append('type', sign.type);
    body.append('signature', sign.signature);

    const response = await fetch(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(sign.cloudName)}/${sign.resourceType}/upload`,
      { method: 'POST', body }
    );
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(payload?.error?.message || 'Unggahan berkas gagal. Coba lagi.');
    }

    return {
      publicId: payload.public_id,
      resourceType: payload.resource_type,
      type: payload.type,
      format: payload.format,
      bytes: payload.bytes,
      original: payload.original_filename,
      mime: file.type,
      secureUrl: payload.secure_url
    };
  }

  function decimal(value) {
    const n = Number(value);
    return Number.isFinite(n) ? n.toLocaleString('id-ID', { maximumFractionDigits: 1 }) : '0';
  }

  function formatDate(value, short = false) {
    if (!value) return '';
    const date = new Date(String(value).length <= 10 ? `${value}T00:00:00` : value);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleDateString('id-ID', short
      ? { day: 'numeric', month: 'short', year: 'numeric' }
      : { day: 'numeric', month: 'long', year: 'numeric' });
  }

  function percent(value, total) {
    const t = Number(total) || 0;
    if (!t) return 0;
    return Math.round((Number(value) || 0) / t * 1000) / 10;
  }

  function shortVillage(name) {
    return String(name || 'Desa').replace(/^Desa\s+/i, '');
  }

  function paragraphs(text) {
    return String(text || '')
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean)
      .map((p) => `<p>${esc(p)}</p>`)
      .join('');
  }

  function initial(name) {
    return String(name || 'Desa')
      .split(/\s+/)
      .filter((w) => w && !/^[a-z]\.$/i.test(w))
      .slice(0, 2)
      .map((w) => w.charAt(0).toUpperCase())
      .join('') || 'KD';
  }

  function tiktokHandle(value) {
    return String(value || '')
      .trim()
      .replace(/^https?:\/\/(www\.)?tiktok\.com\//i, '')
      .replace(/^@/, '')
      .replace(/\/+$/, '');
  }

  function tiktokMarkup(village, iconSize = 17) {
    const handle = tiktokHandle(village.tiktok);
    if (!handle) return '';
    return `<li>${icon('tiktok', iconSize)}<a href="https://www.tiktok.com/@${esc(handle)}" target="_blank" rel="noopener">@${esc(handle)}</a></li>`;
  }

  function avatarMarkup(name, photo, extraClass = '') {
    const url = String(photo || '').trim();
    if (/^https:\/\//i.test(url)) {
      return `<span class="avatar avatar-photo ${extraClass}"><img src="${esc(url)}" alt="${esc(name)}" loading="lazy"></span>`;
    }
    return `<span class="avatar ${extraClass}">${esc(initial(name))}</span>`;
  }

  function photoOr(photo, fallback) {
    const url = String(photo || '').trim();
    return /^https:\/\//i.test(url) ? url : fallback;
  }

  function showToast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.add('show');
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => toastEl.classList.remove('show'), 3200);
  }

  function currentPath() {
    const path = location.pathname.replace(/\/+$/, '');
    return path || '/';
  }

  /* ------------------------- kerangka ------------------------- */

  function applyShell() {
    const village = state.data.village;
    const sub = `Kec. ${village.kecamatan} · Kab. ${village.kabupaten}`;

    document.querySelectorAll('[data-village-name]').forEach((el) => {
      el.textContent = village.nama;
    });
    document.querySelectorAll('[data-village-sub]').forEach((el) => {
      el.textContent = sub;
    });
    document.querySelectorAll('[data-village-tagline]').forEach((el) => {
      el.textContent = village.tagline;
    });
    document.querySelectorAll('[data-village-address]').forEach((el) => {
      el.textContent = village.alamat;
    });
    document.querySelectorAll('[data-village-hours]').forEach((el) => {
      el.textContent = village.jamLayanan;
    });

    document.querySelectorAll('[data-village-phone]').forEach((el) => {
      el.textContent = village.telepon;
      el.setAttribute('href', `tel:${String(village.telepon).replace(/[^\d+]/g, '')}`);
    });
    document.querySelectorAll('[data-village-email]').forEach((el) => {
      el.textContent = village.email;
      el.setAttribute('href', `mailto:${village.email}`);
    });
    document.querySelectorAll('[data-village-tiktok]').forEach((el) => {
      const handle = tiktokHandle(village.tiktok);
      const item = el.closest('li');
      if (!handle) {
        if (item) item.hidden = true;
        return;
      }
      el.textContent = `@${handle}`;
      el.setAttribute('href', `https://www.tiktok.com/@${handle}`);
    });
    document.querySelectorAll('[data-icon]').forEach((el) => {
      el.innerHTML = icon(el.dataset.icon, 16);
    });

    const yearEl = document.getElementById('footerYear');
    if (yearEl) yearEl.textContent = new Date().getFullYear();
  }

  function setActiveNav(navKey) {
    document.querySelectorAll('[data-nav]').forEach((link) => {
      link.classList.toggle('active', link.dataset.nav === navKey);
    });
  }

  function closeNav() {
    header.classList.remove('nav-open');
    navToggle.setAttribute('aria-expanded', 'false');
  }

  /* ------------------------- beranda ------------------------- */

  function statCard(iconName, value, label, suffix) {
    return `
      <div class="stat-card">
        <span class="stat-icon">${icon(iconName, 22)}</span>
        <div>
          <div class="stat-value">${value}${suffix ? `<small>${suffix}</small>` : ''}</div>
          <div class="stat-label">${esc(label)}</div>
        </div>
      </div>`;
  }

  function homeView() {
    const { village, stats, news } = state.data;
    const featured = news[0];
    const list = news.slice(1, 4);
    const name = shortVillage(village.nama);

    const services = [
      {
        icon: 'shield',
        title: 'Helpdesk Verifikasi',
        text: 'Ajukan verifikasi data kependudukan, KK, atau bantuan sosial secara online.',
        href: '/helpdesk',
        cta: 'Buka layanan'
      },
      {
        icon: 'chart',
        title: 'Informasi Warga',
        text: 'Lihat jumlah penduduk, komposisi usia, pendidikan, dan sebaran per RT/RW.',
        href: '/warga',
        cta: 'Lihat data'
      },
      {
        icon: 'leaf',
        title: 'Profil Desa',
        text: 'Sejarah, visi misi, wilayah, struktur organisasi, dan fasilitas desa.',
        href: '/profil',
        cta: 'Kenali desa'
      },
      {
        icon: 'file-text',
        title: 'Cek Status Tiket',
        text: 'Pantau proses permohonan Anda dengan nomor tiket dan NIK terdaftar.',
        href: '/helpdesk#cek-status',
        cta: 'Cek status'
      }
    ];

    const potensi = [
      {
        img: '/assets/img/potensi-tani.svg',
        tag: 'Pertanian &amp; tambak',
        title: 'Tambak, sawah &amp; hortikultura',
        text: 'Hamparan tambak dan sawah di pesisir utara menjadi napas ekonomi desa, bersama hasil kebun dan olahan pangan warga.'
      },
      {
        img: '/assets/img/potensi-umkm.svg',
        tag: 'Ekonomi',
        title: 'UMKM &amp; olahan hasil laut',
        text: 'Terasi, kerupuk ikan, olahan bandeng, dan anyaman pandan dikerjakan warga lintas generasi.'
      },
      {
        img: '/assets/img/potensi-budaya.svg',
        tag: 'Budaya',
        title: 'Seni, tradisi, dan gotong royong',
        text: 'Festival pesisir, kirab hasil laut, dan kesenian tradisional terus dirawat bersama.'
      }
    ];

    return `
      <section class="hero">
        <div class="hero-media">
          <img src="${esc(photoOr(village.fotoHero, '/assets/img/hero.svg'))}" alt="Panorama Desa ${esc(name)}">
        </div>
        <div class="hero-overlay"></div>
        <div class="container">
          <div class="hero-content">
            <span class="hero-badge"><span class="pulse"></span>Website Resmi Pemerintah Desa</span>
            <h1>Desa ${esc(name)},<br><em>rumah untuk tumbuh bersama.</em></h1>
            <p class="hero-lead">${esc(village.tagline)} Dari layanan administrasi hingga kabar pembangunan, semuanya bisa diakses dari satu tempat.</p>
            <div class="hero-actions">
              <a href="/helpdesk" class="btn btn-amber btn-lg" data-link>${icon('shield', 18)} Ajukan Verifikasi Data</a>
              <a href="/profil" class="btn btn-glass btn-lg" data-link>Kenali Desa Kami ${icon('arrow-right', 18)}</a>
            </div>
            <div class="hero-meta">
              <span>${icon('map-pin', 16)} ${esc(village.alamat)}</span>
              <span>${icon('clock', 16)} ${esc(village.jamLayanan)}</span>
            </div>
          </div>
        </div>
      </section>

      <section class="stats-strip" aria-label="Ringkasan data desa">
        <div class="container stat-grid">
          ${statCard('users', num(stats.penduduk), 'Jiwa penduduk')}
          ${statCard('house', num(stats.kk), 'Kepala keluarga')}
          ${statCard('ruler', decimal(stats.luas), 'Luas wilayah', 'ha')}
          ${statCard('map', `${num(stats.rt)}<small style="font-size:1rem"> / ${num(stats.rw)}</small>`, 'RT / RW')}
        </div>
      </section>

      <section class="section">
        <div class="container split">
          <div class="split-media">
            <div class="media-frame">
              <img src="${esc(photoOr(village.fotoSekilas, '/assets/img/balai-desa.svg'))}" alt="Balai Desa ${esc(name)}" loading="lazy">
            </div>
            <div class="media-badge">
              <strong>Sejak 1901</strong>
              <span>Melayani dengan hati</span>
            </div>
          </div>
          <div class="split-body">
            <span class="eyebrow">Sekilas Desa</span>
            <h2>Desa kecil di tepi laut dengan cerita yang panjang.</h2>
            <p>${esc(village.pengantar)}</p>
            <ul class="check-list">
              <li>${icon('check', 16)} Pelayanan administrasi yang cepat, ramah, dan tanpa pungutan.</li>
              <li>${icon('check', 16)} Data warga yang tertata serta dapat diakses secara transparan.</li>
              <li>${icon('check', 16)} Perikanan, UMKM, dan budaya yang tumbuh berdampingan.</li>
            </ul>
            <a href="/profil" class="btn btn-outline" data-link>Selengkapnya tentang ${esc(name)} ${icon('arrow-right', 16)}</a>
          </div>
        </div>
      </section>

      <section class="section-sm">
        <div class="container">
          <div class="section-head quote-head">
            <span class="eyebrow">Sambutan Kepala Desa</span>
            <h2>Sapa dari kepala desa kami.</h2>
            <p>Sebuah sambutan untuk warga dan semua pihak yang bersama membangun Desa ${esc(name)}.</p>
          </div>
          <div class="quote-card">
            <div class="quote-media">
              <img src="${esc(photoOr(village.fotoSambutan, '/assets/img/balai-desa.svg'))}" alt="Foto sambutan kepala desa ${esc(name)}" loading="lazy">
            </div>
            <div class="quote-body">
              <div class="quote-mark" aria-hidden="true">“</div>
              <blockquote>${esc(village.sambutan)}</blockquote>
              <div class="quote-mark quote-mark-end" aria-hidden="true">”</div>
              <div class="quote-person">
                ${avatarMarkup(village.kepalaDesa, village.fotoKades)}
                <div>
                  <strong>${esc(village.kepalaDesa)}</strong>
                  <span>Kepala ${esc(village.nama)}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section class="section section-sand">
        <div class="container">
          <div class="section-head-row">
            <div class="section-head">
              <span class="eyebrow">Layanan Warga</span>
              <h2>Satu pintu untuk semua kebutuhan desa.</h2>
              <p>Pilih layanan yang Anda butuhkan. Semua proses dirancang sederhana agar warga tidak perlu bolak-balik ke kantor.</p>
            </div>
            <a href="/helpdesk" class="btn btn-outline" data-link>Pusat layanan ${icon('arrow-up-right', 16)}</a>
          </div>
          <div class="card-grid-4">
            ${services.map((s) => `
              <a class="service-card" href="${s.href}" data-link>
                <span class="service-icon">${icon(s.icon, 24)}</span>
                <h3>${esc(s.title)}</h3>
                <p>${esc(s.text)}</p>
                <span class="service-link">${esc(s.cta)} ${icon('arrow-right', 16)}</span>
              </a>`).join('')}
          </div>
        </div>
      </section>

      <section class="section">
        <div class="container">
          <div class="section-head-row">
            <div class="section-head">
              <span class="eyebrow">Potensi Desa</span>
              <h2>Yang kami rawat, yang kami banggakan.</h2>
              <p>Alam, usaha warga, dan tradisi adalah tiga pilar yang membuat ${esc(name)} terus tumbuh.</p>
            </div>
            <a href="/profil" class="text-link" data-link>Selengkapnya ${icon('arrow-right', 15)}</a>
          </div>
          <div class="potensi-grid">
            ${potensi.map((p) => `
              <article class="potensi-card">
                <div class="potensi-media">
                  <img src="${p.img}" alt="${esc(p.title)}" loading="lazy">
                </div>
                <div class="potensi-body">
                  <span class="chip">${esc(p.tag)}</span>
                  <h3>${esc(p.title)}</h3>
                  <p>${esc(p.text)}</p>
                </div>
              </article>`).join('')}
          </div>
        </div>
      </section>

      <section class="section section-sand">
        <div class="container">
          <div class="section-head-row">
            <div class="section-head">
              <span class="eyebrow">Kabar Desa</span>
              <h2>Berita &amp; pengumuman terbaru.</h2>
            </div>
            ${news.length > 4 ? `<a href="/profil" class="text-link" data-link>Semua berita ${icon('arrow-right', 15)}</a>` : ''}
          </div>
          <div class="news-layout">
            ${featured ? `
              <a class="feature-card" href="#berita-${esc(featured.id)}" data-news="${esc(featured.id)}">
                ${featured.image ? `<img class="feature-bg" src="${esc(featured.image)}" alt="">` : '<div class="feature-pattern"></div>'}
                <div class="feature-content">
                  <span class="chip">${esc(featured.category)}</span>
                  <h3>${esc(featured.title)}</h3>
                  <p>${esc(featured.excerpt)}</p>
                  <div class="feature-meta">
                    ${icon('calendar', 14)} ${formatDate(featured.date)}
                    <span aria-hidden="true">·</span>
                    ${icon('user', 14)} Pemerintah Desa
                  </div>
                </div>
              </a>` : `
              <div class="feature-card" style="align-items:center;justify-content:center;padding:2rem;text-align:center">
                <div class="feature-pattern"></div>
                <p>Belum ada berita yang dipublikasikan.</p>
              </div>`}
            <div class="news-list">
              <div class="news-list-head">
                <strong>Pengumuman lainnya</strong>
                ${icon('newspaper', 18)}
              </div>
              ${list.length ? list.map((item) => `
                <a class="news-item" href="#berita-${esc(item.id)}" data-news="${esc(item.id)}">
                  <div class="news-meta">
                    <span class="news-tag">${esc(item.category)}</span>
                    <span aria-hidden="true">·</span>
                    <span>${formatDate(item.date, true)}</span>
                  </div>
                  <h3>${esc(item.title)}</h3>
                </a>`).join('') : '<div class="empty-note">Belum ada pengumuman lain.</div>'}
            </div>
          </div>
        </div>
      </section>

      <section class="section-sm">
        <div class="container">
          <div class="cta-band">
            <div class="cta-grid">
              <div>
                <span class="chip chip-amber">Layanan warga</span>
                <h2 style="margin-top:1rem">Butuh verifikasi data?<br>Kami bantu dari sini.</h2>
                <p>Unggah dokumen pendukung, isi formulir singkat, lalu pantau status permohonan dengan nomor tiket. Tanpa antre, tanpa pungutan.</p>
                <div class="cta-actions">
                  <a href="/helpdesk" class="btn btn-white" data-link>${icon('upload', 17)} Ajukan permohonan</a>
                  <a href="/helpdesk#cek-status" class="btn btn-glass" data-link>Cek status tiket</a>
                </div>
              </div>
              <div class="contact-card">
                <h3>Kantor Desa ${esc(name)}</h3>
                <ul class="contact-list">
                  <li>${icon('map-pin', 17)}<span>${esc(village.alamat)}</span></li>
                  <li>${icon('phone', 17)}<a href="tel:${esc(String(village.telepon).replace(/[^\d+]/g, ''))}">${esc(village.telepon)}</a></li>
                  <li>${icon('mail', 17)}<a href="mailto:${esc(village.email)}">${esc(village.email)}</a></li>
                  ${tiktokMarkup(village)}
                  <li>${icon('clock', 17)}<span>${esc(village.jamLayanan)}</span></li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </section>`;
  }

  /* ------------------------- profil desa ------------------------- */

  function pageHero({ chip, title, desc }) {
    return `
      <section class="page-hero">
        <img class="page-hero-bg" src="/assets/img/hero.svg" alt="">
        <div class="container">
          <nav class="breadcrumb" aria-label="Breadcrumb">
            <a href="/" data-link>Beranda</a>
            ${icon('chevron-right', 12)}
            <span>${esc(title)}</span>
          </nav>
          ${chip ? `<span class="chip">${esc(chip)}</span>` : ''}
          <h1>${esc(title)}</h1>
          ${desc ? `<p>${esc(desc)}</p>` : ''}
        </div>
      </section>`;
  }

  function profilView() {
    const { village, stats, news } = state.data;
    const name = shortVillage(village.nama);
    const misi = (village.misi || []).map((m, i) => `
      <li><span class="num">${String(i + 1).padStart(2, '0')}</span><span>${esc(m)}</span></li>`).join('');

    const fasilitas = (village.fasilitas || []).map((f) => {
      const iconMap = { school: 'school', heart: 'heart', health: 'heart', mosque: 'mosque', field: 'field' };
      return `
        <div class="facility-card">
          <span class="facility-icon">${icon(iconMap[f.ikon] || 'house', 22)}</span>
          <div>
            <strong>${num(f.jumlah)}</strong>
            <span>${esc(f.nama)}</span>
          </div>
        </div>`;
    }).join('');

    const perangkat = Array.isArray(village.perangkat) && village.perangkat.length
      ? village.perangkat
      : [
          { jabatan: 'Sekretaris Desa', nama: 'Romelih HA.', tingkat: 1 },
          { jabatan: 'Kaur Tata Usaha & Umum', nama: 'Abdul Hakim Sani', tingkat: 2 },
          { jabatan: 'Kaur Keuangan', nama: 'Abdurrahman Hakim', tingkat: 2 },
          { jabatan: 'Kaur Perencanaan', nama: 'Yusuf', tingkat: 2 },
          { jabatan: 'Kasi Pemerintahan', nama: 'Ahmad', tingkat: 2 },
          { jabatan: 'Kasi Kesejahteraan', nama: 'Ahmad Gojali', tingkat: 2 },
          { jabatan: 'Kasi Pelayanan', nama: 'Purnomo Wiyanto Jaya, S.M.', tingkat: 2 },
          { jabatan: 'Kepala Dusun I', nama: 'Abdul Rozak', tingkat: 3 },
          { jabatan: 'Kepala Dusun II', nama: 'Syamsul Bahri', tingkat: 3 },
          { jabatan: 'Kepala Dusun III', nama: 'Heriyansah', tingkat: 3 },
          { jabatan: 'Kepala Dusun IV', nama: 'Surya', tingkat: 3 },
          { jabatan: 'Kepala Dusun V', nama: 'Rian Hadi Nur Hidayat', tingkat: 3 }
        ];
    const tingkat = [...new Set(perangkat.map((p) => Number(p.tingkat) || 1))].sort((a, b) => a - b);

    const kelompokBagan = (jabatan) => {
      const name = String(jabatan || '').toLowerCase();
      if (/^(kaur|kepala urusan)\b/.test(name)) return 'Kaur / Kepala Urusan';
      if (/^(kasi|kepala seksi)\b/.test(name)) return 'Kasi / Kepala Seksi';
      if (/^(kadus|kepala dusun)\b/.test(name)) return 'Kepala Dusun / Kadus';
      return '';
    };

    const orgCard = (p) => `
      <div class="org-card">
        ${avatarMarkup(p.nama, p.foto, 'org-avatar')}
        <strong>${esc(p.nama || '—')}</strong>
        <span>${esc(p.jabatan || '')}</span>
      </div>`;

    const orgLevel = (level) => {
      const people = perangkat.filter((p) => (Number(p.tingkat) || 1) === level);
      const groups = [];
      people.forEach((p) => {
        const key = kelompokBagan(p.jabatan);
        let group = groups.find((g) => g.key === key);
        if (!group) groups.push((group = { key, people: [] }));
        group.people.push(p);
      });
      if (!groups.some((g) => g.key)) return people.map(orgCard).join('');
      return groups.map((g) => `
        <div class="org-group">
          ${g.key ? `<span class="org-group-label">${esc(g.key)}</span>` : ''}
          <div class="org-group-row">${g.people.map(orgCard).join('')}</div>
        </div>`).join('');
    };

    const org = `
      <div class="org-chart">
        <div class="org-level">
          <div class="org-card leader">
            ${avatarMarkup(village.kepalaDesa, village.fotoKades, 'org-avatar')}
            <strong>${esc(village.kepalaDesa)}</strong>
            <span>Kepala Desa</span>
          </div>
        </div>
        ${tingkat.map((level) => `
          <div class="org-level">
            ${orgLevel(level)}
          </div>`).join('')}
      </div>`;

    const peta = village.peta || {};
    const mapCard = (key, title, address) => {
      const item = peta[key] || {};
      const embed = String(item.embed || '');
      const link = String(item.link || '');
      return `
        <article class="map-card">
          <div class="map-frame">
            ${embed
              ? `<iframe src="${esc(embed)}" title="Peta ${esc(title)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe>`
              : `<div class="map-empty">${icon('map-pin', 26)}<span>Peta belum diatur.</span></div>`}
          </div>
          <div class="map-body">
            <span class="map-icon">${icon('map-pin', 18)}</span>
            <div class="map-copy">
              <strong>${esc(title)}</strong>
              <span>${esc(address)}</span>
            </div>
            ${link ? `<a class="text-link map-link" href="${esc(link)}" target="_blank" rel="noopener">Buka di Google Maps ${icon('arrow-up-right', 14)}</a>` : ''}
          </div>
        </article>`;
    };

    return `
      ${pageHero({
        chip: 'Tentang Kami',
        title: `Profil ${village.nama}`,
        desc: `${village.tagline} Mengenal sejarah, arah pembangunan, dan wajah pemerintahan desa yang melayani warga setiap hari.`
      })}

      <section class="section">
        <div class="container profil-intro">
          <div>
            <span class="eyebrow">Sekilas ${esc(name)}</span>
            <h2>Desa yang tumbuh dari tambak, laut, dan kerja bersama.</h2>
            <div class="prose">
              <p>${esc(village.pengantar)}</p>
              <p>${esc(village.alamat)}. Wilayah ini berada pada ketinggian ${esc(village.ketinggian)}, sekitar ${esc(village.jarakKecamatan)} dari pusat Kecamatan ${esc(village.kecamatan)}.</p>
            </div>
          </div>
          <div class="stat-mini-grid">
            <div class="stat-mini"><strong>${num(stats.penduduk)}</strong><span>Jiwa penduduk</span></div>
            <div class="stat-mini"><strong>${num(stats.kk)}</strong><span>Kepala keluarga</span></div>
            <div class="stat-mini"><strong>${decimal(stats.luas)} ha</strong><span>Luas wilayah</span></div>
            <div class="stat-mini"><strong>${num(stats.rt)} / ${num(stats.rw)}</strong><span>RT / RW</span></div>
          </div>
        </div>
      </section>

      <section class="section section-sand">
        <div class="container profil-intro">
          <div>
            <span class="eyebrow">Sejarah Desa</span>
            <h2 style="font-family:var(--font-display);font-size:clamp(1.9rem,3vw,2.5rem);line-height:1.12;margin:.9rem 0 1.2rem;font-weight:600">Jejak panjang sebuah permukiman.</h2>
            <div class="prose">${paragraphs(village.sejarah)}</div>
          </div>
          <div>
            <div class="timeline">
              <div class="timeline-item">
                <strong>1901</strong>
                <p>Kawasan dibuka oleh para nelayan dan mulai terbentuk permukiman pertama di pesisir.</p>
              </div>
              <div class="timeline-item">
                <strong>1979</strong>
                <p>Wilayah ditata sebagai desa definitif dengan pusat pemerintahan di Dusun Krajan.</p>
              </div>
              <div class="timeline-item">
                <strong>2007</strong>
                <p>Pemekaran dusun dan penataan layanan dasar bagi warga di tiga wilayah.</p>
              </div>
              <div class="timeline-item">
                <strong>2026</strong>
                <p>Digitalisasi layanan desa: helpdesk verifikasi data dan informasi warga daring.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section class="section">
        <div class="container">
          <div class="visi-card">
            <span class="eyebrow">Visi &amp; Misi</span>
            <blockquote>“${esc(village.visi)}”</blockquote>
            <ul class="misi-list">${misi || '<li>Misi desa belum diisi.</li>'}</ul>
          </div>
        </div>
      </section>

      <section class="section-sm">
        <div class="container">
          <div class="section-head">
            <span class="eyebrow">Geografi</span>
            <h2>Batas dan letak wilayah.</h2>
            <p>${esc(village.nama)} berada di Kecamatan ${esc(village.kecamatan)}, Kabupaten ${esc(village.kabupaten)}. Berikut batas wilayah desa menurut arah mata angin.</p>
          </div>
          <div class="geo-grid">
            <div class="geo-card"><span>Sebelah Utara</span><strong>${esc(village.batas?.utara || '—')}</strong></div>
            <div class="geo-card"><span>Sebelah Selatan</span><strong>${esc(village.batas?.selatan || '—')}</strong></div>
            <div class="geo-card"><span>Sebelah Timur</span><strong>${esc(village.batas?.timur || '—')}</strong></div>
            <div class="geo-card"><span>Sebelah Barat</span><strong>${esc(village.batas?.barat || '—')}</strong></div>
          </div>
          <div class="geo-extra">
            <span>Luas wilayah <strong>${decimal(stats.luas)} hektare</strong></span>
            <span>Ketinggian <strong>${esc(village.ketinggian)}</strong></span>
            <span>Jarak ke kecamatan <strong>${esc(village.jarakKecamatan)}</strong></span>
            <span>Kode pos <strong>${esc(village.kodePos)}</strong></span>
          </div>
        </div>
      </section>

      <section class="section" id="peta">
        <div class="container">
          <div class="section-head">
            <span class="eyebrow">Peta Lokasi</span>
            <h2>Kantor desa dan wilayah kami.</h2>
            <p>Gunakan peta berikut untuk menemukan kantor desa atau melihat letak wilayah ${esc(village.nama)}.</p>
          </div>
          <div class="map-grid">
            ${mapCard('kantor', `Kantor Desa ${name}`, village.alamat)}
            ${mapCard('wilayah', `Wilayah Desa ${name}`, `Kecamatan ${village.kecamatan}, Kabupaten ${village.kabupaten}`)}
          </div>
        </div>
      </section>

      <section class="section section-sand">
        <div class="container">
          <div class="section-head">
            <span class="eyebrow">Pemerintahan</span>
            <h2>Struktur organisasi desa.</h2>
            <p>Perangkat desa bekerja bersama Badan Permusyawaratan Desa dan lembaga kemasyarakatan untuk memastikan layanan berjalan baik.</p>
            ${village.periode ? `<span class="chip org-periode">Periode ${esc(village.periode)}</span>` : ''}
          </div>
          ${org}
        </div>
      </section>

      <section class="section">
        <div class="container">
          <div class="section-head">
            <span class="eyebrow">Fasilitas Umum</span>
            <h2>Sarana yang menopang kehidupan warga.</h2>
          </div>
          <div class="facility-grid">${fasilitas}</div>
        </div>
      </section>

      <section class="section section-sand" id="berita">
        <div class="container">
          <div class="section-head-row">
            <div class="section-head">
              <span class="eyebrow">Kabar Desa</span>
              <h2>Berita &amp; pengumuman.</h2>
              <p>Ikuti kegiatan, pembangunan, dan informasi layanan terbaru dari pemerintah desa.</p>
            </div>
          </div>
          <div class="news-list news-archive">
            <div class="news-list-head">
              <strong>Arsip berita desa</strong>
              ${icon('newspaper', 18)}
            </div>
            ${news.length ? news.map((item) => `
              <a class="news-item" href="#berita-${esc(item.id)}" data-news="${esc(item.id)}">
                <div class="news-meta">
                  <span class="news-tag">${esc(item.category)}</span>
                  <span aria-hidden="true">·</span>
                  <span>${formatDate(item.date, true)}</span>
                </div>
                <h3>${esc(item.title)}</h3>
              </a>`).join('') : '<div class="empty-note">Belum ada berita yang dipublikasikan.</div>'}
          </div>
        </div>
      </section>

      <section class="section-sm">
        <div class="container">
          <div class="cta-band">
            <div class="cta-grid">
              <div>
                <h2>Mengenal desa, terlibat untuk kemajuan.</h2>
                <p>Punya pertanyaan tentang pemerintahan desa, data warga, atau layanan publik? Tim kami siap membantu.</p>
                <div class="cta-actions">
                  <a href="/helpdesk" class="btn btn-white" data-link>Hubungi helpdesk</a>
                  <a href="/warga" class="btn btn-glass" data-link>Lihat data warga</a>
                </div>
              </div>
              <div class="contact-card">
                <h3>Kontak Pemerintah Desa</h3>
                <ul class="contact-list">
                  <li>${icon('phone', 17)}<a href="tel:${esc(String(village.telepon).replace(/[^\d+]/g, ''))}">${esc(village.telepon)}</a></li>
                  <li>${icon('mail', 17)}<a href="mailto:${esc(village.email)}">${esc(village.email)}</a></li>
                  ${tiktokMarkup(village)}
                  <li>${icon('clock', 17)}<span>${esc(village.jamLayanan)}</span></li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </section>`;
  }

  /* ------------------------- info warga ------------------------- */

  function barList(items, accent) {
    const list = Array.isArray(items) ? items : [];
    const max = Math.max(...list.map((i) => Number(i.value) || 0), 1);
    return `
      <div class="bars">
        ${list.map((item) => {
          const width = Math.max(((Number(item.value) || 0) / max) * 100, 1.5);
          return `
            <div class="bar-row">
              <div class="bar-top">
                <span>${esc(item.label)}</span>
                <strong>${num(item.value)}</strong>
              </div>
              <div class="bar-track">
                <div class="bar-fill ${accent ? 'amber' : ''}" style="width:${width}%"></div>
              </div>
            </div>`;
        }).join('')}
      </div>`;
  }

  function wargaView() {
    const { village, stats, meta } = state.data;
    const total = Math.max(Number(stats.penduduk) || 0, Number(stats.lakiLaki) + Number(stats.perempuan) || 0);
    const malePct = percent(stats.lakiLaki, (Number(stats.lakiLaki) || 0) + (Number(stats.perempuan) || 0));
    const femalePct = Math.round((100 - malePct) * 10) / 10;
    const donutBg = total
      ? `conic-gradient(var(--blue-600) 0 ${malePct}%, var(--amber) ${malePct}% 100%)`
      : 'var(--sand)';
    const dusun = Array.isArray(stats.dusun) ? stats.dusun : [];
    const updated = meta?.updatedAt ? formatDate(meta.updatedAt) : formatDate(new Date());

    const summary = [
      ['users', num(stats.penduduk), 'Jiwa', 'Total penduduk terdaftar'],
      ['house', num(stats.kk), 'KK', 'Kepala keluarga'],
      ['user', num(stats.lakiLaki), 'Jiwa', 'Penduduk laki-laki'],
      ['user', num(stats.perempuan), 'Jiwa', 'Penduduk perempuan']
    ];

    return `
      ${pageHero({
        chip: 'Data Kependudukan',
        title: 'Informasi Warga Desa',
        desc: `Gambaran jumlah dan komposisi penduduk ${village.nama}. Data diperbarui secara berkala oleh pemerintah desa.`
      })}

      <section class="section-sm">
        <div class="container">
          <div class="summary-grid">
            ${summary.map(([ic, value, suffix, label]) => `
              <div class="summary-card">
                <div class="summary-top"><span>${esc(label)}</span>${icon(ic, 18)}</div>
                <strong>${value}<small>${suffix}</small></strong>
                <p>${esc(label)}</p>
              </div>`).join('')}
          </div>

          <div class="chart-grid">
            <div class="panel">
              <div class="panel-head">
                <div><h3>Komposisi jenis kelamin</h3><p>Perbandingan penduduk laki-laki dan perempuan</p></div>
                ${icon('users', 18)}
              </div>
              <div class="donut-wrap">
                <div class="donut" style="background:${donutBg}" role="img" aria-label="Laki-laki ${malePct} persen, perempuan ${femalePct} persen">
                  <div class="donut-center">
                    <strong>${num(total)}</strong>
                    <span>jiwa</span>
                  </div>
                </div>
                <ul class="legend">
                  <li><span class="swatch" style="background:var(--blue-600)"></span><span>Laki-laki</span><strong>${num(stats.lakiLaki)} · ${malePct}%</strong></li>
                  <li><span class="swatch" style="background:var(--amber)"></span><span>Perempuan</span><strong>${num(stats.perempuan)} · ${femalePct}%</strong></li>
                </ul>
              </div>
            </div>

            <div class="panel">
              <div class="panel-head">
                <div><h3>Kelompok usia</h3><p>Sebaran penduduk menurut usia</p></div>
                ${icon('chart', 18)}
              </div>
              ${barList(stats.usia)}
            </div>

            <div class="panel">
              <div class="panel-head">
                <div><h3>Tingkat pendidikan</h3><p>Pendidikan terakhir penduduk</p></div>
                ${icon('school', 18)}
              </div>
              ${barList(stats.pendidikan, true)}
            </div>

            <div class="panel">
              <div class="panel-head">
                <div><h3>Mata pencaharian</h3><p>Pekerjaan utama warga desa</p></div>
                ${icon('leaf', 18)}
              </div>
              ${barList(stats.pekerjaan, true)}
            </div>
          </div>

          <div class="panel" style="margin-top:1.3rem">
            <div class="panel-head">
              <div><h3>Sebaran penduduk per RT/RW</h3><p>Jumlah jiwa dan kepala keluarga di setiap wilayah</p></div>
              ${icon('map-pin', 18)}
            </div>
            <div class="table-wrap">
              <table class="data-table">
                <thead>
                  <tr><th>RT / RW</th><th class="num">Penduduk</th><th class="num">KK</th><th>Proporsi</th></tr>
                </thead>
                <tbody>
                  ${dusun.length ? dusun.map((d) => {
                    const share = percent(d.penduduk, stats.penduduk);
                    return `<tr>
                      <td><strong>${esc(d.nama)}</strong></td>
                      <td class="num">${num(d.penduduk)}</td>
                      <td class="num">${num(d.kk)}</td>
                      <td>
                        <span class="share-bar">
                          <span class="bar-track"><span class="bar-fill" style="display:block;width:${Math.max(share, 1)}%"></span></span>
                          <small>${share}%</small>
                        </span>
                      </td>
                    </tr>`;
                  }).join('') : '<tr><td colspan="4" class="empty-note">Data RT/RW belum tersedia.</td></tr>'}
                </tbody>
              </table>
            </div>
            <div class="data-note">
              ${icon('info', 18)}
              <span>Data bersumber dari basis data kependudukan desa dan diperbarui pada <strong>${esc(updated)}</strong>. Angka dapat berubah setelah pemutakhiran berkala.</span>
            </div>
          </div>

          <div class="cta-band" style="margin-top:2rem">
            <div class="cta-grid">
              <div>
                <h2>Data Anda perlu diperbarui?</h2>
                <p>Ajukan verifikasi data kependudukan melalui helpdesk. Lampirkan KTP, KK, atau dokumen pendukung lain bila diperlukan.</p>
                <div class="cta-actions">
                  <a href="/helpdesk" class="btn btn-white" data-link>Ajukan verifikasi data</a>
                  <a href="/helpdesk#cek-status" class="btn btn-glass" data-link>Cek status tiket</a>
                </div>
              </div>
              <div class="contact-card">
                <h3>Butuh bantuan?</h3>
                <ul class="contact-list">
                  <li>${icon('phone', 17)}<a href="tel:${esc(String(village.telepon).replace(/[^\d+]/g, ''))}">${esc(village.telepon)}</a></li>
                  <li>${icon('mail', 17)}<a href="mailto:${esc(village.email)}">${esc(village.email)}</a></li>
                  ${tiktokMarkup(village)}
                  <li>${icon('clock', 17)}<span>${esc(village.jamLayanan)}</span></li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </section>`;
  }

  /* ------------------------- helpdesk ------------------------- */

  function helpdeskView() {
    const { village } = state.data;
    return `
      ${pageHero({
        chip: 'Layanan Warga',
        title: 'Helpdesk & Verifikasi Data',
        desc: 'Sampaikan kebutuhan verifikasi data Anda secara online. Lengkapi formulir, unggah dokumen pendukung, lalu simpan nomor tiket untuk memantau prosesnya.'
      })}

      <section class="section">
        <div class="container helpdesk-grid">
          <div class="helpdesk-info">
            <span class="eyebrow">Cara mengajukan</span>
            <h2>Satu pintu untuk kebutuhan data kependudukan.</h2>
            <p>Petugas desa akan memeriksa permohonan Anda dan menghubungi melalui nomor WhatsApp yang dicantumkan. Notifikasi saat dokumen selesai dikirim ke email yang Anda daftarkan. Pastikan data yang diisi sesuai dokumen resmi.</p>

            <div class="steps">
              <div class="step">
                <span class="step-num">1</span>
                <div><strong>Isi formulir &amp; unggah dokumen</strong><p>Sertakan NIK, nomor WhatsApp aktif, email, alamat, dan dokumen pendukung (opsional).</p></div>
              </div>
              <div class="step">
                <span class="step-num">2</span>
                <div><strong>Petugas melakukan verifikasi</strong><p>Permohonan dicek maksimal 3 hari kerja. Bila ada kekurangan, petugas akan menghubungi Anda.</p></div>
              </div>
              <div class="step">
                <span class="step-num">3</span>
                <div><strong>Pantau status &amp; ambil hasil</strong><p>Gunakan nomor tiket untuk memantau. Hasil dapat diambil di kantor desa atau dikirim sesuai kebutuhan.</p></div>
              </div>
            </div>

            <div class="info-box">
              <h3>${icon('file-text', 17)} Dokumen yang sebaiknya disiapkan</h3>
              <ul>
                <li>KTP dan Kartu Keluarga (KK) terbaru</li>
                <li>Dokumen pendukung sesuai jenis layanan (akta, surat RT/RW, dsb.)</li>
                <li>Surat pengantar dari RT/RW untuk perubahan data tertentu</li>
              </ul>
            </div>

            <div class="service-hours">
              ${icon('clock', 17)}
              <span>Layanan kantor desa: <strong>${esc(village.jamLayanan)}</strong><br>Permohonan daring dapat dikirim kapan saja.</span>
            </div>
          </div>

          <div class="form-card" id="formCard">
            <div class="form-card-head">
              <h2>Formulir permohonan</h2>
              <p>Kolom bertanda <span style="color:var(--clay)">*</span> wajib diisi. Data Anda hanya digunakan untuk keperluan layanan desa.</p>
            </div>

            <div class="form-alert" id="formAlert" role="alert">
              ${icon('alert', 17)} <span id="formAlertText"></span>
            </div>

            <form id="helpdeskForm" novalidate>
              <div class="form-grid">
                <div class="field">
                  <label for="nama">Nama lengkap <span class="req">*</span></label>
                  <input type="text" id="nama" name="nama" maxlength="80" autocomplete="name" placeholder="Sesuai KTP" required>
                </div>
                <div class="field">
                  <label for="nik">NIK (16 digit) <span class="req">*</span></label>
                  <input type="text" id="nik" name="nik" inputmode="numeric" maxlength="16" placeholder="3201xxxxxxxxxxxx" required>
                </div>
                <div class="field">
                  <label for="telepon">Nomor WhatsApp <span class="req">*</span></label>
                  <input type="tel" id="telepon" name="telepon" inputmode="tel" maxlength="16" placeholder="08xxxxxxxxxx" autocomplete="tel" required>
                </div>
                <div class="field">
                  <label for="email">Email <span class="req">*</span></label>
                  <input type="email" id="email" name="email" maxlength="120" autocomplete="email" placeholder="nama@email.com" required>
                  <span class="hint">Dipakai untuk mengirim notifikasi saat dokumen Anda selesai.</span>
                </div>
                <div class="field">
                  <label for="jenis">Jenis layanan <span class="req">*</span></label>
                  <select id="jenis" name="jenis" required>
                    <option value="">Pilih jenis layanan</option>
                    ${JENIS_LAYANAN.map((j) => `<option value="${esc(j)}">${esc(j)}</option>`).join('')}
                  </select>
                </div>
                <div class="field full">
                  <label for="alamat">Alamat lengkap <span class="req">*</span></label>
                  <input type="text" id="alamat" name="alamat" maxlength="200" placeholder="Contoh: RT 03 / RW 01, Dusun Krajan" required>
                </div>
                <div class="field full">
                  <label for="pesan">Detail kebutuhan <span class="req">*</span></label>
                  <textarea id="pesan" name="pesan" maxlength="1000" placeholder="Ceritakan data yang perlu diverifikasi atau diubah, beserta alasannya." required></textarea>
                  <span class="hint">Minimal 10 karakter. Jangan mencantumkan kata sandi atau data sensitif yang tidak diperlukan.</span>
                </div>
                <div class="field full">
                  <label>Dokumen pendukung <span style="font-weight:500;color:var(--muted)">(opsional)</span></label>
                  <label class="dropzone" id="dropzone" for="dokumen">
                    <span id="dropIcon">${icon('upload', 22)}</span>
                    <strong id="dropTitle">Klik atau seret berkas ke sini</strong>
                    <span id="dropHint">JPG, PNG, WEBP, atau PDF · maksimal 5 MB</span>
                    <span class="file-name" id="fileName" hidden></span>
                    <input type="file" id="dokumen" name="dokumen" accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf">
                  </label>
                </div>
                <div class="field full">
                  <label class="checkbox-row" for="setuju">
                    <input type="checkbox" id="setuju" name="setuju" value="true" required>
                    <span>Saya menyetujui data yang saya kirimkan digunakan oleh Pemerintah ${esc(village.nama)} untuk keperluan verifikasi dan pelayanan, serta menyatakan bahwa data yang diisi benar.</span>
                  </label>
                </div>
                <div class="field full">
                  <button type="submit" class="btn btn-primary btn-lg btn-block" id="submitBtn">${icon('send', 18)} Kirim permohonan</button>
                  <p class="form-note">Setelah terkirim, Anda akan menerima nomor tiket. Simpan nomor tersebut untuk mengecek status.</p>
                </div>
              </div>
            </form>

            <div class="success-card" id="helpdeskSuccess" aria-live="polite">
              <div class="success-icon">${icon('check-circle', 30)}</div>
              <h3>Permohonan terkirim!</h3>
              <p>Terima kasih. Petugas desa akan memverifikasi permohonan Anda. Notifikasi dokumen selesai akan dikirim ke email yang Anda daftarkan. Simpan nomor tiket berikut:</p>
              <div class="ticket-box">
                <strong id="ticketNumber">HD-2026-0000</strong>
                <button type="button" class="icon-btn" id="copyTicket" aria-label="Salin nomor tiket">${icon('copy', 16)}</button>
              </div>
              <p style="margin-bottom:1.2rem">Anda dapat memantau status menggunakan nomor tiket dan 4 digit terakhir NIK pada bagian <em>Cek status permohonan</em> di bawah.</p>
              <button type="button" class="btn btn-outline" id="newRequest">Buat permohonan baru</button>
            </div>
          </div>
        </div>
      </section>

      <section class="section-sm" id="cek-status" style="padding-top:0">
        <div class="container">
          <div class="tracking-card">
            <div class="section-head" style="margin-bottom:1.6rem">
              <span class="eyebrow">Pantau permohonan</span>
              <h2 style="font-size:clamp(1.6rem,2.6vw,2.1rem)">Cek status tiket Anda.</h2>
              <p>Masukkan nomor tiket dan 4 digit terakhir NIK yang digunakan saat mengajukan permohonan.</p>
            </div>
            <form id="trackForm" class="track-grid" novalidate>
              <div class="field">
                <label for="trackTicket">Nomor tiket <span class="req">*</span></label>
                <input type="text" id="trackTicket" placeholder="HD-2026-0001" autocomplete="off" required>
              </div>
              <div class="field">
                <label for="trackNik">4 digit terakhir NIK <span class="req">*</span></label>
                <input type="text" id="trackNik" inputmode="numeric" maxlength="4" placeholder="0001" autocomplete="off" required>
              </div>
              <button type="submit" class="btn btn-primary" id="trackBtn">${icon('search', 17)} Cek status</button>
            </form>
            <div class="track-result" id="trackResult"></div>
          </div>
        </div>
      </section>`;
  }

  function trackResultView(data) {
    const status = STATUS[data.status] || STATUS.baru;
    const order = ['baru', 'diproses', 'selesai'];
    const doneCount = { baru: 1, diproses: 2, selesai: 3, ditolak: 3 }[data.status] || 1;
    const steps = ['Permohonan diajukan', 'Diverifikasi petugas', data.status === 'ditolak' ? 'Permohonan ditolak' : 'Permohonan selesai'];

    return `
      <div class="track-meta">
        <span class="status-pill ${status.cls}">${esc(status.label)}</span>
        <span>Tiket <strong>${esc(data.ticket)}</strong></span>
        <span>Pemohon <strong>${esc(data.nama)}</strong></span>
        <span>Layanan <strong>${esc(data.jenis)}</strong></span>
        <span>Diajukan <strong>${formatDate(data.createdAt)}</strong></span>
      </div>
      <div class="status-timeline">
        ${steps.map((step, index) => `
          <div class="status-step ${index < doneCount ? 'done' : ''}">
            <strong>${esc(step)}</strong><br>
            <span>${index === 0 ? formatDate(data.createdAt) : index === doneCount - 1 ? formatDate(data.updatedAt) : '—'}</span>
          </div>`).join('')}
      </div>
      ${data.hasHasil && data.hasilUrl ? `<div class="track-note" style="margin-top:1rem"><strong>Dokumen penyelesaian siap diunduh</strong><span>${esc(data.hasilName || 'Dokumen hasil verifikasi')}</span><br><a class="btn btn-outline btn-sm" href="${esc(data.hasilUrl)}" style="margin-top:.6rem">Unduh dokumen</a>${data.notifiedAt ? `<br><span style="font-size:.72rem">Notifikasi email dikirim: ${formatDate(data.notifiedAt)}</span>` : ''}</div>` : ''}
      ${data.note ? `<div class="track-note" style="margin-top:1rem"><strong>Catatan petugas</strong>${esc(data.note)}</div>` : ''}
      <p style="margin-top:1rem;font-size:.78rem;color:var(--muted)">Terakhir diperbarui: ${formatDate(data.updatedAt)}</p>`;
  }

  /* ------------------------- artikel ------------------------- */

  function openArticle(id) {
    if (!state.data) return;
    const item = state.data.news.find((n) => n.id === id);
    if (!item || !dialog) return;
    const content = document.getElementById('articleContent');
    content.innerHTML = `
      <button type="button" class="article-close" data-close aria-label="Tutup artikel">${icon('close', 18)}</button>
      <span class="chip">${esc(item.category)}</span>
      <h2 id="articleTitle">${esc(item.title)}</h2>
      <div class="article-meta">
        <span style="display:inline-flex;align-items:center;gap:.35rem">${icon('calendar', 14)} ${formatDate(item.date)}</span>
        <span style="display:inline-flex;align-items:center;gap:.35rem">${icon('user', 14)} Pemerintah Desa</span>
        ${item.pinned ? `<span style="display:inline-flex;align-items:center;gap:.35rem">${icon('sparkles', 14)} Disematkan</span>` : ''}
      </div>
      ${item.image ? `<img class="article-image" src="${esc(item.image)}" alt="">` : ''}
      <div class="article-body">${paragraphs(item.body)}</div>`;
    dialog.showModal();
    document.body.style.overflow = 'hidden';
  }

  if (dialog) {
    dialog.addEventListener('close', () => {
      document.body.style.overflow = '';
    });
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) dialog.close();
    });
  }

  /* ------------------------- interaksi helpdesk ------------------------- */

  function setFormAlert(message) {
    const box = document.getElementById('formAlert');
    const text = document.getElementById('formAlertText');
    if (!box || !text) return;
    if (message) {
      text.textContent = message;
      box.classList.add('show');
      box.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else {
      box.classList.remove('show');
    }
  }

  function bindHelpdesk() {
    const form = document.getElementById('helpdeskForm');
    if (!form) return;

    const fileInput = document.getElementById('dokumen');
    const dropzone = document.getElementById('dropzone');
    const dropTitle = document.getElementById('dropTitle');
    const dropHint = document.getElementById('dropHint');
    const fileName = document.getElementById('fileName');
    const submitBtn = document.getElementById('submitBtn');
    const success = document.getElementById('helpdeskSuccess');
    const formHead = form.closest('.form-card')?.querySelector('.form-card-head');
    const newRequest = document.getElementById('newRequest');
    const trackTicket = document.getElementById('trackTicket');

    const MAX = 5 * 1024 * 1024;

    function resetDropzone() {
      if (!dropzone) return;
      dropzone.classList.remove('has-file');
      dropTitle.textContent = 'Klik atau seret berkas ke sini';
      dropHint.hidden = false;
      fileName.hidden = true;
      fileName.textContent = '';
    }

    function checkFile() {
      const file = fileInput.files && fileInput.files[0];
      if (!file) {
        resetDropzone();
        return true;
      }
      const allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
      if (!allowed.includes(file.type)) {
        setFormAlert('Format berkas harus JPG, PNG, WEBP, atau PDF.');
        fileInput.value = '';
        resetDropzone();
        return false;
      }
      if (file.size > MAX) {
        setFormAlert('Ukuran berkas melebihi 5 MB. Silakan pilih berkas yang lebih kecil.');
        fileInput.value = '';
        resetDropzone();
        return false;
      }
      setFormAlert('');
      dropzone.classList.add('has-file');
      dropTitle.textContent = 'Berkas siap diunggah';
      dropHint.hidden = true;
      fileName.hidden = false;
      fileName.innerHTML = `${icon('paperclip', 14)} ${esc(file.name)} · ${(file.size / 1024 / 1024).toFixed(2).replace('.', ',')} MB`;
      return true;
    }

    if (fileInput) {
      fileInput.addEventListener('change', checkFile);

      ['dragenter', 'dragover'].forEach((type) => {
        dropzone.addEventListener(type, (event) => {
          event.preventDefault();
          dropzone.classList.add('dragover');
        });
      });
      ['dragleave', 'drop'].forEach((type) => {
        dropzone.addEventListener(type, (event) => {
          event.preventDefault();
          dropzone.classList.remove('dragover');
        });
      });
      dropzone.addEventListener('drop', (event) => {
        if (event.dataTransfer?.files?.length) {
          fileInput.files = event.dataTransfer.files;
          checkFile();
        }
      });
    }

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      setFormAlert('');

      const nama = form.nama.value.trim();
      const nik = form.nik.value.replace(/\D/g, '');
      const telepon = form.telepon.value.replace(/\D/g, '');
      const email = form.email.value.trim();
      const alamat = form.alamat.value.trim();
      const jenis = form.jenis.value;
      const pesan = form.pesan.value.trim();
      const setuju = form.setuju.checked;

      if (nama.length < 3) return setFormAlert('Nama lengkap minimal 3 karakter.');
      if (nik.length !== 16) return setFormAlert('NIK harus terdiri dari 16 digit angka.');
      if (telepon.length < 9 || telepon.length > 15) return setFormAlert('Nomor WhatsApp tidak valid.');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setFormAlert('Alamat email tidak valid.');
      if (!alamat) return setFormAlert('Alamat lengkap wajib diisi.');
      if (!jenis) return setFormAlert('Pilih jenis layanan terlebih dahulu.');
      if (pesan.length < 10) return setFormAlert('Detail kebutuhan minimal 10 karakter.');
      if (!setuju) return setFormAlert('Centang persetujuan penggunaan data untuk melanjutkan.');
      if (!checkFile()) return;

      submitBtn.disabled = true;
      const original = submitBtn.innerHTML;

      try {
        const selectedFile = fileInput?.files && fileInput.files[0];
        let uploaded = null;

        if (selectedFile) {
          submitBtn.innerHTML = 'Mengunggah berkas…';
          uploaded = await uploadToCloudinary(selectedFile, 'helpdesk');
        }

        submitBtn.innerHTML = 'Mengirim permohonan…';

        let response;
        if (uploaded) {
          response = await fetch('/api/helpdesk', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              nama,
              nik,
              telepon,
              email,
              alamat,
              jenis,
              pesan,
              setuju,
              file: uploaded
            })
          });
        } else {
          const body = new FormData(form);
          body.set('setuju', setuju ? 'true' : 'false');
          response = await fetch('/api/helpdesk', { method: 'POST', body });
        }

        const result = await response.json().catch(() => ({}));

        if (!response.ok) {
          throw new Error(result.error || 'Permohonan gagal dikirim. Silakan coba lagi.');
        }

        document.getElementById('ticketNumber').textContent = result.ticket;
        if (trackTicket) trackTicket.value = result.ticket;
        form.style.display = 'none';
        if (formHead) formHead.style.display = 'none';
        success.classList.add('show');
        success.scrollIntoView({ behavior: 'smooth', block: 'center' });
        showToast('Permohonan berhasil dikirim.');
      } catch (error) {
        setFormAlert(error.message || 'Terjadi kesalahan. Coba lagi beberapa saat.');
      } finally {
        submitBtn.disabled = false;
        submitBtn.innerHTML = original;
      }
    });

    if (newRequest) {
      newRequest.addEventListener('click', () => {
        form.reset();
        resetDropzone();
        form.style.display = '';
        if (formHead) formHead.style.display = '';
        success.classList.remove('show');
        form.scrollIntoView({ behavior: 'smooth', block: 'start' });
        showToast('Formulir baru siap diisi.');
      });
    }

    const copyBtn = document.getElementById('copyTicket');
    if (copyBtn) {
      copyBtn.addEventListener('click', async () => {
        const ticket = document.getElementById('ticketNumber').textContent.trim();
        try {
          await navigator.clipboard.writeText(ticket);
          showToast(`Nomor tiket ${ticket} disalin.`);
        } catch {
          showToast('Salin manual nomor tiket: ' + ticket);
        }
      });
    }

    const trackForm = document.getElementById('trackForm');
    if (trackForm) {
      trackForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        const ticket = document.getElementById('trackTicket').value.trim().toUpperCase();
        const nik = document.getElementById('trackNik').value.replace(/\D/g, '');
        const resultBox = document.getElementById('trackResult');
        const trackBtn = document.getElementById('trackBtn');

        if (!ticket || nik.length !== 4) {
          resultBox.innerHTML = `<div class="form-alert show" style="margin-top:1.2rem">${icon('alert', 17)} Isi nomor tiket dan 4 digit terakhir NIK.</div>`;
          return;
        }

        trackBtn.disabled = true;
        const original = trackBtn.innerHTML;
        trackBtn.innerHTML = 'Mencari…';

        try {
          const response = await fetch(`/api/helpdesk/track?ticket=${encodeURIComponent(ticket)}&nik=${encodeURIComponent(nik)}`);
          const data = await response.json().catch(() => ({}));
          if (!response.ok) {
            throw new Error(data.error || 'Permohonan tidak ditemukan.');
          }
          state.lastTracked = data;
          resultBox.innerHTML = trackResultView(data);
        } catch (error) {
          resultBox.innerHTML = `<div class="form-alert show" style="margin-top:1.2rem">${icon('alert', 17)} ${esc(error.message)}</div>`;
        } finally {
          trackBtn.disabled = false;
          trackBtn.innerHTML = original;
        }
      });
    }
  }

  /* ------------------------- render & router ------------------------- */

  function setTitle(routeTitle) {
    const village = state.data?.village;
    document.title = routeTitle === 'Beranda'
      ? `Website Resmi ${village.nama} — Kec. ${village.kecamatan}, ${village.kabupaten}`
      : `${routeTitle} — ${village.nama}`;
  }

  function scrollToHash(hash) {
    if (!hash) return;
    const target = document.querySelector(hash);
    if (target) {
      const top = target.getBoundingClientRect().top + window.scrollY - 100;
      window.scrollTo({ top, behavior: 'smooth' });
    }
  }

  function renderRoute() {
    const path = currentPath();
    const route = ROUTES[path];

    closeNav();

    if (!state.data) return;

    if (!route) {
      setTitle('Halaman tidak ditemukan');
      app.innerHTML = `
        <div class="container notfound">
          <div>
            <h1>404</h1>
            <p>Halaman yang Anda cari tidak tersedia atau sudah dipindahkan.</p>
            <a href="/" class="btn btn-primary" data-link>${icon('house', 17)} Kembali ke beranda</a>
          </div>
        </div>`;
      setActiveNav(null);
      return;
    }

    setTitle(route.title);
    setActiveNav(route.nav);

    if (path === '/') app.innerHTML = homeView();
    else if (path === '/profil') app.innerHTML = profilView();
    else if (path === '/warga') app.innerHTML = wargaView();
    else if (path === '/helpdesk') app.innerHTML = helpdeskView();

    if (path === '/helpdesk') bindHelpdesk();

    if (location.hash) {
      window.setTimeout(() => scrollToHash(location.hash), 80);
    } else {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }

  function navigate(path) {
    history.pushState({}, '', path);
    renderRoute();
  }

  document.addEventListener('click', (event) => {
    const newsLink = event.target.closest('[data-news]');
    if (newsLink) {
      event.preventDefault();
      openArticle(newsLink.dataset.news);
      return;
    }

    if (event.target.closest('[data-close]')) {
      dialog?.close();
      return;
    }

    const link = event.target.closest('a[data-link]');
    if (!link) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;

    const url = new URL(link.href, location.origin);
    if (url.origin !== location.origin) return;

    event.preventDefault();
    closeNav();

    if (url.pathname === currentPath()) {
      if (url.hash) {
        history.replaceState({}, '', url.pathname + url.hash);
        scrollToHash(url.hash);
      }
      return;
    }

    history.pushState({}, '', url.pathname + url.hash);
    renderRoute();
  });

  window.addEventListener('popstate', () => renderRoute());

  if (navToggle) {
    navToggle.addEventListener('click', () => {
      const open = header.classList.toggle('nav-open');
      navToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }

  window.addEventListener('scroll', () => {
    header.classList.toggle('scrolled', window.scrollY > 12);
  }, { passive: true });

  /* ------------------------- inisialisasi ------------------------- */

  function renderFatal(message) {
    app.innerHTML = `
      <div class="container notfound">
        <div>
          <h1 style="font-size:2.4rem">Ups, data belum bisa dimuat.</h1>
          <p>${esc(message || 'Periksa koneksi Anda lalu muat ulang halaman.')}</p>
          <button type="button" class="btn btn-primary" onclick="location.reload()">Muat ulang</button>
        </div>
      </div>`;
  }

  async function init() {
    try {
      const response = await fetch('/api/public', { headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error(`Server mengembalikan status ${response.status}.`);
      state.data = await response.json();
      applyShell();
      renderRoute();
    } catch (error) {
      console.error(error);
      renderFatal('Tidak dapat mengambil data desa. Pastikan server berjalan dan coba muat ulang.');
    }
  }

  init();
})();
