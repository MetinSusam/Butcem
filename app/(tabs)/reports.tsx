import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useDb } from '../../src/data/DbContext';
import { CategoryRepository } from '../../src/data/repositories/categories';
import { TransactionRepository } from '../../src/data/repositories/transactions';
import { buildMonthReport, formatMonthTR, shiftYearMonth, type MonthReport } from '../../src/domain';
import { currentYearMonth } from '../../src/utils/date';
import { formatTL } from '../../src/utils/money';
import { theme } from '../../src/ui/theme';

function formatPercent(value: number): string {
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toFixed(1).replace('.', ',')}%`;
}

export default function ReportsScreen() {
  const db = useDb();
  const [yearMonth, setYearMonth] = useState(() => currentYearMonth(new Date()));
  const [report, setReport] = useState<MonthReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const transactions = await new TransactionRepository(db).list();
      const categories = await new CategoryRepository(db).list();
      const names = new Map(categories.map((c) => [c.id, c.name]));
      setReport(buildMonthReport(transactions, yearMonth, (key) => names.get(key) ?? 'Diğer'));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Rapor hazırlanamadı.');
    }
  }, [db, yearMonth]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.monthBar}>
        <Pressable style={styles.navBtn} onPress={() => setYearMonth(shiftYearMonth(yearMonth, -1))}>
          <Text style={styles.navText}>‹</Text>
        </Pressable>
        <Text style={styles.monthTitle}>{formatMonthTR(yearMonth)}</Text>
        <Pressable style={styles.navBtn} onPress={() => setYearMonth(shiftYearMonth(yearMonth, 1))}>
          <Text style={styles.navText}>›</Text>
        </Pressable>
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {report ? (
        <>
          <View style={styles.row}>
            <StatCard label="Gelir" value={formatTL(report.current.income)} color={theme.positive} />
            <StatCard label="Gider" value={formatTL(report.current.expense)} color={theme.negative} />
          </View>
          <View style={styles.row}>
            <StatCard label="Tasarruf" value={formatTL(report.current.savings)} color={theme.accent} />
            <StatCard
              label="Tasarruf oranı"
              value={`%${Math.round(report.current.savingsRate)}`}
              color={theme.text}
            />
          </View>

          <Text style={styles.section}>Önceki ayla karşılaştırma</Text>
          <View style={styles.card}>
            <ComparisonRow
              label="Gelir"
              current={report.current.income}
              previous={report.previous.income}
              change={report.incomeChange}
              goodWhenUp
            />
            <ComparisonRow
              label="Gider"
              current={report.current.expense}
              previous={report.previous.expense}
              change={report.expenseChange}
              goodWhenUp={false}
            />
          </View>

          <Text style={styles.section}>Kategori dağılımı</Text>
          <View style={styles.card}>
            {report.categories.length === 0 ? (
              <Text style={styles.muted}>Bu ay gider kaydı yok.</Text>
            ) : (
              report.categories.map((c) => (
                <View key={c.key} style={styles.catRow}>
                  <View style={styles.catHead}>
                    <Text style={styles.catName}>{c.name}</Text>
                    <Text style={styles.catAmount}>
                      {formatTL(c.amount)} · %{Math.round(c.percent)}
                    </Text>
                  </View>
                  <View style={styles.barTrack}>
                    <View style={[styles.barFill, { width: `${Math.min(c.percent, 100)}%` }]} />
                  </View>
                </View>
              ))
            )}
          </View>

          <Text style={styles.hint}>Bu ayda {report.transactionCount} kayıt var (transferler dahil).</Text>
        </>
      ) : null}
    </ScrollView>
  );
}

function StatCard({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <View style={styles.statCard}>
      <Text style={styles.label}>{label}</Text>
      <Text style={[styles.statValue, { color }]}>{value}</Text>
    </View>
  );
}

function ComparisonRow({
  label,
  current,
  previous,
  change,
  goodWhenUp,
}: {
  label: string;
  current: number;
  previous: number;
  change: number | null;
  goodWhenUp: boolean;
}) {
  let changeText = 'Önceki ayda veri yok';
  let color: string = theme.muted;
  if (change !== null) {
    changeText = formatPercent(change);
    const isGood = goodWhenUp ? change >= 0 : change <= 0;
    color = change === 0 ? theme.muted : isGood ? theme.positive : theme.negative;
  }

  return (
    <View style={styles.compRow}>
      <View style={styles.flex}>
        <Text style={styles.catName}>{label}</Text>
        <Text style={styles.hint}>
          Önceki ay: {formatTL(previous)} · Bu ay: {formatTL(current)}
        </Text>
      </View>
      <Text style={[styles.changeText, { color }]}>{changeText}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.bg },
  content: { padding: 16, paddingBottom: 40 },
  flex: { flex: 1 },
  monthBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  monthTitle: { color: theme.text, fontSize: 20, fontWeight: '700' },
  navBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navText: { color: theme.accent, fontSize: 24, fontWeight: '700', marginTop: -2 },
  row: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  statCard: {
    flex: 1,
    backgroundColor: theme.card,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.border,
  },
  label: { color: theme.muted, fontSize: 13 },
  statValue: { fontSize: 18, fontWeight: '700', marginTop: 6 },
  section: { color: theme.text, fontSize: 16, fontWeight: '700', marginTop: 8, marginBottom: 10 },
  card: {
    backgroundColor: theme.card,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.border,
    marginBottom: 12,
  },
  compRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8 },
  changeText: { fontSize: 16, fontWeight: '700', marginLeft: 12 },
  catRow: { marginBottom: 12 },
  catHead: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  catName: { color: theme.text, fontSize: 15, fontWeight: '600' },
  catAmount: { color: theme.muted, fontSize: 13 },
  barTrack: { height: 8, borderRadius: 4, backgroundColor: theme.border, overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 4, backgroundColor: theme.accent },
  hint: { color: theme.muted, fontSize: 12, marginTop: 4 },
  muted: { color: theme.muted },
  error: { color: theme.negative, marginBottom: 12 },
});
