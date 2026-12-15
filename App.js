import 'react-native-gesture-handler'; // Must stay at the very top
import {
  NavigationContainer,
  createNavigationContainerRef,
  DefaultTheme,
  DarkTheme,
} from '@react-navigation/native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar, setStatusBarStyle } from 'expo-status-bar';
import { View, ActivityIndicator, AppState } from 'react-native';
import { useState, useEffect, useRef } from 'react';
import { useFonts } from 'expo-font';
// The barrel ('@expo/vector-icons') bundles the fonts for all 19 icon sets — import Ionicons directly instead
import Ionicons from '@expo/vector-icons/Ionicons';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import { LangProvider } from './src/context/LangContext';
import { ThemeProvider, useTheme } from './src/context/ThemeContext';
import { SocketProvider } from './src/context/SocketContext';
import RootNavigator from './src/navigation/RootNavigator';
import AuthStack from './src/navigation/AuthStack';
import { colors } from './src/constants/colors';
import { registerForPushNotifications, addNotificationResponseListener, clearAppBadge, getLaunchNotification } from './src/lib/notifications';
import { routeForPush } from './src/lib/pushRoute';
import SystemStatusGate from './src/components/SystemStatusGate';
import OnboardingScreen, { checkOnboardingDone } from './src/screens/onboarding/OnboardingScreen';
import ErrorBoundary from './src/components/ErrorBoundary';
import OfflineNotice from './src/components/OfflineNotice';
import useOtaUpdate from './src/hooks/useOtaUpdate';
import useStoreUpdate from './src/hooks/useStoreUpdate';
import { mark } from './src/lib/perf';

export const navigationRef = createNavigationContainerRef();

// Pick the navigator based on auth state
function AppNavigator() {
  const { user, loading } = useAuth();
  const [onboardingDone, setOnboardingDone] = useState(null); // null=checking, true/false
  // Push taps already acted on — the launch notification can also arrive through the listener
  const handledPush = useRef(new Set());

  // OTA updates apply silently; only a new store version prompts, with a link to the store
  useOtaUpdate();
  useStoreUpdate();

  useEffect(() => {
    checkOnboardingDone().then(setOnboardingDone);
  }, []);

  useEffect(() => {
    if (user) {
      // Register the push token after login
      registerForPushNotifications();

      // Clear the iOS icon badge on launch (opening the app counts as having seen the notifications)
      clearAppBadge();

      // Clear the badge again when returning to the foreground
      const appStateSub = AppState.addEventListener('change', (state) => {
        if (state === 'active') {
          clearAppBadge();
        }
      });

      // Tapping a notification navigates to the matching screen (table in lib/pushRoute.js)
      const open = (data, id, tries = 0) => {
        clearAppBadge(); // Clear the badge as soon as a notification is tapped
        if (id && handledPush.current.has(id)) return;
        const route = routeForPush(data);
        if (!route) return;
        // On a cold start the navigator mounts a moment after login — wait for it instead of dropping the tap
        if (!navigationRef.isReady()) {
          if (tries < 20) setTimeout(() => open(data, id, tries + 1), 250);
          return;
        }
        if (id) handledPush.current.add(id);
        navigationRef.navigate(route.tab, { screen: route.screen, params: route.params, initial: false });
      };
      const sub = addNotificationResponseListener(open);
      getLaunchNotification().then((n) => { if (n) open(n.data, n.id); });
      return () => {
        sub.remove();
        appStateSub.remove();
      };
    }
  }, [user]);

  if (loading || onboardingDone === null) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background }}>
        <ActivityIndicator color={colors.primary} size="large" />
      </View>
    );
  }

  // Show onboarding on first launch
  if (!onboardingDone) {
    return <OnboardingScreen onDone={() => setOnboardingDone(true)} />;
  }

  return user ? <RootNavigator /> : <AuthStack />;
}

function BootSpinner() {
  return (
    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background }}>
      <ActivityIndicator color={colors.primary} size="large" />
    </View>
  );
}

export default function App() {
  // Preload the Ionicons font
  const [fontsLoaded] = useFonts({
    ...Ionicons.font,
    'Pretendard-Regular': require('./assets/fonts/Pretendard-Regular.otf'),
    'Pretendard-Medium': require('./assets/fonts/Pretendard-Medium.otf'),
    'Pretendard-SemiBold': require('./assets/fonts/Pretendard-SemiBold.otf'),
    'Pretendard-Bold': require('./assets/fonts/Pretendard-Bold.otf'),
    'Pretendard-ExtraBold': require('./assets/fonts/Pretendard-ExtraBold.otf'),
  });

  useEffect(() => {
    if (fontsLoaded) mark('fonts_ready');
  }, [fontsLoaded]);

  // Providers mount immediately, independent of fonts, so AuthProvider's session restore starts
  // **at the same time** as font loading. (It used to mount only after the fonts were ready,
  // making font loading and /auth/me serial.) Only the UI waits for the fonts.
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <KeyboardProvider>
        <SafeAreaProvider>
          <ThemeProvider>
            <LangProvider>
              <AuthProvider>
                <SocketProvider>
                  {fontsLoaded ? <ThemedNavigation /> : <BootSpinner />}
                </SocketProvider>
              </AuthProvider>
            </LangProvider>
          </ThemeProvider>
        </SafeAreaProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}

// Apply the theme (dark/light) to NavigationContainer and StatusBar
function ThemedNavigation() {
  const { resolved, colors: themeColors } = useTheme();
  const navTheme = resolved === 'dark'
    ? {
        ...DarkTheme,
        colors: {
          ...DarkTheme.colors,
          background: themeColors.background,
          card: themeColors.surface,
          text: themeColors.text,
          border: themeColors.border,
          primary: themeColors.primary,
        },
      }
    : {
        ...DefaultTheme,
        colors: {
          ...DefaultTheme.colors,
          background: themeColors.background,
          card: themeColors.surface,
          text: themeColors.text,
          border: themeColors.border,
          primary: themeColors.primary,
        },
      };

  return (
    <ErrorBoundary>
      <NavigationContainer
        ref={navigationRef}
        theme={navTheme}
        onStateChange={() => {
          // Works around iOS resetting the status bar to the per-VC default when a new screen is pushed
          setStatusBarStyle(resolved === 'dark' ? 'light' : 'dark', true);
        }}
      >
        <OfflineNotice />
        <SystemStatusGate>
          <AppNavigator />
        </SystemStatusGate>
        <StatusBar style={resolved === 'dark' ? 'light' : 'dark'} />
      </NavigationContainer>
    </ErrorBoundary>
  );
}
