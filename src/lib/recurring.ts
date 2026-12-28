export type Frequency = "weekly" | "biweekly" | "monthly";
export type PlanKind = "recurring" | "installments";
export type RecurringPlan = {
  id: string;
  name: string;
  kind: PlanKind;
  frequency: Frequency;
  startDate: string;
  nextDueDate?: string;
  schedulePaidCount?: number;
  nextPaymentSequence?: number;
  amount: string;
  currencyId: string;
  accountId: string;
  categoryId: string | null;
  totalInstallments: number | null;
  paidCount: number;
  active: boolean;
  createdAt: string;
};

export type InstallmentPayment = {
  id: string;
  sequence: number;
  dueDate: string;
  movementId: string | null;
  historical?: boolean;
  paidAt?: string | null;
};

export function installmentSchedule(plan: RecurringPlan, payments: InstallmentPayment[] = []) {
  if (plan.kind !== "installments") return [];
  const records = new Map(payments.map((payment) => [payment.sequence, payment]));
  return Array.from({ length: Math.min(120, Math.max(0, plan.totalInstallments || 0)) }, (_, index) => {
    const sequence = index + 1;
    const payment = records.get(sequence);
    const paid = plan.nextPaymentSequence !== undefined
      ? sequence < plan.nextPaymentSequence || !!payment
      : sequence <= plan.paidCount;
    return {
      sequence,
      date: payment?.dueDate ?? dueDate({
        startDate: plan.startDate,
        frequency: plan.frequency,
        paidCount: index - (plan.schedulePaidCount || 0),
      }),
      paid,
      historical: paid && (!payment || !!payment.historical),
      paidAt: payment?.paidAt,
    };
  });
}

export function dueDate(
  plan: Pick<RecurringPlan, "startDate" | "frequency" | "paidCount" | "nextDueDate">,
): string {
  if (plan.nextDueDate) return plan.nextDueDate;
  const [year, month, day] = plan.startDate.split("-").map(Number);
  if (plan.frequency === "monthly") {
    const first = new Date(Date.UTC(year, month - 1 + plan.paidCount, 1));
    const lastDay = new Date(
      Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0),
    ).getUTCDate();
    first.setUTCDate(Math.min(day, lastDay));
    return first.toISOString().slice(0, 10);
  }
  if (plan.frequency === "biweekly") {
    const step = (day <= 15 ? 0 : 1) + plan.paidCount;
    const months = Math.floor(step / 2);
    const first = new Date(Date.UTC(year, month - 1 + months, 1));
    const lastDay = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
    first.setUTCDate(step - 2 * months === 0 ? 15 : Math.min(30, lastDay));
    return first.toISOString().slice(0, 10);
  }
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(
    date.getUTCDate() + plan.paidCount * 7,
  );
  return date.toISOString().slice(0, 10);
}
