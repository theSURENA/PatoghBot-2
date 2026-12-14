import React from 'react';

// A render crash used to freeze the whole SPA silently (blank/stuck page,
// only a manual refresh helped). Catch it, show a Persian recovery screen.
export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: unknown) { console.error('PatoghBot UI crash:', error); }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div dir="rtl" style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0C0A12', color: '#F4F1EA', fontFamily: 'inherit', padding: 24 }}>
        <div style={{ maxWidth: 420, textAlign: 'center' }}>
          <h1 style={{ fontSize: 20, fontWeight: 800, marginBottom: 8 }}>یه جای صفحه گیر کرد</h1>
          <p style={{ opacity: 0.75, fontSize: 14, marginBottom: 16 }}>خطایی در نمایش صفحه پیش آمد. با دکمه‌ی زیر صفحه تازه می‌شود؛ اطلاعات کانال شما سر جایش است.</p>
          <button type="button" onClick={() => window.location.reload()}
            style={{ background: '#F5B544', color: '#1A1206', border: 0, borderRadius: 12, padding: '10px 22px', fontWeight: 800, cursor: 'pointer' }}>
            تازه‌سازی صفحه
          </button>
        </div>
      </div>
    );
  }
}
