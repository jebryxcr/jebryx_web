import { useState } from "react";
import { ChevronDown, Pencil, Star } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { listCuentas, deleteCuenta, type Cuenta } from "@/lib/api/cuentas";
import {
  listCategorias,
  deleteCategoria,
  type Categoria,
} from "@/lib/api/categorias";
import {
  listPresupuestos,
  deletePresupuesto,
  type Presupuesto,
} from "@/lib/api/presupuestos";
import {
  localDate,
  useCredentials,
  useProfileQuery,
  useRefresh,
  useText,
} from "@/lib/hooks";
import { Button, ErrorBox, Loading, useToast } from "@/components/ui";
import Editor, { type EditorKind } from "@/components/Editors";
import { useConfirm } from "@/components/Confirmation";
import {
  ACCOUNT_TYPES,
  AddResource,
  FinanceHeader,
  financeMoney,
  PreviewIcon,
  tint,
  tone,
} from "@/components/finance/FinanceUI";

export default function Catalogs({
  kind,
}: {
  kind: "cuentas" | "categorias" | "presupuestos";
}) {
  const tr = useText();
  const navigate = useNavigate();
  const { token, profileId } = useCredentials();
  const refresh = useRefresh();
  const toast = useToast();
  const confirm = useConfirm();
  const [editor, setEditor] = useState<{
    kind: EditorKind;
    record?: Cuenta | Categoria | Presupuesto;
  } | null>(null);
  const [archivedOpen, setArchivedOpen] = useState(false);
  const accounts = useProfileQuery(["cuentas", "all"], (t, p) =>
    listCuentas(t, p, { archivada: "all" }),
  );
  const categories = useProfileQuery(["categorias"], listCategorias);
  const budgets = useProfileQuery(["presupuestos"], listPresupuestos);
  const query =
    kind === "cuentas"
      ? accounts
      : kind === "categorias"
        ? categories
        : budgets;
  const accountList = accounts.data?.cuentas || [];
  const categoryList = [...(categories.data?.categorias || [])].sort((a, b) =>
    a.nombre.localeCompare(b.nombre),
  );
  const budgetList = [...(budgets.data?.presupuestos || [])].sort((a, b) =>
    (a.categoria?.nombre || "").localeCompare(b.categoria?.nombre || ""),
  );
  const activeAccounts = accountList.filter((a) => !a.archivada);
  const archived = accountList.filter((a) => a.archivada);
  const hasAccounts = activeAccounts.length > 0;
  const hasBudgetCategories = categoryList.some(
    (c) => !budgetList.some((b) => b.categoria_id === c.id),
  );
  const openCreate = () => {
    if (kind === "categorias" && !hasAccounts) {
      navigate("/cuentas");
      return;
    }
    setEditor({ kind });
  };
  const remove = async (id: string) => {
    if (
      !(await confirm({
        title:
          kind === "cuentas"
            ? tr("Eliminar cuenta", "Delete account")
            : kind === "categorias"
              ? tr("Eliminar categoría", "Delete category")
              : tr("Eliminar presupuesto", "Delete budget"),
        message: tr(
          "¿Eliminar este registro? Esta acción no se puede deshacer.",
          "Delete this record? This cannot be undone.",
        ),
      }))
    )
      return;
    await (
      kind === "cuentas"
        ? deleteCuenta
        : kind === "categorias"
          ? deleteCategoria
          : deletePresupuesto
    )(token, profileId, id);
    await refresh();
    setEditor(null);
    toast(tr("Registro eliminado", "Record deleted"));
  };
  const renderAccount = (a: Cuenta) => {
    const type =
      ACCOUNT_TYPES.find((t) => t.id === a.icono) || ACCOUNT_TYPES[0];
    const color = a.hex_color || type.color;
    const name = a.alias || a.nombre;
    const subtitle = [
      a.digits ? `•• ${a.digits}` : null,
      tr(type.es, type.en),
      a.last_movement_at
        ? localDate(a.last_movement_at)
        : tr("Sin movimientos", "No transactions"),
    ]
      .filter(Boolean)
      .join(" · ");
    return (
      <button
        type="button"
        className={`finance-row ${a.archivada ? "archived" : ""}`}
        key={a.id}
        onClick={() => setEditor({ kind: "cuentas", record: a })}
      >
        <span className="finance-initial" style={tint(color)}>
          {name.trim()[0]?.toUpperCase() || "?"}
        </span>
        <span className="finance-grow">
          <span className="finance-name">
            <h3>{name}</h3>
            {a.fav && <Star size={13} fill="currentColor" />}
          </span>
          <small>{subtitle}</small>
        </span>
        <span
          className={`finance-balance ${Number(a.saldo) < 0 ? "negative" : ""}`}
        >
          {financeMoney(a.saldo, a.color || "CRC")}
          {a.color && a.color !== "CRC" && <small>{a.color}</small>}
        </span>
      </button>
    );
  };
  const groups = [
    {
      key: "fav",
      label: tr("Favoritas", "Favorites"),
      items: activeAccounts.filter((a) => a.fav),
    },
    ...[
      ["bank", "Cuentas bancarias", "Bank accounts"],
      ["credit", "Tarjetas", "Cards"],
      ["wallet", "Efectivo", "Cash"],
      ["savings", "Ahorros", "Savings"],
    ].map(([id, es, en]) => ({
      key: id,
      label: tr(es, en),
      items: activeAccounts.filter(
        (a) =>
          (ACCOUNT_TYPES.some((type) => type.id === a.icono)
            ? a.icono
            : "bank") === id,
      ),
    })),
  ];
  const title =
    kind === "cuentas"
      ? tr("Cuentas", "Accounts")
      : kind === "categorias"
        ? tr("Categorías", "Categories")
        : tr("Presupuestos", "Budgets");
  const empty = (name: string, copy: string) => (
    <div className="finance-empty">
      <h3>{name}</h3>
      <p>{copy}</p>
    </div>
  );
  return (
    <div className={`finance-page ${kind === "cuentas" ? "account-page" : ""}`}>
      <FinanceHeader title={title} simple={kind === "cuentas"} />
      {query.isPending || (kind !== "cuentas" && accounts.isPending) ? (
        <Loading />
      ) : query.error || (kind !== "cuentas" && accounts.error) ? (
        <ErrorBox
          error={query.error || accounts.error}
          retry={() => {
            void query.refetch();
            void accounts.refetch();
          }}
        />
      ) : (
        <>
          {kind === "cuentas" && (
            <>
              {accountList.length === 0 &&
                empty(
                  tr("No hay cuentas", "No accounts yet"),
                  tr(
                    "Agrega tu primera cuenta para comenzar a registrar movimientos.",
                    "Add your first account to start recording transactions.",
                  ),
                )}
              {groups
                .filter((g) => g.items.length)
                .map((g) => (
                  <section key={g.key}>
                    <h2 className="finance-section-label">{g.label}</h2>
                    <div className="finance-list">
                      {g.items.map(renderAccount)}
                    </div>
                  </section>
                ))}
              {archived.length > 0 && (
                <>
                  <button
                    type="button"
                    className="finance-archived-toggle"
                    aria-expanded={archivedOpen}
                    onClick={() => setArchivedOpen(!archivedOpen)}
                  >
                    {tr("Archivadas", "Archived")} · {archived.length}
                    <ChevronDown
                      size={18}
                      style={{
                        transform: archivedOpen ? "rotate(180deg)" : undefined,
                      }}
                    />
                  </button>
                  {archivedOpen && (
                    <div className="finance-list">
                      {archived.map(renderAccount)}
                    </div>
                  )}
                </>
              )}
            </>
          )}
          {kind === "categorias" && (
            <>
              {!hasAccounts && (
                <div className="finance-empty">
                  <h3>
                    {tr("Primero crea una cuenta", "Create an account first")}
                  </h3>
                  <p>
                    {tr(
                      "Cada categoría debe quedar asociada a una cuenta. Antes de crear o editar categorías, agrega al menos una cuenta.",
                      "Every category belongs to an account. Add an account before creating or editing categories.",
                    )}
                  </p>
                  <Button onClick={() => navigate("/cuentas")}>
                    {tr("Ir a crear cuenta", "Create an account")}
                  </Button>
                </div>
              )}
              {categoryList.length === 0 ? (
                empty(
                  tr("No hay categorías", "No categories yet"),
                  tr(
                    "Agrega tu primera categoría para clasificar movimientos.",
                    "Add your first category to organize transactions.",
                  ),
                )
              ) : (
                <div className="finance-list">
                  {categoryList.map((c) => (
                    <button
                      type="button"
                      className="finance-row"
                      key={c.id}
                      onClick={() =>
                        hasAccounts
                          ? setEditor({ kind, record: c })
                          : navigate("/cuentas")
                      }
                    >
                      <PreviewIcon
                        color={c.color || undefined}
                        icon={c.icono}
                      />
                      <span className="finance-grow">
                        <h3>{c.nombre}</h3>
                        <small>
                          {accountList.find((a) => a.id === c.cuenta_id)
                            ?.nombre ||
                            c.cuenta?.nombre ||
                            tr("Sin cuenta vinculada", "No linked account")}
                        </small>
                      </span>
                      <Pencil size={17} color="var(--muted)" />
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
          {kind === "presupuestos" &&
            (budgetList.length === 0 ? (
              empty(
                tr("No hay presupuestos", "No budgets yet"),
                tr(
                  "Crea tu primer presupuesto para empezar a seguir límites por categoría.",
                  "Create your first budget to track category limits.",
                ),
              )
            ) : (
              <div className="finance-list">
                {budgetList.map((b) => {
                  const category = categoryList.find(
                    (c) => c.id === b.categoria_id,
                  );
                  const color = category?.color || "#0F6E56";
                  const pct =
                    b.porcentaje_usado ??
                    (Number(b.gastado || 0) / (Number(b.monto) || 1)) * 100;
                  return (
                    <button
                      type="button"
                      className="finance-budget-card"
                      key={b.id}
                      style={tone(pct > 100 ? "#C2453F" : color)}
                      onClick={() => setEditor({ kind, record: b })}
                    >
                      <div className="finance-budget-heading">
                        <PreviewIcon
                          color={color}
                          icon={b.icono || category?.icono}
                          size={28}
                        />
                        <h3>
                          {category?.nombre || b.categoria?.nombre || "—"}
                        </h3>
                        <strong>{Math.round(pct)}%</strong>
                        <Pencil size={16} />
                      </div>
                      <div
                        className="finance-progress"
                        role="progressbar"
                        aria-label={tr("Presupuesto usado", "Budget used")}
                        aria-valuenow={Math.round(pct)}
                        aria-valuemin={0}
                        aria-valuemax={Math.max(100, Math.round(pct))}
                      >
                        <span
                          style={{
                            width: `${Math.min(100, Math.max(0, pct))}%`,
                          }}
                        />
                      </div>
                      <div className="finance-budget-footer">
                        <span>
                          {financeMoney(b.gastado, b.moneda?.simbolo || "")}{" "}
                          {tr("gastado", "spent")}
                        </span>
                        <span>
                          {tr("de", "of")}{" "}
                          {financeMoney(b.monto, b.moneda?.simbolo || "")}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            ))}
        </>
      )}
      <div className={kind === "cuentas" ? "" : "finance-sticky-add"}>
        <AddResource
          onClick={openCreate}
          solid={kind === "categorias"}
          disabled={
            query.isPending ||
            !!query.error ||
            (kind === "presupuestos" &&
              (categories.isPending ||
                !!categories.error ||
                !hasBudgetCategories))
          }
        >
          {kind === "cuentas"
            ? tr("Agregar cuenta", "Add account")
            : kind === "categorias"
              ? hasAccounts
                ? tr("Agregar categoría", "Add category")
                : tr("Ir a crear cuenta", "Create an account")
              : tr("Crear presupuesto", "Create budget")}
        </AddResource>
      </div>
      {editor && (
        <Editor
          {...editor}
          close={() => setEditor(null)}
          onDelete={editor.record ? () => remove(editor.record!.id) : undefined}
        />
      )}
    </div>
  );
}
