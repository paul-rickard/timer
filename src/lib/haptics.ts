import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

const enabled = Platform.OS === 'ios' || Platform.OS === 'android';

export const tap = () => enabled && Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
export const light = () => enabled && Haptics.selectionAsync().catch(() => {});
export const success = () =>
  enabled && Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
export const warn = () => enabled && Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
