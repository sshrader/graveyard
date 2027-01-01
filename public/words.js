// Dollars and ages in short form.
export const money = (v) => { if (v == null) return 'unknown'; const a = Math.abs(v); return '$' + (a >= 1e9 ? (v / 1e9).toFixed(2) + 'B' : a >= 1e6 ? (v / 1e6).toFixed(2) + 'M' : a >= 1e4 ? Math.round(v / 1e3) + 'K' : a >= 1e3 ? (v / 1e3).toFixed(1).replace(/\.0$/, '') + 'K' : Math.round(v)); };
export const span = (ms) => { const m = Math.max(1, Math.round(ms / 60e3)); if (m < 60) return m + 'm'; const h = Math.floor(m / 60); if (h < 48) return h + 'h' + (m % 60 && h < 10 ? ' ' + (m % 60) + 'm' : ''); return Math.floor(h / 24) + ' days'; };
