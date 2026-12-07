(function () {
  const status = document.querySelector('#serviceStatus');
  const checkedAt = document.querySelector('#checkedAt');
  const button = document.querySelector('#refreshStatus');

  async function check() {
    button.disabled = true;
    status.className = 'status';
    status.lastElementChild.textContent = 'در حال بررسی…';
    try {
      const response = await fetch('/api/status', { cache: 'no-store' });
      const data = await response.json();
      const ok = response.ok && data.ok === true;
      status.className = `status ${ok ? 'ok' : 'bad'}`;
      status.lastElementChild.textContent = ok ? 'API اصلی پاسخ می‌دهد' : 'API اصلی آماده نیست';
    } catch {
      status.className = 'status bad';
      status.lastElementChild.textContent = 'API اصلی در دسترس نیست';
    } finally {
      checkedAt.textContent = `زمان بررسی: ${new Date().toLocaleString('fa-IR')}`;
      button.disabled = false;
    }
  }

  button.addEventListener('click', check);
  check();
})();
