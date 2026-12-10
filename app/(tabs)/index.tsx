import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useDashboard, type RecentItem } from '../../src/features/dashboard/useDashboard';
import { ChartsSection } from '../../src/features/dashboard/ChartsSection';
import { formatTL } from '../../src/utils/money';
import { formatDateTR } from '../../src/utils/date';
import { theme } from '../../src/ui/theme';

export default function HomeScreen() {
  const { data, error, loading, reload } = useDashboard();

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} tintColor={theme.accent} />}
    >
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <View style={styles.hero}>
        <Text style={styles.label}>Net varlık</Text>
        <Text style={styles.heroValue}>{formatTL(data?.summary.netWorth ?? 0)}</Text>
      </View>

      <View style={styles.row}>
        <StatCard label="Toplam varlık" value={formatTL(data?.summary.totalAssets ?? 0)} color={theme.positive} />
        <StatCard label="Toplam borç" value={formatTL(data?.summary.totalDebts ?? 0)} color={theme.negative} />
      </View>

      <Text style={styles.section}>Bu ay</Text>
      <View style={styles.row}>
        <StatCard label="Gelir" value={formatTL(data?.summary.monthlyIncome ?? 0)} color={theme.positive} />
        <StatCard label="Gider" value={formatTL(data?.summary.monthlyExpense ?? 0)} color={theme.negative} />
      </View>
      <View style={styles.row}>
        <StatCard
          label="Tasarruf"
          value={formatTL(data?.summary.monthlySavings ?? 0)}
          color={theme.accent}
          hint={`%${Math.round(data?.summary.savingsRate ?? 0)} oran`}
        />
        <StatCard
          label="Bütçe kullanımı"
          value={data && data.budget.limit > 0 ? `%${Math.round(data.budget.percent)}` : '-'}
          color={theme.accent}
          hint={
            data && data.budget.limit > 0
              ? `${formatTL(data.budget.spent)} / ${formatTL(data.budget.limit)}`
              : 'Bütçe tanımlı değil'
          }
        />
      </View>

      {data ? <ChartsSection slices={data.slices} trend={data.trend} /> : null}

      <Text style={styles.section}>Son işlemler</Text>
      {data && data.recent.length === 0 ? (
        <Text style={styles.muted}>Henüz işlem yok. İşlemler sekmesinden ekleyebilirsiniz.</Text>
      ) : null}
      {data?.recent.map((item) => (
        <TransactionRow key={item.id} item={item} />
      ))}
    </ScrollView>
  );
}

function StatCard({ label, value, color, hint }: { label: string; value: string; color: string; hint?: string }) {
  return (
    <View style={styles.card}>
      <Text style={styles.label}>{label}</Text>
      <Text style={[styles.cardValue, { color }]}>{value}</Text>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

function TransactionRow({ item }: { item: RecentItem }) {
  const isIncome = item.type === 'income';
  const isTransfer = item.type === 'transfer';
  const sign = isIncome ? '+' : isTransfer ? '' : '-';
  const color = isIncome ? theme.positive : isTransfer ? theme.muted : theme.negative;
  const title = item.description || item.categoryName || (isTransfer ? 'Transfer' : 'İşlem');

  return (
    <View style={styles.txRow}>
      <View style={styles.flex}>
        <Text style={styles.txTitle}>{title}</Text>
        <Text style={styles.hint}>
          {formatDateTR(item.date)} · {item.accountName}
        </Text>
      </View>
      <Text style={[styles.txAmount, { color }]}>
        {sign}
        {formatTL(item.amount)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.bg },
  content: { padding: 16, paddingBottom: 32 },
  flex: { flex: 1 },
  hero: { backgroundColor: theme.card, borderRadius: 16, padding: 20, marginBottom: 12, borderWidth: 1, borderColor: theme.border },
  heroValue: { color: theme.text, fontSize: 32, fontWeight: '800', marginTop: 4 },
  row: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  card: { flex: 1, backgroundColor: theme.card, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: theme.border },
  label: { color: theme.muted, fontSize: 13 },
  cardValue: { fontSize: 18, fontWeight: '700', marginTop: 6 },
  hint: { color: theme.muted, fontSize: 12, marginTop: 4 },
  section: { color: theme.text, fontSize: 16, fontWeight: '700', marginTop: 8, marginBottom: 10 },
  muted: { color: theme.muted },
  error: { color: theme.negative, marginBottom: 12 },
  txRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.card, borderRadius: 12, padding: 14, marginBottom: 8 },
  txTitle: { color: theme.text, fontSize: 15, fontWeight: '600' },
  txAmount: { fontSize: 15, fontWeight: '700', marginLeft: 12 },
});
