import React from 'react';
import { AppText as Text } from '@/components/ui/AppText';
import { StyleSheet, View } from 'react-native';
import { ChevronRight, Cpu, MapPin, Users } from 'lucide-react-native';
import { IconSizes, Spacing, Typography } from '@/theme/tokens';
import { Incident } from '@/types/domain';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { AnimatedPressable } from '@/components/ui/AnimatedPressable';
import { useTheme } from '@/theme/ThemeContext';
import {
  categoryLabel,
  incidentStatusToTone,
  severityToTone,
} from '@/constants/hazards';
import { formatCoords, formatDistance, formatRelativeTime } from '@/utils/formatting';

interface IncidentCardProps {
  incident: Incident;
  distanceMeters?: number | null;
  onPress: () => void;
}

export function IncidentCard({ incident, distanceMeters, onPress }: IncidentCardProps) {
  const { colors } = useTheme();
  const isHardware = incident.incidentSource === 'HARDWARE_SENSOR';

  return (
    <AnimatedPressable
      onPress={onPress}
      accessibilityRole="button"
      style={[
        styles.row,
        {
          borderColor: colors.border,
        },
      ]}
    >
      <View style={styles.topRow}>
        <View
          style={styles.sourceTag}
        >
          {isHardware ? (
            <Cpu size={IconSizes.xs} color={colors.textSecondary} />
          ) : (
            <Users size={IconSizes.xs} color={colors.textSecondary} />
          )}
          <Text style={[styles.sourceText, { color: colors.textSecondary }]}>
            {isHardware ? 'HARDWARE SENSOR' : 'COMMUNITY REPORT'}
          </Text>
        </View>
        <View style={styles.badges}>
          <StatusBadge label={incident.severity} tone={severityToTone(incident.severity)} />
          <StatusBadge
            label={incident.status.replace(/_/g, ' ')}
            tone={incidentStatusToTone(incident.status)}
            showDot={false}
          />
        </View>
      </View>

      <Text style={[styles.title, { color: colors.textPrimary }]} numberOfLines={2}>
        {incident.title}
      </Text>
      <Text style={[styles.category, { color: colors.textSecondary }]}>
        {categoryLabel(incident.hazardCategory)} · {incident.incidentReference}
      </Text>

      <View style={[styles.footer, { borderTopColor: colors.border }]}>
        <View style={styles.locRow}>
          <MapPin size={IconSizes.xs} color={colors.textTertiary} />
          <Text style={[styles.metaText, { color: colors.textSecondary }]} numberOfLines={1}>
            {incident.locationLabel || formatCoords(incident.latitude, incident.longitude)}
          </Text>
        </View>
        <View style={styles.rightMeta}>
          {typeof distanceMeters === 'number' ? (
            <Text style={[styles.distText, { color: colors.primary }]}>
              {formatDistance(distanceMeters)}
            </Text>
          ) : null}
          <Text style={[styles.timeText, { color: colors.textTertiary }]}>
            {formatRelativeTime(incident.createdAt)}
          </Text>
          <ChevronRight size={IconSizes.sm} color={colors.textTertiary} />
        </View>
      </View>
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  row: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.xs,
    marginBottom: Spacing.xs,
    flexWrap: 'wrap',
  },
  sourceTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  sourceText: {
    fontSize: 10,
    fontWeight: Typography.weight.bold,
    letterSpacing: 0.5,
  },
  badges: {
    flexDirection: 'row',
    gap: 6,
    flexWrap: 'wrap',
  },
  title: {
    fontSize: Typography.size.subhead,
    lineHeight: Typography.lineHeight.subhead,
    fontWeight: Typography.weight.bold,
    marginBottom: 4,
  },
  category: {
    fontSize: Typography.size.caption,
    marginBottom: Spacing.sm,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    paddingTop: Spacing.xs,
    gap: Spacing.xs,
  },
  locRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flex: 1,
  },
  metaText: {
    fontSize: Typography.size.caption,
    flex: 1,
  },
  rightMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  distText: {
    fontSize: Typography.size.caption,
    fontWeight: Typography.weight.bold,
  },
  timeText: {
    fontSize: Typography.size.caption,
  },
});
