import { Easing, SlideInDown } from 'react-native-reanimated';

/** Bottom sheets slide up and settle: quick ease-out, no bounce. */
export const sheetEnter = () => SlideInDown.duration(240).easing(Easing.out(Easing.cubic));
