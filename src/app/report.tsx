import React, { useEffect, useState } from 'react';
import {
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { Camera, CheckCircle2, Image as ImageIcon, MapPin } from 'lucide-react-native';
import { Colors, IconSizes, Radii, Spacing, Typography } from '@/theme/tokens';
import { COMMUNITY_HAZARD_CATEGORIES } from '@/constants/hazards';
import { HazardCategory } from '@/types/domain';
import { useConnectivity } from '@/hooks/useConnectivity';
import { usePahaadSaathiSession } from '@/hooks/usePahaadSaathiData';
import { submitCommunityReport } from '@/features/reporting/reportingService';
import { SurfaceCard } from '@/components/ui/SurfaceCard';
import { TextField } from '@/components/ui/TextField';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { BottomTabBar } from '@/components/navigation/BottomTabBar';

export default function ReportHazardScreen() {
  const router = useRouter();
  const { isOnline } = useConnectivity();
  const { profile } = usePahaadSaathiSession();

  const [category, setCategory] = useState<HazardCategory>('landslide_rockfall');
  const [description, setDescription] = useState('');
  const [locationLabel, setLocationLabel] = useState('');
  const [roadCondition, setRoadCondition] = useState('');
  const [latStr, setLatStr] = useState('30.52840');
  const [lonStr, setLonStr] = useState('79.51920');
  const [photo, setPhoto] = useState<{
    uri: string;
    mimeType: string | null;
    fileSize: number;
  } | null>(null);
  const [previewStep, setPreviewStep] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [gpsDetected, setGpsDetected] = useState(false);

  const detectGps = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission Needed', 'Location permission denied. Adjust coordinates manually.');
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setLatStr(pos.coords.latitude.toFixed(5));
      setLonStr(pos.coords.longitude.toFixed(5));
      setGpsDetected(true);
    } catch {
      Alert.alert('GPS Unavailable', 'Enter approximate latitude and longitude manually.');
    }
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted' || !active) return;
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        if (!active) return;
        setLatStr(pos.coords.latitude.toFixed(5));
        setLonStr(pos.coords.longitude.toFixed(5));
        setGpsDetected(true);
      } catch {
        // Optional GPS on mount
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const pickImage = async (fromCamera: boolean) => {
    const perm = fromCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (perm.status !== 'granted') {
      Alert.alert('Permission Required', 'Allow camera or photo access to attach original evidence.');
      return;
    }
    const res = fromCamera
      ? await ImagePicker.launchCameraAsync({ quality: 0.85, allowsEditing: false })
      : await ImagePicker.launchImageLibraryAsync({ quality: 0.85, allowsEditing: false });

    if (!res.canceled && res.assets[0]) {
      const asset = res.assets[0];
      setPhoto({
        uri: asset.uri,
        mimeType: asset.mimeType ?? 'image/jpeg',
        fileSize: asset.fileSize ?? 0,
      });
    }
  };

  const handleSubmit = async () => {
    if (!profile) {
      Alert.alert('Sign In Required', 'Please sign in on the Account tab before submitting a report.', [
        { text: 'Go to Account', onPress: () => router.push('/profile' as any) },
        { text: 'Cancel', style: 'cancel' },
      ]);
      return;
    }
    const lat = Number(latStr);
    const lon = Number(lonStr);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      Alert.alert('Invalid Coordinates', 'Enter valid latitude (-90..90) and longitude (-180..180).');
      return;
    }
    if (description.trim().length < 4) {
      Alert.alert('Description Required', 'Provide a short factual description of what you observed.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await submitCommunityReport({
        userId: profile.id,
        isOnline,
        reportCategory: category,
        originalDescription: description,
        latitude: lat,
        longitude: lon,
        locationLabel: locationLabel.trim() || null,
        roadCondition: roadCondition.trim() || null,
        localPhotoUri: photo?.uri ?? null,
        localPhotoMime: photo?.mimeType ?? null,
        localPhotoSize: photo?.fileSize ?? 0,
      });

      setPreviewStep(false);
      setDescription('');
      setPhoto(null);

      Alert.alert(
        result.mode === 'SYNCED' ? 'Report Submitted' : 'Queued Offline',
        result.mode === 'SYNCED'
          ? 'Your original evidence is stored privately and queued for AI-assisted & moderator review.'
          : 'Saved to local SQLite outbox. It will upload automatically without duplication when connectivity returns.',
        [{ text: 'View Community Feed', onPress: () => router.replace('/community' as any) }]
      );
    } catch (err) {
      Alert.alert('Submission Error', err instanceof Error ? err.message : 'Unable to save report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Report Hazard (Fallback)</Text>
        <StatusBadge label={isOnline ? 'ONLINE' : 'OFFLINE QUEUE'} tone={isOnline ? 'safe' : 'warning'} />
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        <SurfaceCard tone="muted" padding="sm" style={{ marginBottom: Spacing.md }}>
          <Text style={styles.noticeText}>
            Community reports supplement fixed Arduino sensor towers when coverage is missing, offline, or requires photographic corroboration. Your original description and photo are never overwritten by AI.
          </Text>
        </SurfaceCard>

        {previewStep ? (
          <SurfaceCard style={{ marginBottom: Spacing.md }}>
            <StatusBadge label="ORIGINAL REPORT PREVIEW" tone="info" style={{ marginBottom: Spacing.sm }} />
            <Text style={styles.previewCategory}>
              {COMMUNITY_HAZARD_CATEGORIES.find((c) => c.id === category)?.label}
            </Text>
            <Text style={styles.previewDesc}>{description}</Text>
            <Text style={styles.previewMeta}>
              Coordinates: {latStr}, {lonStr} {locationLabel ? `· ${locationLabel}` : ''}
            </Text>
            {photo ? (
              <Image source={{ uri: photo.uri }} style={styles.previewImg} resizeMode="cover" />
            ) : (
              <Text style={styles.previewMeta}>No photograph attached</Text>
            )}

            <View style={styles.previewBtns}>
              <Button
                label="Edit Report"
                onPress={() => setPreviewStep(false)}
                variant="secondary"
                style={{ flex: 1 }}
              />
              <Button
                label="Confirm & Submit"
                onPress={handleSubmit}
                loading={submitting}
                style={{ flex: 1 }}
                icon={<CheckCircle2 size={IconSizes.sm} color={Colors.textInverse} />}
              />
            </View>
          </SurfaceCard>
        ) : (
          <>
            <Text style={styles.sectionLabel}>1. HAZARD CATEGORY</Text>
            <View style={styles.categoryGrid}>
              {COMMUNITY_HAZARD_CATEGORIES.map((item) => {
                const selected = category === item.id;
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => setCategory(item.id)}
                    style={[styles.catChip, selected && styles.catChipSelected]}
                  >
                    <Text style={[styles.catTitle, selected && styles.catTitleSelected]}>
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.sectionLabel}>2. LOCATION & ROAD CONDITION</Text>
            <SurfaceCard style={{ marginBottom: Spacing.md }}>
              <View style={styles.gpsHeader}>
                <View style={styles.gpsLeft}>
                  <MapPin size={IconSizes.sm} color={Colors.primary} />
                  <Text style={styles.gpsText}>
                    {gpsDetected ? 'GPS coordinates captured' : 'Manual coordinate entry'}
                  </Text>
                </View>
                <Button label="Refresh GPS" onPress={detectGps} variant="ghost" size="compact" />
              </View>
              <View style={styles.coordRow}>
                <View style={{ flex: 1 }}>
                  <TextField label="Latitude" value={latStr} onChangeText={setLatStr} keyboardType="numeric" />
                </View>
                <View style={{ flex: 1 }}>
                  <TextField label="Longitude" value={lonStr} onChangeText={setLonStr} keyboardType="numeric" />
                </View>
              </View>
              <TextField
                label="Landmark / Milepost (Optional)"
                value={locationLabel}
                onChangeText={setLocationLabel}
                placeholder="e.g. NH-07 Km 244 near Helang bridge"
              />
              <TextField
                label="Road Condition (Optional)"
                value={roadCondition}
                onChangeText={setRoadCondition}
                placeholder="e.g. Single-lane passable, blocked by boulders"
              />
            </SurfaceCard>

            <Text style={styles.sectionLabel}>3. DESCRIPTION & ORIGINAL PHOTOGRAPH</Text>
            <SurfaceCard style={{ marginBottom: Spacing.md }}>
              <TextField
                label="Observed Hazard Description"
                value={description}
                onChangeText={setDescription}
                placeholder="Describe road obstruction, debris, water level, or damage..."
                multiline
              />
              <View style={styles.photoBtnRow}>
                <Button
                  label="Take Photo"
                  onPress={() => pickImage(true)}
                  variant="secondary"
                  size="compact"
                  style={{ flex: 1 }}
                  icon={<Camera size={IconSizes.xs} color={Colors.primary} />}
                />
                <Button
                  label="Choose Photo"
                  onPress={() => pickImage(false)}
                  variant="secondary"
                  size="compact"
                  style={{ flex: 1 }}
                  icon={<ImageIcon size={IconSizes.xs} color={Colors.primary} />}
                />
              </View>
              {photo ? (
                <Image source={{ uri: photo.uri }} style={styles.previewImg} resizeMode="cover" />
              ) : null}
            </SurfaceCard>

            <Button
              label="Review Original Report"
              onPress={() => setPreviewStep(true)}
              disabled={description.trim().length < 4}
            />
          </>
        )}
      </ScrollView>

      <BottomTabBar role={profile?.role} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  headerTitle: { fontSize: Typography.size.subhead, fontWeight: Typography.weight.bold, color: Colors.textPrimary },
  scroll: { flex: 1 },
  content: { padding: Spacing.md, paddingBottom: Spacing.xl },
  noticeText: { fontSize: Typography.size.caption, lineHeight: Typography.lineHeight.caption, color: Colors.textSecondary },
  sectionLabel: {
    fontSize: Typography.size.micro,
    fontWeight: Typography.weight.bold,
    color: Colors.textSecondary,
    letterSpacing: 0.7,
    marginBottom: Spacing.xs,
  },
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
    marginBottom: Spacing.md,
  },
  catChip: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: Radii.sm,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.surface,
  },
  catChipSelected: {
    backgroundColor: Colors.primarySoft,
    borderColor: Colors.primary,
  },
  catTitle: { fontSize: Typography.size.caption, color: Colors.textSecondary, fontWeight: Typography.weight.medium },
  catTitleSelected: { color: Colors.primary, fontWeight: Typography.weight.bold },
  gpsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.sm,
  },
  gpsLeft: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  gpsText: { fontSize: Typography.size.bodySm, fontWeight: Typography.weight.semibold, color: Colors.textPrimary },
  coordRow: { flexDirection: 'row', gap: Spacing.sm },
  photoBtnRow: { flexDirection: 'row', gap: Spacing.sm, marginBottom: Spacing.sm },
  previewImg: { width: '100%', height: 180, borderRadius: Radii.sm, marginTop: Spacing.xs, backgroundColor: Colors.surfaceMuted },
  previewCategory: { fontSize: Typography.size.subhead, fontWeight: Typography.weight.bold, color: Colors.textPrimary, marginBottom: 4 },
  previewDesc: { fontSize: Typography.size.body, color: Colors.textPrimary, marginBottom: Spacing.xs },
  previewMeta: { fontSize: Typography.size.caption, color: Colors.textSecondary, marginBottom: Spacing.sm },
  previewBtns: { flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.sm },
});
