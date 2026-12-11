(function () {
  // Billing-period toggle (monthly / 3-month / yearly). Prices are not set
  // yet, so this only switches the period label and the discount-badge
  // structure — every price stays «به‌زودی».
  const LABELS = {
    monthly: 'دوره ماهانه',
    quarterly: 'دوره سه‌ماهه',
    yearly: 'دوره یک‌ساله',
  };
  const buttons = Array.from(document.querySelectorAll('.period-btn'));
  const note = document.getElementById('periodNote');
  const lines = Array.from(document.querySelectorAll('[data-period-line]'));
  if (!buttons.length) return;

  function select(period) {
    const label = LABELS[period] || LABELS.monthly;
    buttons.forEach((btn) => {
      const on = btn.dataset.period === period;
      btn.classList.toggle('on', on);
      btn.classList.toggle('ghost', !on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    lines.forEach((line) => { line.textContent = label; });
    if (note) {
      note.textContent = period === 'monthly'
        ? `${label} — قیمت به‌زودی اعلام می‌شود.`
        : `${label} — قیمت و تخفیف این دوره به‌زودی اعلام می‌شود.`;
    }
  }

  buttons.forEach((btn) => btn.addEventListener('click', () => select(btn.dataset.period)));
  select('monthly');
})();
