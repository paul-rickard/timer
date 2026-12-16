import { useEffect, useState } from 'react';
import { Dimensions, Keyboard, LayoutAnimation, Platform } from 'react-native';

/**
 * Height of the on-screen keyboard (0 when hidden), animated in step with it.
 * Sheets lift themselves by this, since KeyboardAvoidingView doesn't move absolutely
 * positioned children.
 */
export function useKeyboardHeight() {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const ios = Platform.OS === 'ios';
    const animate = (duration?: number) => {
      if (ios && duration) LayoutAnimation.configureNext(LayoutAnimation.create(duration, 'keyboard', 'opacity'));
    };
    const show = Keyboard.addListener(ios ? 'keyboardWillChangeFrame' : 'keyboardDidShow', (e) => {
      animate(e.duration);
      // A floating/undocked iPad keyboard doesn't cover the bottom of the screen.
      const { screenY, height: h } = e.endCoordinates;
      const docked = screenY + h >= Dimensions.get('screen').height - 1;
      // keyboardWillChangeFrame also fires on the way down: off-screen means hidden.
      const visible = screenY < Dimensions.get('screen').height;
      setHeight(docked && visible ? h : 0);
    });
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', (e) => {
      animate(e?.duration);
      setHeight(0);
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return height;
}
