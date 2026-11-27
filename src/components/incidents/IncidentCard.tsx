import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ChevronRight, Cpu, MapPin, Users } from 'lucide-react-native';
import { Colors, IconSizes, Radii, Spacing, Typography } from '@/theme/tokens';
import { Incident } from '@/types/domain';
import { StatusBadge } from '@/components/ui/StatusBadge';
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
  const isHardware = incident.incidentSource === 'HARDWARE_SENSOR';

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.card,
        isHardware && styles.hardwareCard,
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.topRow}>
        <View style={styles.sourceTag}>
          {isHardware ? (
            <Cpu size={IconSizes.xs} color={Colors.primary} />
          ) : (
            <Users size={IconSizes.xs} color={Colors.warning} />
          )}
          <Text style={[styles.sourceText, { color: isHardware ? Colors.primary : Colors.warning }]}>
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

      <Text style={styles.title} numberOfLines={2}>
        {incident.title}
      </Text>
      <Text style={styles.category}>
        {categoryLabel(incident.hazardCategory)} · {incident.incidentReference}
      </Text>

      <View style={styles.footer}>
        <View style={styles.locRow}>
          <MapPin size={IconSizes.xs} color={Colors.textTertiary} />
          <Text style={styles.metaText} numberOfLines={1}>
            {incident.locationLabel || formatCoords(incident.latitude, incident.longitude)}
          </Text>
        </View>
        <View style={styles.rightMeta}>
          {typeof distanceMeters === 'number' ? (
            <Text style={styles.distText}>{formatDistance(distanceMeters)}</Text>
          ) : null}
          <Text style={styles.timeText}>{formatRelativeTime(incident.createdAt)}</Text>
          <ChevronRight size={IconSizes.sm} color={Colors.textTertiary} />
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radii.md,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
  },
  hardwareCard: {
    borderLeftWidth: 3,
    borderLeftColor: Colors.primary,
  },
  pressed: {
    backgroundColor: Colors.surfaceTint,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.xs,
    marginBottom: Spacing.xs,
  },
  sourceTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  sourceText: {
    fontSize: Typography.size.micro,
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
    fontWeight: Typography.weight.semibold,
    color: Colors.textPrimary,
    marginBottom: 4,
  },
  category: {
    fontSize: Typography.size.caption,
    color: Colors.textSecondary,
    marginBottom: Spacing.sm,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: Colors.border,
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
    color: Colors.textSecondary,
    flex: 1,
  },
  rightMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  distText: {
    fontSize: Typography.size.caption,
    fontWeight: Typography.weight.semibold,
    color: Colors.primary,
  },
  timeText: {
    fontSize: Typography.size.caption,
    color: Colors.textTertiary,
  },
});
