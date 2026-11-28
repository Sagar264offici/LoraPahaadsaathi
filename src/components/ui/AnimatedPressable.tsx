import React, { useRef, useState } from 'react';
import { Animated, Pressable, StyleSheet, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

interface AnimatedPressableProps extends Omit<PressableProps, 'style'> {
  style?: StyleProp<ViewStyle>;
}

export function AnimatedPressable({
  style,
  children,
  onFocus,
  onBlur,
  onPressIn,
  onPressOut,
  accessibilityRole = 'button',
  ...props
}: AnimatedPressableProps) {
  const [focused, setFocused] = useState(false);
  const reduceMotion = useReducedMotion();
  const feedback = useRef(new Animated.Value(0)).current;

  const setPressed = (pressed: boolean) => {
    Animated.timing(feedback, {
      toValue: pressed ? 1 : 0,
      duration: reduceMotion ? 0 : 120,
      useNativeDriver: true,
    }).start();
  };

  return (
    <Pressable
      {...props}
      accessibilityRole={accessibilityRole}
      style={style}
      onFocus={(event) => {
        setFocused(true);
        onFocus?.(event);
      }}
      onBlur={(event) => {
        setFocused(false);
        onBlur?.(event);
      }}
      onPressIn={(event) => {
        setPressed(true);
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        setPressed(false);
        onPressOut?.(event);
      }}
    >
      {(state) => (
        <>
          {typeof children === 'function' ? children(state) : children}
          <Animated.View pointerEvents="none" accessible={false} style={[styles.feedback, { opacity: feedback }]} />
          {focused ? <Animated.View pointerEvents="none" accessible={false} style={styles.focus} /> : null}
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  feedback: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(100, 116, 139, 0.22)', borderRadius: 6 },
  focus: { ...StyleSheet.absoluteFill, borderWidth: 2, borderColor: '#3173B2', borderRadius: 6 },
});
