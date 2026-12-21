import { useState } from 'react';
import type { ReactNode } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import type { StyleProp, TextInputProps, TextStyle, ViewStyle } from 'react-native';

import { COLORS, FONT_SIZE, RADIUS, SPACING } from './tokens';

type AppTextInputProps = Omit<TextInputProps, 'style'> & {
  error?: string;
  inputStyle?: StyleProp<TextStyle>;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  containerStyle?: StyleProp<ViewStyle>;
};

export function AppTextInput({
  error,
  inputStyle,
  leftIcon,
  rightIcon,
  containerStyle,
  onBlur,
  onFocus,
  ...textInputProps
}: AppTextInputProps) {
  const [isFocused, setIsFocused] = useState(false);
  const borderColor = error ? COLORS.error : isFocused ? COLORS.primary : COLORS.border;

  return (
    <View style={containerStyle}>
      <View style={[styles.inputContainer, { borderColor }]}>
        {leftIcon ? <View style={styles.icon}>{leftIcon}</View> : null}
        <TextInput
          {...textInputProps}
          aria-invalid={Boolean(error)}
          onBlur={(event) => {
            setIsFocused(false);
            onBlur?.(event);
          }}
          onFocus={(event) => {
            setIsFocused(true);
            onFocus?.(event);
          }}
          placeholderTextColor={textInputProps.placeholderTextColor ?? COLORS.placeholder}
          style={[styles.input, inputStyle]}
          underlineColorAndroid="transparent"
        />
        {rightIcon ? <View style={styles.icon}>{rightIcon}</View> : null}
      </View>
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  inputContainer: {
    alignItems: 'center',
    backgroundColor: COLORS.background,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    flexDirection: 'row',
    minHeight: 48,
    paddingHorizontal: SPACING.md,
  },
  input: {
    minWidth: 0,
    color: COLORS.text,
    flex: 1,
    fontSize: FONT_SIZE.md,
    minHeight: 46,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.sm,
  },
  icon: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  error: {
    color: COLORS.error,
    fontSize: FONT_SIZE.xs,
    marginTop: SPACING.xs,
  },
});
