import { Dimensions, StyleSheet, Text, View } from 'react-native';
import { LineChart, PieChart } from 'react-native-chart-kit';
import type { CategorySlice, MonthPoint } from '../../domain';
import { theme } from '../../ui/theme';

const SLICE_COLORS = ['#2EC4B6', '#5B8DEF', '#F4A261', '#E76F51', '#A78BFA', '#64748B'];
const CHART_WIDTH = Dimensions.get('window').width - 64;

const chartConfig = {
  backgroundGradientFrom: theme.card,
  backgroundGradientTo: theme.card,
  decimalPlaces: 0,
  color: (opacity = 1) => `rgba(46, 196, 182, ${opacity})`,
  labelColor: (opacity = 1) => `rgba(143, 167, 184, ${opacity})`,
  propsForBackgroundLines: { stroke: theme.border },
};

/** Ana sayfadaki iki grafik: bu ayın kategori harcamaları ve son 6 ayın gelir/gider çizgisi. */
export function ChartsSection({ slices, trend }: { slices: CategorySlice[]; trend: MonthPoint[] }) {
  const pieData = slices.map((s, i) => ({
    name: s.name,
    population: s.amount / 100,
    color: SLICE_COLORS[i % SLICE_COLORS.length],
    legendFontColor: theme.muted,
    legendFontSize: 12,
  }));

  const hasTrend = trend.some((p) => p.income > 0 || p.expense > 0);

  return (
    <>
      <Text style={styles.section}>Bu ayın harcamaları</Text>
      <View style={styles.card}>
        {pieData.length === 0 ? (
          <Text style={styles.muted}>Bu ay henüz gider yok.</Text>
        ) : (
          <PieChart
            data={pieData}
            width={CHART_WIDTH}
            height={200}
            chartConfig={chartConfig}
            accessor="population"
            backgroundColor="transparent"
            paddingLeft="0"
            absolute={false}
          />
        )}
      </View>

      <Text style={styles.section}>Son 6 ay</Text>
      <View style={styles.card}>
        {!hasTrend ? (
          <Text style={styles.muted}>Henüz gelir veya gider kaydı yok.</Text>
        ) : (
          <LineChart
            data={{
              labels: trend.map((p) => p.label),
              datasets: [
                { data: trend.map((p) => p.income / 100), color: () => theme.positive, strokeWidth: 2 },
                { data: trend.map((p) => p.expense / 100), color: () => theme.negative, strokeWidth: 2 },
              ],
              legend: ['Gelir', 'Gider'],
            }}
            width={CHART_WIDTH}
            height={220}
            chartConfig={chartConfig}
            bezier
            withShadow={false}
            yAxisSuffix=" ₺"
          />
        )}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  section: { color: theme.text, fontSize: 16, fontWeight: '700', marginTop: 8, marginBottom: 10 },
  card: {
    backgroundColor: theme.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.border,
    padding: 12,
    marginBottom: 12,
    alignItems: 'center',
  },
  muted: { color: theme.muted, paddingVertical: 24 },
});
