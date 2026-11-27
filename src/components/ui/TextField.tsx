import React from 'react';
import { StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { Colors, ControlHeights, Radii, Spacing, Typography } from '@/theme/tokens';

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
  ...props
}: TextFieldProps) {
  return (
    <View style={styles.group}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        placeholderTextColor={Colors.textTertiary}
        multiline={multiline}
        style={[
          styles.input,
          multiline && styles.multiline,
          errorText ? styles.inputError : null,
          style,
        ]}
        {...props}
      />
      {errorText ? (
        <Text style={styles.errorText}>{errorText}</Text>
      ) : helperText ? (
        <Text style={styles.helperText}>{helperText}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    marginBottom: Spacing.md,
  },
  label: {
    fontSize: Typography.size.micro,
    fontWeight: Typography.weight.bold,
    color: Colors.textSecondary,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    marginBottom: Spacing.xxs,
  },
  input: {
    minHeight: ControlHeights.standard,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radii.sm,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    fontSize: Typography.size.body,
    color: Colors.textPrimary,
  },
  multiline: {
    minHeight: 96,
    textAlignVertical: 'top',
    paddingTop: Spacing.sm,
  },
  inputError: {
    borderColor: Colors.danger,
  },
  helperText: {
    fontSize: Typography.size.caption,
    color: Colors.textTertiary,
    marginTop: Spacing.xxs,
  },
  errorText: {
    fontSize: Typography.size.caption,
    color: Colors.danger,
    marginTop: Spacing.xxs,
  },
});
