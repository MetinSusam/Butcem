import { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useDb } from '../../src/data/DbContext';
import {
  AccountRepository,
  ACCOUNT_TYPES,
  type AccountRecord,
  type AccountType,
} from '../../src/data/repositories/accounts';
import { CreditCardRepository, type CardRecord } from '../../src/data/repositories/cards';
import { DebtRepository } from '../../src/data/repositories/debts';
import { TransactionRepository } from '../../src/data/repositories/transactions';
import {
  cardStatus,
  debtsByPerson,
  remainingOf,
  ValidationError,
  type CardStatus,
  type Debt,
  type DebtDirection,
  type DebtPayment,
  type PersonSummary,
} from '../../src/domain';
import { formatTL, parseTL } from '../../src/utils/money';
import { formatDateTR, parseDateTR, toIsoDate } from '../../src/utils/date';
import { theme } from '../../src/ui/theme';
import { InstallmentRepository } from '../../src/data/repositories/installments';
import { summarizePlans, monthlySchedule, type PlanSummary } from '../../src/domain';
import { currentYearMonth } from '../../src/utils/date';

const ACCOUNT_LABELS: Record<AccountType, string> = {
  cash: 'Nakit',
  bank: 'Banka',
  savings: 'Birikim',
  fx: 'Döviz',
  investment: 'Yatırım',
  credit_card: 'Kredi kartı',
};

const DIRECTION_LABELS: Record<DebtDirection, string> = {
  payable: 'Aldığım borç',
  receivable: 'Verdiğim borç',
};

function errorText(e: unknown): string {
  return e instanceof Error ? e.message : 'İşlem tamamlanamadı.';
}

function plain(amount: number): string {
  return formatTL(amount).replace(' ₺', '');
}

type Segment = 'accounts' | 'debts' | 'installments';

export default function AccountsScreen() {
  const [segment, setSegment] = useState<Segment>('accounts');
  return (
    <View style={styles.screen}>
      <View style={styles.segmentRow}>
        <Chip label="Hesaplar" selected={segment === 'accounts'} onPress={() => setSegment('accounts')} />
        <Chip label="Borç ve alacak" selected={segment === 'debts'} onPress={() => setSegment('debts')} />
        <Chip label="Taksitler" selected={segment === 'installments'} onPress={() => setSegment('installments')} />
      </View>
      {segment === 'accounts' ? <AccountsPanel /> : null}
      {segment === 'debts' ? <DebtsPanel /> : null}
      {segment === 'installments' ? <InstallmentsPanel /> : null}
    </View>
  );
}

/* ---------------- Hesaplar ---------------- */

interface AccountForm {
  id?: string;
  name: string;
  type: AccountType;
  openingText: string;
  bankName: string;
  limitText: string;
  statementDay: string;
  dueDay: string;
}

const blankAccountForm = (): AccountForm => ({
  name: '',
  type: 'bank',
  openingText: '',
  bankName: '',
  limitText: '',
  statementDay: '',
  dueDay: '',
});

function AccountsPanel() {
  const db = useDb();
  const [accounts, setAccounts] = useState<Array<AccountRecord & { balance: number }>>([]);
  const [cards, setCards] = useState<Record<string, CardRecord>>({});
  const [statuses, setStatuses] = useState<Record<string, CardStatus>>({});
  const [form, setForm] = useState<AccountForm | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const list = await new AccountRepository(db).listWithBalances();
      const cardList = await new CreditCardRepository(db).list();
      const txs = await new TransactionRepository(db).list();
      const payments = await new DebtRepository(db).listPayments();
      const today = toIsoDate(new Date());

      const cardMap: Record<string, CardRecord> = {};
      for (const c of cardList) cardMap[c.accountId] = c;

      const statusMap: Record<string, CardStatus> = {};
      for (const a of list) {
        const c = cardMap[a.id];
        if (a.type === 'credit_card' && c) statusMap[a.id] = cardStatus(a, c, txs, payments, today);
      }

      setAccounts(list);
      setCards(cardMap);
      setStatuses(statusMap);
      setMessage(null);
    } catch (e) {
      setMessage(errorText(e));
    }
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  function openEdit(a: AccountRecord) {
    const c = cards[a.id];
    setMessage(null);
    setForm({
      id: a.id,
      name: a.name,
      type: a.type,
      openingText: plain(a.openingBalance),
      bankName: c?.bankName ?? '',
      limitText: c ? plain(c.limit) : '',
      statementDay: c ? String(c.statementDay) : '',
      dueDay: c ? String(c.dueDay) : '',
    });
  }

  async function save() {
    if (!form) return;
    try {
      const opening = parseTL(form.openingText || '0');
      if (opening === null) throw new ValidationError('Açılış bakiyesi geçerli bir TL değeri olmalıdır.');
      const isCard = form.type === 'credit_card';
      const limit = isCard ? parseTL(form.limitText || '0') : null;
      if (isCard && limit === null) throw new ValidationError('Kart limiti geçerli bir TL değeri olmalıdır.');

      await db.transaction(async () => {
        const repo = new AccountRepository(db);
        let accountId = form.id ?? '';
        const input = { name: form.name.trim(), type: form.type, openingBalance: opening };
        if (accountId) {
          await repo.update(accountId, input);
        } else {
          accountId = (await repo.create(input)).id;
        }
        if (isCard && limit !== null) {
          await new CreditCardRepository(db).save({
            accountId,
            bankName: form.bankName,
            limit,
            statementDay: Number(form.statementDay),
            dueDay: Number(form.dueDay),
          });
        }
      });

      setForm(null);
      await load();
    } catch (e) {
      setMessage(errorText(e));
    }
  }

  function confirmDelete(a: AccountRecord) {
    Alert.alert('Hesap silinsin mi?', `${a.name} hesabı silinecek.`, [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Sil',
        style: 'destructive',
        onPress: async () => {
          try {
            await new AccountRepository(db).delete(a.id);
            await load();
          } catch (e) {
            setMessage(errorText(e));
          }
        },
      },
    ]);
  }

  if (form) {
    const isCard = form.type === 'credit_card';
    return (
      <ScrollView style={styles.panel} contentContainerStyle={styles.content}>
        <Text style={styles.title}>{form.id ? 'Hesabı düzenle' : 'Yeni hesap'}</Text>

        <Field label="Hesap adı" value={form.name} onChange={(v) => setForm({ ...form, name: v })} placeholder="Örn. Maaş hesabı" />

        <Text style={styles.label}>Tür</Text>
        <View style={styles.wrap}>
          {ACCOUNT_TYPES.map((t) => (
            <Chip key={t} label={ACCOUNT_LABELS[t]} selected={form.type === t} onPress={() => setForm({ ...form, type: t })} />
          ))}
        </View>

        <Field
          label="Açılış bakiyesi (TL)"
          value={form.openingText}
          onChange={(v) => setForm({ ...form, openingText: v })}
          placeholder="0,00"
          keyboard="decimal-pad"
          hint={isCard ? 'Kartta mevcut borç varsa eksi (-) ile girin.' : undefined}
        />

        {isCard ? (
          <>
            <Field label="Banka" value={form.bankName} onChange={(v) => setForm({ ...form, bankName: v })} placeholder="Örn. Garanti" />
            <Field label="Kart limiti (TL)" value={form.limitText} onChange={(v) => setForm({ ...form, limitText: v })} keyboard="decimal-pad" />
            <Field label="Hesap kesim günü (1-31)" value={form.statementDay} onChange={(v) => setForm({ ...form, statementDay: v })} keyboard="number-pad" />
            <Field label="Son ödeme günü (1-31)" value={form.dueDay} onChange={(v) => setForm({ ...form, dueDay: v })} keyboard="number-pad" />
          </>
        ) : null}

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

  return (
    <ScrollView style={styles.panel} contentContainerStyle={styles.content}>
      <Pressable
        style={styles.primaryBtn}
        onPress={() => {
          setMessage(null);
          setForm(blankAccountForm());
        }}
      >
        <Text style={styles.primaryBtnText}>+ Yeni hesap</Text>
      </Pressable>

      {message ? <Text style={styles.error}>{message}</Text> : null}
      {accounts.length === 0 ? <Text style={styles.muted}>Henüz hesap yok.</Text> : null}

      {accounts.map((a) => {
        const s = statuses[a.id];
        const c = cards[a.id];
        return (
          <Pressable key={a.id} style={styles.box} onPress={() => openEdit(a)} onLongPress={() => confirmDelete(a)}>
            <View style={styles.rowHead}>
              <View style={styles.flex}>
                <Text style={styles.rowTitle}>{a.name}</Text>
                <Text style={styles.hint}>
                  {ACCOUNT_LABELS[a.type]}
                  {c?.bankName ? ` · ${c.bankName}` : ''}
                </Text>
              </View>
              <Text style={[styles.amount, { color: a.balance < 0 ? theme.negative : theme.text }]}>
                {formatTL(a.balance)}
              </Text>
            </View>
            {s && c ? (
              <View style={styles.cardDetails}>
                <Detail label="Toplam borç" value={formatTL(s.debt)} />
                <Detail label="Kullanılabilir" value={formatTL(s.available)} />
                <Detail label="Limit" value={formatTL(c.limit)} />
                <Detail label="Son ekstre borcu" value={formatTL(s.statementDebt)} />
                <Detail label="Son ödeme" value={formatDateTR(s.dueDate)} />
              </View>
            ) : null}
          </Pressable>
        );
      })}

      {accounts.length > 0 ? (
        <Text style={styles.hint}>Düzenlemek için dokunun, silmek için uzun basın.</Text>
      ) : null}
    </ScrollView>
  );
}

/* ---------------- Borç ve alacak ---------------- */

interface DebtForm {
  id?: string;
  direction: DebtDirection;
  person: string;
  amountText: string;
  dueText: string;
  note: string;
}

const blankDebtForm = (): DebtForm => ({
  direction: 'payable',
  person: '',
  amountText: '',
  dueText: '',
  note: '',
});

function DebtsPanel() {
  const db = useDb();
  const [debts, setDebts] = useState<Debt[]>([]);
  const [payments, setPayments] = useState<DebtPayment[]>([]);
  const [accounts, setAccounts] = useState<Array<{ id: string; name: string }>>([]);
  const [summaries, setSummaries] = useState<PersonSummary[]>([]);
  const [form, setForm] = useState<DebtForm | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [payAccountId, setPayAccountId] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [payDate, setPayDate] = useState(formatDateTR(toIsoDate(new Date())));
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const repo = new DebtRepository(db);
      const d = await repo.list();
      const p = await repo.listPayments();
      const accs = await new AccountRepository(db).list();
      setDebts(d);
      setPayments(p);
      setAccounts(accs);
      setSummaries(debtsByPerson(d, p));
      setMessage(null);
    } catch (e) {
      setMessage(errorText(e));
    }
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const accountName = (id: string) => accounts.find((a) => a.id === id)?.name ?? '';

  function openDetail(id: string) {
    setMessage(null);
    setSelectedId(id);
    setPayAccountId(accounts[0]?.id ?? '');
    setPayAmount('');
    setPayDate(formatDateTR(toIsoDate(new Date())));
  }

  function openEdit(d: Debt) {
    setMessage(null);
    setSelectedId(null);
    setForm({
      id: d.id,
      direction: d.direction,
      person: d.person,
      amountText: plain(d.principal),
      dueText: d.dueDate ? formatDateTR(d.dueDate) : '',
      note: d.note ?? '',
    });
  }

  async function saveDebt() {
    if (!form) return;
    try {
      const principal = parseTL(form.amountText);
      if (principal === null) throw new ValidationError('Tutar geçerli bir TL değeri olmalıdır.');
      const dueTrim = form.dueText.trim();
      const dueDate = dueTrim ? parseDateTR(dueTrim) : null;
      if (dueTrim && !dueDate) throw new ValidationError('Vade tarihi GG.AA.YYYY biçiminde olmalıdır.');

      const input = {
        direction: form.direction,
        person: form.person,
        principal,
        dueDate: dueDate ?? undefined,
        note: form.note.trim() || undefined,
      };
      const repo = new DebtRepository(db);
      if (form.id) await repo.update(form.id, input);
      else await repo.create(input);
      setForm(null);
      await load();
    } catch (e) {
      setMessage(errorText(e));
    }
  }

  async function addPayment(debt: Debt) {
    try {
      const amount = parseTL(payAmount);
      if (amount === null) throw new ValidationError('Tutar geçerli bir TL değeri olmalıdır.');
      const date = parseDateTR(payDate);
      if (!date) throw new ValidationError('Tarih GG.AA.YYYY biçiminde olmalıdır.');
      if (!payAccountId) throw new ValidationError('Bir hesap seçin.');
      await new DebtRepository(db).addPayment(debt.id, { accountId: payAccountId, amount, date });
      setPayAmount('');
      await load();
    } catch (e) {
      setMessage(errorText(e));
    }
  }

  function confirmDeleteDebt(d: Debt) {
    Alert.alert('Borç kaydı silinsin mi?', 'Bu kayıt geri alınamaz.', [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Sil',
        style: 'destructive',
        onPress: async () => {
          try {
            await new DebtRepository(db).delete(d.id);
            setSelectedId(null);
            await load();
          } catch (e) {
            setMessage(errorText(e));
          }
        },
      },
    ]);
  }

  function confirmDeletePayment(p: DebtPayment) {
    Alert.alert('Hareket silinsin mi?', 'Hesap bakiyesi bu tutar kadar geri döner.', [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Sil',
        style: 'destructive',
        onPress: async () => {
          try {
            await new DebtRepository(db).deletePayment(p.id);
            await load();
          } catch (e) {
            setMessage(errorText(e));
          }
        },
      },
    ]);
  }

  if (form) {
    return (
      <ScrollView style={styles.panel} contentContainerStyle={styles.content}>
        <Text style={styles.title}>{form.id ? 'Borcu düzenle' : 'Yeni borç veya alacak'}</Text>

        <Text style={styles.label}>Tür</Text>
        <View style={styles.wrap}>
          {(['payable', 'receivable'] as DebtDirection[]).map((dir) => (
            <Chip
              key={dir}
              label={DIRECTION_LABELS[dir]}
              selected={form.direction === dir}
              onPress={() => setForm({ ...form, direction: dir })}
            />
          ))}
        </View>

        <Field label="Kişi" value={form.person} onChange={(v) => setForm({ ...form, person: v })} placeholder="Örn. Ali" />
        <Field label="Tutar (TL)" value={form.amountText} onChange={(v) => setForm({ ...form, amountText: v })} keyboard="decimal-pad" />
        <Field label="Vade tarihi (isteğe bağlı)" value={form.dueText} onChange={(v) => setForm({ ...form, dueText: v })} placeholder="GG.AA.YYYY" />
        <Field label="Not (isteğe bağlı)" value={form.note} onChange={(v) => setForm({ ...form, note: v })} />

        {message ? <Text style={styles.error}>{message}</Text> : null}

        <View style={styles.actions}>
          <Pressable style={[styles.primaryBtn, styles.flex]} onPress={saveDebt}>
            <Text style={styles.primaryBtnText}>Kaydet</Text>
          </Pressable>
          <Pressable style={[styles.ghostBtn, styles.flex]} onPress={() => setForm(null)}>
            <Text style={styles.ghostBtnText}>İptal</Text>
          </Pressable>
        </View>
      </ScrollView>
    );
  }

  const selected = debts.find((d) => d.id === selectedId);
  if (selected) {
    const own = payments.filter((p) => p.debtId === selected.id);
    const remaining = Math.max(0, remainingOf(selected, payments));
    const isPayable = selected.direction === 'payable';

    return (
      <ScrollView style={styles.panel} contentContainerStyle={styles.content}>
        <Pressable onPress={() => setSelectedId(null)}>
          <Text style={styles.backText}>‹ Listeye dön</Text>
        </Pressable>
        <Text style={styles.title}>{selected.person}</Text>
        <Text style={styles.hint}>
          {DIRECTION_LABELS[selected.direction]}
          {selected.dueDate ? ` · Vade ${formatDateTR(selected.dueDate)}` : ''}
        </Text>
        {selected.note ? <Text style={styles.hint}>{selected.note}</Text> : null}

        <View style={styles.twoCol}>
          <Stat label="Anapara" value={formatTL(selected.principal)} />
          <Stat label="Kalan" value={formatTL(remaining)} color={remaining === 0 ? theme.positive : theme.text} />
        </View>

        <Text style={styles.section}>Hareketler</Text>
        {own.length === 0 ? <Text style={styles.muted}>Henüz hareket yok.</Text> : null}
        {own.map((p) => (
          <Pressable key={p.id} style={styles.box} onLongPress={() => confirmDeletePayment(p)}>
            <View style={styles.rowHead}>
              <View style={styles.flex}>
                <Text style={styles.rowTitle}>{isPayable ? 'Ödeme' : 'Tahsilat'}</Text>
                <Text style={styles.hint}>
                  {formatDateTR(p.date)} · {accountName(p.accountId)}
                </Text>
              </View>
              <Text style={styles.amount}>{formatTL(p.amount)}</Text>
            </View>
          </Pressable>
        ))}
        {own.length > 0 ? <Text style={styles.hint}>Silmek için hareketi uzun basın.</Text> : null}

        {remaining > 0 ? (
          <>
            <Text style={styles.section}>{isPayable ? 'Ödeme yap' : 'Tahsilat ekle'}</Text>
            <Text style={styles.label}>Hesap</Text>
            <View style={styles.wrap}>
              {accounts.map((a) => (
                <Chip key={a.id} label={a.name} selected={payAccountId === a.id} onPress={() => setPayAccountId(a.id)} />
              ))}
            </View>
            <Field label="Tutar (TL)" value={payAmount} onChange={setPayAmount} keyboard="decimal-pad" />
            <Field label="Tarih" value={payDate} onChange={setPayDate} placeholder="GG.AA.YYYY" />
            <Pressable style={styles.primaryBtn} onPress={() => addPayment(selected)}>
              <Text style={styles.primaryBtnText}>{isPayable ? 'Ödemeyi kaydet' : 'Tahsilatı kaydet'}</Text>
            </Pressable>
          </>
        ) : (
          <Text style={styles.hint}>Bu borç kapandı.</Text>
        )}

        {message ? <Text style={styles.error}>{message}</Text> : null}

        <View style={styles.actions}>
          <Pressable style={[styles.ghostBtn, styles.flex]} onPress={() => openEdit(selected)}>
            <Text style={styles.ghostBtnText}>Düzenle</Text>
          </Pressable>
          <Pressable style={[styles.ghostBtn, styles.flex]} onPress={() => confirmDeleteDebt(selected)}>
            <Text style={[styles.ghostBtnText, { color: theme.negative }]}>Sil</Text>
          </Pressable>
        </View>
      </ScrollView>
    );
  }

  return (
    <ScrollView style={styles.panel} contentContainerStyle={styles.content}>
      <Pressable
        style={styles.primaryBtn}
        onPress={() => {
          setMessage(null);
          setForm(blankDebtForm());
        }}
      >
        <Text style={styles.primaryBtnText}>+ Yeni borç veya alacak</Text>
      </Pressable>

      {message ? <Text style={styles.error}>{message}</Text> : null}

      {summaries.length > 0 ? <Text style={styles.section}>Kişiler</Text> : null}
      {summaries.map((s) => (
        <View key={s.person} style={styles.box}>
          <View style={styles.rowHead}>
            <Text style={[styles.rowTitle, styles.flex]}>{s.person}</Text>
            <Text
              style={[
                styles.amount,
                { color: s.net > 0 ? theme.positive : s.net < 0 ? theme.negative : theme.muted },
              ]}
            >
              {s.net > 0 ? `Alacak ${formatTL(s.net)}` : s.net < 0 ? `Borç ${formatTL(-s.net)}` : 'Denk'}
            </Text>
          </View>
          <Text style={styles.hint}>
            Kalan alacak {formatTL(s.receivable)} · Kalan borç {formatTL(s.payable)}
          </Text>
        </View>
      ))}

      <Text style={styles.section}>Kayıtlar</Text>
      {debts.length === 0 ? <Text style={styles.muted}>Henüz borç veya alacak kaydı yok.</Text> : null}
      {debts.map((d) => {
        const remaining = Math.max(0, remainingOf(d, payments));
        return (
          <Pressable key={d.id} style={styles.box} onPress={() => openDetail(d.id)} onLongPress={() => openEdit(d)}>
            <View style={styles.rowHead}>
              <View style={styles.flex}>
                <Text style={styles.rowTitle}>{d.person}</Text>
                <Text style={styles.hint}>
                  {DIRECTION_LABELS[d.direction]}
                  {d.dueDate ? ` · Vade ${formatDateTR(d.dueDate)}` : ''}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={styles.amount}>{formatTL(remaining)}</Text>
                <Text style={styles.hint}>kalan</Text>
              </View>
            </View>
          </Pressable>
        );
      })}
      {debts.length > 0 ? <Text style={styles.hint}>Ayrıntı için dokunun, düzenlemek için uzun basın.</Text> : null}
    </ScrollView>
  );
}

/* ---------------- Taksitler ---------------- */

function InstallmentsPanel() {
  const db = useDb();
  const [plans, setPlans] = useState<PlanSummary[]>([]);
  const [schedule, setSchedule] = useState<Array<{ yearMonth: string; label: string; amount: number }>>([]);
  const [accountNames, setAccountNames] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const rows = await new InstallmentRepository(db).listRows();
      const now = new Date();
      setPlans(summarizePlans(rows, toIsoDate(now)));
      setSchedule(monthlySchedule(rows, currentYearMonth(now), 12));
      const accs = await new AccountRepository(db).list();
      setAccountNames(Object.fromEntries(accs.map((a) => [a.id, a.name])));
      setMessage(null);
    } catch (e) {
      setMessage(errorText(e));
    }
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  function confirmDelete(p: PlanSummary) {
    Alert.alert('Taksit planı silinsin mi?', `${p.title} için tüm taksitler (geçmiş dahil) silinecek.`, [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Sil',
        style: 'destructive',
        onPress: async () => {
          try {
            await new InstallmentRepository(db).deletePlan(p.group);
            await load();
          } catch (e) {
            setMessage(errorText(e));
          }
        },
      },
    ]);
  }

  const maxAmount = Math.max(1, ...schedule.map((s) => s.amount));

  return (
    <ScrollView style={styles.panel} contentContainerStyle={styles.content}>
      <Text style={styles.section}>Önümüzdeki 12 ay</Text>
      <View style={styles.box}>
        {schedule.map((s) => (
          <View key={s.yearMonth} style={styles.scheduleRow}>
            <Text style={styles.scheduleLabel}>{s.label}</Text>
            <View style={styles.barTrack}>
              <View style={[styles.barFill, { width: `${(s.amount / maxAmount) * 100}%` }]} />
            </View>
            <Text style={styles.scheduleAmount}>{s.amount > 0 ? formatTL(s.amount) : '-'}</Text>
          </View>
        ))}
      </View>

      <Text style={styles.section}>Taksit planları</Text>
      {message ? <Text style={styles.error}>{message}</Text> : null}
      {plans.length === 0 ? (
        <Text style={styles.muted}>
          Henüz taksitli gider yok. İşlemler sekmesinde taksit sayısını 2 veya daha büyük girerek ekleyebilirsiniz.
        </Text>
      ) : null}
      {plans.map((p) => (
        <Pressable key={p.group} style={styles.box} onLongPress={() => confirmDelete(p)}>
          <View style={styles.rowHead}>
            <View style={styles.flex}>
              <Text style={styles.rowTitle}>{p.title}</Text>
              <Text style={styles.hint}>
                {accountNames[p.accountId] ?? ''} · {p.count} taksit
              </Text>
            </View>
            <Text style={styles.amount}>{formatTL(p.monthlyAmount)} / ay</Text>
          </View>
          <View style={styles.cardDetails}>
            <Detail label="Geçen taksit" value={`${p.paidCount} / ${p.count}`} />
            <Detail label="Kalan tutar" value={formatTL(p.remainingAmount)} />
            <Detail label="Sonraki taksit" value={p.nextDate ? formatDateTR(p.nextDate) : 'Tamamlandı'} />
            <Detail label="Toplam" value={formatTL(p.total)} />
          </View>
        </Pressable>
      ))}
      {plans.length > 0 ? (
        <Text style={styles.hint}>Silmek için planı uzun basın. Tek tek taksit silinemez.</Text>
      ) : null}
    </ScrollView>
  );
}

/* ---------------- Ortak parçalar ---------------- */

function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, selected && styles.chipSelected]}>
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
    </Pressable>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  keyboard,
  hint,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  keyboard?: 'default' | 'decimal-pad' | 'number-pad';
  hint?: string;
}) {
  return (
    <>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        style={styles.input}
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={theme.muted}
        keyboardType={keyboard ?? 'default'}
      />
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detailItem}>
      <Text style={styles.hint}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
}

function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.hint}>{label}</Text>
      <Text style={[styles.statValue, color ? { color } : null]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: theme.bg },
  panel: { flex: 1 },
  content: { padding: 16, paddingBottom: 40 },
  flex: { flex: 1 },
  segmentRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, padding: 16, paddingBottom: 0 },
  title: { color: theme.text, fontSize: 22, fontWeight: '700', marginBottom: 12 },
  section: { color: theme.text, fontSize: 16, fontWeight: '700', marginTop: 16, marginBottom: 10 },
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
  backText: { color: theme.accent, fontSize: 16, marginBottom: 12 },
  box: {
    backgroundColor: theme.card,
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: theme.border,
  },
  rowHead: { flexDirection: 'row', alignItems: 'center' },
  rowTitle: { color: theme.text, fontSize: 15, fontWeight: '600' },
  amount: { color: theme.text, fontSize: 15, fontWeight: '700', marginLeft: 12 },
  cardDetails: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: theme.border,
  },
  detailItem: { width: '45%' },
  detailValue: { color: theme.text, fontSize: 14, fontWeight: '600', marginTop: 2 },
  twoCol: { flexDirection: 'row', gap: 12, marginVertical: 12 },
  stat: {
    flex: 1,
    backgroundColor: theme.card,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.border,
  },
  statValue: { color: theme.text, fontSize: 18, fontWeight: '700', marginTop: 6 },
  hint: { color: theme.muted, fontSize: 12, marginTop: 4 },
  muted: { color: theme.muted, marginVertical: 8 },
  error: { color: theme.negative, marginTop: 12 },
  scheduleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  scheduleLabel: { color: theme.muted, width: 56, fontSize: 13 },
  scheduleAmount: { color: theme.text, fontSize: 12, width: 110, textAlign: 'right' },
  barTrack: { flex: 1, height: 8, borderRadius: 4, backgroundColor: theme.border, overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 4, backgroundColor: theme.accent },
});
