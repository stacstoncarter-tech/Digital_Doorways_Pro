export const EXPENSE_CATEGORIES = [
  'fuel', 'chemicals', 'equipment', 'repairs', 'insurance', 'marketing',
  'apparel', 'software', 'legal', 'supplies', 'labor', 'other',
];

export function isExpenseDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000-')) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
