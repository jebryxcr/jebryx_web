import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type ReactNode,
} from "react";
import { ArrowLeft, Check, ChevronDown, Plus, Trash2 } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useText } from "@/lib/hooks";
import { Button, ErrorBox, Modal } from "../ui";
import { FinancialIcon } from "../FinancialIcon";
import { ACCOUNT_CURRENCIES } from "@/lib/currency";
import "@/finance.css";

export type Values = Record<string, string>;
export const CATEGORY_COLORS = [
  "#0F6E56",
  "#3E6BB8",
  "#B5740F",
  "#8A4FBF",
  "#C04A43",
  "#2D7D9A",
];
export const ACCOUNT_COLORS = [
  "#0F6E56",
  "#3E6BB8",
  "#B5740F",
  "#6A5590",
  "#C2453F",
  "#2A8C8C",
  "#B0446B",
  "#4A7A2A",
];
export const ICONS = [
  ["utensils", "Comida", "Food"],
  ["home", "Casa", "Home"],
  ["car", "Transporte", "Transport"],
  ["heart-pulse", "Salud", "Health"],
  ["briefcase-business", "Trabajo", "Work"],
  ["plane", "Viaje", "Travel"],
  ["shirt", "Ropa", "Clothing"],
  ["dumbbell", "Gym", "Gym"],
  ["graduation-cap", "Estudio", "Education"],
  ["shopping-cart", "Compras", "Shopping"],
  ["coffee", "Café", "Coffee"],
  ["gamepad-2", "Juegos", "Games"],
  ["gift", "Regalos", "Gifts"],
  ["banknote", "Efectivo", "Cash"],
  ["credit-card", "Tarjeta", "Card"],
  ["landmark", "Banco", "Bank"],
  ["smartphone", "Teléfono", "Phone"],
  ["receipt", "Recibos", "Receipts"],
  ["more-horizontal", "Otros", "Other"],
];
export const ACCOUNT_TYPES = [
  {
    id: "bank",
    es: "Cuenta bancaria",
    en: "Bank account",
    color: "#0F6E56",
    dark: "#0b5540",
  },
  {
    id: "wallet",
    es: "Billetera",
    en: "Wallet",
    color: "#C08A34",
    dark: "#8f6220",
  },
  {
    id: "credit",
    es: "Tarjeta crédito",
    en: "Credit card",
    color: "#4368A0",
    dark: "#2b4a78",
  },
  {
    id: "savings",
    es: "Cuenta de ahorro",
    en: "Savings account",
    color: "#6A5590",
    dark: "#47376b",
  },
];
export const tint = (color: string) => ({
  color,
  backgroundColor: `${color}20`,
});
export const tone = (color: string) =>
  ({ "--item-color": color }) as CSSProperties;
export function financeMoney(
  value: string | number | null | undefined,
  currency = "CRC",
  decimals = false,
) {
  const symbol =
    ACCOUNT_CURRENCIES.find((c) => c.code === currency)?.symbol || currency;
  const amount = Number(value || 0);
  return `${amount < 0 ? "−" : ""}${symbol}${Math.abs(amount).toLocaleString(document.documentElement.lang === "en" ? "en-US" : "es-CR", { minimumFractionDigits: decimals ? 2 : 0, maximumFractionDigits: 2 })}`;
}

export function FinanceHeader({
  title,
  simple = false,
}: {
  title: string;
  simple?: boolean;
}) {
  const navigate = useNavigate();
  const tr = useText();
  return (
    <header className={`finance-header ${simple ? "simple" : ""}`}>
      <button
        type="button"
        aria-label={tr("Volver", "Go back")}
        onClick={() => {
          if (window.history.state?.idx > 0) navigate(-1);
          else navigate("/", { replace: true });
        }}
      >
        <ArrowLeft size={simple ? 24 : 20} />
      </button>
      <h1>{title}</h1>
    </header>
  );
}

export function AddResource({
  children,
  onClick,
  solid = false,
  disabled = false,
}: {
  children: ReactNode;
  onClick: () => void;
  solid?: boolean;
  disabled?: boolean;
}) {
  return (
    <Button
      className={`finance-add ${solid ? "solid" : ""}`}
      onClick={onClick}
      disabled={disabled}
    >
      <Plus size={20} />
      {children}
    </Button>
  );
}

export function FinanceSheet({
  title,
  close,
  children,
  className = "",
  icon,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  className?: string;
  icon?: ReactNode;
}) {
  return (
    <Modal
      title={title}
      close={close}
      className={`finance-sheet ${className}`}
      icon={icon}
    >
      {children}
    </Modal>
  );
}

export function PreviewIcon({
  color = "#0F6E56",
  icon,
  size = 48,
}: {
  color?: string;
  icon?: string | null;
  size?: number;
}) {
  return (
    <span
      className="finance-preview-icon"
      style={{
        ...tint(color),
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.32),
      }}
    >
      <FinancialIcon name={icon} size={Math.round(size * 0.44)} />
    </span>
  );
}

export function Picker({
  label,
  title,
  description,
  value,
  options,
  onChange,
  disabled = false,
}: {
  label: string;
  title?: string;
  description?: string;
  value: string;
  options: {
    value: string;
    label: string;
    subtitle?: string;
    icon?: ReactNode;
    trailing?: ReactNode;
  }[];
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.value === value);
  return (
    <div className="finance-picker-field">
      <span className="finance-label">{label}</span>
      <button
        type="button"
        className="finance-picker"
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen(true)}
      >
        {selected?.icon}
        <span className="finance-grow">
          <strong>{selected?.label || title || label}</strong>
          {description && <small>{description}</small>}
        </span>
        {selected?.trailing}
        {!disabled && <ChevronDown size={18} />}
      </button>
      {open && (
        <FinanceSheet
          title={title || label}
          close={() => setOpen(false)}
          className="finance-picker-sheet"
        >
          <div className="finance-sheet-body">
            {options.length === 0 && (
              <p className="finance-muted">{description}</p>
            )}
            {options.map((o) => (
              <button
                type="button"
                className={`finance-option ${o.value === value ? "selected" : ""}`}
                key={o.value}
                aria-pressed={o.value === value}
                onClick={() => {
                  onChange(o.value);
                  setOpen(false);
                }}
              >
                {o.icon}
                <span className="finance-grow">
                  <strong>{o.label}</strong>
                  {o.subtitle && <small>{o.subtitle}</small>}
                </span>
                {o.trailing}
                {o.value === value && <Check size={20} />}
              </button>
            ))}
          </div>
        </FinanceSheet>
      )}
    </div>
  );
}

export function IconGrid({
  value,
  onChange,
  color,
  compact = false,
}: {
  value: string;
  onChange: (key: string) => void;
  color: string;
  compact?: boolean;
}) {
  const [expanded, setExpanded] = useState(
    !compact || ICONS.findIndex(([key]) => key === value) >= 9,
  );
  const tr = useText();
  return (
    <>
      <div className="finance-icon-grid" style={tone(color)}>
        {(expanded ? ICONS : ICONS.slice(0, 9)).map(([key, es, en]) => (
          <button
            type="button"
            key={key}
            aria-label={tr(es, en)}
            aria-pressed={value === key}
            onClick={() => onChange(key)}
            className={value === key ? "selected" : ""}
          >
            <FinancialIcon name={key} size={21} />
          </button>
        ))}
      </div>
      {compact && (
        <button
          type="button"
          className="finance-more"
          onClick={() => setExpanded(!expanded)}
        >
          {expanded
            ? tr("Ver menos iconos", "Show fewer icons")
            : tr("Ver más iconos", "Show more icons")}
        </button>
      )}
    </>
  );
}

export function ColorPalette({
  colors,
  value,
  onChange,
  custom = false,
}: {
  colors: string[];
  value: string;
  onChange: (color: string) => void;
  custom?: boolean;
}) {
  const tr = useText();
  return (
    <div className="finance-colors">
      {colors.map((color) => (
        <button
          type="button"
          key={color}
          className={value.toUpperCase() === color ? "selected" : ""}
          style={tone(color)}
          aria-label={`${tr("Color", "Color")} ${color}`}
          aria-pressed={value.toUpperCase() === color}
          onClick={() =>
            onChange(value.toUpperCase() === color && !custom ? "" : color)
          }
        >
          <span />
        </button>
      ))}
      {custom && (
        <label
          className="finance-custom-color"
          title={tr("Color personalizado", "Custom color")}
        >
          <Plus size={18} />
          <input
            type="color"
            aria-label={tr("Color personalizado", "Custom color")}
            value={value}
            onChange={(e) => onChange(e.target.value)}
          />
        </label>
      )}
    </div>
  );
}

export function FinanceForm({
  children,
  onSave,
  label,
  onDelete,
  afterActions,
  disabled = false,
}: {
  children: ReactNode;
  onSave: () => Promise<void>;
  label: string;
  onDelete?: () => Promise<void>;
  afterActions?: ReactNode;
  disabled?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [error, setError] = useState<unknown>(null);
  const tr = useText();
  const errorRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (error != null) {
      errorRef.current?.scrollIntoView({ block: "nearest" });
      errorRef.current?.focus({ preventScroll: true });
    }
  }, [error]);
  const run = async (fn: () => Promise<void>, showBusy = true) => {
    if (pending.current || disabled) return;
    pending.current = true;
    if (showBusy) setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(err);
    } finally {
      pending.current = false;
      if (showBusy) setBusy(false);
    }
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void run(onSave);
  };
  return (
    <form className="finance-form finance-sheet-body" onSubmit={submit}>
      <fieldset disabled={busy || disabled}>
        {children}
        {error != null && <div ref={errorRef} tabIndex={-1}><ErrorBox error={error} /></div>}
        <div className="finance-form-actions">
          {onDelete && (
            <Button
              type="button"
              className="finance-delete"
              aria-label={tr("Eliminar", "Delete")}
              onClick={() => void run(onDelete, false)}
            >
              <Trash2 size={20} />
            </Button>
          )}
          <Button type="submit" busy={busy}>
            {label}
          </Button>
        </div>
        {afterActions}
      </fieldset>
    </form>
  );
}
