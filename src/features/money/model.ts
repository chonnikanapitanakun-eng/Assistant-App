import { addDays, combineDateTime, daysFromToday, toDateKey } from '@/lib/date';

type Tx = { walletId: string; toWalletId: string | null; amount: number; currency: string; type: 'income' | 'expense' | 'transfer'; date: string; categoryId: string | null };
type WalletRow = { id: string; balance: number; currency: string };

/**
 * Current balance = opening balance (wallets.balance) + every transaction touching the wallet.
 * Only this wallet's leg counts: a transfer debits its source and credits its destination, so the
 * other side's wallet (even a hidden one) never affects this balance.
 * Transactions in another currency (no FX yet) are left out rather than mixed in.
 */
export function walletBalance(wallet: WalletRow, txs: Tx[]): number {
  let b = wallet.balance;
  for (const t of txs) {
    if (t.currency !== wallet.currency) continue;
    if (t.walletId === wallet.id) b += t.type === 'income' ? t.amount : -t.amount;
    else if (t.type === 'transfer' && t.toWalletId === wallet.id) b += t.amount;
  }
  return round2(b);
}

export const round2 = (n: number) => Math.round(n * 100) / 100;

/** Income / expense for one month in one currency (transfers excluded). */
export function monthTotals(txs: Tx[], month: string, currency: string) {
  let income = 0;
  let expense = 0;
  for (const t of txs) {
    if (!t.date.startsWith(month) || t.currency !== currency) continue;
    if (t.type === 'income') income += t.amount;
    else if (t.type === 'expense') expense += t.amount;
  }
  return { income: round2(income), expense: round2(expense), net: round2(income - expense) };
}

/** Expense per category for a month, largest first. Uncategorised spend is keyed `null`. */
export function spendingByCategory(txs: Tx[], month: string, currency: string): { categoryId: string | null; total: number }[] {
  const map = new Map<string | null, number>();
  for (const t of txs) {
    if (t.type !== 'expense' || t.currency !== currency || !t.date.startsWith(month)) continue;
    map.set(t.categoryId, (map.get(t.categoryId) ?? 0) + t.amount);
  }
  return [...map.entries()].map(([categoryId, total]) => ({ categoryId, total: round2(total) })).sort((a, b) => b.total - a.total);
}

export type BudgetState = 'ok' | 'near' | 'over';
export function budgetStatus(spent: number, budget: number) {
  const ratio = budget > 0 ? spent / budget : 0;
  const state: BudgetState = ratio > 1 ? 'over' : ratio >= 0.85 ? 'near' : 'ok';
  return { ratio, state, remaining: round2(budget - spent) };
}

/** Currencies present across wallets, the user's primary currency first. */
export function currenciesInUse(wallets: { currency: string }[], primary: string): string[] {
  const set = [...new Set(wallets.map((w) => w.currency))];
  return set.sort((a, b) => (a === primary ? -1 : b === primary ? 1 : a.localeCompare(b)));
}

// ── Net worth ──────────────────────────────────────────────────────────

/** Rate = how many units of the primary currency equal 1 unit of that currency. */
export type FxRates = Partial<Record<string, number>>;

/** Converts an amount to the primary currency; null when no rate is set for a non-primary currency. */
export function toPrimary(amount: number, currency: string, primary: string, rates: FxRates): number | null {
  if (currency === primary) return round2(amount);
  const rate = rates[currency];
  return rate ? round2(amount * rate) : null;
}

/**
 * Net worth = every wallet's balance converted to the primary currency and summed.
 * Wallets whose currency has no FX rate set are left out of `total`; their currencies come back in `missing`.
 */
export function netWorth(wallets: WalletRow[], txs: Tx[], primary: string, rates: FxRates): { total: number; missing: string[] } {
  let total = 0;
  const missing = new Set<string>();
  for (const w of wallets) {
    const converted = toPrimary(walletBalance(w, txs), w.currency, primary, rates);
    if (converted === null) missing.add(w.currency);
    else total += converted;
  }
  return { total: round2(total), missing: [...missing] };
}

// ── Bills ──────────────────────────────────────────────────────────────

type BillRow = { dueDay: number; frequency: 'monthly' | 'yearly'; dueMonth: number | null; paidThrough: string | null; remindDaysBefore: number; createdAt?: number | null };

/** Due date in a given month, clamped to the month's last day (e.g. 31 → 30 Sep). */
function dueIn(year: number, monthIdx: number, day: number): string {
  const last = new Date(year, monthIdx + 1, 0).getDate();
  return toDateKey(new Date(year, monthIdx, Math.min(day, last)));
}

/**
 * The next unpaid due date. Unpaid bills stay on this cycle's date even once
 * it has passed (so they show as overdue) until marked paid.
 * A never-paid bill is never due before its first due date on or after the day it was added:
 * a January bill added in December is due next January, not 11 months overdue.
 */
export function nextDueDate(bill: BillRow, today: Date = new Date()): string {
  const created = bill.createdAt ? new Date(bill.createdAt) : null;
  if (bill.frequency === 'yearly') {
    const m = (bill.dueMonth ?? today.getMonth() + 1) - 1;
    if (bill.paidThrough) {
      // First due date strictly after what's already paid. Usually next year, but not when
      // `paidThrough` came from a monthly cycle before the bill was switched to yearly.
      const year = Number(bill.paidThrough.slice(0, 4));
      const sameYear = dueIn(year, m, bill.dueDay);
      return sameYear > bill.paidThrough ? sameYear : dueIn(year + 1, m, bill.dueDay);
    }
    const cycle = dueIn(today.getFullYear(), m, bill.dueDay);
    if (!created) return cycle;
    const first = dueIn(created.getFullYear(), m, bill.dueDay);
    const start = first >= toDateKey(created) ? first : dueIn(created.getFullYear() + 1, m, bill.dueDay);
    return start > cycle ? start : cycle;
  }
  if (bill.paidThrough) {
    const [y, mo] = bill.paidThrough.split('-').map(Number);
    return dueIn(y, mo, bill.dueDay); // mo is 1-based, so this is the following month
  }
  const cycle = dueIn(today.getFullYear(), today.getMonth(), bill.dueDay);
  if (!created) return cycle;
  const first = dueIn(created.getFullYear(), created.getMonth(), bill.dueDay);
  const start = first >= toDateKey(created) ? first : dueIn(created.getFullYear(), created.getMonth() + 1, bill.dueDay);
  return start > cycle ? start : cycle;
}

/** Categories the user picks most (by transaction count) first; ties keep the given order. */
export function rankCategories<C extends { id: string }>(cats: C[], txs: { categoryId: string | null }[]): C[] {
  const uses = new Map<string, number>();
  for (const x of txs) if (x.categoryId) uses.set(x.categoryId, (uses.get(x.categoryId) ?? 0) + 1);
  return cats
    .map((c, i) => ({ c, i }))
    .sort((a, b) => (uses.get(b.c.id) ?? 0) - (uses.get(a.c.id) ?? 0) || a.i - b.i)
    .map((x) => x.c);
}

export type BillState = 'overdue' | 'today' | 'soon' | 'later';
export function billState(due: string, remindDaysBefore: number, today: Date = new Date()): { state: BillState; days: number } {
  const days = daysFromToday(due, today);
  const state: BillState = days < 0 ? 'overdue' : days === 0 ? 'today' : days <= remindDaysBefore ? 'soon' : 'later';
  return { state, days };
}

/** When to fire the "bill due soon" notification: `remindDaysBefore` days before `due`, at 9am local. */
export function billRemindAt(due: string, remindDaysBefore: number): number {
  const remindDate = addDays(new Date(`${due}T00:00:00`), -remindDaysBefore);
  return combineDateTime(toDateKey(remindDate), '09:00') ?? 0;
}

/** Group dated rows by day, newest day first (rows keep their order within a day). */
export function groupByDate<T extends { date: string }>(rows: T[]): { date: string; rows: T[] }[] {
  const map = new Map<string, T[]>();
  for (const r of rows) map.set(r.date, [...(map.get(r.date) ?? []), r]);
  return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([date, rs]) => ({ date, rows: rs }));
}
