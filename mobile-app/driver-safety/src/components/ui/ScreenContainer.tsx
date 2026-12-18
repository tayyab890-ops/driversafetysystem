import React, { createContext, useContext } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCalmTheme } from '../../theme/ThemeProvider';
import { Spacing } from '../../theme/tokens';

const IOS_TAB_BAR_MIN_INSET = 49;
const IOS_FLOATING_TAB_BAR_HEIGHT = 72;

const BottomTabBarContext = createContext(false);

export function BottomTabBarProvider({ children }: { children: React.ReactNode }) {
  return <BottomTabBarContext.Provider value={true}>{children}</BottomTabBarContext.Provider>;
}

interface ScreenContainerProps {
  children: React.ReactNode;
  scrollable?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  hasBottomTabBar?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
}

export function ScreenContainer({
  children,
  scrollable = true,
  refreshing = false,
  onRefresh,
  hasBottomTabBar,
  contentStyle,
}: ScreenContainerProps) {
  const { palette } = useCalmTheme();
  const insets = useSafeAreaInsets();
  const inBottomTabs = useContext(BottomTabBarContext);
  const hasTabBar = hasBottomTabBar ?? inBottomTabs;

  // On iOS NativeTabs, insets.bottom may already include the tab bar (>=49pt)
  // or only reflect the home indicator (0/34pt on floating Liquid Glass bars).
  const bottomClearance =
    Platform.OS === 'ios' && hasTabBar
      ? insets.bottom >= IOS_TAB_BAR_MIN_INSET
        ? insets.bottom
        : insets.bottom + IOS_FLOATING_TAB_BAR_HEIGHT
      : insets.bottom;

  const scrollPaddingBottom = bottomClearance + Spacing.xxl;
  const staticPaddingBottom = bottomClearance + Spacing.lg;

  const inner = scrollable ? (
    <ScrollView
      contentInsetAdjustmentBehavior="never"
      scrollIndicatorInsets={{ bottom: bottomClearance }}
      contentContainerStyle={[styles.scrollContent, { paddingBottom: scrollPaddingBottom }, contentStyle]}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        onRefresh ? (
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={palette.accentPrimary}
          />
        ) : undefined
      }
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.staticContent, { paddingBottom: staticPaddingBottom }, contentStyle]}>{children}</View>
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.bgCanvas }]} edges={['top', 'left', 'right']}>
      {palette.mode === 'day' ? (
        <View
          pointerEvents="none"
          style={[styles.mistWash, { backgroundColor: palette.mistWash }]}
        />
      ) : null}
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {inner}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  mistWash: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: '70%',
    height: 180,
    opacity: 0.9,
    borderBottomLeftRadius: 120,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    padding: Spacing.lg,
    gap: Spacing.lg,
  },
  staticContent: {
    flex: 1,
    padding: Spacing.lg,
    gap: Spacing.lg,
  },
});
