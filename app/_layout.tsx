import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { DbProvider } from '../src/data/DbContext';
import { theme } from '../src/ui/theme';

export default function RootLayout() {
  return (
    <DbProvider>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.bg } }} />
    </DbProvider>
  );
}
