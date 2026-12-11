'use strict';

(function () {
  const icon = (name, size) => window.Icons.get(name, size);

  document.querySelectorAll('[data-ico]').forEach((el) => {
    el.innerHTML = icon(el.dataset.ico, 17);
  });

  const yearEl = document.getElementById('loginYear');
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  const form = document.getElementById('loginForm');
  const alertBox = document.getElementById('loginAlert');
  const alertText = document.getElementById('loginAlertText');
  const button = document.getElementById('loginBtn');
  const usernameInput = document.getElementById('username');
  const passwordInput = document.getElementById('password');
  const toggle = document.getElementById('togglePassword');

  function showError(message) {
    if (!alertBox) return;
    alertText.textContent = message;
    alertBox.classList.add('show');
  }

  function hideError() {
    alertBox?.classList.remove('show');
  }

  fetch('/api/public', { headers: { Accept: 'application/json' } })
    .then((response) => (response.ok ? response.json() : null))
    .then((data) => {
      if (!data?.village) return;
      document.querySelectorAll('[data-village-name]').forEach((el) => {
        el.textContent = data.village.nama;
      });
      document.title = `Login Staff — ${data.village.nama}`;
    })
    .catch(() => {});

  fetch('/api/me', { headers: { Accept: 'application/json' } })
    .then((response) => {
      if (response.ok) window.location.replace('/admin');
    })
    .catch(() => {});

  if (toggle) {
    toggle.addEventListener('click', () => {
      const visible = passwordInput.type === 'text';
      passwordInput.type = visible ? 'password' : 'text';
      toggle.setAttribute('aria-label', visible ? 'Tampilkan kata sandi' : 'Sembunyikan kata sandi');
      toggle.innerHTML = icon(visible ? 'eye' : 'lock', 17);
      passwordInput.focus();
    });
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    hideError();

    const username = usernameInput.value.trim();
    const password = passwordInput.value;

    if (!username || !password) {
      showError('Isi nama pengguna dan kata sandi terlebih dahulu.');
      return;
    }

    button.disabled = true;
    const original = button.innerHTML;
    button.innerHTML = 'Memverifikasi…';

    try {
      const response = await fetch('/api/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });
      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(result.error || 'Nama pengguna atau kata sandi salah.');
      }

      window.location.href = '/admin';
    } catch (error) {
      showError(error.message || 'Tidak dapat masuk. Periksa koneksi lalu coba lagi.');
      passwordInput.select();
    } finally {
      button.disabled = false;
      button.innerHTML = original;
    }
  });
})();
