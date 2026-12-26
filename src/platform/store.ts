/** localStorage, o kur jis uždraustas, laikina atmintis. */
function open(): Pick<Storage, 'getItem' | 'setItem'> {
  try {
    localStorage.setItem('kapi.test', '1');
    return localStorage;
  } catch {
    const memory = new Map<string, string>();
    return { getItem: (k) => memory.get(k) ?? null, setItem: (k, v) => void memory.set(k, v) };
  }
}
export const store = open();

export function load<T>(key: string, fallback: T): T {
  const saved = store.getItem(key);
  return saved ? JSON.parse(saved) : fallback;
}
export function save(key: string, value: unknown) {
  try {
    store.setItem(key, JSON.stringify(value));
  } catch (error) {
    console.warn('Nepavyko išsaugoti', key, error);
  }
}
