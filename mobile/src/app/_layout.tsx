import { AntDesign, Ionicons } from '@expo/vector-icons';
import { Stack } from 'expo-router';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ToastHost } from '@/shared/ui/toast';

const ICON_FONTS = {
  ...Ionicons.font,
  ...AntDesign.font,
};

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(ICON_FONTS);

  if (fontError) {
    throw fontError;
  }

  if (!fontsLoaded) {
    return null;
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false }} />
      <ToastHost />
    </SafeAreaProvider>
  );
}
