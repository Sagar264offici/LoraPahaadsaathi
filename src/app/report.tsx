import { ScreenHeader } from '@/components/ui/ScreenHeader';
import React, { useMemo, useState } from 'react';
import { AppText as Text } from '@/components/ui/AppText';
import { Image, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import {
  Camera,
  CheckCircle2,
  Image as ImageIcon,
  MapPin,
  RefreshCw,
  Trash2,
} from 'lucide-react-native';
import { IconSizes, Spacing, Typography } from '@/theme/tokens';
import { COMMUNITY_HAZARD_CATEGORIES } from '@/constants/hazards';
import { HazardCategory } from '@/types/domain';
import { useConnectivity } from '@/hooks/useConnectivity';
import { usePahaadSaathiSession } from '@/hooks/usePahaadSaathiData';
import { submitCommunityReport } from '@/features/reporting/reportingService';
import { ContentSection } from '@/components/ui/ContentSection';
import { TextField } from '@/components/ui/TextField';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { AnimatedPressable } from '@/components/ui/AnimatedPressable';
import { ThemeColors, useTheme } from '@/theme/ThemeContext';
import { BottomTabBar } from '@/components/navigation/BottomTabBar';

export default function ReportHazardScreen() {
  const { isOnline } = useConnectivity();
  const { profile } = usePahaadSaathiSession();
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);

  const [category, setCategory] = useState<HazardCategory>('landslide_rockfall');
  const [description, setDescription] = useState('');
  const [locationLabel, setLocationLabel] = useState('');
  const [roadCondition, setRoadCondition] = useState('');
  const [latStr, setLatStr] = useState('');
  const [lonStr, setLonStr] = useState('');
  const [photo, setPhoto] = useState<{
    uri: string;
    mimeType: string | null;
    fileSize: number;
  } | null>(null);
  const [reviewAttempted, setReviewAttempted] = useState(false);
  const [previewStep, setPreviewStep] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ message: string; success?: boolean } | null>(null);
  const [gpsDetected, setGpsDetected] = useState(false);

  const detectGps = async () => {
    setFeedback(null);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setFeedback({ message: 'Location permission was denied. Enter coordinates manually.' });
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setLatStr(pos.coords.latitude.toFixed(5));
      setLonStr(pos.coords.longitude.toFixed(5));
      setGpsDetected(true);
    } catch {
      setFeedback({ message: 'GPS is unavailable. Enter approximate coordinates manually.' });
    }
  };

  const pickImage = async (fromCamera: boolean) => {
    setFeedback(null);
    try {
      if (Platform.OS !== 'web') {
        const permission = fromCamera
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (permission.status !== 'granted') {
          setFeedback({ message: 'Allow camera or photo access to attach a photo.' });
          return;
        }
      }

      const result = fromCamera
        ? await ImagePicker.launchCameraAsync({ quality: 0.85, allowsEditing: false })
        : await ImagePicker.launchImageLibraryAsync({ quality: 0.85, allowsEditing: false });
      const asset = result.canceled ? undefined : result.assets[0];
      if (asset) {
        setPhoto({
          uri: asset.uri,
          mimeType: asset.mimeType ?? 'image/jpeg',
          fileSize: asset.fileSize ?? 0,
        });
      }
    } catch {
      setFeedback({ message: 'Could not open the photo picker. Try choosing a photo from your library.' });
    }
  };

  const lat = Number(latStr);
  const lon = Number(lonStr);
  const latitudeError = !latStr.trim() || !Number.isFinite(lat) || lat < -90 || lat > 90
    ? 'Enter a latitude from −90 to 90.'
    : undefined;
  const longitudeError = !lonStr.trim() || !Number.isFinite(lon) || lon < -180 || lon > 180
    ? 'Enter a longitude from −180 to 180.'
    : undefined;
  const descriptionError = description.trim().length < 4
    ? 'Describe what you observed.'
    : undefined;

  const validateReport = () => {
    setReviewAttempted(true);
    if (latitudeError || longitudeError || descriptionError) {
      setFeedback({ message: 'Check the highlighted fields before reviewing your report.' });
      return null;
    }
    setFeedback(null);
    return { lat, lon };
  };

  const handleSubmit = async () => {
    if (submitting) return;
    if (!profile) {
      setFeedback({ message: 'Sign in from the Account tab to submit your report.' });
      return;
    }
    const coordinates = validateReport();
    if (!coordinates) return;
    const { lat, lon } = coordinates;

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
      setReviewAttempted(false);
      setDescription('');
      setPhoto(null);

      setFeedback({
        success: true,
        message: result.mode === 'SYNCED'
          ? 'Report submitted for review.'
          : 'Report queued. It will sync when you are back online.',
      });
    } catch (err) {
      setFeedback({ message: err instanceof Error ? err.message : 'Unable to save the report.' });
    } finally {
      setSubmitting(false);
    }
  };

  const selectedCategoryObj = COMMUNITY_HAZARD_CATEGORIES.find((c) => c.id === category);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScreenHeader
        title="Report a hazard"
        subtitle="Location and evidence"
        actions={<StatusBadge label={isOnline ? 'Online' : 'Reports will sync when online'} tone={isOnline ? 'safe' : 'warning'} />}
      />

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled">
        {feedback?.success ? (
          <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.feedback}>
            <Text style={{ color: feedback.success ? colors.safe : colors.danger }}>{feedback.message}</Text>
          </View>
        ) : null}
        <ContentSection tone="muted" padding="sm" style={{ marginBottom: Spacing.md }}>
          <Text style={styles.noticeText}>
            Describe what you saw and confirm the location. Add a photo if you can take one safely.
          </Text>
        </ContentSection>

        {previewStep ? (
          <View>
            {feedback && !feedback.success ? <Text accessibilityRole="alert" style={styles.errorText}>{feedback.message}</Text> : null}
            <ContentSection style={{ marginBottom: Spacing.md }}>
              <StatusBadge
                label="ORIGINAL REPORT PREVIEW"
                tone="info"
                style={{ marginBottom: Spacing.sm }}
              />
              <Text style={styles.previewCategory}>{selectedCategoryObj?.label}</Text>
              <Text style={styles.previewDesc}>{description}</Text>
              <Text style={styles.previewMeta}>
                GPS: {latStr}, {lonStr} {locationLabel ? `· ${locationLabel}` : ''}
              </Text>
              {photo ? (
                <Image accessibilityLabel="Attached hazard photograph" source={{ uri: photo.uri }} style={styles.previewImg} resizeMode="cover" />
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
                  icon={<CheckCircle2 size={IconSizes.sm} color="#FFFFFF" />}
                />
              </View>
            </ContentSection>
          </View>
        ) : (
          <>
            {/* Step 1 */}
            <View style={styles.stepHeader}>
              <Text accessibilityRole="header" style={styles.sectionLabel}>Hazard category</Text>
            </View>
            <ContentSection style={styles.sectionCard}>
              <View style={styles.categoryList}>
                {COMMUNITY_HAZARD_CATEGORIES.map((item) => {
                  const selected = category === item.id;
                  return (
                    <AnimatedPressable
                      key={item.id}
                      onPress={() => setCategory(item.id)}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: selected }}
                      style={[styles.catChip, selected && styles.catChipSelected]}
                    >
                      <Text style={[styles.catTitle, selected && styles.catTitleSelected]}>
                        {item.label}
                      </Text>
                    </AnimatedPressable>
                  );
                })}
              </View>
              {selectedCategoryObj?.shortDesc ? (
                <Text style={styles.catHint}>{selectedCategoryObj.shortDesc}</Text>
              ) : null}
            </ContentSection>

            {/* Step 2 */}
            <View style={styles.stepHeader}>
              <Text accessibilityRole="header" style={styles.sectionLabel}>Location and road condition</Text>
            </View>
            <ContentSection style={styles.sectionCard}>
              <View style={styles.gpsHeader}>
                <View style={styles.gpsLeft}>
                  <View style={styles.gpsIconWrap}>
                    <MapPin size={15} color={colors.primary} />
                  </View>
                  <View>
                    <Text style={styles.gpsText}>
                      {gpsDetected ? 'GPS coordinates captured' : 'Manual coordinate entry'}
                    </Text>
                    <Text style={styles.gpsSubText}>WGS-84 decimal degrees</Text>
                  </View>
                </View>
                <Button
                  label="Refresh GPS"
                  onPress={detectGps}
                  variant="ghost"
                  size="compact"
                  icon={<RefreshCw size={12} color={colors.primary} />}
                />
              </View>

              <View style={styles.coordRow}>
                <View style={{ flex: 1 }}>
                  <TextField
                    label="Latitude"
                    errorText={reviewAttempted ? latitudeError : undefined}
                    value={latStr}
                    onChangeText={setLatStr}
                    keyboardType="numeric"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <TextField
                    label="Longitude"
                    errorText={reviewAttempted ? longitudeError : undefined}
                    value={lonStr}
                    onChangeText={setLonStr}
                    keyboardType="numeric"
                  />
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
            </ContentSection>

            {/* Step 3 */}
            <View style={styles.stepHeader}>
              <Text accessibilityRole="header" style={styles.sectionLabel}>Description and photo</Text>
            </View>
            <ContentSection style={styles.sectionCard}>
              <TextField
                label="Observed Hazard Description"
                errorText={reviewAttempted ? descriptionError : undefined}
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
                  icon={<Camera size={IconSizes.xs} color={colors.primary} />}
                />
                <Button
                  label="Choose Photo"
                  onPress={() => pickImage(false)}
                  variant="secondary"
                  size="compact"
                  style={{ flex: 1 }}
                  icon={<ImageIcon size={IconSizes.xs} color={colors.primary} />}
                />
              </View>

              {photo ? (
                <View style={styles.photoPreviewWrap}>
                  <Image accessibilityLabel="Attached hazard photograph" source={{ uri: photo.uri }} style={styles.previewImg} resizeMode="cover" />
                  <AnimatedPressable
                    onPress={() => setPhoto(null)}
                    style={styles.removePhotoBtn}
                    accessibilityRole="button"
                  >
                    <Trash2 size={13} color={colors.danger} />
                    <Text style={styles.removePhotoText}>Remove photo</Text>
                  </AnimatedPressable>
                </View>
              ) : null}
            </ContentSection>

            {feedback && !feedback.success ? <Text accessibilityRole="alert" style={styles.errorText}>{feedback.message}</Text> : null}
            <Button
              label="Review report"
              onPress={() => { if (validateReport()) setPreviewStep(true); }}
            />
          </>
        )}
      </ScrollView>

      <BottomTabBar role={profile?.role} />
    </SafeAreaView>
  );
}

function createStyles(colors: ThemeColors, _isDark: boolean) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.background },
    scroll: { flex: 1 },
    content: { width: '100%', maxWidth: 720, alignSelf: 'center', padding: Spacing.md, paddingBottom: Spacing.xl },
    noticeText: {
      fontSize: Typography.size.caption,
      lineHeight: 18,
      color: colors.textSecondary,
    },
    stepHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      marginBottom: Spacing.xs,
    },
    sectionLabel: {
      fontSize: 11,
      fontWeight: Typography.weight.bold,
      color: colors.textTertiary,
      letterSpacing: 0.7,
    },
    feedback: { marginBottom: Spacing.md },
    errorText: { color: colors.danger, marginBottom: Spacing.sm },
    sectionCard: {
      marginBottom: Spacing.md,
    },
    categoryList: {
      gap: Spacing.xs,
    },
    catChip: {
      minHeight: 44,
      justifyContent: 'center',
      paddingHorizontal: 11,
      paddingVertical: 8,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    catChipSelected: {
      backgroundColor: colors.primarySoft,
      borderColor: colors.primary,
    },
    catTitle: {
      fontSize: Typography.size.body,
      color: colors.textSecondary,
      fontWeight: Typography.weight.semibold,
    },
    catTitleSelected: {
      color: colors.primary,
      fontWeight: Typography.weight.bold,
    },
    catHint: {
      fontSize: Typography.size.caption,
      color: colors.textSecondary,
      marginTop: Spacing.xs,
    },
    gpsHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: Spacing.sm,
      gap: 8,
    },
    gpsLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
    gpsIconWrap: {
      width: 32,
      height: 32,
      borderRadius: 10,
      backgroundColor: colors.primarySoft,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    gpsText: {
      fontSize: Typography.size.bodySm,
      fontWeight: Typography.weight.bold,
      color: colors.textPrimary,
    },
    gpsSubText: {
      fontSize: 10,
      color: colors.textTertiary,
      marginTop: 1,
    },
    coordRow: { flexDirection: 'row', gap: Spacing.sm },
    photoBtnRow: { flexDirection: 'row', gap: Spacing.sm, marginBottom: Spacing.xs },
    photoPreviewWrap: { marginTop: Spacing.xs },
    previewImg: {
      width: '100%',
      height: 190,
      borderRadius: 12,
      marginTop: Spacing.xs,
      backgroundColor: colors.surfaceInset,
    },
    removePhotoBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      marginTop: Spacing.xs,
      paddingVertical: 8,
      borderRadius: 8,
      backgroundColor: colors.dangerSoft,
      borderWidth: 1,
      borderColor: colors.dangerBorder,
    },
    removePhotoText: {
      fontSize: Typography.size.caption,
      fontWeight: Typography.weight.bold,
      color: colors.danger,
    },
    previewCategory: {
      fontSize: Typography.size.subhead,
      fontWeight: Typography.weight.bold,
      color: colors.textPrimary,
      marginBottom: 4,
    },
    previewDesc: {
      fontSize: Typography.size.body,
      color: colors.textPrimary,
      marginBottom: Spacing.xs,
    },
    previewMeta: {
      fontFamily: Typography.fontFamily.mono,
      fontSize: Typography.size.caption,
      color: colors.textSecondary,
      marginBottom: Spacing.sm,
    },
    previewBtns: { flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.sm },
  });
}
