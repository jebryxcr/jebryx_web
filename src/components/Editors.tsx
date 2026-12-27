import {
  useCatalogs,
  useCredentials,
  useProfileQuery,
  useRefresh,
  useText,
} from "@/lib/hooks";
import { createCuenta, updateCuenta, type Cuenta } from "@/lib/api/cuentas";
import {
  createCategoria,
  updateCategoria,
  type Categoria,
} from "@/lib/api/categorias";
import {
  createPresupuesto,
  updatePresupuesto,
  type Presupuesto,
} from "@/lib/api/presupuestos";
import {
  createMovimiento,
  updateMovimiento,
  type Movimiento,
  type MovimientoInput,
} from "@/lib/api/movimientos";
import { listPresupuestos } from "@/lib/api/presupuestos";
import { usePrefs } from "@/lib/store";
import { currencyCode } from "@/lib/currency";
import { ErrorBox, Loading, Modal, useToast } from "./ui";
import AccountForm from "./finance/AccountForm";
import { CategoryForm, BudgetForm } from "./finance/CategoryBudgetForm";
import { FinanceSheet } from "./finance/FinanceUI";
import MovementForm from "./MovementForm";
import { useConfirm } from "./Confirmation";

export type EditorKind =
  | "cuentas"
  | "categorias"
  | "presupuestos"
  | "movimientos";
type EditorRecord = Cuenta | Categoria | Presupuesto | Movimiento;
export default function Editor({
  kind,
  record,
  close,
  defaults = {},
  onCreated,
  onDelete,
}: {
  kind: EditorKind;
  record?: EditorRecord;
  close: () => void;
  defaults?: Record<string, string>;
  onCreated?: (id: string) => Promise<void>;
  onDelete?: () => Promise<void>;
}) {
  const tr = useText();
  const { token, profileId } = useCredentials();
  const { accounts, categories, currencies } = useCatalogs();
  const refresh = useRefresh();
  const toast = useToast();
  const confirm = useConfirm();
  const { prefs } = usePrefs();
  const budgets = useProfileQuery(["presupuestos"], listPresupuestos);
  const initial: Record<string, string> = {
    hex_color: "",
    color: kind === "cuentas" ? "CRC" : "#0f6e56",
    saldo: "0",
    ...defaults,
  };
  if (record)
    for (const [key, value] of Object.entries(record)) {
      if (value != null && typeof value !== "object")
        initial[key] = String(value);
    }
  if (kind === "movimientos" && record)
    initial.descripcion =
      (record as Movimiento).descripcion ||
      (record as Movimiento).description ||
      "";
  const loading =
    accounts.isPending ||
    categories.isPending ||
    currencies.isPending ||
    (kind === "presupuestos" && budgets.isPending);
  const catalogError =
    accounts.error ||
    categories.error ||
    currencies.error ||
    (kind === "presupuestos" && budgets.error);
  const normalize = (v: Record<string, string>, changed: string) => {
    if (kind !== "movimientos") return v;
    if (v.tipo === "ingreso") v.categoria_id = "";
    const category = categories.data?.categorias.find(
      (c) => c.id === v.categoria_id,
    );
    if (v.tipo === "gasto" && category) v.cuenta_id = category.cuenta_id || "";
    if (["tipo", "categoria_id", "cuenta_id"].includes(changed)) {
      const account = accounts.data?.cuentas.find((c) => c.id === v.cuenta_id);
      const currency = currencies.data?.monedas.find(
        (c) => currencyCode(c) === account?.color,
      );
      if (currency) v.moneda_id = currency.id;
    }
    return v;
  };
  const save = async (v: Record<string, string>) => {
    let id = record?.id || "";
    if (kind === "cuentas") {
      if (v.digits && !/^\d{1,4}$/.test(v.digits))
        throw new Error(
          tr("Usa hasta 4 dígitos numéricos.", "Use up to 4 numeric digits."),
        );
      const body = {
        nombre: v.nombre,
        icono: v.icono,
        color: v.color,
        ...(record ? {} : { saldo: v.saldo }),
        alias: v.alias || null,
        digits: v.digits || null,
        hex_color: v.hex_color || null,
        fav: v.fav === "true",
        archivada: v.archivada === "true",
      };
      const result = record
        ? await updateCuenta(token, profileId, record.id, body)
        : await createCuenta(token, profileId, body);
      id = result.cuenta.id;
    }
    if (kind === "categorias") {
      const body = {
        nombre: v.nombre,
        icono: v.icono,
        color: v.color,
        cuenta_id: v.cuenta_id || null,
      };
      const result = record
        ? await updateCategoria(token, profileId, record.id, body)
        : await createCategoria(token, profileId, body);
      id = result.categoria.id;
    }
    if (kind === "presupuestos") {
      const body = {
        categoria_id: v.categoria_id,
        moneda_id: v.moneda_id,
        monto: v.monto,
        icono:
          v.icono ||
          categories.data?.categorias.find((c) => c.id === v.categoria_id)
            ?.icono ||
          "wallet",
      };
      const result = record
        ? await updatePresupuesto(token, profileId, record.id, body)
        : await createPresupuesto(token, profileId, body);
      id = result.presupuesto.id;
    }
    if (kind === "movimientos") {
      const category = categories.data?.categorias.find(
        (c) => c.id === v.categoria_id,
      );
      const accountId =
        v.tipo === "gasto" && category
          ? category.cuenta_id
          : v.cuenta_id || null;
      if (!accountId)
        throw new Error(
          tr("Selecciona una cuenta válida.", "Select a valid account."),
        );
      const account = accounts.data?.cuentas.find((c) => c.id === accountId);
      const currency = currencies.data?.monedas.find(
        (c) => c.id === v.moneda_id,
      );
      const code = currencyCode(currency);
      if (account?.color && code && account.color !== code)
        throw new Error(
          tr(
            "La moneda del movimiento debe coincidir con la moneda de la cuenta.",
            "The transaction currency must match the account currency.",
          ),
        );
      const body: MovimientoInput = {
        tipo: v.tipo === "ingreso" ? "ingreso" : "gasto",
        monto: v.monto,
        moneda_id: v.moneda_id,
        categoria_id: v.tipo === "ingreso" ? null : v.categoria_id || null,
        cuenta_id: accountId,
        descripcion: v.descripcion || null,
      };
      if (body.tipo === "gasto" && prefs.budgetAlerts) {
        const old = record as Movimiento | undefined;
        const adjusted =
          Number(account?.saldo || 0) +
          (old?.cuenta_id === accountId
            ? Number(old.monto) * (old.tipo === "gasto" ? 1 : -1)
            : 0);
        if (
          account &&
          adjusted < Number(v.monto) &&
          !(await confirm({
            title: tr(
              "La cuenta quedará en negativo",
              "The account will go negative",
            ),
            tone: "warning",
            confirmLabel: tr("Continuar con el gasto", "Continue with expense"),
            message: tr(
              "Este gasto dejará la cuenta con saldo negativo. ¿Deseas continuar?",
              "This expense will leave a negative account balance. Continue?",
            ),
          }))
        )
          return;
        const { presupuestos } = await listPresupuestos(token, profileId);
        const budget = presupuestos.find(
          (b) =>
            b.categoria_id === v.categoria_id && b.moneda_id === v.moneda_id,
        );
        const spent =
          Number(budget?.gastado || 0) -
          (old?.tipo === "gasto" &&
          old.categoria_id === v.categoria_id &&
          old.moneda_id === v.moneda_id
            ? Number(old.monto)
            : 0);
        if (
          budget &&
          spent + Number(v.monto) > Number(budget.monto) &&
          !(await confirm({
            title: tr("Superarás tu presupuesto", "You'll exceed your budget"),
            tone: "warning",
            confirmLabel: tr("Continuar con el gasto", "Continue with expense"),
            message: tr(
              "Este gasto supera tu presupuesto mensual. ¿Deseas continuar?",
              "This expense exceeds your monthly budget. Continue?",
            ),
          }))
        )
          return;
      }
      const result = record
        ? await updateMovimiento(token, profileId, record.id, body)
        : await createMovimiento(token, profileId, body);
      id = result.movimiento.id;
    }
    await refresh();
    // Close after resource creation even if marking an AI action fails; reopening
    // the review must never duplicate a successfully created financial record.
    close();
    toast(tr("Guardado correctamente", "Saved successfully"));
    if (onCreated) await onCreated(id);
  };
  const content = loading ? (
    <Loading />
  ) : catalogError ? (
    <ErrorBox
      error={catalogError}
      retry={() => {
        void accounts.refetch();
        void categories.refetch();
        void currencies.refetch();
        void budgets.refetch();
      }}
    />
  ) : kind === "movimientos" ? (
    <MovementForm
      initial={normalize(initial, "initial")}
      normalize={normalize}
      onSave={save}
      close={close}
      accounts={accounts.data?.cuentas || []}
      categories={categories.data?.categorias || []}
      currencies={currencies.data?.monedas || []}
    />
  ) : kind === "cuentas" ? (
    <AccountForm
      initial={initial}
      editing={!!record}
      onSave={save}
      onDelete={onDelete}
    />
  ) : kind === "categorias" ? (
    <CategoryForm
      initial={initial}
      editing={!!record}
      onSave={save}
      onDelete={onDelete}
      accounts={accounts.data?.cuentas || []}
    />
  ) : (
    <BudgetForm
      initial={initial}
      editing={!!record}
      onSave={save}
      onDelete={onDelete}
      accounts={accounts.data?.cuentas || []}
      categories={categories.data?.categorias || []}
      currencies={currencies.data?.monedas || []}
      budgets={budgets.data?.presupuestos || []}
    />
  );
  if (kind === "movimientos")
    return (
      <Modal
        title={
          record
            ? tr("Editar movimiento", "Edit transaction")
            : tr("Nuevo movimiento", "New transaction")
        }
        close={close}
        className="movement-modal"
      >
        {content}
      </Modal>
    );
  const titles = {
    cuentas: record
      ? tr("Editar cuenta", "Edit account")
      : tr("Nueva cuenta", "New account"),
    categorias: record
      ? tr("Editar categoría", "Edit category")
      : tr("Nueva categoría", "New category"),
    presupuestos: record
      ? tr("Editar presupuesto", "Edit budget")
      : tr("Nuevo presupuesto", "New budget"),
  };
  return (
    <FinanceSheet
      title={titles[kind]}
      close={close}
      className={
        kind === "cuentas"
          ? "account-sheet"
          : kind === "categorias"
            ? "category-sheet"
            : "budget-sheet"
      }
    >
      {content}
    </FinanceSheet>
  );
}
