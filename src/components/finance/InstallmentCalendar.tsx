import { useState, type ReactNode } from "react";
import { CalendarDays, Check, Clock } from "lucide-react";
import { DayPicker } from "@daypicker/react";
import { es, enUS } from "@daypicker/react/locale";
import { format } from "date-fns";
import { useQueries } from "@tanstack/react-query";
import { dueDate, installmentSchedule, type RecurringPlan } from "@/lib/recurring";
import { listarPagosRecurrentes } from "@/lib/api/planes-recurrentes";
import { useCredentials, useText } from "@/lib/hooks";
import { Button, ErrorBox, Loading } from "@/components/ui";
import "@daypicker/react/style.css";
import "@/installments.css";

const calendarDate = (value: string) => {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
};

export default function InstallmentCalendar({ plans, children, markPaid, busy }: {
  plans: RecurringPlan[];
  children: ReactNode;
  markPaid: (id: string, sequence?: number) => Promise<void>;
  busy: boolean;
}) {
  const tr = useText();
  const installments = plans.filter((plan) => plan.kind === "installments");
  if (!installments.length) return <>{children}</>;
  return (
    <section className="installment-calendar" aria-label={tr("Calendario de cuotas", "Installment calendar")}>
      <div className="installment-calendar-heading">
        <h2><CalendarDays size={20} /> {tr("Calendario de cuotas", "Installment calendar")}</h2>
      </div>
      <Schedule plans={installments} markPaid={markPaid} busy={busy}>{children}</Schedule>
    </section>
  );
}

function Schedule({ plans, children, markPaid, busy }: {
  plans: RecurringPlan[]; children: ReactNode;
  markPaid: (id: string, sequence?: number) => Promise<void>; busy: boolean;
}) {
  const tr = useText();
  const locale = tr("es", "en") === "es" ? es : enUS;
  const { token, profileId } = useCredentials();
  const histories = useQueries({ queries: plans.map((plan) => ({
    queryKey: [profileId, "planes-recurrentes", plan.id, "pagos"],
    queryFn: () => listarPagosRecurrentes(token, profileId, plan.id),
    enabled: !!profileId,
  })) });
  const pendingHistory = histories.some((history) => history.isPending);
  const historyError = histories.find((history) => history.error)?.error;
  const schedule = plans.flatMap((plan, index) => installmentSchedule(plan, histories[index].data?.payments)
    .map((entry) => ({ ...entry, planId: plan.id, planName: plan.name, active: plan.active, total: plan.totalInstallments || 0 })))
    .sort((left, right) => left.date.localeCompare(right.date) || left.planName.localeCompare(right.planName));
  const [month, setMonth] = useState(() => {
    const initialPlan = plans.find((plan) => plan.paidCount < (plan.totalInstallments || 0)) || plans[0];
    return calendarDate(initialPlan.paidCount >= (initialPlan.totalInstallments || 0)
      ? installmentSchedule(initialPlan).at(-1)?.date || dueDate(initialPlan)
      : dueDate(initialPlan));
  });
  const [selected, setSelected] = useState<Date>();
  const [filter, setFilter] = useState<"all" | "pending" | "paid">("all");
  const today = format(new Date(), "yyyy-MM-dd");
  const dateText = (value: string) => format(calendarDate(value), "d MMM yyyy", { locale });
  const monthKey = format(month, "yyyy-MM");
  const monthLabel = format(month, "MMMM yyyy", { locale });
  const filtered = schedule.filter((entry) =>
    entry.date.startsWith(`${monthKey}-`) &&
    (!selected || entry.date === format(selected, "yyyy-MM-dd")) &&
    (filter === "all" || (filter === "paid" ? entry.paid : !entry.paid)),
  );
  const dates = (status: "paid" | "pending" | "overdue") => schedule
    .filter((entry) => status === "paid" ? entry.paid : !entry.paid && (status === "overdue" ? entry.date < today : entry.date >= today))
    .map((entry) => calendarDate(entry.date));
  const dayStates = new Map<string, number>();
  schedule.forEach((entry) => dayStates.set(entry.date, (dayStates.get(entry.date) || 0) | (entry.paid ? 1 : 2)));
  const mixedDates = [...dayStates].filter(([, state]) => state === 3).map(([date]) => calendarDate(date));
  return (
    <>
      <div className="installment-calendar-body">
      {pendingHistory ? <div className="installment-history-message"><Loading /></div> : historyError ? (
        <div className="installment-history-message"><ErrorBox error={historyError} retry={() => { histories.forEach((history) => void history.refetch()); }} /></div>
      ) : (
        <>
          <div className="installment-month">
            <DayPicker
              mode="single"
              month={month}
              onMonthChange={(nextMonth) => {
                setMonth(nextMonth);
                setSelected(undefined);
              }}
              selected={selected}
              onSelect={(date) => {
                setSelected(date);
                if (date) setMonth(new Date(date.getFullYear(), date.getMonth(), 1));
              }}
              locale={locale}
              showOutsideDays
              modifiers={{ paid: dates("paid"), pending: dates("pending"), overdue: dates("overdue"), mixed: mixedDates }}
              modifiersClassNames={{ paid: "installment-day-paid", pending: "installment-day-pending", overdue: "installment-day-overdue", mixed: "installment-day-mixed" }}
              labels={{ labelDayButton: (date) => {
                const entries = schedule.filter((entry) => entry.date === format(date, "yyyy-MM-dd"));
                return `${format(date, "d MMMM yyyy", { locale })}${format(date, "yyyy-MM-dd") === today ? ` · ${tr("Hoy", "Today")}` : ""}${entries.length ? ` · ${entries.map((entry) => `${entry.planName}, ${tr("Cuota", "Installment")} ${entry.sequence}/${entry.total}, ${entry.paid ? tr("pagada", "paid") : entry.date < today ? tr("pendiente vencida", "overdue") : tr("pendiente", "pending")}`).join("; ")}` : ""}`;
              } }}
              aria-label={tr("Fechas de las cuotas", "Installment dates")}
            />
            <div className="installment-legend">
              <span className="paid">{tr("Pagada", "Paid")}</span>
              <span className="pending">{tr("Pendiente", "Pending")}</span>
              <span className="overdue">{tr("Vencida", "Overdue")}</span>
              {mixedDates.length > 0 && <span className="mixed">{tr("Pagadas y pendientes", "Paid and pending")}</span>}
              <button type="button" className="text-link" aria-label={tr("Ir a hoy", "Go to today")} onClick={() => {
                setMonth(new Date());
                setSelected(undefined);
              }}>{tr("Hoy", "Today")}</button>
            </div>
          </div>
          <div className="installment-detail">
            <h3>{tr("Detalle de cuotas", "Installment details")} · <span aria-live="polite">{monthLabel}</span></h3>
            <div className="segmented" role="group" aria-label={tr("Filtrar cuotas", "Filter installments")}>
              {([['all', tr("Todas", "All")], ['pending', tr("Pendientes", "Pending")], ['paid', tr("Pagadas", "Paid")]] as const).map(([value, label]) => (
                <button type="button" key={value} className={filter === value ? "active" : ""} aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>
              ))}
            </div>
            {selected && <button type="button" className="text-link installment-clear" onClick={() => setSelected(undefined)}>{tr("Ver todo el mes", "Show the whole month")}</button>}
            <ol className="installment-entries" aria-label={tr("Estado de cada cuota", "Each installment status")}>
              {filtered.map((entry) => (
                <li key={`${entry.planId}:${entry.sequence}`} className={`installment-entry ${entry.paid ? "paid" : entry.date < today ? "overdue" : "pending"}`}>
                  <span className="installment-status-icon" aria-hidden="true">{entry.paid ? <Check size={17} /> : <Clock size={17} />}</span>
                  <div>
                    <strong>{entry.planName}</strong>
                    <span>{tr("Cuota", "Installment")} {entry.sequence}/{entry.total}</span>
                    <span>{dateText(entry.date)}{entry.historical ? ` · ${tr("Fecha estimada", "Estimated date")}` : ""}</span>
                    <small>{entry.paid
                      ? entry.historical ? tr("Pagada antes de registrar el plan", "Paid before adding the plan")
                        : entry.paidAt ? `${tr("Pago registrado", "Payment recorded")}: ${format(new Date(entry.paidAt), "d MMM yyyy", { locale })}` : tr("Pago registrado", "Payment recorded")
                      : entry.date < today ? tr("Pendiente · Vencida", "Pending · Overdue") : tr("Pendiente de pago", "Awaiting payment")}</small>
                    {!entry.paid && <Button type="button" className="secondary small" disabled={busy || !entry.active}
                      aria-label={`${tr("Marcar como pagado", "Mark as paid")}: ${entry.planName}, ${tr("cuota", "installment")} ${entry.sequence}`}
                      onClick={() => void markPaid(entry.planId, entry.sequence)}>
                      <Check size={15} />{tr("Marcar como pagado", "Mark as paid")}
                    </Button>}
                  </div>
                </li>
              ))}
            </ol>
            {!filtered.length && <p className="finance-muted">{tr("No hay cuotas para este mes y filtro.", "No installments match this month and filter.")}</p>}
          </div>
        </>
      )}
      <div className="installment-plans">{children}</div>
      </div>
      <p className="installment-calendar-note">{tr("Las cuotas anteriores se guardan como historial con fechas estimadas. La fecha final supone mantener la frecuencia y pagar cada cuota según lo previsto.", "Past installments are saved as history with estimated dates. The finish date assumes the current frequency and on-schedule payments.")}</p>
    </>
  );
}
