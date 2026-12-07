import { StyleSheet, Text, View } from 'react-native';
import { theme } from './theme';

/** Henüz geliştirilmemiş bölümler için dürüst bir bilgi ekranı (sahte veri göstermez). */
export function ComingSoon({ title, phase }: { title: string; phase: string }) {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.text}>Bu bölüm {phase} aşamasında eklenecek.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.bg, alignItems: 'center', justifyContent: 'center', padding: 24 },
  title: { color: theme.text, fontSize: 22, fontWeight: '700', marginBottom: 8 },
  text: { color: theme.muted, textAlign: 'center' },
});
