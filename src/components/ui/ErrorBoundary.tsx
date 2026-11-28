import React from 'react';
import { AppText as Text } from '@/components/ui/AppText';
import { StyleSheet, View } from 'react-native';
import { AlertTriangle } from 'lucide-react-native';
import { useTheme } from '@/theme/ThemeContext';
import { IconSizes, Spacing, Typography } from '@/theme/tokens';
import { Button } from './Button';

function ErrorFallback({
  message,
  onReset,
}: {
  message: string;
  onReset: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <View
        style={[
          styles.iconCircle,
          { backgroundColor: colors.dangerSoft, borderColor: colors.dangerBorder },
        ]}
      >
        <AlertTriangle size={IconSizes.lg} color={colors.danger} />
      </View>
      <Text style={[styles.title, { color: colors.textPrimary }]}>
        Operational View Interrupted
      </Text>
      <Text style={[styles.message, { color: colors.textSecondary }]}>{message}</Text>
      <Button label="Reload View" onPress={onReset} variant="primary" />
    </View>
  );
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected application error occurred.',
    };
  }

  handleReset = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <ErrorFallback message={this.state.errorMessage} onReset={this.handleReset} />
      );
    }
    return this.props.children;
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.lg,
    gap: Spacing.sm,
  },
  iconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.xs,
  },
  title: {
    fontSize: Typography.size.title,
    fontWeight: Typography.weight.bold,
    textAlign: 'center',
  },
  message: {
    fontSize: Typography.size.bodySm,
    textAlign: 'center',
    marginBottom: Spacing.sm,
    maxWidth: 320,
  },
});
