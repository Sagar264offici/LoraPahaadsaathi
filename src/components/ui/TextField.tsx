import React, { useState } from 'react';
import { CircleAlert } from 'lucide-react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { ControlHeights, FontFamily, Radii, Spacing, Typography } from '@/theme/tokens';
import { useTheme } from '@/theme/ThemeContext';

interface TextFieldProps extends TextInputProps {
  label: string;
  helperText?: string;
  errorText?: string;
}

export function TextField({
  label,
  helperText,
  errorText,
  style,
  multiline,
  onFocus,
  onBlur,
  ...props
}: TextFieldProps) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);

  const borderColor = errorText
    ? colors.danger
    : focused
      ? colors.primary
      : colors.borderStrong;

  return (
    <View style={styles.group}>
      <Text style={[styles.label, { color: colors.textSecondary }]}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        {...(errorText ? { 'aria-invalid': true } : {})}
        placeholderTextColor={colors.textTertiary}
        multiline={multiline}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[
          styles.input,
          {
            backgroundColor: colors.inputBg,
            borderColor,
            color: colors.textPrimary,
          },
          multiline && styles.multiline,
          style,
        ]}
        {...props}
      />
      {errorText ? (
        <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.error}>
          <CircleAlert size={14} color={colors.danger} />
          <Text style={[styles.errorText, { color: colors.danger }]}>{errorText}</Text>
        </View>
      ) : helperText ? (
        <Text style={[styles.helperText, { color: colors.textTertiary }]}>{helperText}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    marginBottom: Spacing.sm,
  },
  label: {
    fontSize: 10,
    fontWeight: Typography.weight.bold,
    letterSpacing: 0.7,
    textTransform: 'uppercase',
    marginBottom: 6,
  },
  input: {
    minHeight: ControlHeights.standard,
    borderWidth: 1,
    borderRadius: Radii.md,
    fontFamily: FontFamily.body,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    fontSize: Typography.size.body,
  },
  multiline: {
    minHeight: 96,
    textAlignVertical: 'top',
    paddingTop: Spacing.sm,
  },
  helperText: {
    fontSize: Typography.size.caption,
    marginTop: 4,
  },
  error: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.xs, marginTop: 4 },
  errorText: {
    flex: 1,
    fontSize: Typography.size.caption,
  },
});
