import type { BackupPayload, FinanceDataset } from '../types/finance';

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

const TYPE_LABEL: Record<string, string> = {
  expense: 'Gasto',
  income: 'Ingreso',
  transfer: 'Transferencia',
};

export function buildReadableCsv(
  dataset: FinanceDataset,
  options?: { startDate?: string; endDate?: string },
): string {
  const accountMap = new Map(dataset.accounts.map((a) => [a.id, a]));
  const categoryMap = new Map(dataset.categories.map((c) => [c.id, c]));
  const subcategoryMap = new Map(dataset.subcategories.map((s) => [s.id, s]));

  const headers = [
    'Fecha',
    'Tipo',
    'Cuenta',
    'Cuenta destino',
    'Categoría',
    'Subcategoría',
    'Descripción',
    'Moneda',
    'Monto',
    'Moneda destino',
    'Monto destino',
    'Tasa USD',
    'Automático',
  ];

  const rows = dataset.transactions
    .filter((tx) => {
      if (options?.startDate && tx.date < options.startDate) return false;
      if (options?.endDate && tx.date > options.endDate) return false;
      return true;
    })
    .slice()
    .sort((a, b) => (a.date === b.date ? b.createdAt.localeCompare(a.createdAt) : b.date.localeCompare(a.date)))
    .map((tx) => {
      const account = accountMap.get(tx.accountId);
      const destAccount = tx.destinationAccountId
        ? accountMap.get(tx.destinationAccountId)
        : undefined;
      const category = tx.categoryId ? categoryMap.get(tx.categoryId) : undefined;
      const subcategory = tx.subcategoryId ? subcategoryMap.get(tx.subcategoryId) : undefined;

      const signedAmount =
        tx.type === 'expense' ? -Math.abs(tx.amount) : Math.abs(tx.amount);

      return [
        tx.date,
        TYPE_LABEL[tx.type] ?? tx.type,
        account?.name ?? '',
        destAccount?.name ?? '',
        category?.name ?? '',
        subcategory?.name ?? '',
        tx.description,
        tx.currency,
        Number(signedAmount.toFixed(2)),
        destAccount ? destAccount.currency : '',
        tx.destinationAmount !== null ? tx.destinationAmount : '',
        tx.exchangeRate !== null ? tx.exchangeRate : '',
        tx.isAutomatic ? 'Sí' : 'No',
      ].map(escapeCsvCell).join(',');
    });

  // UTF-8 BOM ensures Excel opens Spanish accents and ñ cleanly
  return `\uFEFF${headers.map(escapeCsvCell).join(',')}\r\n${rows.join('\r\n')}`;
}

export function buildBackupJson(dataset: FinanceDataset): string {
  const payload: BackupPayload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    data: dataset,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseBackupJson(rawText: string): FinanceDataset {
  const parsed = JSON.parse(rawText) as Partial<BackupPayload>;
  if (!parsed || parsed.version !== 1 || !parsed.data) {
    throw new Error('El archivo no tiene el formato de respaldo válido (v1).');
  }
  const d = parsed.data;
  if (
    !Array.isArray(d.accounts) ||
    !Array.isArray(d.categories) ||
    !Array.isArray(d.subcategories) ||
    !Array.isArray(d.recurringRules) ||
    !Array.isArray(d.transactions)
  ) {
    throw new Error('El respaldo está incompleto o corrupto.');
  }
  return {
    settings: {
      defaultUsdRate: Number(d.settings?.defaultUsdRate) || 4200,
      theme: d.settings?.theme ?? 'system',
    },
    accounts: d.accounts,
    categories: d.categories,
    subcategories: d.subcategories,
    recurringRules: d.recurringRules,
    transactions: d.transactions,
    debts: Array.isArray(d.debts)
      ? d.debts.map((debt) => ({
          ...debt,
          paidAmount: Number(debt.paidAmount) || 0,
          paymentHistory: Array.isArray(debt.paymentHistory)
            ? debt.paymentHistory.map((p) => ({
                id: String(p.id ?? ''),
                amount: Number(p.amount) || 0,
                date: String(p.date ?? ''),
                note: String(p.note ?? ''),
                createdAt: String(p.createdAt ?? ''),
                linkedTransactionId: p.linkedTransactionId ?? null,
                linkedAccountId: p.linkedAccountId ?? null,
                linkedAccountName: p.linkedAccountName ?? null,
              }))
            : [],
        }))
      : [],
  };
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
