import { useState, type ReactNode } from "react";
import { Check, Pause, Play, Repeat2, Trash2 } from "lucide-react";
import * as api from "@/lib/api/planes-recurrentes";
import { dueDate, installmentSchedule, type RecurringPlan } from "@/lib/recurring";
import InstallmentCalendar from "@/components/finance/InstallmentCalendar";
import { currencyCode } from "@/lib/currency";
import type { Cuenta } from "@/lib/api/cuentas";
import type { Categoria } from "@/lib/api/categorias";
import type { Moneda } from "@/lib/api/monedas";
import {
  useCatalogs,
  useCredentials,
  useProfileQuery,
  useRefresh,
  useText,
} from "@/lib/hooks";
import { Button, ErrorBox, Field, Loading, useToast } from "@/components/ui";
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
  const toast = useToast();
  const plans = useProfileQuery(
    ["planes-recurrentes"],
    api.listarPlanesRecurrentes,
  );
  const { accounts, categories, currencies } = useCatalogs();
  const [editor, setEditor] = useState<string | null>(null);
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
  const open = (id: string) => {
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
        Number(v.totalInstallments) > 120 ||
        Number(v.totalInstallments) < (selected?.paidCount || 0))
    )
      throw new Error(
        tr(
          "Indica un número entero de cuotas mayor que cero.",
          "Enter a whole number of installments greater than zero.",
        ),
      );
    const paidCount = Number(v.paidCount);
    if (
      !selected &&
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
    if (selected)
      await api.actualizarPlanRecurrente(token, profileId, selected.id, body);
    else
      await api.crearPlanRecurrente(token, profileId, {
        ...body,
        ...(v.kind === "installments" ? { paidCount } : {}),
      });
    await refresh();
    close();
    toast(tr("Plan guardado", "Plan saved"));
  };
  const catalogError = accounts.error || categories.error || currencies.error;
  const pay = () => {
    if (!selected) return;
    const account = accounts.data?.cuentas.find(
      (a) => a.id === selected.accountId,
    );
    const currency = currencies.data?.monedas.find(
      (c) => currencyCode(c) === account?.color,
    );
    if (
      !account ||
      account.archivada ||
      currency?.id !== selected.currencyId ||
      (selected.categoryId &&
        !categories.data?.categorias.some(
          (c) => c.id === selected.categoryId && c.cuenta_id === account.id,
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
    void run(
      () => api.registrarPagoRecurrente(token, profileId, selected.id),
      tr("Pago registrado", "Payment recorded"),
    );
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
    <div className="finance-page">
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
        <>
          <InstallmentCalendar plans={plans.data.plans} openPlan={open} />
          <h2 className="finance-section-label">
            {tr("Tus planes", "Your plans")}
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
                <button
                  type="button"
                  className="finance-row finance-plan-row"
                  key={plan.id}
                  onClick={() => open(plan.id)}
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
                    <progress className="installment-progress" value={plan.paidCount} max={plan.totalInstallments || 1} aria-label={`${tr("Progreso", "Progress")}: ${plan.name}`} />
                  )}
                </button>
              );
            })}
          </div>
        </>
      )}
      <AddResource
        onClick={() => open("new")}
        disabled={plans.isPending || !!plans.error}
      >
        {tr("Nuevo plan", "New plan")}
      </AddResource>
      {editor && (
        <FinanceSheet
          title={
            selected
              ? tr("Detalle del plan", "Plan details")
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
}: {
  plan?: RecurringPlan;
  accounts: Cuenta[];
  categories: Categoria[];
  currencies: Moneda[];
  onSave: (v: Values) => Promise<void>;
  actions: ReactNode;
  actionBusy: boolean;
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
        ? tr("Cada 14 días", "Every 14 days")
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
        <>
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
          <h3 style={{ fontSize: 16 }}>{tr("Editar datos", "Edit details")}</h3>
        </>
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
        {tr(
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
          {!plan && (
            <>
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
                {tr(
                  "Las cuotas ya pagadas se guardarán en el historial y calendario con fechas estimadas de los meses anteriores. Tu saldo actual se conserva y no se crean gastos en Movimientos. El próximo vencimiento corresponde a la siguiente cuota pendiente.",
                  "Previously paid installments are saved in the history and calendar with estimated dates for previous months. Your current balance is preserved and no transaction expenses are created. The next due date is for the next unpaid installment.",
                )}
              </p>
            </>
          )}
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
