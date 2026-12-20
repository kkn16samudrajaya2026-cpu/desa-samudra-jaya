'use strict';

/* =========================================================
   Panel staff Desa Samudra Jaya
   ========================================================= */

(function () {
  const content = document.getElementById('adminContent');
  const modalRoot = document.getElementById('modalRoot');
  const adminShell = document.getElementById('adminShell');
  const pageTitle = document.getElementById('pageTitle');
  const pageSubtitle = document.getElementById('pageSubtitle');
  const badgeHelpdesk = document.getElementById('badgeHelpdesk');
  const toastEl = document.getElementById('toast');

  const STATUS = {
    baru: { label: 'Menunggu', cls: 'status-baru' },
    diproses: { label: 'Diproses', cls: 'status-diproses' },
    selesai: { label: 'Selesai', cls: 'status-selesai' },
    ditolak: { label: 'Ditolak', cls: 'status-ditolak' }
  };

  const TABS = {
    ringkasan: {
      title: 'Ringkasan',
      subtitle: () => `${greeting()}, ${firstName(state.staff?.name)}. Berikut kondisi layanan desa hari ini.`
    },
    helpdesk: {
      title: 'Helpdesk Warga',
      subtitle: () => 'Kelola permohonan verifikasi data dan pantau prosesnya.'
    },
    berita: {
      title: 'Berita & Pengumuman',
      subtitle: () => 'Tulis dan perbarui kabar desa yang tampil di beranda.'
    },
    warga: {
      title: 'Data Warga',
      subtitle: () => 'Perbarui angka kependudukan dan demografi desa.'
    },
    pengaturan: {
      title: 'Pengaturan Desa',
      subtitle: () => 'Identitas, narasi profil, dan informasi kontak desa.'
    }
  };

  const state = {
    staff: null,
    data: null,
    tab: 'ringkasan',
    filter: 'all',
    query: ''
  };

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

  function formatDate(value, short = false) {
    if (!value) return '';
    const date = new Date(String(value).length <= 10 ? `${value}T00:00:00` : value);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleDateString('id-ID', short
      ? { day: 'numeric', month: 'short', year: 'numeric' }
      : { day: 'numeric', month: 'long', year: 'numeric' });
  }

  function formatDateTime(value) {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return `${formatDate(value)}, ${date.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB`;
  }

  function firstName(name) {
    return String(name || 'Admin').split(' ')[0];
  }

  function initials(name) {
    return String(name || 'Admin')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w.charAt(0).toUpperCase())
      .join('');
  }

  function greeting() {
    const hour = new Date().getHours();
    if (hour < 11) return 'Selamat pagi';
    if (hour < 15) return 'Selamat siang';
    if (hour < 18) return 'Selamat sore';
    return 'Selamat malam';
  }

  function maskNik(nik) {
    const value = String(nik || '');
    return value.length > 4 ? `${'•'.repeat(Math.max(value.length - 4, 0))}${value.slice(-4)}` : value;
  }

  function todayISO() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }

  function showToast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.add('show');
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => toastEl.classList.remove('show'), 3400);
  }

  async function api(path, options = {}) {
    const response = await fetch(path, { credentials: 'same-origin', ...options });
    if (response.status === 401) {
      window.location.href = '/login';
      throw new Error('Sesi berakhir.');
    }
    const contentType = response.headers.get('content-type') || '';
    const payload = contentType.includes('application/json')
      ? await response.json().catch(() => ({}))
      : null;
    if (!response.ok) {
      throw new Error(payload?.error || `Terjadi kesalahan (${response.status}).`);
    }
    return payload;
  }

  function jsonOptions(method, body) {
    return {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    };
  }

  let configPromise = null;

  function getPublicConfig() {
    if (!configPromise) {
      configPromise = fetch('/api/config', { credentials: 'same-origin' })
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
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ purpose, fileName: file.name, contentType: file.type })
    });
    const sign = await signResponse.json().catch(() => ({}));
    if (signResponse.status === 401) {
      window.location.href = '/login';
      throw new Error('Sesi berakhir.');
    }
    if (!signResponse.ok) {
      throw new Error(sign.error || 'Gagal menyiapkan unggahan gambar.');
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
      throw new Error(payload?.error?.message || 'Unggahan gambar gagal. Coba lagi.');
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

  /* ------------------------- modal ------------------------- */

  function openModal(html, { wide = false } = {}) {
    modalRoot.innerHTML = `
      <div class="modal-backdrop" data-modal-backdrop>
        <div class="admin-modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">${html}</div>
      </div>`;
    requestAnimationFrame(() => {
      modalRoot.querySelector('.modal-backdrop')?.classList.add('open');
    });
    document.body.style.overflow = 'hidden';
  }

  function closeModal() {
    const backdrop = modalRoot.querySelector('.modal-backdrop');
    if (!backdrop) return;
    backdrop.classList.remove('open');
    setTimeout(() => {
      modalRoot.innerHTML = '';
      document.body.style.overflow = '';
    }, 180);
  }

  modalRoot.addEventListener('click', (event) => {
    if (event.target.closest('[data-close-modal]')) closeModal();
    if (event.target.matches('[data-modal-backdrop]')) closeModal();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeModal();
  });

  function modalHead(title, subtitle) {
    return `
      <div class="modal-head">
        <div>
          <h2>${esc(title)}</h2>
          ${subtitle ? `<p>${esc(subtitle)}</p>` : ''}
        </div>
        <button type="button" class="modal-close" data-close-modal aria-label="Tutup">${icon('close', 18)}</button>
      </div>`;
  }

  /* ------------------------- data ------------------------- */

  function applyStaff() {
    const name = state.staff?.name || 'Admin Desa';
    const role = state.staff?.role || 'Operator Desa';
    ['sidebarName'].forEach((id) => { const el = document.getElementById(id); if (el) el.textContent = name; });
    const roleEl = document.getElementById('sidebarRole');
    if (roleEl) roleEl.textContent = role;
    ['sidebarAvatar', 'topbarAvatar'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.textContent = initials(name);
    });
  }

  function counts() {
    const list = state.data?.helpdesk || [];
    const result = { baru: 0, diproses: 0, selesai: 0, ditolak: 0 };
    for (const item of list) {
      if (result[item.status] !== undefined) result[item.status] += 1;
    }
    return result;
  }

  function updateBadge() {
    const c = counts();
    if (!badgeHelpdesk) return;
    badgeHelpdesk.textContent = String(c.baru);
    badgeHelpdesk.hidden = c.baru === 0;
  }

  async function refreshData() {
    state.data = await api('/api/admin/bootstrap');
    updateBadge();
    renderTab(state.tab);
  }

  /* ------------------------- ringkasan ------------------------- */

  function ringkasanView() {
    const { summary, news, helpdesk, stats } = state.data;
    const recent = helpdesk.slice(0, 5);
    const latestNews = news.slice(0, 4);

    const statCards = [
      ['inbox', summary.baru, 'Permohonan baru', 'Menunggu verifikasi petugas'],
      ['clock', summary.diproses, 'Sedang diproses', 'Sedang ditangani'],
      ['check-circle', summary.selesai, 'Selesai', 'Permohonan tuntas'],
      ['newspaper', summary.totalNews, 'Berita terbit', 'Tampil di beranda']
    ];

    return `
      <div class="welcome-card">
        <div>
          <h2>${esc(greeting())}, ${esc(firstName(state.staff?.name))}.</h2>
          <p>Ada <strong style="color:#ffe0b3">${num(summary.baru)} permohonan baru</strong> yang menunggu verifikasi. ${num(stats.penduduk)} jiwa penduduk terdata di ${esc(state.data.village.nama)}.</p>
        </div>
        <div class="welcome-actions">
          <button type="button" class="btn btn-white btn-sm" data-action="new-news">${icon('plus', 16)} Tulis berita</button>
          <button type="button" class="btn btn-glass btn-sm" data-action="goto-helpdesk">${icon('inbox', 16)} Lihat permohonan</button>
        </div>
      </div>

      <div class="admin-stat-grid">
        ${statCards.map(([ic, value, label, sub]) => `
          <div class="admin-stat">
            <span class="admin-stat-icon">${icon(ic, 20)}</span>
            <div>
              <strong>${num(value)}</strong>
              <span>${esc(label)}</span>
              <span style="font-size:.68rem;opacity:.8">${esc(sub)}</span>
            </div>
          </div>`).join('')}
      </div>

      <div class="admin-grid-2">
        <div class="admin-card">
          <div class="card-head">
            <div>
              <h2>Permohonan terbaru</h2>
              <p>Lima permohonan terakhir yang masuk</p>
            </div>
            <button type="button" class="admin-link" data-goto="helpdesk">Lihat semua ${icon('arrow-right', 14)}</button>
          </div>
          ${recent.length ? `<div class="activity-list">
            ${recent.map((h) => `
              <button type="button" class="activity-item" style="background:none;border:0;border-bottom:1px solid var(--line);text-align:left;width:100%;cursor:pointer" data-helpdesk-detail="${esc(h.id)}">
                <span class="activity-dot ${h.status === 'baru' ? 'amber' : ''}"></span>
                <span class="activity-body" style="flex:1">
                  <span class="activity-title" style="display:block">${esc(h.nama)} — ${esc(h.jenis)}</span>
                  <span class="activity-meta" style="display:flex;gap:.5rem;align-items:center;flex-wrap:wrap">
                    ${esc(h.ticket)} · ${formatDate(h.createdAt, true)}
                    <span class="status-pill ${STATUS[h.status]?.cls || ''}">${esc(STATUS[h.status]?.label || h.status)}</span>
                  </span>
                </span>
              </button>`).join('')}
          </div>` : `<div class="admin-empty">${icon('inbox', 26)}<div>Belum ada permohonan masuk.</div></div>`}
        </div>

        <div>
          <div class="admin-card">
            <div class="card-head">
              <div><h2>Berita terbaru</h2><p>Kabar yang tampil di beranda</p></div>
              <button type="button" class="admin-link" data-goto="berita">Kelola ${icon('arrow-right', 14)}</button>
            </div>
            ${latestNews.length ? `<div class="activity-list">
              ${latestNews.map((n) => `
                <div class="activity-item" style="border-bottom:1px solid var(--line)">
                  <span class="activity-dot ${n.pinned ? 'amber' : ''}"></span>
                  <span class="activity-body" style="flex:1">
                    <span class="activity-title" style="display:block">${esc(n.title)}</span>
                    <span class="activity-meta" style="display:block">${esc(n.category)} · ${formatDate(n.date, true)}${n.pinned ? ' · Disematkan' : ''}</span>
                  </span>
                </div>`).join('')}
            </div>` : `<div class="admin-empty">${icon('newspaper', 26)}<div>Belum ada berita.</div></div>`}
          </div>

          <div class="admin-card">
            <div class="card-head"><div><h2>Akses cepat</h2><p>Pekerjaan yang sering dilakukan</p></div></div>
            <div class="quick-grid">
              <button type="button" class="quick-action" data-action="new-news">${icon('plus', 17)} Tulis berita</button>
              <button type="button" class="quick-action" data-goto="warga">${icon('database', 17)} Perbarui data warga</button>
              <button type="button" class="quick-action" data-goto="helpdesk">${icon('inbox', 17)} Kelola helpdesk</button>
              <button type="button" class="quick-action" data-goto="pengaturan">${icon('settings', 17)} Pengaturan desa</button>
            </div>
          </div>
        </div>
      </div>`;
  }

  /* ------------------------- helpdesk ------------------------- */

  function filteredHelpdesk() {
    const list = state.data.helpdesk || [];
    const q = state.query.trim().toLowerCase();
    return list.filter((item) => {
      if (state.filter !== 'all' && item.status !== state.filter) return false;
      if (!q) return true;
      return [item.nama, item.ticket, item.nik, item.jenis, item.alamat, item.telepon]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }

  function helpdeskRows(list) {
    if (!list.length) {
      return `<tr><td colspan="5"><div class="admin-empty">${icon('inbox', 28)}<div>Tidak ada permohonan pada filter ini.</div></div></td></tr>`;
    }
    return list.map((h) => `
      <tr>
        <td class="table-main">
          <strong>${esc(h.nama)}</strong>
          <small>${esc(h.ticket)} · NIK ${esc(maskNik(h.nik))}</small>
        </td>
        <td>
          <div class="table-main">
            <strong style="font-weight:600">${esc(h.jenis)}</strong>
            <small>${esc(h.alamat)}</small>
          </div>
        </td>
        <td class="table-nowrap">${formatDate(h.createdAt, true)}</td>
        <td><span class="status-pill ${STATUS[h.status]?.cls || ''}">${esc(STATUS[h.status]?.label || h.status)}</span></td>
        <td>
          <div class="row-actions">
            <button type="button" class="btn btn-outline btn-sm" data-helpdesk-detail="${esc(h.id)}">Detail ${icon('chevron-right', 14)}</button>
          </div>
        </td>
      </tr>`).join('');
  }

  function helpdeskView() {
    const c = counts();
    const filters = [
      ['all', 'Semua', state.data.helpdesk.length],
      ['baru', 'Baru', c.baru],
      ['diproses', 'Diproses', c.diproses],
      ['selesai', 'Selesai', c.selesai],
      ['ditolak', 'Ditolak', c.ditolak]
    ];

    return `
      <div class="admin-card">
        <div class="card-head">
          <div>
            <h2>Permohonan verifikasi data</h2>
            <p>Total ${num(state.data.helpdesk.length)} permohonan · ${num(c.baru)} menunggu tindakan</p>
          </div>
          <div class="card-head-actions">
            <a class="btn btn-outline btn-sm" href="/api/admin/helpdesk.csv">${icon('download', 15)} Ekspor CSV</a>
          </div>
        </div>

        <div class="filter-bar">
          ${filters.map(([key, label, value]) => `
            <button type="button" class="filter-chip ${state.filter === key ? 'active' : ''}" data-filter="${key}">
              ${esc(label)} <span class="count">${num(value)}</span>
            </button>`).join('')}
          <div class="search-box">
            ${icon('search', 16)}
            <input type="search" id="helpdeskSearch" placeholder="Cari nama, tiket, NIK…" autocomplete="off">
          </div>
        </div>

        <div class="table-scroll">
          <table class="admin-table">
            <thead>
              <tr>
                <th>Pemohon</th>
                <th>Layanan</th>
                <th>Diajukan</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody id="helpdeskRows">${helpdeskRows(filteredHelpdesk())}</tbody>
          </table>
        </div>
      </div>`;
  }

  function applyHelpdeskFilter() {
    document.querySelectorAll('[data-filter]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.filter === state.filter);
    });
    const tbody = document.getElementById('helpdeskRows');
    if (tbody) tbody.innerHTML = helpdeskRows(filteredHelpdesk());
  }

  async function openHelpdeskDetail(id) {
    const item = state.data.helpdesk.find((h) => h.id === id);
    if (!item) return;
    const config = await getPublicConfig();

    openModal(`
      ${modalHead(`Permohonan ${item.ticket}`, `${item.nama} · diajukan ${formatDateTime(item.createdAt)}`)}
      <div class="modal-body">
        <div class="detail-grid">
          <div class="detail-item"><span>Nama pemohon</span><strong>${esc(item.nama)}</strong></div>
          <div class="detail-item"><span>NIK</span><strong>${esc(item.nik)}</strong></div>
          <div class="detail-item"><span>Nomor WhatsApp</span><strong><a href="https://wa.me/${esc(String(item.telepon).replace(/\D/g, '').replace(/^0/, '62'))}" target="_blank" rel="noopener">${esc(item.telepon)}</a></strong></div>
          <div class="detail-item"><span>Email</span><strong>${esc(item.email || '—')}</strong></div>
          <div class="detail-item"><span>Jenis layanan</span><strong>${esc(item.jenis)}</strong></div>
          <div class="detail-item"><span>Alamat</span><strong>${esc(item.alamat)}</strong></div>
          <div class="detail-item"><span>Status saat ini</span><strong><span class="status-pill ${STATUS[item.status]?.cls || ''}">${esc(STATUS[item.status]?.label || item.status)}</span></strong></div>
        </div>

        <div class="detail-item" style="margin-bottom:.4rem"><span>Detail kebutuhan</span></div>
        <div class="detail-message">${esc(item.pesan)}</div>

        ${item.file || item.fileRef ? `<a class="detail-file" href="/api/admin/helpdesk/${encodeURIComponent(item.id)}/file" target="_blank" rel="noopener">${icon('paperclip', 16)} Dokumen pendukung: ${esc(item.fileOriginal || 'Lihat berkas')}</a>` : '<p style="font-size:.78rem;color:var(--muted);margin-bottom:1.1rem">Tidak ada dokumen pendukung yang dilampirkan.</p>'}

        ${item.hasilRef ? `<a class="detail-file" href="/api/admin/helpdesk/${encodeURIComponent(item.id)}/hasil" target="_blank" rel="noopener">${icon('file-text', 16)} File hasil: ${esc(item.hasilOriginal || 'Lihat berkas')}</a>${item.notifiedAt ? `<p style="font-size:.72rem;color:var(--muted);margin-bottom:.25rem">Email notifikasi sudah dikirim ${esc(formatDateTime(item.notifiedAt))}.</p>` : ''}${item.waNotifiedAt ? `<p style="font-size:.72rem;color:var(--muted);margin-bottom:1rem">Notifikasi WhatsApp sudah dikirim ${esc(formatDateTime(item.waNotifiedAt))}.</p>` : ''}` : ''}

        <div class="field" style="margin-top:.4rem">
          <label for="detailHasil">File penyelesaian data warga</label>
          <input class="file-input" type="file" id="detailHasil" accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf">
          <span style="display:block;margin-top:.35rem;font-size:.7rem;color:var(--muted)">${item.hasilRef ? 'Sudah ada file hasil. Pilih berkas baru untuk menggantinya.' : 'PDF atau gambar, maksimal 5 MB.'}</span>
        </div>

        <div class="form-row two" style="margin-top:1rem">
          <div class="field">
            <label for="detailStatus">Perbarui status</label>
            <select id="detailStatus">
              ${Object.entries(STATUS).map(([key, s]) => `<option value="${key}" ${item.status === key ? 'selected' : ''}>${esc(s.label)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label for="detailNote">Catatan untuk warga (opsional)</label>
            <input type="text" id="detailNote" maxlength="500" value="${esc(item.note || '')}" placeholder="Contoh: Data sudah diperbarui.">
          </div>
        </div>
        <p style="margin-top:.8rem;font-size:.72rem;color:var(--muted);line-height:1.5">${config.email?.configured
          ? `Saat status disimpan sebagai <strong>Selesai</strong> dan file hasil tersedia, email otomatis dikirim ke <strong>${esc(item.email || '—')}</strong> berisi tautan unduh dokumen.`
          : 'Layanan email belum dikonfigurasi. Isi RESEND_API_KEY dan MAIL_FROM di Vercel agar warga mendapat notifikasi otomatis.'}</p>
        <p style="margin-top:.4rem;font-size:.72rem;color:var(--muted);line-height:1.5">${config.whatsapp?.configured
          ? `Notifikasi WhatsApp otomatis dikirim ke <strong>${esc(item.telepon || '—')}</strong> berisi catatan dan tautan cek status tiket.`
          : 'Layanan WhatsApp belum dikonfigurasi. Isi FONNTE_TOKEN di Vercel dan hubungkan device di Fonnte agar warga mendapat pesan otomatis.'}</p>
        <p style="margin-top:.4rem;font-size:.72rem;color:var(--muted);line-height:1.5">Status dan catatan juga terlihat oleh pemohon saat mengecek tiket.</p>
      </div>
      <div class="modal-foot">
        <button type="button" class="btn btn-outline" data-close-modal>Batal</button>
        <button type="button" class="btn btn-primary" id="saveDetail">${icon('save', 16)} Simpan perubahan</button>
      </div>`);

    const saveBtn = document.getElementById('saveDetail');
    saveBtn.addEventListener('click', async () => {
      saveBtn.disabled = true;
      const original = saveBtn.innerHTML;
      const status = document.getElementById('detailStatus').value;
      try {
        const hasilInput = document.getElementById('detailHasil');
        const hasilFileInput = hasilInput?.files?.[0];
        let hasilFile = null;
        if (hasilFileInput) {
          if (hasilFileInput.size > 5 * 1024 * 1024) {
            throw new Error('Ukuran file hasil maksimal 5 MB.');
          }
          saveBtn.innerHTML = 'Mengunggah file…';
          hasilFile = await uploadToCloudinary(hasilFileInput, 'hasil');
          if (!hasilFile) throw new Error('Cloudinary belum dikonfigurasi, file hasil belum bisa diunggah.');
        }

        saveBtn.innerHTML = 'Menyimpan…';
        const result = await api(`/api/admin/helpdesk/${encodeURIComponent(item.id)}`, jsonOptions('PATCH', {
          status,
          note: document.getElementById('detailNote').value,
          hasilFile
        }));
        Object.assign(item, result.item);
        state.data.summary = { ...state.data.summary, ...counts() };
        updateBadge();
        closeModal();
        renderTab('helpdesk');

        const mail = result.email || {};
        const wa = result.whatsapp || {};
        const notes = [];
        if (mail.ok) notes.push('email terkirim');
        else if (mail.error) notes.push(`email gagal: ${mail.error}`);
        if (wa.ok) notes.push('WhatsApp terkirim');
        else if (wa.error) notes.push(`WhatsApp gagal: ${wa.error}`);

        let message = 'Status permohonan berhasil diperbarui.';
        if (status === 'selesai' && !item.hasilRef) {
          message = 'Status tersimpan. Unggah file hasil agar notifikasi bisa dikirim.';
        } else if (notes.length) {
          message = `Status tersimpan. ${notes.join('; ')}.`;
        }
        showToast(message);
      } catch (error) {
        showToast(error.message);
      } finally {
        saveBtn.disabled = false;
        saveBtn.innerHTML = original;
      }
    });
  }

  /* ------------------------- berita ------------------------- */

  function beritaView() {
    return `
      <div class="admin-card">
        <div class="card-head">
          <div>
            <h2>Berita &amp; pengumuman desa</h2>
            <p>${num(state.data.news.length)} berita tersimpan · berita teratas tampil sebagai sorotan di beranda</p>
          </div>
          <div class="card-head-actions">
            <button type="button" class="btn btn-primary btn-sm" data-action="new-news">${icon('plus', 15)} Tulis berita</button>
          </div>
        </div>
        ${state.data.news.length ? `<div class="news-admin-grid">
          ${state.data.news.map((n) => `
            <article class="news-admin-card">
              <div class="news-thumb">
                ${n.image ? `<img src="${esc(n.image)}" alt="">` : `<span>${esc(String(n.category || 'N').charAt(0))}</span>`}
              </div>
              <div class="news-admin-body">
                <div class="news-admin-meta">
                  <span class="chip" style="font-size:.58rem;padding:.15rem .45rem">${esc(n.category)}</span>
                  <span>${formatDate(n.date, true)}</span>
                  ${n.pinned ? `<span class="pin-badge">${icon('sparkles', 10)} Utama</span>` : ''}
                </div>
                <h3>${esc(n.title)}</h3>
                <p style="font-size:.72rem;color:var(--muted);line-height:1.5;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${esc(n.excerpt)}</p>
                <div class="news-actions">
                  <button type="button" class="btn btn-outline btn-sm" data-news-edit="${esc(n.id)}">${icon('edit', 13)} Edit</button>
                  <button type="button" class="btn-icon danger" data-news-delete="${esc(n.id)}" aria-label="Hapus berita">${icon('trash', 14)}</button>
                </div>
              </div>
            </article>`).join('')}
        </div>` : `<div class="admin-empty">${icon('newspaper', 30)}<div>Belum ada berita. Tulis berita pertama untuk tampil di beranda.</div></div>`}
      </div>`;
  }

  function openNewsForm(id) {
    const isEdit = Boolean(id);
    const item = isEdit
      ? state.data.news.find((n) => n.id === id)
      : { title: '', category: 'Pengumuman', date: todayISO(), excerpt: '', body: '', image: null, pinned: false };

    if (!item) return;

    openModal(`
      ${modalHead(isEdit ? 'Edit berita' : 'Tulis berita baru', 'Berita akan tampil di halaman beranda desa.')}
      <form id="newsForm">
        <div class="modal-body">
          <div class="field" style="margin-bottom:.9rem">
            <label for="newsTitle">Judul berita <span class="req">*</span></label>
            <input type="text" id="newsTitle" name="title" maxlength="120" value="${esc(item.title)}" placeholder="Contoh: Musyawarah Desa Penyusunan RKPDes 2027" required>
          </div>
          <div class="form-row two" style="margin-bottom:.9rem">
            <div class="field">
              <label for="newsCategory">Kategori <span class="req">*</span></label>
              <select id="newsCategory" name="category">
                ${['Pengumuman', 'Kegiatan', 'Pembangunan', 'Kesehatan'].map((c) => `<option value="${c}" ${item.category === c ? 'selected' : ''}>${c}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label for="newsDate">Tanggal <span class="req">*</span></label>
              <input type="date" id="newsDate" name="date" value="${esc(item.date)}" required>
            </div>
          </div>
          <div class="field" style="margin-bottom:.9rem">
            <label for="newsExcerpt">Ringkasan singkat <span class="req">*</span></label>
            <textarea id="newsExcerpt" name="excerpt" maxlength="320" style="min-height:74px" placeholder="Satu atau dua kalimat yang tampil di kartu berita." required>${esc(item.excerpt)}</textarea>
          </div>
          <div class="field" style="margin-bottom:.9rem">
            <label for="newsBody">Isi berita <span class="req">*</span></label>
            <textarea id="newsBody" name="body" maxlength="6000" style="min-height:180px" placeholder="Tulis isi berita lengkap. Pisahkan paragraf dengan baris kosong." required>${esc(item.body)}</textarea>
          </div>
          <div class="form-row two" style="margin-bottom:.9rem">
            <div class="field">
              <label for="newsImage">Gambar sampul (opsional)</label>
              <input class="file-input" type="file" id="newsImage" name="image" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp">
              <span class="hint">JPG, PNG, atau WEBP · maks. 5 MB · rasio ideal 16:9.</span>
            </div>
            <div class="field" style="justify-content:flex-end">
              <label class="checkbox-row" style="font-size:.82rem;color:var(--ink);font-weight:600">
                <input type="checkbox" name="pinned" value="true" ${item.pinned ? 'checked' : ''} style="width:16px;height:16px;accent-color:var(--blue-600)">
                Sematkan sebagai berita utama
              </label>
              <span class="hint">Berita utama tampil paling besar di beranda.</span>
            </div>
          </div>
          ${item.image ? `
            <div class="image-preview">
              <img src="${esc(item.image)}" alt="">
              <span>Gambar saat ini</span>
              <label class="checkbox-row" style="margin-left:auto;font-size:.74rem;color:var(--muted)">
                <input type="checkbox" name="hapusGambar" value="true"> Hapus gambar
              </label>
            </div>` : ''}
        </div>
        <div class="modal-foot">
          <button type="button" class="btn btn-outline" data-close-modal>Batal</button>
          <button type="submit" class="btn btn-primary" id="saveNews">${icon('save', 16)} ${isEdit ? 'Simpan perubahan' : 'Terbitkan berita'}</button>
        </div>
      </form>`, { wide: true });

    const form = document.getElementById('newsForm');
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const button = document.getElementById('saveNews');
      button.disabled = true;
      const original = button.innerHTML;
      button.innerHTML = 'Menyimpan…';

      try {
        const file = form.image?.files && form.image.files[0];
        let uploaded = null;
        if (file) {
          button.innerHTML = 'Mengunggah gambar…';
          uploaded = await uploadToCloudinary(file, 'news');
        }

        const data = {
          title: form.title.value,
          category: form.category.value,
          date: form.date.value,
          excerpt: form.excerpt.value,
          body: form.body.value,
          pinned: form.pinned.checked,
          hapusGambar: Boolean(form.hapusGambar?.checked),
          image: uploaded
        };

        const config = await getPublicConfig();
        const target = isEdit ? `/api/admin/news/${encodeURIComponent(item.id)}` : '/api/admin/news';

        if (config.cloudinary) {
          await api(target, jsonOptions(isEdit ? 'PUT' : 'POST', data));
        } else {
          const formData = new FormData(form);
          formData.set('pinned', form.pinned.checked ? 'true' : 'false');
          formData.set('hapusGambar', form.hapusGambar?.checked ? 'true' : 'false');
          await api(target, {
            method: isEdit ? 'PUT' : 'POST',
            body: formData
          });
        }

        closeModal();
        await refreshData();
        showToast(isEdit ? 'Berita berhasil diperbarui.' : 'Berita berhasil diterbitkan.');
      } catch (error) {
        showToast(error.message);
        button.disabled = false;
        button.innerHTML = original;
      }
    });
  }

  async function deleteNews(id) {
    const item = state.data.news.find((n) => n.id === id);
    if (!item) return;
    if (!window.confirm(`Hapus berita “${item.title}”? Tindakan ini tidak dapat dibatalkan.`)) return;
    try {
      await api(`/api/admin/news/${encodeURIComponent(id)}`, { method: 'DELETE' });
      await refreshData();
      showToast('Berita berhasil dihapus.');
    } catch (error) {
      showToast(error.message);
    }
  }

  /* ------------------------- data warga ------------------------- */

  function repeatGroup(key, title, items, kind = 'pair') {
    const rows = (items || []).map((item) => (kind === 'dusun' ? dusunRow(item) : pairRow(item))).join('');
    return `
      <div class="repeat-group" data-list="${key}" data-kind="${kind}">
        <div class="repeat-head"><h4>${esc(title)}</h4></div>
        <div class="repeat-rows">${rows}</div>
        <button type="button" class="repeat-add" data-add-row>${icon('plus', 13)} Tambah baris</button>
      </div>`;
  }

  function pairRow(item = {}) {
    return `
      <div class="repeat-row">
        <input type="text" data-field="label" maxlength="40" value="${esc(item.label || '')}" placeholder="Label (contoh: Petani)">
        <input type="number" min="0" data-field="value" value="${Number(item.value) || 0}" placeholder="Jumlah">
        <button type="button" class="btn-icon danger" data-remove-row aria-label="Hapus baris">${icon('trash', 14)}</button>
      </div>`;
  }

  function dusunRow(item = {}) {
    return `
      <div class="repeat-row dusun">
        <input type="text" data-field="nama" maxlength="60" value="${esc(item.nama || '')}" placeholder="Nama dusun">
        <input type="number" min="0" data-field="penduduk" value="${Number(item.penduduk) || 0}" placeholder="Penduduk">
        <input type="number" min="0" data-field="kk" value="${Number(item.kk) || 0}" placeholder="KK">
        <button type="button" class="btn-icon danger" data-remove-row aria-label="Hapus baris">${icon('trash', 14)}</button>
      </div>`;
  }

  function perangkatRow(item = {}) {
    const tingkat = Math.min(Math.max(parseInt(item.tingkat, 10) || 1, 1), 4);
    const options = [1, 2, 3, 4]
      .map((n) => `<option value="${n}"${n === tingkat ? ' selected' : ''}>Baris ${n}</option>`)
      .join('');
    const foto = /^https?:\/\//i.test(String(item.foto || '')) ? String(item.foto) : '';
    return `
      <div class="repeat-row perangkat">
        <div class="perangkat-foto">
          <span class="perangkat-preview" data-perangkat-preview>
            ${foto ? `<img src="${esc(foto)}" alt="">` : esc(initials(item.nama || 'Perangkat'))}
          </span>
          <input type="hidden" data-field="foto" value="${esc(foto)}">
          <span class="perangkat-foto-actions">
            <label class="mini-btn" title="Unggah foto">
              ${icon('upload', 12)}
              <input type="file" data-perangkat-file accept="image/jpeg,image/png,image/webp" hidden>
            </label>
            <button type="button" class="mini-btn" data-clear-perangkat-photo title="Hapus foto">${icon('trash', 12)}</button>
          </span>
        </div>
        <input type="text" data-field="jabatan" maxlength="100" value="${esc(item.jabatan || '')}" placeholder="Jabatan (contoh: Kaur Keuangan)">
        <input type="text" data-field="nama" maxlength="100" value="${esc(item.nama || '')}" placeholder="Nama lengkap">
        <select data-field="tingkat" aria-label="Baris pada bagan">${options}</select>
        <button type="button" class="btn-icon danger" data-remove-row aria-label="Hapus baris">${icon('trash', 14)}</button>
      </div>`;
  }

  function numberField(name, label, value, step = '1') {
    return `
      <div class="field">
        <label for="s_${name}">${esc(label)}</label>
        <input type="number" min="0" step="${step}" id="s_${name}" name="${name}" value="${Number(value) || 0}">
      </div>`;
  }

  function wargaView() {
    const stats = state.data.stats;
    return `
      <form id="statsForm">
        <div class="admin-card">
          <div class="card-head">
            <div>
              <h2>Data kependudukan</h2>
              <p>Angka ini tampil di beranda dan halaman Info Warga.</p>
            </div>
            ${icon('database', 18)}
          </div>

          <div class="form-section">
            <h3>${icon('users', 17)} Angka utama</h3>
            <p>Perbarui jumlah penduduk, kepala keluarga, dan wilayah administratif.</p>
            <div class="form-row">
              ${numberField('penduduk', 'Total penduduk', stats.penduduk)}
              ${numberField('lakiLaki', 'Laki-laki', stats.lakiLaki)}
              ${numberField('perempuan', 'Perempuan', stats.perempuan)}
            </div>
            <div class="form-row" style="margin-top:.85rem">
              ${numberField('kk', 'Kepala keluarga', stats.kk)}
              ${numberField('rt', 'Jumlah RT', stats.rt)}
              ${numberField('rw', 'Jumlah RW', stats.rw)}
            </div>
            <div class="form-row" style="margin-top:.85rem">
              ${numberField('luas', 'Luas wilayah (ha)', stats.luas, '0.1')}
            </div>
          </div>

          <div class="form-section">
            <h3>${icon('chart', 17)} Demografi</h3>
            <p>Kelompok data ini menjadi grafik batang pada halaman Info Warga.</p>
            ${repeatGroup('usia', 'Kelompok usia', stats.usia)}
            ${repeatGroup('pendidikan', 'Pendidikan terakhir', stats.pendidikan)}
            ${repeatGroup('pekerjaan', 'Mata pencaharian', stats.pekerjaan)}
          </div>

          <div class="form-section">
            <h3>${icon('map-pin', 17)} Sebaran per RT/RW</h3>
            <p>Jumlah penduduk dan kepala keluarga di setiap RT/RW.</p>
            ${repeatGroup('dusun', 'Daftar RT/RW', stats.dusun, 'dusun')}
          </div>

          <div class="form-actions">
            <span style="margin-right:auto;font-size:.74rem;color:var(--muted)">Perubahan langsung tampil setelah disimpan.</span>
            <button type="submit" class="btn btn-primary">${icon('save', 16)} Simpan data warga</button>
          </div>
        </div>
      </form>`;
  }

  async function saveStats(form) {
    const value = (name) => form.elements[name]?.value;
    const pairs = (key) => Array.from(form.querySelectorAll(`[data-list="${key}"] .repeat-row`))
      .map((row) => ({
        label: row.querySelector('[data-field="label"]')?.value || '',
        value: row.querySelector('[data-field="value"]')?.value || 0
      }))
      .filter((item) => item.label.trim());

    const dusun = Array.from(form.querySelectorAll('[data-list="dusun"] .repeat-row'))
      .map((row) => ({
        nama: row.querySelector('[data-field="nama"]')?.value || '',
        penduduk: row.querySelector('[data-field="penduduk"]')?.value || 0,
        kk: row.querySelector('[data-field="kk"]')?.value || 0
      }))
      .filter((item) => item.nama.trim());

    const payload = {
      penduduk: value('penduduk'),
      lakiLaki: value('lakiLaki'),
      perempuan: value('perempuan'),
      kk: value('kk'),
      rt: value('rt'),
      rw: value('rw'),
      luas: value('luas'),
      usia: pairs('usia'),
      pendidikan: pairs('pendidikan'),
      pekerjaan: pairs('pekerjaan'),
      dusun
    };

    try {
      const result = await api('/api/admin/stats', jsonOptions('PUT', payload));
      state.data.stats = result.stats;
      showToast('Data warga berhasil disimpan.');
    } catch (error) {
      showToast(error.message);
    }
  }

  /* ------------------------- pengaturan ------------------------- */

  function textField(name, label, value, { full = false, type = 'text' } = {}) {
    return `
      <div class="field ${full ? 'full' : ''}">
        <label for="v_${name}">${esc(label)}</label>
        <input type="${type}" id="v_${name}" name="${name}" value="${esc(value ?? '')}">
      </div>`;
  }

  function textArea(name, label, value, rows = 4) {
    return `
      <div class="field full" style="margin-top:.85rem">
        <label for="v_${name}">${esc(label)}</label>
        <textarea id="v_${name}" name="${name}" style="min-height:${rows * 26}px">${esc(value ?? '')}</textarea>
      </div>`;
  }

  function imageField(name, label, value, hint) {
    const inputId = `${name}Input`;
    const previewId = `${name}Preview`;
    return `
      <div class="photo-field">
        <div class="photo-preview" id="${previewId}">
          ${value ? `<img src="${esc(value)}" alt="${esc(label)}">` : icon('image', 26)}
        </div>
        <div class="photo-actions">
          <strong>${esc(label)}</strong>
          <input type="hidden" id="v_${name}" name="${name}" value="${esc(value || '')}">
          <div class="photo-buttons">
            <label class="btn btn-outline btn-sm" for="${inputId}">
              ${icon('upload', 15)} Unggah foto
              <input type="file" id="${inputId}" data-image-input data-target="v_${name}" data-preview="${previewId}" data-name="${esc(label)}" accept="image/jpeg,image/png,image/webp" hidden>
            </label>
            <button type="button" class="btn btn-ghost btn-sm" data-clear-image data-target="v_${name}" data-preview="${previewId}" data-name="${esc(label)}">Hapus foto</button>
          </div>
          <p class="hint">${esc(hint)}</p>
        </div>
      </div>`;
  }

  function pengaturanView() {
    const v = state.data.village;
    return `
      <form id="villageForm">
        <div class="hint-box" style="margin:0 0 1rem">
          ${icon('info', 16)}
          <span><strong>Cara mengubah isi website:</strong> sunting kolom di bawah, lalu klik <strong>Simpan pengaturan</strong>. Sambutan, pengantar, visi, misi, sejarah, batas wilayah, kontak, struktur organisasi, dan semua foto (latar beranda, sekilas desa, sambutan, kepala desa, perangkat) diatur dari halaman ini dan langsung tampil di halaman publik.</span>
        </div>
        <div class="admin-card">
          <div class="card-head">
            <div><h2>Identitas &amp; kontak desa</h2><p>Informasi ini digunakan di header, footer, dan halaman profil.</p></div>
            ${icon('settings', 18)}
          </div>

          <div class="form-section">
            <h3>${icon('house', 17)} Identitas desa</h3>
            <div class="form-row">
              ${textField('nama', 'Nama desa', v.nama)}
              ${textField('kecamatan', 'Kecamatan', v.kecamatan)}
              ${textField('kabupaten', 'Kabupaten', v.kabupaten)}
            </div>
            <div class="form-row" style="margin-top:.85rem">
              ${textField('provinsi', 'Provinsi', v.provinsi)}
              ${textField('kodePos', 'Kode pos', v.kodePos)}
              ${textField('kepalaDesa', 'Nama kepala desa', v.kepalaDesa)}
            </div>
            <div class="form-row two" style="margin-top:.85rem">
              ${textField('tagline', 'Tagline desa', v.tagline)}
              ${textField('jamLayanan', 'Jam layanan', v.jamLayanan)}
            </div>
            ${textField('alamat', 'Alamat kantor desa', v.alamat, { full: true })}
            <div class="form-row" style="margin-top:.85rem">
              ${textField('telepon', 'Telepon', v.telepon)}
              ${textField('whatsapp', 'WhatsApp', v.whatsapp)}
              ${textField('email', 'Email', v.email, { type: 'email' })}
            </div>
            <div class="form-row" style="margin-top:.85rem">
              ${textField('tiktok', 'Akun TikTok (tanpa @)', v.tiktok)}
            </div>
          </div>

          <div class="form-section">
            <h3>${icon('newspaper', 17)} Narasi profil</h3>
            <p>Teks ini muncul di beranda dan halaman profil desa.</p>
            ${textArea('pengantar', 'Pengantar singkat desa', v.pengantar, 3)}
            ${textArea('sambutan', 'Sambutan kepala desa', v.sambutan, 4)}
            ${textArea('visi', 'Visi desa', v.visi, 3)}
            ${textArea('misi', 'Misi desa (satu baris per misi)', (v.misi || []).join('\n'), 5)}
            ${textArea('sejarah', 'Sejarah desa (pisahkan paragraf dengan baris kosong)', v.sejarah, 7)}
          </div>

          <div class="form-section">
            <h3>${icon('image', 17)} Foto tampilan beranda</h3>
            <p>Ganti foto di beranda. Jika dikosongkan, tampilan memakai ilustrasi bawaan. Foto kepala desa diatur di bagian struktur organisasi di bawah.</p>
            ${imageField('fotoHero', 'Foto latar belakang beranda', v.fotoHero, 'Gambar lebar (lanskap) yang tampil sebagai latar bagian paling atas. JPG, PNG, atau WEBP maksimal 5 MB.')}
            ${imageField('fotoSekilas', 'Foto sekilas desa', v.fotoSekilas, 'Foto yang tampil di sebelah teks pengantar “Sekilas Desa”. JPG, PNG, atau WEBP maksimal 5 MB.')}
            ${imageField('fotoSambutan', 'Foto sambutan kepala desa', v.fotoSambutan, 'Foto besar di ruang sambutan kepala desa di beranda. JPG, PNG, atau WEBP maksimal 5 MB.')}
          </div>

          <div class="form-section">
            <h3>${icon('map', 17)} Geografi &amp; batas wilayah</h3>
            <div class="form-row">
              ${textField('ketinggian', 'Ketinggian', v.ketinggian)}
              ${textField('jarakKecamatan', 'Jarak ke kecamatan', v.jarakKecamatan)}
            </div>
            <div class="form-row two" style="margin-top:.85rem">
              ${textField('batasUtara', 'Batas utara', v.batas?.utara)}
              ${textField('batasSelatan', 'Batas selatan', v.batas?.selatan)}
              ${textField('batasTimur', 'Batas timur', v.batas?.timur)}
              ${textField('batasBarat', 'Batas barat', v.batas?.barat)}
            </div>
          </div>

          <div class="form-section">
            <h3>${icon('users', 17)} Struktur organisasi desa</h3>
            <p>Atur jabatan, nama, dan foto perangkat desa. Kolom <strong>Baris</strong> menentukan posisi pada bagan: baris 1 tampil tepat di bawah kepala desa, baris 2 di bawahnya, dan seterusnya. Klik ikon unggah pada tiap perangkat untuk memasang fotonya.</p>
            <div class="form-row two" style="margin-top:1rem">
              ${textField('periode', 'Periode bagan (contoh: 2026 – 2034)', v.periode)}
            </div>
            <div class="photo-field">
              <div class="photo-preview" id="kadesPhotoPreview">
                ${v.fotoKades
                  ? `<img src="${esc(v.fotoKades)}" alt="Foto ${esc(v.kepalaDesa)}">`
                  : `<span>${esc(initials(v.kepalaDesa))}</span>`}
              </div>
              <div class="photo-actions">
                <strong>Foto kepala desa</strong>
                <input type="hidden" id="v_fotoKades" name="fotoKades" value="${esc(v.fotoKades || '')}">
                <div class="photo-buttons">
                  <label class="btn btn-outline btn-sm" for="kadesPhotoInput">
                    ${icon('upload', 15)} Unggah foto
                    <input type="file" id="kadesPhotoInput" accept="image/jpeg,image/png,image/webp" hidden>
                  </label>
                  <button type="button" class="btn btn-ghost btn-sm" data-clear-kades-photo>Hapus foto</button>
                </div>
                <p class="hint">JPG, PNG, atau WEBP maksimal 5 MB. Jika kosong, bagan menampilkan inisial nama.</p>
              </div>
            </div>
            <div class="repeat-group" data-kind="perangkat">
              <div class="repeat-head"><h4>Perangkat desa</h4></div>
              <div class="repeat-rows">
                ${(Array.isArray(v.perangkat) && v.perangkat.length ? v.perangkat : []).map((p) => perangkatRow(p)).join('')}
              </div>
              <button type="button" class="repeat-add" data-add-row>${icon('plus', 13)} Tambah perangkat</button>
            </div>
          </div>

          <div class="form-section">
            <h3>${icon('map-pin', 17)} Peta lokasi</h3>
            <p>Tempel tautan Google Maps dan URL sematan (Google Maps &rarr; Bagikan &rarr; Sematkan peta). Peta tampil di halaman profil desa.</p>
            <div class="form-row two">
              ${textField('petaKantorLink', 'Tautan kantor desa', v.peta?.kantor?.link)}
              ${textField('petaKantorEmbed', 'URL sematan kantor desa', v.peta?.kantor?.embed)}
            </div>
            <div class="form-row two" style="margin-top:.85rem">
              ${textField('petaWilayahLink', 'Tautan wilayah desa', v.peta?.wilayah?.link)}
              ${textField('petaWilayahEmbed', 'URL sematan wilayah desa', v.peta?.wilayah?.embed)}
            </div>
          </div>

          <div class="form-actions">
            <span style="margin-right:auto;font-size:.74rem;color:var(--muted)">Periksa kembali data sebelum menyimpan.</span>
            <button type="submit" class="btn btn-primary">${icon('save', 16)} Simpan pengaturan</button>
          </div>
        </div>
      </form>`;
  }

  async function saveVillage(form) {
    const value = (name) => form.elements[name]?.value ?? '';
    const misi = String(value('misi')).split('\n').map((s) => s.trim()).filter(Boolean);

    const payload = {
      nama: value('nama'),
      kecamatan: value('kecamatan'),
      kabupaten: value('kabupaten'),
      provinsi: value('provinsi'),
      kodePos: value('kodePos'),
      alamat: value('alamat'),
      telepon: value('telepon'),
      whatsapp: value('whatsapp'),
      email: value('email'),
      tiktok: value('tiktok'),
      fotoKades: value('fotoKades'),
      fotoHero: value('fotoHero'),
      fotoSekilas: value('fotoSekilas'),
      fotoSambutan: value('fotoSambutan'),
      periode: value('periode'),
      perangkat: [...form.querySelectorAll('[data-kind="perangkat"] .repeat-row')]
        .map((row) => ({
          jabatan: row.querySelector('[data-field="jabatan"]')?.value || '',
          nama: row.querySelector('[data-field="nama"]')?.value || '',
          tingkat: Number(row.querySelector('[data-field="tingkat"]')?.value) || 1,
          foto: row.querySelector('[data-field="foto"]')?.value || ''
        }))
        .filter((p) => p.jabatan.trim() || p.nama.trim()),
      jamLayanan: value('jamLayanan'),
      kepalaDesa: value('kepalaDesa'),
      tagline: value('tagline'),
      pengantar: value('pengantar'),
      sambutan: value('sambutan'),
      visi: value('visi'),
      misi,
      sejarah: value('sejarah'),
      ketinggian: value('ketinggian'),
      jarakKecamatan: value('jarakKecamatan'),
      batas: {
        utara: value('batasUtara'),
        selatan: value('batasSelatan'),
        timur: value('batasTimur'),
        barat: value('batasBarat')
      },
      peta: {
        kantor: {
          link: value('petaKantorLink'),
          embed: value('petaKantorEmbed')
        },
        wilayah: {
          link: value('petaWilayahLink'),
          embed: value('petaWilayahEmbed')
        }
      }
    };

    try {
      const result = await api('/api/admin/village', jsonOptions('PUT', payload));
      state.data.village = result.village;
      showToast('Pengaturan desa berhasil disimpan.');
    } catch (error) {
      showToast(error.message);
    }
  }

  /* ------------------------- render & event ------------------------- */

  function setChrome(tab) {
    const meta = TABS[tab];
    pageTitle.textContent = meta.title;
    pageSubtitle.textContent = meta.subtitle();
    document.title = `${meta.title} — Panel ${state.data?.village?.nama || 'Desa'}`;
    document.querySelectorAll('.admin-nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tab);
    });
  }

  function renderTab(tab) {
    if (!state.data || !TABS[tab]) return;
    state.tab = tab;
    setChrome(tab);

    if (tab === 'ringkasan') content.innerHTML = ringkasanView();
    else if (tab === 'helpdesk') content.innerHTML = helpdeskView();
    else if (tab === 'berita') content.innerHTML = beritaView();
    else if (tab === 'warga') content.innerHTML = wargaView();
    else if (tab === 'pengaturan') content.innerHTML = pengaturanView();

    if (tab === 'helpdesk') {
      const search = document.getElementById('helpdeskSearch');
      if (search) {
        search.value = state.query;
        search.addEventListener('input', () => {
          state.query = search.value;
          applyHelpdeskFilter();
        });
      }
      document.querySelectorAll('[data-filter]').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.filter = btn.dataset.filter;
          applyHelpdeskFilter();
        });
      });
    }

    if (window.innerWidth <= 1000) adminShell.classList.remove('sidebar-open');
    if (location.hash !== `#${tab}`) history.replaceState({}, '', `${location.pathname}#${tab}`);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  /* ------------------------- event delegation ------------------------- */

  document.querySelectorAll('[data-ico]').forEach((el) => {
    el.innerHTML = icon(el.dataset.ico, 18);
  });

  document.querySelectorAll('.admin-nav-item').forEach((btn) => {
    btn.addEventListener('click', () => renderTab(btn.dataset.tab));
  });

  document.getElementById('sidebarToggle')?.addEventListener('click', () => {
    adminShell.classList.toggle('sidebar-open');
  });

  document.addEventListener('click', (event) => {
    if (window.innerWidth > 1000) return;
    if (!adminShell.classList.contains('sidebar-open')) return;
    if (event.target.closest('#sidebar') || event.target.closest('#sidebarToggle')) return;
    adminShell.classList.remove('sidebar-open');
  });

  document.getElementById('logoutBtn')?.addEventListener('click', async () => {
    try {
      await fetch('/api/logout', { method: 'POST', credentials: 'same-origin' });
    } catch {
      /* abaikan */
    }
    window.location.href = '/login';
  });

  content.addEventListener('click', (event) => {
    const goto = event.target.closest('[data-goto]');
    if (goto) {
      if (goto.dataset.goto === 'helpdesk') {
        state.filter = 'all';
        state.query = '';
      }
      renderTab(goto.dataset.goto);
      return;
    }

    if (event.target.closest('[data-action="new-news"]')) {
      openNewsForm();
      return;
    }

    if (event.target.closest('[data-action="goto-helpdesk"]')) {
      state.filter = 'baru';
      state.query = '';
      renderTab('helpdesk');
      return;
    }

    const detail = event.target.closest('[data-helpdesk-detail]');
    if (detail) {
      openHelpdeskDetail(detail.dataset.helpdeskDetail);
      return;
    }

    const edit = event.target.closest('[data-news-edit]');
    if (edit) {
      openNewsForm(edit.dataset.newsEdit);
      return;
    }

    const del = event.target.closest('[data-news-delete]');
    if (del) {
      deleteNews(del.dataset.newsDelete);
      return;
    }

    const addRow = event.target.closest('[data-add-row]');
    if (addRow) {
      const group = addRow.closest('.repeat-group');
      const kind = group.dataset.kind;
      const rowHtml = kind === 'dusun' ? dusunRow() : kind === 'perangkat' ? perangkatRow() : pairRow();
      group.querySelector('.repeat-rows')?.insertAdjacentHTML('beforeend', rowHtml);
      return;
    }

    const removeRow = event.target.closest('[data-remove-row]');
    if (removeRow) {
      removeRow.closest('.repeat-row')?.remove();
      return;
    }

    const clearPhoto = event.target.closest('[data-clear-kades-photo]');
    if (clearPhoto) {
      const input = document.getElementById('v_fotoKades');
      const preview = document.getElementById('kadesPhotoPreview');
      if (input) input.value = '';
      if (preview) preview.innerHTML = `<span>${esc(initials(document.getElementById('v_kepalaDesa')?.value || ''))}</span>`;
      showToast('Foto kepala desa dihapus. Klik Simpan pengaturan untuk menerapkan.');
      return;
    }

    const clearPerangkatPhoto = event.target.closest('[data-clear-perangkat-photo]');
    if (clearPerangkatPhoto) {
      const row = clearPerangkatPhoto.closest('.repeat-row');
      const input = row?.querySelector('[data-field="foto"]');
      const preview = row?.querySelector('[data-perangkat-preview]');
      const nama = row?.querySelector('[data-field="nama"]')?.value || '';
      if (input) input.value = '';
      if (preview) preview.textContent = initials(nama);
      showToast('Foto perangkat dihapus. Klik Simpan pengaturan untuk menerapkan.');
      return;
    }

    const clearImage = event.target.closest('[data-clear-image]');
    if (clearImage) {
      const input = document.getElementById(clearImage.dataset.target);
      const preview = document.getElementById(clearImage.dataset.preview);
      if (input) input.value = '';
      if (preview) preview.innerHTML = icon('image', 26);
      showToast(`${clearImage.dataset.name || 'Foto'} dihapus. Klik Simpan pengaturan untuk menerapkan.`);
    }
  });

  content.addEventListener('change', async (event) => {
    const imageInput = event.target.matches('[data-image-input]') ? event.target : null;
    const isKades = event.target.id === 'kadesPhotoInput';
    const isPerangkat = event.target.matches('[data-perangkat-file]');
    if (!imageInput && !isKades && !isPerangkat) return;

    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      showToast('Ukuran foto melebihi 5 MB.');
      event.target.value = '';
      return;
    }

    const row = isPerangkat ? event.target.closest('.repeat-row') : null;
    const preview = imageInput
      ? document.getElementById(imageInput.dataset.preview)
      : isKades
        ? document.getElementById('kadesPhotoPreview')
        : row?.querySelector('[data-perangkat-preview]');
    const hidden = imageInput
      ? document.getElementById(imageInput.dataset.target)
      : isKades
        ? document.getElementById('v_fotoKades')
        : row?.querySelector('[data-field="foto"]');
    const nama = imageInput
      ? imageInput.dataset.name || ''
      : isKades
        ? document.getElementById('v_kepalaDesa')?.value || ''
        : row?.querySelector('[data-field="nama"]')?.value || '';

    if (preview) preview.innerHTML = `<span>Mengunggah…</span>`;
    try {
      const uploaded = await uploadToCloudinary(file, 'news');
      if (!uploaded?.secureUrl) throw new Error('Unggah foto tidak tersedia. Periksa konfigurasi Cloudinary.');
      if (hidden) hidden.value = uploaded.secureUrl;
      if (preview) preview.innerHTML = `<img src="${esc(uploaded.secureUrl)}" alt="Foto ${esc(nama || 'perangkat desa')}">`;
      showToast('Foto terunggah. Klik Simpan pengaturan untuk menerapkan.');
    } catch (error) {
      if (preview) {
        if (imageInput) preview.innerHTML = icon('image', 26);
        else preview.textContent = initials(nama);
      }
      showToast(error.message || 'Gagal mengunggah foto.');
    } finally {
      event.target.value = '';
    }
  });

  content.addEventListener('submit', async (event) => {
    if (event.target.id === 'statsForm') {
      event.preventDefault();
      await saveStats(event.target);
    } else if (event.target.id === 'villageForm') {
      event.preventDefault();
      await saveVillage(event.target);
    }
  });

  /* ------------------------- inisialisasi ------------------------- */

  async function init() {
    try {
      const me = await api('/api/me');
      state.staff = me.staff;
      applyStaff();

      state.data = await api('/api/admin/bootstrap');
      updateBadge();

      const hashTab = location.hash.replace('#', '');
      const initialTab = TABS[hashTab] ? hashTab : 'ringkasan';
      renderTab(initialTab);
    } catch (error) {
      content.innerHTML = `
        <div class="admin-card">
          <div class="admin-empty">
            ${icon('alert', 32)}
            <div style="margin-bottom:1rem">${esc(error.message || 'Tidak dapat memuat panel.')}</div>
            <button type="button" class="btn btn-primary" onclick="location.reload()">Muat ulang</button>
          </div>
        </div>`;
    }
  }

  init();
})();
