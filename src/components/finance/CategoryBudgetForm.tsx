import { useState } from "react";
import { useNavigate } from "react-router-dom";
import type { Cuenta } from "@/lib/api/cuentas";
import type { Categoria } from "@/lib/api/categorias";
import type { Presupuesto } from "@/lib/api/presupuestos";
import type { Moneda } from "@/lib/api/monedas";
import { listAllMovimientos } from "@/lib/api/movimientos";
import { currencyCode } from "@/lib/currency";
import { useProfileQuery, useText } from "@/lib/hooks";
import { Button, Field, ErrorBox, Loading } from "../ui";
import {
  financeMoney,
  CATEGORY_COLORS,
  ColorPalette,
  FinanceForm,
  IconGrid,
  ICONS,
  Picker,
  PreviewIcon,
  tone,
  type Values,
} from "./FinanceUI";

type CommonProps = {
  initial: Values;
  editing: boolean;
  onSave: (values: Values) => Promise<void>;
  onDelete?: () => Promise<void>;
  accounts: Cuenta[];
};

export function CategoryForm({
  initial,
  editing,
  onSave,
  onDelete,
  accounts,
}: CommonProps) {
  const tr = useText();
  const navigate = useNavigate();
  const [values, setValues] = useState<Values>({
    nombre: "",
    icono: "utensils",
    cuenta_id: "",
    ...initial,
  });
  const change = (key: string, value: string) =>
    setValues((v) => ({ ...v, [key]: value }));
  const activeAccounts = accounts.filter(
    (a) => !a.archivada || a.id === values.cuenta_id,
  );
  const save = async () => {
    if (!values.nombre.trim())
      throw new Error(
        tr("Escribe un nombre para la categoría.", "Enter a category name."),
      );
    if (!values.cuenta_id)
      throw new Error(
        tr(
          "Selecciona la cuenta a la que pertenece esta categoría.",
          "Select the account for this category.",
        ),
      );
    await onSave({ ...values, nombre: values.nombre.trim() });
  };
  return (
    <FinanceForm
      onSave={save}
      label={
        editing
          ? tr("Guardar cambios", "Save changes")
          : tr("Agregar categoría", "Add category")
      }
      onDelete={onDelete}
    >
      <div className="finance-form-intro">
        <PreviewIcon color={values.color} icon={values.icono} size={58} />
        <p>
          {tr(
            "Nombre, color e icono para identificarla rápido.",
            "A name, color and icon to recognize it quickly.",
          )}
        </p>
      </div>
      <Field label={tr("Nombre", "Name")}>
        <input
          required
          maxLength={100}
          value={values.nombre}
          onChange={(e) => change("nombre", e.target.value)}
          placeholder={tr("Ej. Mascotas", "E.g. Pets")}
        />
      </Field>
      {activeAccounts.length ? (
        <Picker
          label={tr("Cuenta", "Account")}
          title={tr("Seleccionar cuenta", "Select account")}
          value={values.cuenta_id}
          onChange={(v) => change("cuenta_id", v)}
          options={activeAccounts.map((a) => ({
            value: a.id,
            label: a.alias || a.nombre,
            subtitle: a.alias ? a.nombre : a.color || "",
            trailing: (
              <span className="finance-balance">
                {financeMoney(a.saldo, a.color || "")}
                <small>{tr("Disponible", "Available")}</small>
              </span>
            ),
          }))}
        />
      ) : (
        <div className="finance-empty">
          <h3>{tr("Primero crea una cuenta", "Create an account first")}</h3>
          <Button type="button" onClick={() => navigate("/cuentas")}>
            {tr("Ir a crear cuenta", "Create an account")}
          </Button>
        </div>
      )}
      <span className="finance-label">{tr("Color", "Color")}</span>
      <ColorPalette
        colors={CATEGORY_COLORS}
        value={values.color}
        onChange={(v) => change("color", v)}
        custom
      />
      <span className="finance-label">{tr("Icono", "Icon")}</span>
      <IconGrid
        value={values.icono}
        onChange={(v) => change("icono", v)}
        color={values.color}
        compact
      />
    </FinanceForm>
  );
}

export function BudgetForm({
  initial,
  editing,
  onSave,
  onDelete,
  accounts,
  categories,
  currencies,
  budgets,
}: CommonProps & {
  categories: Categoria[];
  currencies: Moneda[];
  budgets: Presupuesto[];
}) {
  const tr = useText();
  const movements = useProfileQuery(
    ["movimientos", "budget-available"],
    listAllMovimientos,
  );
  const available = categories.filter(
    (c) =>
      c.id === initial.categoria_id ||
      !budgets.some((b) => b.categoria_id === c.id),
  );
  const first =
    available.find((c) => c.id === initial.categoria_id) || available[0];
  const [values, setValues] = useState<Values>({
    categoria_id: first?.id || "",
    moneda_id: currencies[0]?.id || "",
    monto: "",
    ...initial,
    icono: initial.icono || first?.icono || "utensils",
  });
  const change = (key: string, value: string) =>
    setValues((v) => ({ ...v, [key]: value }));
  const category = categories.find((c) => c.id === values.categoria_id);
  const account = accounts.find((a) => a.id === category?.cuenta_id);
  const linkedCurrency = currencies.find(
    (c) => currencyCode(c) === account?.color,
  );
  const currency =
    linkedCurrency || currencies.find((c) => c.id === values.moneda_id);
  const color = category?.color || "#0F6E56";
  const iconLabel = ICONS.find(([key]) => key === values.icono);
  const totals = (movements.data || [])
    .filter(
      (m) =>
        m.categoria_id === category?.id &&
        (!linkedCurrency || m.moneda_id === linkedCurrency.id),
    )
    .reduce(
      (sum, m) => {
        const amount = Number(m.monto) || 0;
        return {
          income: sum.income + (m.tipo === "ingreso" ? amount : 0),
          spent: sum.spent + (m.tipo === "gasto" ? amount : 0),
        };
      },
      { income: 0, spent: 0 },
    );
  const base = Number(account?.saldo || 0) + totals.income;
  const balance = base - totals.spent;
  const percent = base > 0 ? Math.round((totals.spent / base) * 100) : 0;
  const save = async () => {
    if (!category)
      throw new Error(
        tr(
          "Selecciona una categoría para continuar.",
          "Select a category to continue.",
        ),
      );
    if (!currency || (account?.color && !linkedCurrency))
      throw new Error(
        tr(
          "No se encontró la moneda configurada para la cuenta.",
          "The account currency is unavailable.",
        ),
      );
    if (movements.isPending || movements.error)
      throw new Error(
        tr(
          "Espera a que se cargue el disponible de la cuenta.",
          "Wait for the available balance to load.",
        ),
      );
    if (account && Number(values.monto) > balance)
      throw new Error(
        tr(
          `El presupuesto no puede superar el disponible de ${financeMoney(balance, account.color || "")}.`,
          `The budget cannot exceed the available balance of ${financeMoney(balance, account.color || "")}.`,
        ),
      );
    await onSave({ ...values, moneda_id: currency.id });
  };
  return (
    <FinanceForm
      onSave={save}
      label={
        editing
          ? tr("Guardar cambios", "Save changes")
          : tr("Crear presupuesto", "Create budget")
      }
      onDelete={onDelete}
    >
      <div className="finance-form-intro">
        <PreviewIcon color={color} icon={values.icono} size={58} />
        <div>
          <h2>
            {editing
              ? tr("Editar presupuesto", "Edit budget")
              : tr("Nuevo presupuesto", "New budget")}
          </h2>
          <p>
            {tr(
              "Elige categoría, moneda y monto para armar el límite visual.",
              "Choose a category, currency and amount to set the limit.",
            )}
          </p>
        </div>
      </div>
      <Picker
        label={tr("Categoría", "Category")}
        title={tr("Seleccionar categoría", "Select category")}
        description={tr(
          "Elige la categoría para este presupuesto",
          "Choose the category for this budget",
        )}
        value={values.categoria_id}
        onChange={(v) =>
          setValues((prev) => ({
            ...prev,
            categoria_id: v,
            icono: categories.find((c) => c.id === v)?.icono || "utensils",
          }))
        }
        options={available.map((c) => ({
          value: c.id,
          label: c.nombre,
          icon: (
            <PreviewIcon
              color={c.color || undefined}
              icon={c.icono}
              size={42}
            />
          ),
        }))}
      />
      {movements.isPending ? (
        <Loading />
      ) : movements.error ? (
        <ErrorBox
          error={movements.error}
          retry={() => void movements.refetch()}
        />
      ) : (
        account && (
          <div
            className="finance-available"
            style={tone(balance < 0 ? "#C2453F" : color)}
          >
            <div className="finance-budget-heading">
              <strong className="finance-grow">
                {tr("Disponible en", "Available in")} {account.nombre}
              </strong>
              <strong>{percent}%</strong>
            </div>
            <div className="finance-progress">
              <span
                style={{ width: `${Math.max(0, Math.min(percent, 100))}%` }}
              />
            </div>
            <div className="finance-budget-footer">
              <span>
                {financeMoney(totals.spent, account.color || "")}{" "}
                {tr("gastado", "spent")}
              </span>
              <span>
                {financeMoney(balance, account.color || "")}{" "}
                {tr("disponible", "available")}
              </span>
            </div>
          </div>
        )
      )}
      <Picker
        label={tr("Moneda", "Currency")}
        title={tr("Seleccionar moneda", "Select currency")}
        value={currency?.id || ""}
        onChange={(v) => change("moneda_id", v)}
        disabled={!!linkedCurrency}
        options={currencies.map((c) => ({
          value: c.id,
          label: `${c.nombre} (${c.simbolo})`,
        }))}
      />
      <Field label={tr("Monto del presupuesto", "Budget amount")}>
        <input
          type="number"
          min="0.01"
          step="0.01"
          inputMode="decimal"
          required
          value={values.monto}
          onChange={(e) => change("monto", e.target.value)}
          placeholder="250000"
        />
      </Field>
      <Picker
        label={tr("Icono del presupuesto", "Budget icon")}
        title={tr("Seleccionar icono", "Select icon")}
        description={tr(
          "Cambia el icono que mostrará la tarjeta",
          "Choose the icon shown on the card",
        )}
        value={values.icono}
        onChange={(v) => change("icono", v)}
        options={ICONS.map(([key, es, en]) => ({
          value: key,
          label: tr(es, en),
          icon: <PreviewIcon color={color} icon={key} size={42} />,
        }))}
      />
      {!iconLabel && <p className="finance-muted">{values.icono}</p>}
    </FinanceForm>
  );
}
