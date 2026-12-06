import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/db', () => import('@/db/__tests__/mock-db'));
vi.mock('@/features/notifications', () => ({
  syncBillReminder: vi.fn().mockResolvedValue(undefined),
  cancelBillReminder: vi.fn().mockResolvedValue(undefined),
}));

const { resetDb } = await import('@/db/__tests__/mock-db');
const { db, wallets, transactions, categories } = await import('@/db');
const {
  createTransaction,
  updateTransaction,
  deleteTransaction,
  createBill,
  updateBill,
  deleteBill,
  markBillPaid,
  undoBillPaid,
  createWallet,
  updateWallet,
  deleteWallet,
  setBudget,
  getBill,
  createCategory,
  updateCategory,
  deleteCategory,
  restoreCategory,
  moveCategory,
  onCategoryCreated,
} = await import('../queries');
const { eq } = await import('drizzle-orm');

beforeEach(() => {
  resetDb();
});

async function seedWallet(over: Partial<{ name: string; type: 'cash' | 'bank' | 'card' | 'investment'; currency: string; balance: number }> = {}) {
  return createWallet({ name: 'กระเป๋าเงินสด', type: 'cash', currency: 'THB', balance: 0, bankCode: null, accountDigits: null, ...over });
}

describe('createWallet / updateWallet / deleteWallet', () => {
  it('assigns increasing sortOrder to new wallets', async () => {
    const a = await seedWallet({ name: 'A' });
    const b = await seedWallet({ name: 'B' });
    const rows = await db.select().from(wallets).orderBy(wallets.sortOrder).all();
    expect(rows.map((w) => w.id)).toEqual([a, b]);
    expect(rows[1].sortOrder).toBeGreaterThan(rows[0].sortOrder);
  });

  it('updates fields', async () => {
    const id = await seedWallet({ name: 'เดิม' });
    await updateWallet(id, { name: 'ใหม่', type: 'bank', currency: 'GBP', balance: 100, bankCode: null, accountDigits: null });
    const wallet = await db.select().from(wallets).where(eq(wallets.id, id)).get();
    expect(wallet).toMatchObject({ name: 'ใหม่', type: 'bank', currency: 'GBP', balance: 100 });
  });

  it('soft-deletes without dropping transaction history', async () => {
    const id = await seedWallet();
    await deleteWallet(id);
    const wallet = await db.select().from(wallets).where(eq(wallets.id, id)).get();
    expect(wallet?.deletedAt).toBeTypeOf('number');
  });
});

describe('createTransaction / updateTransaction', () => {
  it("stamps the transaction's currency from its wallet, not the caller", async () => {
    const walletId = await seedWallet({ currency: 'GBP' });
    const id = await createTransaction({ type: 'expense', amount: 25, walletId, toWalletId: null, categoryId: null, date: '2026-09-25', note: 'coffee' });
    const tx = await db.select().from(transactions).where(eq(transactions.id, id)).get();
    expect(tx?.currency).toBe('GBP');
    expect(tx?.source).toBe('manual');
  });

  it('defaults to THB when the wallet has no currency match (unknown wallet id)', async () => {
    const id = await createTransaction({ type: 'income', amount: 500, walletId: 'missing-wallet', toWalletId: null, categoryId: null, date: '2026-09-25', note: null });
    const tx = await db.select().from(transactions).where(eq(transactions.id, id)).get();
    expect(tx?.currency).toBe('THB');
  });

  it('re-derives currency when the wallet changes on update', async () => {
    const thb = await seedWallet({ currency: 'THB' });
    const gbp = await seedWallet({ currency: 'GBP' });
    const id = await createTransaction({ type: 'expense', amount: 10, walletId: thb, toWalletId: null, categoryId: null, date: '2026-09-25', note: null });
    await updateTransaction(id, { type: 'expense', amount: 10, walletId: gbp, toWalletId: null, categoryId: null, date: '2026-09-25', note: null });
    const tx = await db.select().from(transactions).where(eq(transactions.id, id)).get();
    expect(tx?.currency).toBe('GBP');
  });
});

describe('deleteTransaction', () => {
  it('soft-deletes the row', async () => {
    const walletId = await seedWallet();
    const id = await createTransaction({ type: 'expense', amount: 5, walletId, toWalletId: null, categoryId: null, date: '2026-09-25', note: null });
    await deleteTransaction(id);
    const tx = await db.select().from(transactions).where(eq(transactions.id, id)).get();
    expect(tx?.deletedAt).toBeTypeOf('number');
  });
});

describe('setBudget', () => {
  it('sets and clears a category budget', async () => {
    const [{ id: categoryId }] = await db
      .insert(categories)
      .values({ id: 'cat-food', nameTh: 'อาหาร', nameEn: 'Food', type: 'expense', createdAt: 1, updatedAt: 1 })
      .returning({ id: categories.id });
    await setBudget(categoryId, 5000);
    expect((await db.select().from(categories).where(eq(categories.id, categoryId)).get())?.budgetMonthly).toBe(5000);
    await setBudget(categoryId, null);
    expect((await db.select().from(categories).where(eq(categories.id, categoryId)).get())?.budgetMonthly).toBeNull();
  });
});

const billValues = (over: Partial<Parameters<typeof createBill>[0]> = {}) => ({
  name: 'Netflix',
  amount: 419,
  currency: 'THB',
  walletId: null,
  categoryId: null,
  dueDay: 5,
  frequency: 'monthly' as const,
  dueMonth: null,
  remindDaysBefore: 3,
  isSubscription: true,
  ...over,
});

describe('createBill / updateBill / deleteBill / getBill', () => {
  it('round-trips through getBill', async () => {
    const id = await createBill(billValues());
    const bill = await getBill(id);
    expect(bill).toMatchObject({ name: 'Netflix', amount: 419 });
  });

  it('getBill hides soft-deleted bills', async () => {
    const id = await createBill(billValues());
    await deleteBill((await getBill(id))!);
    expect(await getBill(id)).toBeUndefined();
  });

  it('updates fields', async () => {
    const id = await createBill(billValues());
    await updateBill((await getBill(id))!, billValues({ name: 'Netflix Premium', amount: 599 }));
    const bill = await getBill(id);
    expect(bill).toMatchObject({ name: 'Netflix Premium', amount: 599 });
  });
});

describe('markBillPaid / undoBillPaid', () => {
  it('pays from the bill wallet, advances paidThrough, and records lastPaymentId', async () => {
    const walletId = await seedWallet({ currency: 'THB' });
    const billId = await createBill(billValues({ walletId, dueDay: 5 }));
    const bill = await getBill(billId);
    const ok = await markBillPaid(bill!);
    expect(ok).toBe(true);

    const after = await getBill(billId);
    expect(after?.paidThrough).toBeTruthy();
    expect(after?.previousPaidThrough).toBe(bill!.paidThrough);
    expect(after?.lastPaymentId).toBeTruthy();

    const tx = await db.select().from(transactions).where(eq(transactions.id, after!.lastPaymentId!)).get();
    expect(tx).toMatchObject({ walletId, amount: 419, type: 'expense', note: 'Netflix' });
  });

  it('falls back to a wallet in the same currency when the bill has none set', async () => {
    const walletId = await seedWallet({ currency: 'GBP' });
    const billId = await createBill(billValues({ walletId: null, currency: 'GBP' }));
    const ok = await markBillPaid((await getBill(billId))!);
    expect(ok).toBe(true);
    const after = await getBill(billId);
    const tx = await db.select().from(transactions).where(eq(transactions.id, after!.lastPaymentId!)).get();
    expect(tx?.walletId).toBe(walletId);
  });

  it('returns false and writes nothing when no wallet can pay it', async () => {
    const billId = await createBill(billValues({ walletId: null, currency: 'GBP' }));
    const bill = await getBill(billId);
    const ok = await markBillPaid(bill!);
    expect(ok).toBe(false);
    expect(await getBill(billId)).toEqual(bill);
  });

  it('undo removes the expense and restores the previous paidThrough', async () => {
    const walletId = await seedWallet();
    const billId = await createBill(billValues({ walletId }));
    const original = await getBill(billId);
    await markBillPaid(original!);
    const paid = await getBill(billId);

    await undoBillPaid(paid!);

    const restored = await getBill(billId);
    expect(restored?.paidThrough).toBe(original!.paidThrough);
    expect(restored?.lastPaymentId).toBeNull();
    const tx = await db.select().from(transactions).where(eq(transactions.id, paid!.lastPaymentId!)).get();
    expect(tx?.deletedAt).toBeTypeOf('number');
  });

  it('undo is a no-op when nothing was ever paid', async () => {
    const billId = await createBill(billValues());
    const before = await getBill(billId);
    await undoBillPaid(before!);
    expect(await getBill(billId)).toEqual(before);
  });
});

describe('categories', () => {
  const values = (over: Partial<Parameters<typeof createCategory>[0]> = {}) => ({ nameTh: 'กาแฟ', nameEn: 'Coffee', type: 'expense' as const, icon: 'coffee', ...over });
  const all = () => db.select().from(categories).orderBy(categories.sortOrder).all();

  it('creates at the end of the list and tells listeners', async () => {
    const seen = vi.fn();
    const stop = onCategoryCreated(seen);
    const a = await createCategory(values());
    const b = await createCategory(values({ nameTh: 'ฟรีแลนซ์', nameEn: 'Freelance', type: 'income' }));
    stop();
    await createCategory(values({ nameEn: 'Tea' }));
    expect(seen.mock.calls).toEqual([[{ id: a, type: 'expense' }], [{ id: b, type: 'income' }]]);
    expect((await all()).map((c) => c.id).slice(0, 2)).toEqual([a, b]);
  });

  it('renames and changes the icon, but keeps the type', async () => {
    const id = await createCategory(values());
    await updateCategory(id, { nameTh: 'ชา', nameEn: 'Tea', icon: 'droplet' });
    expect(await db.select().from(categories).where(eq(categories.id, id)).get()).toMatchObject({ nameTh: 'ชา', nameEn: 'Tea', icon: 'droplet', type: 'expense' });
  });

  it('hides instead of deleting, so transactions keep their category; undo restores it', async () => {
    const id = await createCategory(values());
    const walletId = await seedWallet();
    const txId = await createTransaction({ type: 'expense', amount: 60, walletId, toWalletId: null, categoryId: id, date: '2026-09-01', note: null });
    await deleteCategory(id);
    expect((await db.select().from(categories).where(eq(categories.id, id)).get())?.deletedAt).toBeTypeOf('number');
    expect((await db.select().from(transactions).where(eq(transactions.id, txId)).get())?.categoryId).toBe(id);
    await restoreCategory(id);
    expect((await db.select().from(categories).where(eq(categories.id, id)).get())?.deletedAt).toBeNull();
  });

  it('reorders within its own type only', async () => {
    const a = await createCategory(values({ nameEn: 'A' }));
    const inc = await createCategory(values({ nameEn: 'Salary', type: 'income' }));
    const b = await createCategory(values({ nameEn: 'B' }));
    await moveCategory(await all(), b, -1);
    const rows = await all();
    const expense = rows.filter((c) => c.type === 'expense').map((c) => c.id);
    expect(expense).toEqual([b, a]);
    expect(rows.find((c) => c.id === inc)).toBeDefined();
    await moveCategory(rows, b, -1); // already first: no change
    expect((await all()).filter((c) => c.type === 'expense').map((c) => c.id)).toEqual([b, a]);
  });
});
