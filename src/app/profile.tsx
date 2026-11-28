import { ScreenHeader } from '@/components/ui/ScreenHeader';
import React, { useEffect, useMemo, useState } from 'react';
import { AppText as Text } from '@/components/ui/AppText';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { LogOut, Moon, Radio, Shield, Sun, UserCheck } from 'lucide-react-native';
import { IconSizes, Spacing, Typography } from '@/theme/tokens';
import { useOperationalFeed, usePahaadSaathiSession } from '@/hooks/usePahaadSaathiData';
import {
  isStaffRole,
  signInWithEmail,
  signOutAccount,
  signUpCitizen,
  updateOwnProfile,
} from '@/features/auth/authService';
import { ContentSection } from '@/components/ui/ContentSection';
import { TextField } from '@/components/ui/TextField';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { AnimatedPressable } from '@/components/ui/AnimatedPressable';
import { ThemeColors, useTheme } from '@/theme/ThemeContext';
import { BottomTabBar } from '@/components/navigation/BottomTabBar';

export default function ProfileScreen() {
  const router = useRouter();
  const { profile, authLoading, reloadProfile } = usePahaadSaathiSession();
  const { pendingQueueCount, isOnline } = useOperationalFeed(profile?.id);
  const { colors, isDark, setMode } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);

  const [mode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState(profile?.fullName ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active && profile) {
        setFullName(profile.fullName);
        setPhone(profile.phone || '');
      }
    });
    return () => {
      active = false;
    };
  }, [profile]);

  const handleAuth = async () => {
    setErrorMsg(null);
    if (!email.trim() || !password) {
      setErrorMsg('Email and password are required.');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'signin') {
        await signInWithEmail(email, password);
        await reloadProfile();
      } else {
        if (!fullName.trim()) {
          setErrorMsg('Full name is required for registration.');
          return;
        }
        const res = await signUpCitizen({ email, password, fullName, phone });
        if (res.needsEmailConfirmation) {
          Alert.alert('Verification Sent', 'Confirm your email link, then sign in.');
          setAuthMode('signin');
        } else {
          await reloadProfile();
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveProfile = async () => {
    if (!profile) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await updateOwnProfile({
        userId: profile.id,
        fullName,
        phone: phone.trim() || null,
      });
      await reloadProfile();
      Alert.alert('Profile Saved', 'Your account details have been updated.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update profile.');
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    setBusy(true);
    try {
      await signOutAccount();
      await reloadProfile();
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScreenHeader
        title="Account"
        actions={<StatusBadge label={isOnline ? 'Online' : 'Offline'} tone={isOnline ? 'safe' : 'warning'} />}
      />

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled">
        {authLoading ? (
          <ContentSection style={{ marginBottom: Spacing.md }}>
            <Text style={styles.mutedText}>Checking Supabase authentication session...</Text>
          </ContentSection>
        ) : !profile ? (
          <ContentSection style={{ marginBottom: Spacing.md }}>
            <View style={styles.authHeader}>
              <View style={styles.authIconBox}>
                <Shield size={IconSizes.md} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.authTitle}>
                  {mode === 'signin' ? 'Sign In to PahaadSaathi' : 'Create Citizen Account'}
                </Text>
                <Text style={styles.authTagline}>Verified field reporting & operations</Text>
              </View>
            </View>

            {/* Segmented Mode Switcher */}
            <View style={styles.segmentedBar}>
              <AnimatedPressable
                onPress={() => {
                  setErrorMsg(null);
                  setAuthMode('signin');
                }}
                style={[styles.segmentBtn, mode === 'signin' && styles.segmentBtnActive]}
              >
                <Text style={[styles.segmentText, mode === 'signin' && styles.segmentTextActive]}>
                  Sign In
                </Text>
              </AnimatedPressable>
              <AnimatedPressable
                onPress={() => {
                  setErrorMsg(null);
                  setAuthMode('signup');
                }}
                style={[styles.segmentBtn, mode === 'signup' && styles.segmentBtnActive]}
              >
                <Text style={[styles.segmentText, mode === 'signup' && styles.segmentTextActive]}>
                  Sign Up
                </Text>
              </AnimatedPressable>
            </View>

            <Text style={styles.authSubtitle}>
              Authentication is required to submit geotagged community reports. Privileged responder and dispatcher roles are provisioned by system administrators.
            </Text>

            {mode === 'signup' ? (
              <>
                <TextField
                  label="Full Name"
                  value={fullName}
                  onChangeText={setFullName}
                  placeholder="Enter full name"
                />
                <TextField
                  label="Phone (Optional)"
                  value={phone}
                  onChangeText={setPhone}
                  placeholder="+91..."
                  keyboardType="phone-pad"
                />
              </>
            ) : null}

            <TextField
              label="Email"
              value={email}
              onChangeText={setEmail}
              placeholder="name@example.com"
              autoCapitalize="none"
              keyboardType="email-address"
            />
            <TextField
              label="Password"
              value={password}
              onChangeText={setPassword}
              placeholder="Minimum 6 characters"
              secureTextEntry
            />

            {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

            <Button
              label={mode === 'signin' ? 'Sign In' : 'Create Citizen Account'}
              onPress={handleAuth}
              loading={busy}
            />
          </ContentSection>
        ) : (
          <>
            <ContentSection style={{ marginBottom: Spacing.md }}>
              <View style={styles.profileTop}>
                <View style={styles.avatarIcon}>
                  <UserCheck size={IconSizes.md} color={colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.profileName}>{profile.fullName}</Text>
                  <StatusBadge
                    label={`ROLE: ${profile.role.toUpperCase()}`}
                    tone={isStaffRole(profile.role) ? 'primary' : 'info'}
                  />
                </View>
              </View>

              {isStaffRole(profile.role) ? (
                <View style={{ marginTop: Spacing.md }}>
                  <Button
                    label="Open Central Operations HQ"
                    onPress={() => router.push('/ops' as any)}
                    icon={<Radio size={IconSizes.sm} color="#FFFFFF" />}
                  />
                </View>
              ) : null}
            </ContentSection>

            <SectionHeader title="Profile Details" />
            <ContentSection style={{ marginBottom: Spacing.md }}>
              <TextField label="Full Name" value={fullName} onChangeText={setFullName} />
              <TextField
                label="Emergency Contact Phone"
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
                placeholder="+91..."
              />
              {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}
              <Button
                label="Save Profile"
                onPress={handleSaveProfile}
                loading={busy}
                variant="secondary"
              />
            </ContentSection>
          </>
        )}

        {/* Display Theme Picker (Available Signed In or Out) */}
        <SectionHeader title="Appearance" />
        <ContentSection style={{ marginBottom: Spacing.md }}>
          <View style={styles.themeOptions}>
            <AnimatedPressable
              onPress={() => setMode('dark')}
              accessibilityRole="radio"
              accessibilityState={{ checked: isDark }}
              style={[styles.themeOption, isDark && styles.themeOptionActive]}
            >
              <Moon size={16} color={isDark ? colors.primary : colors.textSecondary} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.themeTitle, isDark && { color: colors.primary }]}>
                  Dark
                </Text>
              </View>
            </AnimatedPressable>

            <AnimatedPressable
              onPress={() => setMode('light')}
              accessibilityRole="radio"
              accessibilityState={{ checked: !isDark }}
              style={[styles.themeOption, !isDark && styles.themeOptionActive]}
            >
              <Sun size={16} color={!isDark ? colors.primary : colors.textSecondary} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.themeTitle, !isDark && { color: colors.primary }]}>
                  Light
                </Text>
              </View>
            </AnimatedPressable>
          </View>
        </ContentSection>

        {profile ? (
          <>
            <SectionHeader title="Offline Sync & Notifications" />
            <ContentSection style={{ marginBottom: Spacing.md }}>
              <Text style={styles.infoLine}>
                Queued offline reports awaiting upload: {pendingQueueCount}
              </Text>
              <Text style={styles.infoNote}>
                Remote push notifications via APNs/FCM require a production native build. Live Supabase Realtime alerts remain active whenever connected.
              </Text>
            </ContentSection>

            <Button
              label="Sign Out"
              onPress={handleSignOut}
              variant="secondary"
              loading={busy}
              icon={<LogOut size={IconSizes.sm} color={colors.danger} />}
            />
          </>
        ) : null}
      </ScrollView>

      <BottomTabBar role={profile?.role} />
    </SafeAreaView>
  );
}

function createStyles(colors: ThemeColors, _isDark: boolean) {
  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.background },
    scroll: { flex: 1 },
    content: { width: '100%', maxWidth: 1120, alignSelf: 'center', padding: Spacing.md, paddingBottom: Spacing.xl },
    mutedText: { fontSize: Typography.size.bodySm, color: colors.textSecondary },
    authHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.sm,
      marginBottom: Spacing.md,
    },
    authIconBox: {
      width: 42,
      height: 42,
      borderRadius: 12,
      backgroundColor: colors.primarySoft,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    authTitle: {
      fontSize: Typography.size.subhead,
      fontWeight: Typography.weight.bold,
      color: colors.textPrimary,
    },
    authTagline: {
      fontSize: 11,
      color: colors.textSecondary,
      marginTop: 1,
    },
    segmentedBar: {
      flexDirection: 'row',
      backgroundColor: colors.surfaceInset,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 4,
      marginBottom: Spacing.md,
      gap: 4,
    },
    segmentBtn: {
      flex: 1,
      paddingVertical: 8,
      borderRadius: 9,
      alignItems: 'center',
      justifyContent: 'center',
    },
    segmentBtnActive: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.borderStrong,
    },
    segmentText: {
      fontSize: Typography.size.caption,
      fontWeight: Typography.weight.semibold,
      color: colors.textSecondary,
    },
    segmentTextActive: {
      color: colors.primary,
      fontWeight: Typography.weight.bold,
    },
    authSubtitle: {
      fontSize: Typography.size.caption,
      lineHeight: 18,
      color: colors.textSecondary,
      marginBottom: Spacing.md,
    },
    errorText: {
      fontSize: Typography.size.bodySm,
      color: colors.danger,
      marginBottom: Spacing.sm,
    },
    profileTop: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: Spacing.sm,
    },
    avatarIcon: {
      width: 48,
      height: 48,
      borderRadius: 14,
      backgroundColor: colors.primarySoft,
      borderWidth: 1,
      borderColor: colors.primaryBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    profileName: {
      fontSize: Typography.size.subhead,
      fontWeight: Typography.weight.bold,
      color: colors.textPrimary,
      marginBottom: 4,
    },
    themeOptions: {
      gap: Spacing.xs,
    },
    themeOption: {
      minHeight: 48,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      padding: Spacing.sm,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    themeOptionActive: {
      backgroundColor: colors.primarySoft,
      borderColor: colors.primary,
    },
    themeTitle: {
      fontSize: Typography.size.caption,
      fontWeight: Typography.weight.bold,
      color: colors.textPrimary,
    },
    infoLine: {
      fontSize: Typography.size.bodySm,
      fontWeight: Typography.weight.bold,
      color: colors.textPrimary,
      marginBottom: 6,
    },
    infoNote: {
      fontSize: Typography.size.caption,
      lineHeight: 18,
      color: colors.textSecondary,
    },
  });
}
