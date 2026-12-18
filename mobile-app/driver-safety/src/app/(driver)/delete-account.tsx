import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ActionButton } from '../../components/ui/ActionButton';
import { ScreenContainer } from '../../components/ui/ScreenContainer';
import { SurfaceCard } from '../../components/ui/SurfaceCard';
import { TextField } from '../../components/ui/TextField';
import { useAppModules } from '../../modules/appContainer';
import { useCalmTheme } from '../../theme/ThemeProvider';
import { Spacing, Typography } from '../../theme/tokens';

export default function DriverDeleteAccountScreen() {
  const router = useRouter();
  const { auth } = useAppModules();
  const { palette } = useCalmTheme();

  const [confirmText, setConfirmText] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState(false);

  const handleDelete = async () => {
    setError('');
    if (confirmText.trim().toUpperCase() !== 'DELETE') {
      setError('Type DELETE to confirm permanent account removal.');
      return;
    }
    setDeleting(true);
    try {
      await auth.deleteAccount(password || undefined);
      router.replace('/(auth)/login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete account.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <ScreenContainer>
      <View style={styles.topRow}>
        <ActionButton label="Cancel" variant="ghost" onPress={() => router.back()} />
      </View>

      <Text style={[styles.title, { color: palette.statusCritical }]}>Delete Account</Text>
      <Text style={[styles.sub, { color: palette.textSecondary }]}>
        This permanently deletes your DriveGuard AI Account, Trip history, Safety Alerts, Consent Records, and Device Sessions. This action cannot be undone.
      </Text>

      {error ? (
        <SurfaceCard style={{ backgroundColor: palette.statusCriticalBg, borderColor: palette.statusCritical }}>
          <Text style={[styles.msg, { color: palette.statusCritical }]}>{error}</Text>
        </SurfaceCard>
      ) : null}

      <SurfaceCard style={styles.card}>
        <TextField
          label='Type "DELETE" to confirm'
          value={confirmText}
          onChangeText={setConfirmText}
          autoCapitalize="characters"
          placeholder="DELETE"
        />
        <TextField
          label="Password (if registered with email)"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          placeholder="Enter password to verify"
        />
        <ActionButton
          label="Permanently Delete My Account"
          variant="danger"
          loading={deleting}
          onPress={() => void handleDelete()}
        />
      </SurfaceCard>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: 'row',
  },
  title: {
    fontSize: Typography.titleLg,
    fontWeight: '700',
  },
  sub: {
    fontSize: Typography.bodySm,
    lineHeight: 21,
  },
  card: {
    gap: Spacing.md,
  },
  msg: {
    fontSize: Typography.bodySm,
    fontWeight: '600',
  },
});
