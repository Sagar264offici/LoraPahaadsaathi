import React, { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { LogOut, Radio, Shield, UserCheck } from 'lucide-react-native';
import { Colors, IconSizes, Spacing, Typography } from '@/theme/tokens';
import { useOperationalFeed, usePahaadSaathiSession } from '@/hooks/usePahaadSaathiData';
import {
  isStaffRole,
  signInWithEmail,
  signOutAccount,
  signUpCitizen,
  updateOwnProfile,
} from '@/features/auth/authService';
import { SurfaceCard } from '@/components/ui/SurfaceCard';
import { TextField } from '@/components/ui/TextField';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { BottomTabBar } from '@/components/navigation/BottomTabBar';

export default function ProfileScreen() {
  const router = useRouter();
  const { profile, authLoading, reloadProfile } = usePahaadSaathiSession();
  const { pendingQueueCount, isOnline } = useOperationalFeed(profile?.id);

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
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
          setMode('signin');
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
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Account & Access</Text>
        <StatusBadge label={isOnline ? 'ONLINE' : 'OFFLINE'} tone={isOnline ? 'safe' : 'danger'} />
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        {authLoading ? (
          <SurfaceCard>
            <Text style={styles.mutedText}>Checking Supabase authentication session...</Text>
          </SurfaceCard>
        ) : !profile ? (
          <SurfaceCard>
            <View style={styles.authHeader}>
              <Shield size={IconSizes.md} color={Colors.primary} />
              <Text style={styles.authTitle}>
                {mode === 'signin' ? 'Sign In to PahaadSaathi' : 'Create Citizen Account'}
              </Text>
            </View>
            <Text style={styles.authSubtitle}>
              Authentication is required to submit geotagged community reports. Privileged responder and dispatcher roles are provisioned only by database administrators.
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
            <View style={{ marginTop: Spacing.sm }}>
              <Button
                label={mode === 'signin' ? 'Need an account? Sign Up' : 'Already registered? Sign In'}
                onPress={() => {
                  setErrorMsg(null);
                  setMode(mode === 'signin' ? 'signup' : 'signin');
                }}
                variant="ghost"
                size="compact"
              />
            </View>
          </SurfaceCard>
        ) : (
          <>
            <SurfaceCard style={{ marginBottom: Spacing.md }}>
              <View style={styles.profileTop}>
                <View style={styles.avatarIcon}>
                  <UserCheck size={IconSizes.md} color={Colors.primary} />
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
                    icon={<Radio size={IconSizes.sm} color={Colors.textInverse} />}
                  />
                </View>
              ) : null}
            </SurfaceCard>

            <SectionHeader title="Profile Details" />
            <SurfaceCard style={{ marginBottom: Spacing.md }}>
              <TextField label="Full Name" value={fullName} onChangeText={setFullName} />
              <TextField
                label="Emergency Contact Phone"
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
                placeholder="+91..."
              />
              {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}
              <Button label="Save Profile" onPress={handleSaveProfile} loading={busy} variant="secondary" />
            </SurfaceCard>

            <SectionHeader title="Offline Sync & Notifications" />
            <SurfaceCard style={{ marginBottom: Spacing.md }}>
              <Text style={styles.infoLine}>Queued offline reports awaiting upload: {pendingQueueCount}</Text>
              <Text style={styles.infoNote}>
                Note: Remote push notifications via APNs/FCM require a development/production EAS build outside Expo Go. In-app Realtime alerts remain active whenever connected.
              </Text>
            </SurfaceCard>

            <Button
              label="Sign Out"
              onPress={handleSignOut}
              variant="ghost"
              loading={busy}
              icon={<LogOut size={IconSizes.sm} color={Colors.textPrimary} />}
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
  headerTitle: {
    fontSize: Typography.size.title,
    fontWeight: Typography.weight.bold,
    color: Colors.textPrimary,
  },
  scroll: { flex: 1 },
  content: { padding: Spacing.md, paddingBottom: Spacing.xl },
  mutedText: { fontSize: Typography.size.bodySm, color: Colors.textSecondary },
  authHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    marginBottom: Spacing.xs,
  },
  authTitle: {
    fontSize: Typography.size.title,
    fontWeight: Typography.weight.bold,
    color: Colors.textPrimary,
  },
  authSubtitle: {
    fontSize: Typography.size.bodySm,
    lineHeight: Typography.lineHeight.bodySm,
    color: Colors.textSecondary,
    marginBottom: Spacing.md,
  },
  errorText: {
    fontSize: Typography.size.bodySm,
    color: Colors.danger,
    marginBottom: Spacing.sm,
  },
  profileTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  avatarIcon: {
    width: 44,
    height: 44,
    borderRadius: 8,
    backgroundColor: Colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileName: {
    fontSize: Typography.size.subhead,
    fontWeight: Typography.weight.bold,
    color: Colors.textPrimary,
    marginBottom: 4,
  },
  infoLine: {
    fontSize: Typography.size.bodySm,
    fontWeight: Typography.weight.semibold,
    color: Colors.textPrimary,
    marginBottom: 6,
  },
  infoNote: {
    fontSize: Typography.size.caption,
    lineHeight: Typography.lineHeight.caption,
    color: Colors.textSecondary,
  },
});
