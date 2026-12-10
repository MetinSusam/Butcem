import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useDb } from '../../src/data/DbContext';
import { BudgetRepository } from '../../src/data/repositories/budgets';
import { CategoryRepository, type CategoryRecord } from '../../src/data/repositories/categories';
import { TransactionRepository } from '../../src/data/repositories/transactions';
import {
  budgetOverview,
  budgetRows,
  expenseByCategory,
  formatMonthTR,
  shiftYearMonth,
  ValidationError,
  type BudgetLevel,
  type BudgetOverview,
  type BudgetRow,
} from '../../src/domain';
import { currentYearMonth } from '../../src/utils/date';
import { formatTL, parseTL } from '../../src/utils/money';
import { theme } from '../../src/ui/theme';

const LEVEL_TEXT: Record<BudgetLevel, string> = {
  ok: 'Yolunda',
  warn75: '%75 eşiği aşıldı',
  warn90: '%90 eşiği aşıldı',
  exceeded: 'Limit aşıldı',
};

const LEVEL_COLOR: Record<BudgetLevel, string> = {
  ok: theme.accent,
  warn75: '#F4A261',
  warn90: '#E76F51',
  exceeded: theme.negative,
};

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : 'İşlem tamamlanamadı.';
}

interface Form {
  categoryId: string;
  limitText: string;
  editing: boolean;
}

export default function BudgetsScreen() {
  const db = useDb();
  const [yearMonth, setYearMonth] = useState(() => currentYearMonth(new Date()));
  const [rows, setRows] = useState<BudgetRow[]>([]);
  const [overview, setOverview] = useState<BudgetOverview | null>(null);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [form, setForm] = useState<Form | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const txs = await new TransactionRepository(db).list();
      const lines = await new BudgetRepository(db).listForMonth(yearMonth);
      const spent = expenseByCategory(txs, yearMonth);
      setRows(budgetRows(lines, spent));
      setOverview(budgetOverview(lines, spent));
      setCategories(await new CategoryRepository(db).list('expense'));
      setMessage(null);
    } catch (e) {
      setMessage(errorText(e));
    }
  }, [db, yearMonth]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  async function save() {
    if (!form) return;
    try {
      const limit = parseTL(form.limitText);
      if (limit === null) throw new ValidationError('Bütçe tutarı geçerli bir TL değeri olmalıdır.');
      await new BudgetRepository(db).set(yearMonth, form.categoryId, limit);
      setForm(null);
      await load();
    } catch (e) {
      setMessage(errorText(e));
    }
  }

  async function copyPrevious() {
    try {
      const added = await new BudgetRepository(db).copyFrom(shiftYearMonth(yearMonth, -1), yearMonth);
      await load();
      setMessage(added > 0 ? `${added} bütçe önceki aydan kopyalandı.` : 'Kopyalanacak yeni bütçe yok.');
    } catch (e) {
      setMessage(errorText(e));
    }
  }

  function confirmRemove(row: BudgetRow) {
    Alert.alert('Bütçe silinsin mi?', `${row.name} için bu ayın bütçesi kaldırılacak.`, [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Sil',
        style: 'destructive',
        onPress: async () => {
          try {
            await new BudgetRepository(db).remove(yearMonth, row.categoryId);
            await load();
          } catch (e) {
            setMessage(errorText(e));
          }
        },
      },
    ]);
  }

  if (form) {
    const selectable = categories.filter((c) => !form.editing || c.id === form.categoryId);
    return (
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <Text style={styles.title}>{form.editing ? 'Bütçeyi düzenle' : 'Yeni bütçe'}</Text>
        <Text style={styles.hint}>{formatMonthTR(yearMonth)}</Text>

        {!form.editing ? (
          <>
            <Text style={styles.label}>Kategori</Text>
            <View style={styles.wrap}>
              {selectable.map((c) => (
                <Chip
                  key={c.id}
                  label={c.name}
                  selected={form.categoryId === c.id}
                  onPress={() => setForm({ ...form, categoryId: c.id })}
                />
              ))}
            </View>
          </>
        ) : null}

        <Text style={styles.label}>Aylık limit (TL)</Text>
        <TextInput
          style={styles.input}
          value={form.limitText}
          onChangeText={(v) => setForm({ ...form, limitText: v })}
          placeholder="Örn. 15.000,00"
          placeholderTextColor={theme.muted}
          keyboardType="decimal-pad"
        />

        {message ? <Text style={styles.error}>{message}</Text> : null}

        <View style={styles.actions}>
          <Pressable style={[styles.primaryBtn, styles.flex]} onPress={save}>
            <Text style={styles.primaryBtnText}>Kaydet</Text>
          </Pressable>
          <Pressable style={[styles.ghostBtn, styles.flex]} onPress={() => setForm(null)}>
            <Text style={styles.ghostBtnText}>İptal</Text>
          </Pressable>
        </View>
      </ScrollView>
    );
  }

  const usedIds = new Set(rows.map((r) => r.categoryId));
  const available = categories.filter((c) => !usedIds.has(c.id));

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

      {overview && overview.limit > 0 ? (
        <View style={styles.hero}>
          <Text style={styles.label}>Genel kullanım</Text>
          <Text style={[styles.heroValue, { color: LEVEL_COLOR[overview.level] }]}>
            %{Math.round(overview.percent)}
          </Text>
          <Text style={styles.hint}>
            {formatTL(overview.spent)} / {formatTL(overview.limit)} · {LEVEL_TEXT[overview.level]}
          </Text>
        </View>
      ) : null}

      <View style={styles.actions}>
        <Pressable
          style={[styles.primaryBtn, styles.flex]}
          onPress={() => {
            setMessage(null);
            setForm({ categoryId: available[0]?.id ?? '', limitText: '', editing: false });
          }}
          disabled={available.length === 0}
        >
          <Text style={styles.primaryBtnText}>{available.length === 0 ? 'Tüm kategoriler dolu' : '+ Bütçe ekle'}</Text>
        </Pressable>
      </View>
      <Pressable style={styles.ghostWide} onPress={copyPrevious}>
        <Text style={styles.ghostBtnText}>Önceki aydan kopyala</Text>
      </Pressable>

      {message ? <Text style={styles.error}>{message}</Text> : null}
      {rows.length === 0 ? (
        <Text style={styles.muted}>Bu ay için bütçe tanımlanmamış. Kategori bazında limit ekleyin.</Text>
      ) : null}

      {rows.map((r) => (
        <Pressable
          key={r.categoryId}
          style={styles.box}
          onPress={() => {
            setMessage(null);
            setForm({ categoryId: r.categoryId, limitText: formatTL(r.limit).replace(' ₺', ''), editing: true });
          }}
          onLongPress={() => confirmRemove(r)}
        >
          <View style={styles.rowHead}>
            <Text style={[styles.rowTitle, styles.flex]}>{r.name}</Text>
            <Text style={[styles.amount, { color: LEVEL_COLOR[r.level] }]}>%{Math.round(r.percent)}</Text>
          </View>
          <View style={styles.barTrack}>
            <View style={[styles.barFill, { width: `${Math.min(r.percent, 100)}%`, backgroundColor: LEVEL_COLOR[r.level] }]} />
          </View>
          <View style={styles.rowHead}>
            <Text style={styles.hint}>
              {formatTL(r.spent)} / {formatTL(r.limit)}
            </Text>
            <Text style={styles.hint}>
              {r.remaining >= 0 ? `Kalan ${formatTL(r.remaining)}` : `Aşım ${formatTL(-r.remaining)}`}
            </Text>
          </View>
          {r.level !== 'ok' ? <Text style={[styles.hint, { color: LEVEL_COLOR[r.level] }]}>{LEVEL_TEXT[r.level]}</Text> : null}
        </Pressable>
      ))}

      {rows.length > 0 ? <Text style={styles.hint}>Düzenlemek için dokunun, silmek için uzun basın.</Text> : null}
    </ScrollView>
  );
}

function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, selected && styles.chipSelected]}>
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.bg },
  content: { padding: 16, paddingBottom: 40 },
  flex: { flex: 1 },
  title: { color: theme.text, fontSize: 22, fontWeight: '700', marginBottom: 4 },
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
  hero: {
    backgroundColor: theme.card,
    borderRadius: 16,
    padding: 20,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: theme.border,
  },
  heroValue: { fontSize: 32, fontWeight: '800', marginTop: 4 },
  label: { color: theme.muted, fontSize: 13, marginTop: 14, marginBottom: 6 },
  hint: { color: theme.muted, fontSize: 12, marginTop: 4 },
  muted: { color: theme.muted, marginVertical: 12 },
  error: { color: theme.negative, marginTop: 12 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  input: {
    backgroundColor: theme.card,
    color: theme.text,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: theme.border,
    backgroundColor: theme.card,
  },
  chipSelected: { backgroundColor: theme.accent, borderColor: theme.accent },
  chipText: { color: theme.muted, fontWeight: '600' },
  chipTextSelected: { color: theme.bg },
  primaryBtn: { backgroundColor: theme.accent, borderRadius: 12, paddingVertical: 14, alignItems: 'center', marginBottom: 12 },
  primaryBtnText: { color: theme.bg, fontWeight: '700', fontSize: 16 },
  ghostBtn: { borderRadius: 12, paddingVertical: 14, alignItems: 'center', borderWidth: 1, borderColor: theme.border },
  ghostWide: {
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.border,
    marginBottom: 12,
  },
  ghostBtnText: { color: theme.text, fontWeight: '600', fontSize: 16 },
  actions: { flexDirection: 'row', gap: 12, marginTop: 8 },
  box: {
    backgroundColor: theme.card,
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: theme.border,
  },
  rowHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rowTitle: { color: theme.text, fontSize: 15, fontWeight: '600' },
  amount: { fontSize: 15, fontWeight: '700', marginLeft: 12 },
  barTrack: { height: 8, borderRadius: 4, backgroundColor: theme.border, overflow: 'hidden', marginVertical: 10 },
  barFill: { height: 8, borderRadius: 4 },
});
