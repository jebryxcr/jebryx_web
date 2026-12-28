import { useEffect, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Check, Eye, Pause, Play, Repeat2, Trash2 } from "lucide-react";
import * as api from "@/lib/api/planes-recurrentes";
import { dueDate, installmentSchedule, type RecurringPlan } from "@/lib/recurring";
import InstallmentCalendar from "@/components/finance/InstallmentCalendar";
import { useConfirm } from "@/components/Confirmation";
import { currencyCode } from "@/lib/currency";
import type { Cuenta } from "@/lib/api/cuentas";
import type { Categoria } from "@/lib/api/categorias";
import type { Moneda } from "@/lib/api/monedas";
import {
  useCatalogs,
  localDate,
  useCredentials,
  useProfileQuery,
  useRefresh,
  useText,
} from "@/lib/hooks";
import { Button, EditActions, ErrorBox, Field, IconButton, Loading, useToast } from "@/components/ui";
import DatePicker from "@/components/DatePicker";
import {
  AddResource,
  FinanceForm,
  FinanceHeader,
  FinanceSheet,
  financeMoney,
  type Values,
} from "@/components/finance/FinanceUI";

export default function Recurring() {
  const tr = useText();
  const { token, profileId } = useCredentials();
  const refresh = useRefresh();
  const queryClient = useQueryClient();
  const toast = useToast();
  const confirm = useConfirm();
  const plans = useProfileQuery(
    ["planes-recurrentes"],
    api.listarPlanesRecurrentes,
  );
  const { accounts, categories, currencies } = useCatalogs();
  const [editor, setEditor] = useState<string | null>(null);
  const [viewOnly, setViewOnly] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [confirmation, setConfirmation] = useState<"pay" | "delete" | null>(
    null,
  );
  const selected = plans.data?.plans.find((p) => p.id === editor);
  const complete =
    !!selected &&
    selected.kind === "installments" &&
    selected.paidCount >= (selected.totalInstallments || 0);
  const open = (id: string, view = false) => {
    setViewOnly(view);
    setConfirmation(null);
    setError(null);
    setEditor(id);
  };
  const close = () => {
    setConfirmation(null);
    setError(null);
    setEditor(null);
  };
  const run = async (
    fn: () => Promise<unknown>,
    message: string,
    shouldClose = false,
  ) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await fn();
      await refresh();
      setConfirmation(null);
      toast(message);
      if (shouldClose) close();
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };
  const save = async (v: Values) => {
    const account = accounts.data?.cuentas.find((c) => c.id === v.accountId);
    const currency = currencies.data?.monedas.find(
      (c) => currencyCode(c) === account?.color,
    );
    if (!account || !currency || account.archivada)
      throw new Error(
        tr(
          "Selecciona una cuenta activa con una moneda disponible.",
          "Select an active account with an available currency.",
        ),
      );
    if (
      v.categoryId &&
      !categories.data?.categorias.some(
        (c) => c.id === v.categoryId && c.cuenta_id === account.id,
      )
    )
      throw new Error(
        tr(
          "La categoría debe pertenecer a la cuenta seleccionada.",
          "The category must belong to the selected account.",
        ),
      );
    if (
      v.kind === "installments" &&
      (!Number.isInteger(Number(v.totalInstallments)) ||
        Number(v.totalInstallments) < 1 ||
        Number(v.totalInstallments) > 120)
    )
      throw new Error(
        tr(
          "Indica un número entero de cuotas mayor que cero.",
          "Enter a whole number of installments greater than zero.",
        ),
      );
    const paidCount = Number(v.paidCount);
    if (
      v.kind === "installments" &&
      (!Number.isInteger(paidCount) ||
        paidCount < 0 ||
        paidCount > Number(v.totalInstallments))
    )
      throw new Error(
        tr(
          "Las cuotas ya pagadas deben ser un entero entre cero y el total de cuotas.",
          "Previously paid installments must be a whole number between zero and the total installments.",
        ),
      );
    const body: api.PlanRecurrenteInput = {
      name: v.name.trim(),
      kind: v.kind === "installments" ? "installments" : "recurring",
      frequency:
        v.kind === "installments"
          ? "monthly"
          : (v.frequency as RecurringPlan["frequency"]),
      nextDueDate: v.nextDueDate,
      amount: v.amount,
      currencyId: currency.id,
      accountId: account.id,
      categoryId: v.categoryId || null,
      totalInstallments:
        v.kind === "installments" ? Number(v.totalInstallments) : null,
    };
    let saved: RecurringPlan;
    if (selected)
      saved = (await api.actualizarPlanRecurrente(token, profileId, selected.id, {
        ...body,
        ...(v.kind === "installments" && paidCount !== selected.paidCount ? { paidCount } : {}),
      })).plan;
    else {
      saved = (await api.crearPlanRecurrente(token, profileId, {
        ...body,
        ...(v.kind === "installments" ? { paidCount } : {}),
      })).plan;
    }
    if (v.kind === "installments" && Number(saved.paidCount) !== paidCount)
      throw new Error(tr(
        `No se confirmó el cambio: solicitaste ${paidCount} cuotas pagadas y el servidor devolvió ${saved.paidCount}. Tus datos siguen abiertos para que puedas intentarlo de nuevo.`,
        `The change was not confirmed: you requested ${paidCount} paid installments and the server returned ${saved.paidCount}. Your details remain open so you can try again.`,
      ));
    await refresh();
    queryClient.setQueryData<{ plans: RecurringPlan[] }>([profileId, "planes-recurrentes"], (data) => data ? {
      ...data,
      plans: data.plans.some((plan) => plan.id === saved.id)
        ? data.plans.map((plan) => plan.id === saved.id ? saved : plan)
        : [saved, ...data.plans],
    } : data);
    close();
    toast(tr("Plan guardado", "Plan saved"));
  };
  const catalogError = accounts.error || categories.error || currencies.error;
  const payPlan = (plan: RecurringPlan, sequence = plan.nextPaymentSequence ?? plan.paidCount + 1) => {
    if (plan.nextPaymentSequence === undefined && sequence !== plan.paidCount + 1) {
      setError(new Error(tr(
        "El servicio de pagos necesita actualizarse antes de registrar una cuota diferente de la próxima pendiente.",
        "The payment service needs to be updated before recording an installment other than the next pending one.",
      )));
      return;
    }
    const account = accounts.data?.cuentas.find(
      (a) => a.id === plan.accountId,
    );
    const currency = currencies.data?.monedas.find(
      (c) => currencyCode(c) === account?.color,
    );
    if (
      !account ||
      account.archivada ||
      currency?.id !== plan.currencyId ||
      (plan.categoryId &&
        !categories.data?.categorias.some(
          (c) => c.id === plan.categoryId && c.cuenta_id === account.id,
        ))
    ) {
      setError(
        new Error(
          tr(
            "La cuenta, categoría o moneda del plan cambió. Revisa sus datos antes de registrar el pago.",
            "The plan account, category or currency changed. Review its details before recording payment.",
          ),
        ),
      );
      setConfirmation(null);
      return;
    }
    return run(
      () => api.registrarPagoRecurrente(token, profileId, plan.id, sequence),
      tr("Pago registrado", "Payment recorded"),
    );
  };
  const pay = () => { if (selected) void payPlan(selected); };
  const markPaid = async (id: string, sequence?: number) => {
    if (busy) return;
    const plan = plans.data?.plans.find((item) => item.id === id);
    if (!plan) return;
    const account = accounts.data?.cuentas.find((item) => item.id === plan.accountId);
    const currency = currencies.data?.monedas.find((item) => item.id === plan.currencyId);
    if (await confirm({
      title: tr("Marcar pago como realizado", "Mark payment as completed"),
      message: tr(
        `Se registrará ${plan.name}${sequence ? ` · cuota ${sequence}` : ""} como gasto por ${financeMoney(plan.amount, currency?.simbolo || "", true)} en ${account?.nombre || "la cuenta del plan"}.`,
        `${plan.name}${sequence ? ` · installment ${sequence}` : ""} will be recorded as a ${financeMoney(plan.amount, currency?.simbolo || "", true)} expense in ${account?.nombre || "the plan account"}.`,
      ),
      confirmLabel: tr("Marcar como pagado", "Mark as paid"),
      tone: "primary",
    })) await payPlan(plan, sequence);
  };
  const actions = selected && (
    <>
      {error != null && <ErrorBox error={error} />}
      {confirmation ? (
        <div className="finance-confirmation">
          <h3>
            {confirmation === "pay"
              ? tr("¿Registrar este pago?", "Record this payment?")
              : tr("Eliminar plan", "Delete plan")}
          </h3>
          <p className="finance-muted">
            {confirmation === "pay"
              ? tr(
                  "Se registrará el pago y se descontará de la cuenta.",
                  "This payment will be recorded and deducted from the account.",
                )
              : tr(
                  "Los pagos registrados se conservan.",
                  "Recorded payments will be kept.",
                )}
          </p>
          <div className="finance-form-actions">
            <Button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={() => setConfirmation(null)}
            >
              {tr("Cancelar", "Cancel")}
            </Button>
            <Button
              type="button"
              busy={busy}
              className={confirmation === "delete" ? "danger" : ""}
              onClick={() =>
                confirmation === "pay"
                  ? pay()
                  : void run(
                      () =>
                        api.eliminarPlanRecurrente(
                          token,
                          profileId,
                          selected.id,
                        ),
                      tr("Plan eliminado", "Plan deleted"),
                      true,
                    )
              }
            >
              {confirmation === "pay"
                ? tr("Registrar pago", "Record payment")
                : tr("Eliminar", "Delete")}
            </Button>
          </div>
        </div>
      ) : (
        <>
          {!complete && selected.active && (
            <Button
              type="button"
              className="finance-secondary-action"
              disabled={busy}
              onClick={() => setConfirmation("pay")}
            >
              <Check size={19} />
              {tr("Registrar pago", "Record payment")}
            </Button>
          )}
          {!complete && (
            <Button
              type="button"
              className="finance-secondary-action"
              disabled={busy}
              onClick={() =>
                void run(
                  () =>
                    api.actualizarPlanRecurrente(
                      token,
                      profileId,
                      selected.id,
                      { active: !selected.active },
                    ),
                  tr("Plan actualizado", "Plan updated"),
                )
              }
            >
              {selected.active ? <Pause size={19} /> : <Play size={19} />}
              {selected.active
                ? tr("Pausar plan", "Pause plan")
                : tr("Reanudar plan", "Resume plan")}
            </Button>
          )}
          <Button
            type="button"
            className="finance-secondary-action danger"
            disabled={busy}
            onClick={() => setConfirmation("delete")}
          >
            <Trash2 size={19} />
            {tr("Eliminar plan", "Delete plan")}
          </Button>
        </>
      )}
    </>
  );
  return (
    <div className="finance-page recurring-page">
      <FinanceHeader
        title={tr("Recurrentes y cuotas", "Recurring & installments")}
        simple
      />
      <p className="finance-intro">
        {tr(
          "Organiza tus pagos recurrentes y compras a cuotas. Registra cada pago para mantener tus cuentas al día.",
          "Manage recurring payments and installments in Settings. Tap a plan to view its details and actions.",
        )}
      </p>
      {error != null && !editor && <ErrorBox error={error} />}
      {plans.isPending ? (
        <Loading />
      ) : plans.error ? (
        <ErrorBox error={plans.error} retry={() => void plans.refetch()} />
      ) : !plans.data?.plans.length ? (
        <div className="finance-empty">
          <h3>{tr("Todavía no tienes planes", "No plans yet")}</h3>
          <p>
            {tr(
              "Agrega un pago recurrente o una compra a cuotas para comenzar.",
              "Add a recurring payment or an installment purchase to get started.",
            )}
          </p>
        </div>
      ) : (
          <InstallmentCalendar plans={plans.data.plans} markPaid={markPaid} busy={busy}>
          <section aria-label={tr("Mis planes", "My plans")}>
          <h2 className="finance-section-label">
            {tr("Mis planes", "My plans")}
          </h2>
          <div className="finance-list">
            {plans.data.plans.map((plan) => {
              const currency = currencies.data?.monedas.find(
                (c) => c.id === plan.currencyId,
              );
              const done =
                plan.kind === "installments" &&
                plan.paidCount >= (plan.totalInstallments || 0);
              return (
                <div className="finance-plan-card" key={plan.id}>
                <button
                  type="button"
                  className="finance-row finance-plan-row"
                  onClick={() => open(plan.id, true)}
                >
                  <span className="finance-plan-main">
                    <span
                      className="finance-initial"
                      style={{
                        color: "var(--accent)",
                        background: "var(--accent-soft)",
                      }}
                    >
                      <Repeat2 size={20} />
                    </span>
                    <span className="finance-grow">
                      <h3>{plan.name}</h3>
                      <small>
                        {plan.kind === "installments"
                          ? tr("Cuotas", "Installments")
                          : tr("Recurrente", "Recurring")}{" "}
                        ·{" "}
                        {done
                          ? tr("Completado", "Completed")
                          : `${tr("Próximo pago", "Next payment")}: ${dueDate(plan)}`}
                      </small>
                    </span>
                    <span className="finance-balance">
                      {financeMoney(plan.amount, currency?.simbolo || "", true)}
                    </span>
                  </span>
                  <small>
                    {plan.paidCount}
                    {plan.kind === "installments"
                      ? `/${plan.totalInstallments}`
                      : ""}{" "}
                    {tr("pagos registrados", "payments recorded")} ·{" "}
                    {plan.active
                      ? tr("Activo", "Active")
                      : tr("Pausado", "Paused")}
                  </small>
                  {plan.kind === "installments" && (
                    <span className="finance-plan-card-details">
                      <span>{tr("Pendientes", "Remaining")} <strong>{Math.max(0, (plan.totalInstallments || 0) - plan.paidCount)}</strong></span>
                      <span>{tr("Fin estimado", "Estimated finish")} <strong>{localDate(installmentSchedule(plan).at(-1)?.date)}</strong></span>
                    </span>
                  )}
                  {plan.kind === "installments" && (
                    <progress className="installment-progress" value={plan.paidCount} max={plan.totalInstallments || 1} aria-label={`${tr("Progreso", "Progress")}: ${plan.name}`} />
                  )}
                </button>
                {!done && plan.active && <div className="finance-plan-pay-action">
                  <Button type="button" className="secondary small" disabled={busy} aria-label={`${tr("Marcar como pagado", "Mark as paid")}: ${plan.name}`} onClick={() => void markPaid(plan.id)}>
                    <Check size={16} />{tr("Marcar como pagado", "Mark as paid")}
                  </Button>
                </div>}
                <div className="row-actions">
                  <IconButton label={tr("Ver plan", "View plan")} onClick={() => open(plan.id, true)}><Eye size={16} /></IconButton>
                  <EditActions edit={() => open(plan.id)} />
                </div>
                </div>
              );
            })}
          </div>
          <AddResource onClick={() => open("new")}>
            {tr("Nuevo plan", "New plan")}
          </AddResource>
          </section>
          </InstallmentCalendar>
      )}
      {!plans.data?.plans.length && <AddResource
        onClick={() => open("new")}
        disabled={plans.isPending || !!plans.error}
      >
        {tr("Nuevo plan", "New plan")}
      </AddResource>}
      {editor && (
        <FinanceSheet
          title={
            selected
              ? viewOnly ? tr("Detalle del plan", "Plan details") : tr("Editar plan", "Edit plan")
              : tr("Nuevo plan", "New plan")
          }
          close={close}
        >
          {accounts.isPending ||
          categories.isPending ||
          currencies.isPending ? (
            <Loading />
          ) : catalogError ? (
            <ErrorBox
              error={catalogError}
              retry={() => {
                void accounts.refetch();
                void categories.refetch();
                void currencies.refetch();
              }}
            />
          ) : (
            <PlanForm
              key={editor}
              plan={selected}
              accounts={accounts.data?.cuentas || []}
              categories={categories.data?.categorias || []}
              currencies={currencies.data?.monedas || []}
              onSave={save}
              actions={actions}
              actionBusy={busy}
              viewOnly={viewOnly}
              edit={() => setViewOnly(false)}
            />
          )}
        </FinanceSheet>
      )}
    </div>
  );
}

function PlanForm({
  plan,
  accounts,
  categories,
  currencies,
  onSave,
  actions,
  actionBusy,
  viewOnly,
  edit,
}: {
  plan?: RecurringPlan;
  accounts: Cuenta[];
  categories: Categoria[];
  currencies: Moneda[];
  onSave: (v: Values) => Promise<void>;
  actions: ReactNode;
  actionBusy: boolean;
  viewOnly: boolean;
  edit: () => void;
}) {
  const tr = useText();
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const [v, setV] = useState<Values>(() => ({
    name: plan?.name || "",
    kind: plan?.kind || "recurring",
    amount: plan?.amount || "",
    nextDueDate: plan ? dueDate(plan) : today,
    frequency: plan?.frequency || "monthly",
    totalInstallments: String(plan?.totalInstallments || 3),
    paidCount: String(plan?.paidCount || 0),
    accountId: plan?.accountId || accounts.find((a) => !a.archivada)?.id || "",
    categoryId: plan?.categoryId || "",
  }));
  const change = (key: string, value: string) =>
    setV((prev) => ({ ...prev, [key]: value }));
  useEffect(() => {
    if (plan) setV((prev) => ({ ...prev, paidCount: String(plan.paidCount), nextDueDate: dueDate(plan) }));
  }, [plan?.paidCount, plan?.nextDueDate]);
  const account = accounts.find((a) => a.id === v.accountId);
  const currency = currencies.find((c) => currencyCode(c) === account?.color);
  const complete =
    !!plan &&
    plan.kind === "installments" &&
    plan.paidCount >= (plan.totalInstallments || 0);
  const chips = (
    label: string,
    key: string,
    options: { id: string; label: string }[],
  ) => (
    <>
      <span className="finance-label">{label}</span>
      <div className="finance-chip-group" role="group" aria-label={label}>
        {options.map((o) => (
          <button
            type="button"
            className={`finance-chip ${v[key] === o.id ? "selected" : ""}`}
            aria-pressed={v[key] === o.id}
            key={o.id}
            onClick={() => {
              change(key, o.id);
              if (key === "accountId") change("categoryId", "");
            }}
          >
            {o.label}
          </button>
        ))}
      </div>
    </>
  );
  const frequencyLabel = (frequency: string) =>
    frequency === "weekly"
      ? tr("Semanal", "Weekly")
      : frequency === "biweekly"
        ? tr("Quincenal (15 y 30)", "Twice monthly (15th and 30th)")
        : tr("Mensual", "Monthly");
  const details = plan
    ? [
        [
          tr("Estado", "Status"),
          complete
            ? tr("Completado", "Completed")
            : plan.active
              ? tr("Activo", "Active")
              : tr("Pausado", "Paused"),
        ],
        [
          tr("Próximo pago", "Next payment"),
          complete ? tr("Completado", "Completed") : dueDate(plan),
        ],
        [
          tr("Pagados", "Paid"),
          `${plan.paidCount}${plan.kind === "installments" ? `/${plan.totalInstallments}` : ""}`,
        ],
        [
          tr("Cuenta", "Account"),
          accounts.find((a) => a.id === plan.accountId)?.nombre || "—",
        ],
        [
          tr("Categoría", "Category"),
          categories.find((c) => c.id === plan.categoryId)?.nombre ||
            tr("Sin categoría", "No category"),
        ],
        [tr("Frecuencia", "Frequency"), frequencyLabel(plan.frequency)],
      ]
    : [];
  if (viewOnly && plan) return (
    <div className="finance-sheet-body">
      <h3>{plan.name}</h3>
      <p className="finance-balance">{financeMoney(plan.amount, currencies.find((currency) => currency.id === plan.currencyId)?.simbolo || "", true)}</p>
      <dl className="finance-plan-details">
        {details.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        {plan.kind === "installments" && <div><dt>{tr("Fin estimado", "Estimated finish")}</dt><dd>{localDate(installmentSchedule(plan).at(-1)?.date)}</dd></div>}
      </dl>
      <Button type="button" className="secondary" disabled={actionBusy} onClick={edit}>{tr("Editar plan", "Edit plan")}</Button>
      {actions}
    </div>
  );
  return (
    <FinanceForm
      onSave={() => onSave(v)}
      disabled={actionBusy}
      label={
        plan
          ? tr("Guardar cambios", "Save changes")
          : tr("Guardar plan", "Save plan")
      }
      afterActions={actions}
    >
      {plan && (
        <details className="finance-plan-summary">
          <summary>{tr("Ver resumen y progreso del plan", "View plan summary and progress")}</summary>
          <div
            className="finance-account-preview"
            style={{ background: "var(--accent)", boxShadow: "none" }}
          >
            <div className="finance-preview-top">
              <span>
                <Repeat2 size={22} />
              </span>
              <small>
                {plan.kind === "installments"
                  ? tr("Cuotas", "Installments")
                  : tr("Recurrente", "Recurring")}
              </small>
            </div>
            <div>
              <p>{plan.name}</p>
              <strong>
                {financeMoney(
                  plan.amount,
                  currencies.find((c) => c.id === plan.currencyId)?.simbolo ||
                    "",
                  true,
                )}
              </strong>
            </div>
          </div>
          <dl className="finance-plan-details">
            {details.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
            {plan.kind === "installments" && (
              <div>
                <dt>{tr("Fin estimado", "Estimated finish")}</dt>
                <dd>{installmentSchedule(plan).at(-1)?.date || "—"}</dd>
              </div>
            )}
          </dl>
        </details>
      )}
      {chips(tr("Tipo", "Type"), "kind", [
        { id: "recurring", label: tr("Recurrente", "Recurring") },
        { id: "installments", label: tr("Cuotas", "Installments") },
      ])}
      <Field label={tr("Nombre del plan", "Plan name")}>
        <input
          required
          maxLength={120}
          value={v.name}
          onChange={(e) => change("name", e.target.value)}
          placeholder={tr(
            "Ej. Internet, préstamo, alquiler…",
            "E.g. Internet, loan, rent…",
          )}
        />
      </Field>
      <Field label={tr("Monto de cada pago", "Amount per payment")}>
        <input
          type="number"
          inputMode="decimal"
          required
          min="0.01"
          step="0.01"
          value={v.amount}
          onChange={(e) => change("amount", e.target.value)}
          placeholder="0.00"
        />
      </Field>
      <Field label={tr("Próximo vencimiento", "Next due date")}>
        <DatePicker
          label={tr("Próximo vencimiento", "Next due date")}
          value={v.nextDueDate}
          onChange={(value) => change("nextDueDate", value)}
          required
        />
      </Field>
      <p className="finance-muted">
        {v.kind === "recurring" && v.frequency === "biweekly" ? tr(
          "Los pagos quincenales vencen el 15 y el 30 de cada mes. En febrero, el segundo pago vence el último día. La fecha elegida se ajusta a la quincena correspondiente.",
          "Payments are due on the 15th and 30th each month. In February, the second payment is due on the last day. The selected date is adjusted to its half of the month.",
        ) : tr(
          "Selecciona la fecha del próximo pago pendiente. Si es mensual, se repetirá ese día de cada mes; si el mes es más corto, vencerá el último día.",
          "Choose the date of the next unpaid payment. Monthly payments repeat on that day; shorter months use their last day.",
        )}
      </p>
      {v.kind === "recurring" ? (
        chips(
          tr("Frecuencia", "Frequency"),
          "frequency",
          ["weekly", "biweekly", "monthly"].map((id) => ({
            id,
            label: frequencyLabel(id),
          })),
        )
      ) : (
        <>
          <Field label={tr("Número de cuotas", "Number of installments")}>
            <input
              type="number"
              required
              min="1"
              max="120"
              step="1"
              value={v.totalInstallments}
              onChange={(e) => change("totalInstallments", e.target.value)}
            />
          </Field>
              <Field label={tr("Cuotas ya pagadas", "Previously paid installments")}>
                <input
                  type="number"
                  required
                  min="0"
                  max={v.totalInstallments}
                  step="1"
                  value={v.paidCount}
                  onChange={(e) => change("paidCount", e.target.value)}
                />
              </Field>
              <p className="finance-muted">
                {plan ? tr(
                  "Puedes corregir las cuotas históricas pagadas. Se ajustará el historial y sus fechas estimadas conservando el saldo actual. Los pagos vinculados a movimientos se mantienen.",
                  "You can correct historically paid installments. History and estimated dates update while preserving your current balance. Payments linked to transactions are kept.",
                ) : tr(
                  "Las cuotas ya pagadas se guardarán en el historial y calendario con fechas estimadas de los meses anteriores. Tu saldo actual se conserva y no se crean gastos en Movimientos. El próximo vencimiento corresponde a la siguiente cuota pendiente.",
                  "Previously paid installments are saved in the history and calendar with estimated dates for previous months. Your current balance is preserved and no transaction expenses are created. The next due date is for the next unpaid installment.",
                )}
              </p>
        </>
      )}
      {chips(
        tr("Cuenta", "Account"),
        "accountId",
        accounts
          .filter((a) => !a.archivada)
          .map((a) => ({ id: a.id, label: `${a.nombre} · ${a.color || ""}` })),
      )}
      {chips(tr("Categoría", "Category"), "categoryId", [
        { id: "", label: tr("Sin categoría", "No category") },
        ...categories
          .filter((c) => c.cuenta_id === v.accountId)
          .map((c) => ({ id: c.id, label: c.nombre })),
      ])}
      <p className="finance-muted">
        {tr("Moneda", "Currency")}:{" "}
        {currency?.nombre || tr("Moneda no disponible", "Currency unavailable")}
      </p>
    </FinanceForm>
  );
}
