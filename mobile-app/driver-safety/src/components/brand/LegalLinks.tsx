import * as Linking from 'expo-linking';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useCalmTheme } from '../../theme/ThemeProvider';
import { Fonts, Spacing, Typography } from '../../theme/tokens';

const WEB_ORIGIN = process.env.EXPO_PUBLIC_WEB_URL?.trim() || 'https://driveguard.ai';

export const PRIVACY_URL = `${WEB_ORIGIN.replace(/\/$/, '')}/privacy`;
export const TERMS_URL = `${WEB_ORIGIN.replace(/\/$/, '')}/terms`;

export function LegalLinks() {
  const { palette } = useCalmTheme();
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel="Privacy Policy"
        onPress={() => void Linking.openURL(PRIVACY_URL)}
        style={styles.link}
      >
        <Text style={[styles.text, { color: palette.textPrimary }]}>Privacy Policy</Text>
      </Pressable>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel="Terms of Use"
        onPress={() => void Linking.openURL(TERMS_URL)}
        style={styles.link}
      >
        <Text style={[styles.text, { color: palette.textPrimary }]}>Terms</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: Spacing.lg,
  },
  link: {
    minHeight: 48,
    justifyContent: 'center',
  },
  text: {
    fontFamily: Fonts.bodySemiBold,
    fontSize: Typography.body,
    textDecorationLine: 'underline',
  },
});
