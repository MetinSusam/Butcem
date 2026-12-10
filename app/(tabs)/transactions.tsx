import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useDb } from '../../src/data/DbContext';
import { AccountRepository, type AccountRecord } from '../../src/data/repositories/accounts';
import { CategoryRepository, type CategoryRecord } from '../../src/data/repositories/categories';
import {
  TransactionRepository,
  type Recurrence,
  type TransactionRecord,
} from '../../src/data/repositories/transactions';
import { InstallmentRepository } from '../../src/data/repositories/installments';
import type { TransactionType } from '../../src/domain';
import {
  draftFromRecord,
  draftToInput,
  emptyDraft,
  type TransactionDraft,
} from '../../src/features/transactions/transactionDraft';
import { formatTL } from '../../src/utils/money';
import { formatDateTR, toIsoDate } from '../../src/utils/date';
import { theme } from '../../src/ui/theme';

type Filter = TransactionType | 'all';

const TYPES: TransactionType[] = ['income', 'expense', 'transfer'];
const TYPE_LABELS: Record<TransactionType, string> = { income: 'Gelir', expense: 'Gider', transfer: 'Transfer' };
const FILTERS: Array<{ value: Filter; label: string }> = [
  { value: 'all', label: 'Tümü' },
  { value: 'income', label: 'Gelir' },
  { value: 'expense', label: 'Gider' },
  { value: 'transfer', label: 'Transfer' },
];
const RECURRENCES: Array<{ value: Recurrence; label: string }> = [
  { value: 'none', label: 'Tek seferlik' },
  { value: 'weekly', label: 'Haftalık' },
  { value: 'monthly', label: 'Aylık' },
  { value: 'yearly', label: 'Yıllık' },
];

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : 'İşlem tamamlanamadı.';
}

export default function TransactionsScreen() {
  const db = useDb();
  const [accounts, setAccounts] = useState<AccountRecord[]>([]);
  const [categories, setCategories] = useState<CategoryRecord[]>([]);
  const [items, setItems] = useState<TransactionRecord[]>([]);
  const [filter, setFilter] = useState<Filter>('all');
  const [draft, setDraft] = useState<TransactionDraft | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [installments, setInstallments] = useState('1');

  const load = useCallback(async () => {
    try {
      const accs = await new AccountRepository(db).list();
      const cats = await new CategoryRepository(db).list();
      const txs = await new TransactionRepository(db).list(filter === 'all' ? undefined : { type: filter });
      setAccounts(accs);
      setCategories(cats);
      setItems([...txs].reverse());
    } catch (e) {
      setMessage(errorText(e));
    }
  }, [db, filter]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const accountNames = new Map(accounts.map((a) => [a.id, a.name]));
  const categoryNames = new Map(categories.map((c) => [c.id, c.name]));

  function update(patch: Partial<TransactionDraft>) {
    setDraft((d) => (d ? { ...d, ...patch } : d));
  }

  function startNew() {
    if (accounts.length === 0) {
      setMessage('Kayıt için önce bir hesap gerekli.');
      return;
    }
    setMessage(null);
    setEditingId(null);
    setInstallments('1');
    setDraft(emptyDraft(accounts[0].id, toIsoDate(new Date())));
  }

  function startEdit(t: TransactionRecord) {
    setMessage(null);
    setEditingId(t.id);
    setInstallments('1');
    setDraft(draftFromRecord(t));
  }

  function cancel() {
    setInstallments('1');
    setDraft(null);
    setEditingId(null);
    setMessage(null);
  }

  function changeType(type: TransactionType) {
    if (type === 'transfer') {
      const other = accounts.find((a) => a.id !== draft?.accountId);
      update({ type, categoryId: undefined, toAccountId: other?.id });
    } else {
      update({ type, toAccountId: undefined, categoryId: undefined });
    }
  }

  async function save() {
    if (!draft) return;
    try {
      const input = draftToInput(draft);
      const repo = new TransactionRepository(db);
      const count = Number(installments || '1');
      if (editingId) {
        await repo.update(editingId, input);
      } else if (draft.type === 'expense' && count > 1) {
        await new InstallmentRepository(db).createPlan({
          title: input.description ?? 'Taksitli gider',
          total: input.amount,
          count,
          firstDate: input.date,
          accountId: input.accountId,
          categoryId: input.categoryId ?? '',
          note: input.note,
        });
      } else {
        await repo.create(input);
      }
      cancel();
      await load();
    } catch (e) {
      setMessage(errorText(e));
    }
  }

  function confirmDelete(t: TransactionRecord) {
    Alert.alert('İşlem silinsin mi?', 'Bu işlem geri alınamaz.', [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Sil',
        style: 'destructive',
        onPress: async () => {
          try {
            await new TransactionRepository(db).delete(t.id);
            await load();
          } catch (e) {
            setMessage(errorText(e));
          }
        },
      },
    ]);
  }

  if (draft) {
    const isTransfer = draft.type === 'transfer';
    return (
      <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
        <Text style={styles.title}>{editingId ? 'İşlemi düzenle' : 'Yeni işlem'}</Text>

        <View style={styles.wrap}>
          {TYPES.map((t) => (
            <Chip key={t} label={TYPE_LABELS[t]} selected={draft.type === t} onPress={() => changeType(t)} />
          ))}
        </View>

        <Label>Tutar (TL)</Label>
        <TextInput
          style={styles.input}
          value={draft.amountText}
          onChangeText={(v) => update({ amountText: v })}
          placeholder="0,00"
          placeholderTextColor={theme.muted}
          keyboardType="decimal-pad"
        />

        <Label>Tarih</Label>
        <TextInput
          style={styles.input}
          value={draft.dateText}
          onChangeText={(v) => update({ dateText: v })}
          placeholder="GG.AA.YYYY"
          placeholderTextColor={theme.muted}
        />

        <Label>{isTransfer ? 'Gönderen hesap' : 'Hesap'}</Label>
        <View style={styles.wrap}>
          {accounts.map((a) => (
            <Chip key={a.id} label={a.name} selected={draft.accountId === a.id} onPress={() => update({ accountId: a.id })} />
          ))}
        </View>

        {isTransfer ? (
          <>
            <Label>Alıcı hesap</Label>
            <View style={styles.wrap}>
              {accounts
                .filter((a) => a.id !== draft.accountId)
                .map((a) => (
                  <Chip
                    key={a.id}
                    label={a.name}
                    selected={draft.toAccountId === a.id}
                    onPress={() => update({ toAccountId: a.id })}
                  />
                ))}
            </View>
          </>
        ) : (
          <>
            <Label>Kategori</Label>
            <View style={styles.wrap}>
              {categories
                .filter((c) => c.kind === draft.type)
                .map((c) => (
                  <Chip
                    key={c.id}
                    label={c.name}
                    selected={draft.categoryId === c.id}
                    onPress={() => update({ categoryId: c.id })}
                  />
                ))}
            </View>
          </>
        )}

        <Label>Açıklama</Label>
        <TextInput
          style={styles.input}
          value={draft.description}
          onChangeText={(v) => update({ description: v })}
          placeholder="Örn. Migros alışverişi"
          placeholderTextColor={theme.muted}
        />

        <Label>Not (isteğe bağlı)</Label>
        <TextInput
          style={[styles.input, styles.multiline]}
          value={draft.note}
          onChangeText={(v) => update({ note: v })}
          multiline
          placeholderTextColor={theme.muted}
        />

        <Label>Tekrarlama</Label>
        <View style={styles.wrap}>
          {RECURRENCES.map((r) => (
            <Chip key={r.value} label={r.label} selected={draft.recurrence === r.value} onPress={() => update({ recurrence: r.value })} />
          ))}
        </View>

        {draft.type === 'expense' && !editingId ? (
          <>
            <Label>Taksit sayısı (tek seferlik için 1)</Label>
            <TextInput
              style={styles.input}
              value={installments}
              onChangeText={setInstallments}
              keyboardType="number-pad"
              placeholder="1"
              placeholderTextColor={theme.muted}
            />
          </>
        ) : null}

        {message ? <Text style={styles.error}>{message}</Text> : null}

        <View style={styles.actions}>
          <Pressable style={[styles.primaryBtn, styles.flex]} onPress={save}>
            <Text style={styles.primaryBtnText}>Kaydet</Text>
          </Pressable>
          <Pressable style={[styles.ghostBtn, styles.flex]} onPress={cancel}>
            <Text style={styles.ghostBtnText}>İptal</Text>
          </Pressable>
        </View>
      </ScrollView>
    );
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Pressable style={styles.primaryBtn} onPress={startNew}>
        <Text style={styles.primaryBtnText}>+ Yeni işlem</Text>
      </Pressable>

      <View style={styles.wrap}>
        {FILTERS.map((f) => (
          <Chip key={f.value} label={f.label} selected={filter === f.value} onPress={() => setFilter(f.value)} />
        ))}
      </View>

      {message ? <Text style={styles.error}>{message}</Text> : null}
      {items.length === 0 ? <Text style={styles.muted}>Bu filtrede işlem yok.</Text> : null}

      {items.map((t) => {
        const isIncome = t.type === 'income';
        const isTransfer = t.type === 'transfer';
        const sign = isIncome ? '+' : isTransfer ? '' : '-';
        const color = isIncome ? theme.positive : isTransfer ? theme.muted : theme.negative;
        const title = t.description || (t.categoryId ? categoryNames.get(t.categoryId) : undefined) || TYPE_LABELS[t.type];
        const accountLabel = isTransfer
          ? `${accountNames.get(t.accountId) ?? ''} → ${accountNames.get(t.toAccountId ?? '') ?? ''}`
          : accountNames.get(t.accountId) ?? '';

        return (
          <Pressable
            key={t.id}
            style={styles.row}
            onPress={() => startEdit(t)}
            onLongPress={() => confirmDelete(t)}
          >
            <View style={styles.flex}>
              <Text style={styles.rowTitle}>{title}</Text>
              <Text style={styles.hint}>
                {formatDateTR(t.date)} · {accountLabel}
              </Text>
            </View>
            <Text style={[styles.amount, { color }]}>
              {sign}
              {formatTL(t.amount)}
            </Text>
          </Pressable>
        );
      })}

      {items.length > 0 ? (
        <Text style={styles.hint}>Düzenlemek için dokunun, silmek için uzun basın.</Text>
      ) : null}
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

function Label({ children }: { children: string }) {
  return <Text style={styles.label}>{children}</Text>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.bg },
  content: { padding: 16, paddingBottom: 40 },
  flex: { flex: 1 },
  title: { color: theme.text, fontSize: 22, fontWeight: '700', marginBottom: 12 },
  label: { color: theme.muted, fontSize: 13, marginTop: 14, marginBottom: 6 },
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
  multiline: { minHeight: 70, textAlignVertical: 'top' },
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
  primaryBtn: {
    backgroundColor: theme.accent,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginBottom: 12,
  },
  primaryBtnText: { color: theme.bg, fontWeight: '700', fontSize: 16 },
  ghostBtn: {
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.border,
  },
  ghostBtnText: { color: theme.text, fontWeight: '600', fontSize: 16 },
  actions: { flexDirection: 'row', gap: 12, marginTop: 16 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.card,
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
  },
  rowTitle: { color: theme.text, fontSize: 15, fontWeight: '600' },
  amount: { fontSize: 15, fontWeight: '700', marginLeft: 12 },
  hint: { color: theme.muted, fontSize: 12, marginTop: 4 },
  muted: { color: theme.muted, marginVertical: 12 },
  error: { color: theme.negative, marginTop: 12 },
});
