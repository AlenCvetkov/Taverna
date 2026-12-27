import { state } from '../state.js';

export async function api(path, opts = {}) {
  const r = await fetch(path, {
    credentials: 'same-origin',
    ...opts,
    headers: {
      ...(opts.body
        ? {
            'Content-Type': 'application/json',
          }
        : {}),
      ...(opts.headers || {}),
    },
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) {
    const error = new Error(d.error || 'Барањето не успеа.');
    error.status = r.status;
    throw error;
  }
  return d;
}

export async function loadProducts(kind) {
  state.products = (await api('/api/products?includeUnavailable=true' + (kind ? '&kind=' + kind : ''))).products;
}
