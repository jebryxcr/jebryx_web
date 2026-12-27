import { useState } from "react";
import { CalendarDays, Check, Clock } from "lucide-react";
import { DayPicker } from "@daypicker/react";
import { es, enUS } from "@daypicker/react/locale";
import { format } from "date-fns";
import { dueDate, installmentSchedule, type RecurringPlan } from "@/lib/recurring";
import { listarPagosRecurrentes } from "@/lib/api/planes-recurrentes";
import { useProfileQuery, useText } from "@/lib/hooks";
import { Button, ErrorBox, Loading } from "@/components/ui";
import "@daypicker/react/style.css";
import "@/installments.css";

const calendarDate = (value: string) => {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
};

export default function InstallmentCalendar({ plans, openPlan }: {
  plans: RecurringPlan[];
  openPlan: (id: string) => void;
}) {
  const tr = useText();
  const [selectedId, setSelectedId] = useState("");
  const installments = plans.filter((plan) => plan.kind === "installments");
  const selected = installments.find((plan) => plan.id === selectedId) || installments[0];
  if (!selected) return null;
  return (
    <section className="installment-calendar" aria-label={tr("Calendario de cuotas", "Installment calendar")}>
      <div className="installment-calendar-heading">
        <h2><CalendarDays size={20} /> {tr("Calendario de cuotas", "Installment calendar")}</h2>
        <Button type="button" className="secondary" onClick={() => openPlan(selected.id)}>
          {tr("Abrir plan", "Open plan")}
        </Button>
      </div>
      <label className="installment-plan-label">
        {tr("Plan de cuotas", "Installment plan")}
        <select value={selected.id} onChange={(event) => setSelectedId(event.target.value)}>
          {installments.map((plan) => <option key={plan.id} value={plan.id}>{plan.name}</option>)}
        </select>
      </label>
      <Schedule key={selected.id} plan={selected} />
    </section>
  );
}

function Schedule({ plan }: { plan: RecurringPlan }) {
  const tr = useText();
  const locale = tr("es", "en") === "es" ? es : enUS;
  const history = useProfileQuery(["planes-recurrentes", plan.id, "pagos"], (token, profileId) =>
    listarPagosRecurrentes(token, profileId, plan.id),
  );
  const schedule = installmentSchedule(plan, history.data?.payments);
  const [month, setMonth] = useState(() => calendarDate(
    plan.paidCount >= (plan.totalInstallments || 0)
      ? schedule.at(-1)?.date || dueDate(plan)
      : dueDate(plan),
  ));
  const [selected, setSelected] = useState<Date>();
  const [filter, setFilter] = useState<"all" | "pending" | "paid">("all");
  const today = format(new Date(), "yyyy-MM-dd");
  const total = plan.totalInstallments || 0;
  const paidCount = Math.min(plan.paidCount, total);
  const remaining = Math.max(0, total - paidCount);
  const dateText = (value: string) => format(calendarDate(value), "d MMM yyyy", { locale });
  const filtered = schedule.filter((entry) =>
    (!selected || entry.date === format(selected, "yyyy-MM-dd")) &&
    (filter === "all" || (filter === "paid" ? entry.paid : !entry.paid)),
  );
  const dates = (status: "paid" | "pending" | "overdue") => schedule
    .filter((entry) => status === "paid" ? entry.paid : !entry.paid && (status === "overdue" ? entry.date < today : entry.date >= today))
    .map((entry) => calendarDate(entry.date));
  return (
    <>
      <div className="installment-summary">
        <div><span>{tr("Pagadas", "Paid")}</span><strong>{paidCount}/{total}</strong></div>
        <div><span>{tr("Pendientes", "Remaining")}</span><strong>{remaining}</strong></div>
        <div><span>{tr("Fin estimado", "Estimated finish")}</span><strong>{schedule.at(-1) ? dateText(schedule.at(-1)!.date) : "—"}</strong></div>
      </div>
      <progress className="installment-progress" max={total || 1} value={paidCount} aria-label={tr("Progreso de cuotas", "Installment progress")} />
      <p className="finance-muted">
        {plan.active || !remaining
          ? tr("Fechas previstas según el calendario del plan.", "Projected dates follow the plan schedule.")
          : tr("Plan pausado. Las fechas son orientativas hasta que lo reanudes o cambies el próximo vencimiento.", "Plan paused. Dates are indicative until you resume it or change the next due date.")}
      </p>
      {history.isPending ? <Loading /> : history.error ? (
        <ErrorBox error={history.error} retry={() => void history.refetch()} />
      ) : (
        <div className="installment-calendar-body">
          <div className="installment-month">
            <DayPicker
              mode="single"
              month={month}
              onMonthChange={setMonth}
              selected={selected}
              onSelect={setSelected}
              locale={locale}
              showOutsideDays
              modifiers={{ paid: dates("paid"), pending: dates("pending"), overdue: dates("overdue") }}
              modifiersClassNames={{ paid: "installment-day-paid", pending: "installment-day-pending", overdue: "installment-day-overdue" }}
              labels={{ labelDayButton: (date) => {
                const entries = schedule.filter((entry) => entry.date === format(date, "yyyy-MM-dd"));
                return `${format(date, "d MMMM yyyy", { locale })}${entries.length ? ` · ${entries.map((entry) => `${tr("Cuota", "Installment")} ${entry.sequence}, ${entry.paid ? tr("pagada", "paid") : entry.date < today ? tr("pendiente vencida", "overdue") : tr("pendiente", "pending")}`).join("; ")}` : ""}`;
              } }}
              aria-label={tr("Fechas de las cuotas", "Installment dates")}
            />
            <div className="installment-legend">
              <span className="paid">{tr("Pagada", "Paid")}</span>
              <span className="pending">{tr("Pendiente", "Pending")}</span>
              <span className="overdue">{tr("Vencida", "Overdue")}</span>
            </div>
          </div>
          <div className="installment-detail">
            <h3>{tr("Detalle de cuotas", "Installment details")}</h3>
            <div className="segmented" role="group" aria-label={tr("Filtrar cuotas", "Filter installments")}>
              {([['all', tr("Todas", "All")], ['pending', tr("Pendientes", "Pending")], ['paid', tr("Pagadas", "Paid")]] as const).map(([value, label]) => (
                <button type="button" key={value} className={filter === value ? "active" : ""} aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>
              ))}
            </div>
            {selected && <button type="button" className="text-link installment-clear" onClick={() => setSelected(undefined)}>{tr("Ver todas las fechas", "Show all dates")}</button>}
            <ol className="installment-entries" aria-label={tr("Estado de cada cuota", "Each installment status")}>
              {filtered.map((entry) => (
                <li key={entry.sequence} value={entry.sequence} className={`installment-entry ${entry.paid ? "paid" : entry.date < today ? "overdue" : "pending"}`}>
                  <span className="installment-status-icon" aria-hidden="true">{entry.paid ? <Check size={17} /> : <Clock size={17} />}</span>
                  <div>
                    <strong>{tr("Cuota", "Installment")} {entry.sequence}/{total}</strong>
                    <span>{dateText(entry.date)}{entry.historical ? ` · ${tr("Fecha estimada", "Estimated date")}` : ""}</span>
                    <small>{entry.paid
                      ? entry.historical ? tr("Pagada antes de registrar el plan", "Paid before adding the plan")
                        : entry.paidAt ? `${tr("Pago registrado", "Payment recorded")}: ${format(new Date(entry.paidAt), "d MMM yyyy", { locale })}` : tr("Pago registrado", "Payment recorded")
                      : entry.date < today ? tr("Pendiente · Vencida", "Pending · Overdue") : tr("Pendiente de pago", "Awaiting payment")}</small>
                  </div>
                </li>
              ))}
            </ol>
            {!filtered.length && <p className="finance-muted">{tr("No hay cuotas para esta selección.", "No installments match this selection.")}</p>}
          </div>
        </div>
      )}
      <p className="installment-calendar-note">{tr("Las cuotas anteriores se guardan como historial con fechas estimadas. La fecha final supone mantener la frecuencia y pagar cada cuota según lo previsto.", "Past installments are saved as history with estimated dates. The finish date assumes the current frequency and on-schedule payments.")}</p>
    </>
  );
}
