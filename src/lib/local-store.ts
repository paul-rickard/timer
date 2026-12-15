import AsyncStorage from '@react-native-async-storage/async-storage';

/** Small device-local values (last email, "choose a new PIN" flag). */
export const localStore = {
  get: (key: string) => AsyncStorage.getItem(key).catch(() => null),
  set: (key: string, value: string) => AsyncStorage.setItem(key, value).catch(() => {}),
  remove: (key: string) => AsyncStorage.removeItem(key).catch(() => {}),
};
