import { useState, type CSSProperties } from "react";
import { Archive, Star } from "lucide-react";
import { ACCOUNT_CURRENCIES } from "@/lib/currency";
import { useText } from "@/lib/hooks";
import { Button, Field } from "../ui";
import { FinancialIcon } from "../FinancialIcon";
import {
  ACCOUNT_COLORS,
  ACCOUNT_TYPES,
  ColorPalette,
  FinanceForm,
  Picker,
  PreviewIcon,
  tone,
  type Values,
} from "./FinanceUI";

const currencyNames = [
  ["Colones", "Colones", "🇨🇷"],
  ["Dólares", "Dollars", "🇺🇸"],
  ["Euros", "Euros", "🇪🇺"],
  ["Libras", "Pounds", "🇬🇧"],
  ["Peso MXN", "MXN pesos", "🇲🇽"],
  ["Dólar CAD", "CAD dollars", "🇨🇦"],
];
function darken(hex: string) {
  return `#${[1, 3, 5]
    .map((start) =>
      Math.round(parseInt(hex.slice(start, start + 2), 16) * 0.68)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

export default function AccountForm({
  initial,
  editing,
  onSave,
  onDelete,
}: {
  initial: Values;
  editing: boolean;
  onSave: (values: Values) => Promise<void>;
  onDelete?: () => Promise<void>;
}) {
  const tr = useText();
  const [values, setValues] = useState<Values>({
    nombre: "",
    alias: "",
    digits: "",
    icono: "bank",
    fav: "false",
    archivada: "false",
    ...initial,
  });
  const [negative, setNegative] = useState(
    Number(initial.saldo) < 0 || (!editing && initial.icono === "credit"),
  );
  const [balance, setBalance] = useState(
    String(Math.abs(Number(initial.saldo) || 0)),
  );
  const change = (key: string, value: string) =>
    setValues((v) => ({ ...v, [key]: value }));
  const type =
    ACCOUNT_TYPES.find((t) => t.id === values.icono) || ACCOUNT_TYPES[0];
  const currency = ACCOUNT_CURRENCIES.find((c) => c.code === values.color);
  const color = values.hex_color || type.color;
  const symbol = currency?.symbol || values.color;
  const previewStyle = {
    ...tone(color),
    "--item-dark": values.hex_color ? darken(color) : type.dark,
  } as CSSProperties;
  const save = async () => {
    if (!values.nombre.trim())
      throw new Error(
        tr("Escribe el nombre de la cuenta.", "Enter an account name."),
      );
    await onSave({
      ...values,
      nombre: values.nombre.trim(),
      alias: values.alias.trim(),
      saldo: `${negative ? "-" : ""}${balance || "0"}`,
    });
  };
  return (
    <FinanceForm
      onSave={save}
      label={
        editing
          ? tr("Guardar cambios", "Save changes")
          : tr("Agregar cuenta", "Add account")
      }
      onDelete={onDelete}
      afterActions={
        editing && (
          <Button
            type="button"
            className="finance-secondary-action"
            onClick={() =>
              change("archivada", String(values.archivada !== "true"))
            }
          >
            <Archive size={19} />
            {values.archivada === "true"
              ? tr("Desarchivar cuenta", "Unarchive account")
              : tr("Archivar cuenta", "Archive account")}
          </Button>
        )
      }
    >
      <div
        className="finance-account-preview"
        style={previewStyle}
        aria-label={tr("Vista previa de la cuenta", "Account preview")}
      >
        <div className="finance-preview-top">
          <span>
            <FinancialIcon name={type.id} size={22} />
          </span>
          <small>{tr(type.es, type.en)}</small>
        </div>
        <div>
          <p>
            {values.alias.trim() ||
              values.nombre.trim() ||
              tr("Nombre de la cuenta", "Account name")}
          </p>
          <strong>
            {negative ? "−" : ""}
            {symbol}
            {(Number(balance) || 0).toLocaleString("es-CR")}
          </strong>
        </div>
      </div>
      <Field label={tr("Nombre", "Name")}>
        <input
          value={values.nombre}
          onChange={(e) => change("nombre", e.target.value)}
          required
          maxLength={100}
          placeholder={tr(
            "Ej. BAC Colones, Efectivo…",
            "E.g. Bank account, Cash…",
          )}
        />
      </Field>
      <Field label={tr("Apodo (opcional)", "Nickname (optional)")}>
        <input
          value={values.alias}
          onChange={(e) => change("alias", e.target.value)}
          maxLength={100}
          placeholder={tr(
            "Ej. Gastos casa, Viaje…",
            "E.g. Home expenses, Travel…",
          )}
        />
      </Field>
      <div className="account-digits">
        <Field
          label={tr("Últimos 4 dígitos (opcional)", "Last 4 digits (optional)")}
        >
          <input
            value={values.digits}
            onChange={(e) =>
              change("digits", e.target.value.replace(/\D/g, "").slice(0, 4))
            }
            inputMode="numeric"
            maxLength={4}
            placeholder="1234"
          />
        </Field>
      </div>
      <span className="finance-label">
        {tr("Tipo de cuenta", "Account type")}
      </span>
      <div className="finance-types">
        {ACCOUNT_TYPES.map((t) => (
          <button
            type="button"
            key={t.id}
            style={tone(t.color)}
            className={type.id === t.id ? "selected" : ""}
            aria-pressed={type.id === t.id}
            onClick={() => {
              change("icono", t.id);
              if (t.id === "credit" && !editing) setNegative(true);
            }}
          >
            <PreviewIcon color={t.color} icon={t.id} size={36} />
            <span>{tr(t.es, t.en)}</span>
          </button>
        ))}
      </div>
      <span className="finance-label">{tr("Color", "Color")}</span>
      <ColorPalette
        colors={ACCOUNT_COLORS}
        value={values.hex_color || ""}
        onChange={(v) => change("hex_color", v)}
      />
      <Picker
        label={tr("Moneda", "Currency")}
        title={tr("Elegí la moneda", "Choose currency")}
        value={values.color}
        onChange={(v) => change("color", v)}
        options={[
          ...ACCOUNT_CURRENCIES.map((c, i) => ({
            value: c.code,
            label: tr(currencyNames[i][0], currencyNames[i][1]),
            icon: (
              <span
                className="finance-preview-icon"
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 12,
                  background: "var(--accent-soft)",
                  fontSize: 20,
                }}
              >
                {currencyNames[i][2]}
              </span>
            ),
            trailing: <span className="finance-currency-symbol">{c.code}</span>,
          })),
          ...(!currency && values.color
            ? [{ value: values.color, label: values.color }]
            : []),
        ]}
      />
      <label className="finance-label" htmlFor="account-balance">
        {editing
          ? tr("Saldo disponible", "Available balance")
          : tr("Saldo inicial", "Opening balance")}
      </label>
      <div className="finance-balance-input">
        <button
          type="button"
          disabled={editing}
          aria-label={
            negative
              ? tr("Cambiar a positivo", "Make positive")
              : tr("Cambiar a negativo", "Make negative")
          }
          className={negative ? "is-negative" : ""}
          onClick={() => setNegative(!negative)}
        >
          {negative ? "−" : "+"}
        </button>
        <span>{symbol}</span>
        <input
          id="account-balance"
          type="number"
          inputMode="decimal"
          min="0"
          step="0.01"
          value={balance}
          readOnly={editing}
          onChange={(e) => setBalance(e.target.value)}
          placeholder="0"
        />
      </div>
      <label className="finance-favorite">
        <span
          className="finance-preview-icon"
          style={{
            width: 36,
            height: 36,
            borderRadius: 12,
            color: "var(--accent)",
            background: "var(--accent-soft)",
          }}
        >
          <Star
            size={18}
            fill={values.fav === "true" ? "currentColor" : "none"}
          />
        </span>
        <span className="finance-grow">
          {tr("Fijar como favorita", "Pin as favorite")}
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={values.fav === "true"}
          onChange={(e) => change("fav", String(e.target.checked))}
        />
      </label>
    </FinanceForm>
  );
}
