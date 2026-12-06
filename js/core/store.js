// Persistencia local. Todo vive en el móvil; si el almacenamiento falla, la app sigue funcionando en memoria.
const PREFIX = 'juegos:';
const mem = {};

export function load(key, fallback) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw == null ? (key in mem ? mem[key] : fallback) : JSON.parse(raw);
  } catch { return key in mem ? mem[key] : fallback; }
}

export function save(key, value) {
  mem[key] = value;
  try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch { /* sin almacenamiento */ }
}

export function remove(key) {
  delete mem[key];
  try { localStorage.removeItem(PREFIX + key); } catch { /* nada */ }
}

const DEFAULT_SETTINGS = { sound: true, vibration: true, buttons: false, noRepeat: true };
export const settings = Object.assign({}, DEFAULT_SETTINGS, load('settings', {}));
export function saveSettings() { save('settings', settings); }
