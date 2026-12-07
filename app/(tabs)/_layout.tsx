import { Tabs } from 'expo-router';
import { theme } from '../../src/ui/theme';

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: theme.bg },
        headerTintColor: theme.text,
        tabBarStyle: { backgroundColor: theme.card, borderTopColor: theme.border },
        tabBarActiveTintColor: theme.accent,
        tabBarInactiveTintColor: theme.muted,
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Ana Sayfa' }} />
      <Tabs.Screen name="transactions" options={{ title: 'İşlemler' }} />
      <Tabs.Screen name="budgets" options={{ title: 'Bütçeler' }} />
      <Tabs.Screen name="reports" options={{ title: 'Raporlar' }} />
      <Tabs.Screen name="accounts" options={{ title: 'Hesaplar' }} />
    </Tabs>
  );
}
