/** Small device-local values (last email, "choose a new PIN" flag). Safe during static rendering. */
const ls = () => (typeof window === 'undefined' ? null : window.localStorage);

export const localStore = {
  get: async (key: string) => ls()?.getItem(key) ?? null,
  set: async (key: string, value: string) => ls()?.setItem(key, value),
  remove: async (key: string) => ls()?.removeItem(key),
};
