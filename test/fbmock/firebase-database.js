const store = (window.__fbDb = window.__fbDb || {});
export function getDatabase() { return {}; }
export function ref(db, path) { return { path }; }
export async function get(r) { const v = store[r.path]; return { exists: () => v != null, val: () => v }; }
export async function set(r, v) { store[r.path] = v; }
export async function remove(r) { delete store[r.path]; }
