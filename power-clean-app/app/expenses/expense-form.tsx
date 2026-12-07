'use client';

import { useActionState } from 'react';
import { addExpense } from '@/app/equipment/actions';
import { EXPENSE_CATEGORIES } from '@/lib/expenses';

export default function ExpenseForm({ equipment, today }: {
  equipment: { id: string; name: string }[];
  today: string;
}) {
  const [state, action, pending] = useActionState(addExpense, { error: '', success: '' });

  return <>
    <h2>Add an expense</h2>
    <form action={action} style={{ display: 'grid', gap: 12, maxWidth: 580 }}>
      <label style={{ display: 'grid' }}>Category
        <select name="category" defaultValue="" required>
          <option value="" disabled>Select a category</option>
          {EXPENSE_CATEGORIES.map(category => <option key={category}>{category}</option>)}
        </select>
      </label>
      <label style={{ display: 'grid' }}>Description<input name="description" maxLength={1000} required /></label>
      <label style={{ display: 'grid' }}>Vendor (optional)<input name="vendor" maxLength={150} /></label>
      <label style={{ display: 'grid' }}>Amount ($)<input name="amount" type="number" min=".01" step=".01" required /></label>
      <label style={{ display: 'grid' }}>Expense date<input name="incurred_at" type="date" defaultValue={today} required /></label>
      {equipment.length > 0 && <label style={{ display: 'grid' }}>Related equipment (optional)
        <select name="equipment_id">
          <option value="">None</option>
          {equipment.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>}
      <div><button className="primary" disabled={pending}>{pending ? 'Saving…' : 'Save expense'}</button></div>
    </form>
    {state.error && <p role="alert">{state.error}</p>}
    {state.success && <p role="status">{state.success}</p>}
  </>;
}
