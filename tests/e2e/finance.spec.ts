import { test, expect } from "@playwright/test";
import { ready, setup, profileA } from "./fixtures";

test("finance back buttons return to the previous view and direct links fall back to home", async ({
  page,
}) => {
  const { errors } = await setup(page);
  for (const path of [
    "/cuentas",
    "/categorias",
    "/presupuestos",
    "/recurrentes",
  ]) {
    await ready(page, "/movimientos");
    const menu = page.getByRole("button", { name: "Abrir menú", exact: true });
    if (await menu.isVisible()) await menu.click();
    await page.locator(`.sidebar a[href="${path}"]`).click();
    await expect(page).toHaveURL(path);
    await page.getByRole("button", { name: "Volver", exact: true }).click();
    await expect(page).toHaveURL("/movimientos");
    await ready(page, path);
    await page.getByRole("button", { name: "Volver", exact: true }).click();
    await expect(page).toHaveURL("/");
  }
  expect(errors).toEqual([]);
});

test("account preview and saved credit balance follow currency, color and nickname", async ({
  page,
}, testInfo) => {
  const { calls, errors } = await setup(page);
  await ready(page, "/cuentas");
  await page
    .getByRole("button", { name: "Agregar cuenta", exact: true })
    .click();
  const form = page.getByRole("dialog", { name: "Nueva cuenta", exact: true });
  await form.getByLabel("Nombre", { exact: true }).fill("Tarjeta de viaje");
  await form.getByLabel("Apodo (opcional)").fill("Vacaciones");
  await form.getByLabel("Últimos 4 dígitos (opcional)").fill("1a23");
  await expect(form.getByLabel("Últimos 4 dígitos (opcional)")).toHaveValue(
    "123",
  );
  await form
    .getByRole("button", { name: "Tarjeta crédito", exact: true })
    .click();
  await form.getByLabel("Saldo inicial").fill("250.50");
  await form.getByRole("button", { name: "Moneda", exact: true }).click();
  const picker = page.getByRole("dialog", {
    name: "Elegí la moneda",
    exact: true,
  });
  await picker.getByRole("button", { name: /Dólares/ }).click();
  await expect(picker).toHaveCount(0);
  await expect(
    form.getByRole("button", { name: "Moneda", exact: true }),
  ).toBeFocused();
  await form
    .getByRole("button", { name: "Color #6A5590", exact: true })
    .click();
  await form.getByRole("switch", { name: "Fijar como favorita" }).check();
  await expect(form.locator(".finance-account-preview")).toContainText(
    "Vacaciones",
  );
  await expect(form.locator(".finance-account-preview")).toContainText(
    "−$250,5",
  );
  await form
    .locator(".finance-sheet-body")
    .evaluate((el) => (el.scrollTop = 0));
  await page.screenshot({ path: testInfo.outputPath("account-form.png") });
  expect(await form.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  await form
    .getByRole("button", { name: "Agregar cuenta", exact: true })
    .click();
  await expect(form).toHaveCount(0);
  const created = calls.find(
    (c) => c.path === "cuentas" && c.method === "POST",
  );
  expect(created?.body).toMatchObject({
    nombre: "Tarjeta de viaje",
    alias: "Vacaciones",
    digits: "123",
    icono: "credit",
    saldo: "-250.50",
    color: "USD",
    hex_color: "#6A5590",
    fav: true,
  });
  expect(created?.headers["x-profile-id"]).toBe(profileA);
  await page
    .locator(".finance-row")
    .filter({ hasText: "Vacaciones" })
    .first()
    .click();
  const edit = page.getByRole("dialog", { name: "Editar cuenta", exact: true });
  await expect(edit.getByLabel("Saldo disponible")).toHaveAttribute(
    "readonly",
    "",
  );
  await edit
    .getByRole("button", { name: "Archivar cuenta", exact: true })
    .click();
  await edit
    .getByRole("button", { name: "Guardar cambios", exact: true })
    .click();
  await expect(edit).toHaveCount(0);
  const update = calls.find(
    (c) => c.path === "cuentas/new-cuentas" && c.method === "PATCH",
  );
  expect(update?.body).toMatchObject({
    archivada: true,
    color: "USD",
    hex_color: "#6A5590",
  });
  expect(update?.body).not.toHaveProperty("saldo");
  await page.getByRole("button", { name: /Archivadas · 1/ }).click();
  await expect(
    page.getByRole("heading", { name: "Vacaciones", exact: true }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test("budget form links account currency, checks available funds and saves its selected icon", async ({
  page,
}, testInfo) => {
  const { calls, errors } = await setup(page);
  await ready(page, "/presupuestos");
  await page.locator(".finance-budget-card").click();
  const form = page.getByRole("dialog", {
    name: "Editar presupuesto",
    exact: true,
  });
  await expect(
    form.getByRole("button", { name: "Moneda", exact: true }),
  ).toBeDisabled();
  await expect(form.getByText("Disponible en Banco principal")).toBeVisible();
  await form.getByLabel("Monto del presupuesto").fill("200000");
  await form
    .getByRole("button", { name: "Guardar cambios", exact: true })
    .click();
  await expect(form.getByRole("alert")).toContainText(
    "no puede superar el disponible",
  );
  expect(
    calls.filter(
      (c) => c.path === "presupuestos/budget1" && c.method === "PATCH",
    ),
  ).toHaveLength(0);
  await form
    .getByRole("button", { name: "Icono del presupuesto", exact: true })
    .click();
  await page
    .getByRole("dialog", { name: "Seleccionar icono", exact: true })
    .getByRole("button", { name: "Transporte", exact: true })
    .click();
  await form.getByLabel("Monto del presupuesto").fill("25000");
  await page.screenshot({ path: testInfo.outputPath("budget-form.png") });
  await form
    .getByRole("button", { name: "Guardar cambios", exact: true })
    .click();
  await expect(form).toHaveCount(0);
  expect(
    calls.find((c) => c.path === "presupuestos/budget1" && c.method === "PATCH")
      ?.body,
  ).toMatchObject({
    categoria_id: "cat1",
    moneda_id: "crc1",
    monto: "25000",
    icono: "car",
  });
  expect(errors).toEqual([]);
});

test("recurring plans use the selected account currency and only its categories", async ({
  page,
}, testInfo) => {
  const { calls, errors } = await setup(page);
  await page.route("**/api/v1/cuentas?*", async (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    await route.fulfill({
      json: {
        cuentas: [
          {
            id: "1",
            nombre: "Banco principal",
            color: "CRC",
            saldo: "100000",
            icono: "bank",
            archivada: false,
          },
          {
            id: "2",
            nombre: "Dólares",
            color: "USD",
            saldo: "1000",
            icono: "bank",
            archivada: false,
          },
        ],
      },
    });
  });
  await ready(page, "/recurrentes");
  await page.getByRole("button", { name: "Nuevo plan", exact: true }).click();
  const form = page.getByRole("dialog", { name: "Nuevo plan", exact: true });
  await form.getByRole("button", { name: "Comida", exact: true }).click();
  await form
    .getByRole("button", { name: "Dólares · USD", exact: true })
    .click();
  await expect(
    form.getByRole("button", { name: "Comida", exact: true }),
  ).toHaveCount(0);
  await expect(
    form.getByRole("button", { name: "Sin categoría", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(form.getByText("Moneda: Dólar", { exact: true })).toBeVisible();
  await form.getByRole("button", { name: "Cuotas", exact: true }).click();
  await expect(
    form.getByRole("group", { name: "Frecuencia", exact: true }),
  ).toHaveCount(0);
  await form.getByLabel("Nombre del plan").fill("Viaje");
  await form.getByLabel("Monto de cada pago").fill("50");
  await form.getByLabel("Número de cuotas").fill("6");
  await page.screenshot({ path: testInfo.outputPath("recurring-form.png") });
  await form.getByRole("button", { name: "Guardar plan", exact: true }).click();
  await expect(form).toHaveCount(0);
  expect(
    calls.find((c) => c.path === "planes-recurrentes" && c.method === "POST")
      ?.body,
  ).toMatchObject({
    name: "Viaje",
    kind: "installments",
    frequency: "monthly",
    currencyId: "usd1",
    accountId: "2",
    categoryId: null,
    totalInstallments: 6,
  });
  expect(errors).toEqual([]);
});

test("installment plans start from previously paid installments without creating past expenses", async ({ page }) => {
  const { calls, errors } = await setup(page);
  await ready(page, "/recurrentes");
  await page.getByRole("button", { name: "Nuevo plan", exact: true }).click();
  const form = page.getByRole("dialog", { name: "Nuevo plan", exact: true });
  await form.getByRole("button", { name: "Cuotas", exact: true }).click();
  await form.getByLabel("Nombre del plan").fill("Computadora existente");
  await form.getByLabel("Monto de cada pago").fill("25000");
  await form.getByLabel("Próximo vencimiento", { exact: true }).fill("31/01/2026");
  await form.getByLabel("Número de cuotas").fill("12");
  const paid = form.getByLabel("Cuotas ya pagadas");
  await expect(paid).toHaveValue("0");
  for (const invalid of ["13", "-1", "1.5"]) {
    await paid.fill(invalid);
    await form.getByRole("button", { name: "Guardar plan", exact: true }).click();
    expect(calls.filter((c) => c.path === "planes-recurrentes" && c.method === "POST")).toHaveLength(0);
  }
  await paid.fill("3");
  await form.getByRole("button", { name: "Guardar plan", exact: true }).click();
  await expect(form).toHaveCount(0);
  const created = calls.find((c) => c.path === "planes-recurrentes" && c.method === "POST");
  expect(created?.body).toMatchObject({ paidCount: 3, totalInstallments: 12, nextDueDate: "2026-01-31", amount: "25000" });
  expect(calls.filter((c) => c.path === "movimientos" && c.method === "POST")).toHaveLength(0);
  const row = page.locator(".finance-plan-row").filter({ hasText: "Computadora existente" });
  await expect(row).toContainText("3/12");
  await expect(row).toContainText("2026-01-31");
  await row.click();
  const edit = page.getByRole("dialog", { name: "Detalle del plan", exact: true });
  await expect(edit.getByLabel("Cuotas ya pagadas")).toHaveCount(0);
  await edit.getByRole("button", { name: "Guardar cambios", exact: true }).click();
  await expect(edit).toHaveCount(0);
  const updated = calls.find((c) => c.path === "planes-recurrentes/new-planes-recurrentes" && c.method === "PATCH");
  expect(updated?.body).not.toHaveProperty("paidCount");
  await expect(row).toContainText("3/12");
  expect(errors).toEqual([]);
});

test("installment calendar shows paid and pending dates and refreshes payment progress", async ({ page }, testInfo) => {
  const { calls, errors } = await setup(page);
  await ready(page, "/recurrentes");
  await page.getByRole("button", { name: "Nuevo plan", exact: true }).click();
  const form = page.getByRole("dialog", { name: "Nuevo plan", exact: true });
  await form.getByRole("button", { name: "Cuotas", exact: true }).click();
  await form.getByLabel("Nombre del plan").fill("Calendario computadora");
  await form.getByLabel("Monto de cada pago").fill("25000");
  await form.getByLabel("Próximo vencimiento", { exact: true }).fill("31/01/2027");
  await form.getByLabel("Número de cuotas").fill("6");
  await form.getByLabel("Cuotas ya pagadas").fill("3");
  await form.getByRole("button", { name: "Guardar plan", exact: true }).click();
  await expect(form).toHaveCount(0);
  const calendar = page.getByRole("region", { name: "Calendario de cuotas", exact: true });
  await expect(calendar.getByRole("progressbar")).toHaveAttribute("value", "3");
  await expect(calendar.locator(".installment-summary")).toContainText("31 mar 2027");
  const entries = calendar.locator(".installment-entry");
  await expect(entries).toHaveCount(6);
  await expect(calendar.getByText("Pagada antes de registrar el plan", { exact: true })).toHaveCount(3);
  const filters = calendar.getByRole("group", { name: "Filtrar cuotas" });
  await filters.getByRole("button", { name: "Pendientes", exact: true }).click();
  await expect(entries).toHaveCount(3);
  await filters.getByRole("button", { name: "Pagadas", exact: true }).click();
  await expect(entries).toHaveCount(3);
  await filters.getByRole("button", { name: "Todas", exact: true }).click();
  await calendar.locator(".rdp-day:not(.rdp-outside) .rdp-day_button").filter({ hasText: /^31$/ }).click();
  await expect(entries).toHaveCount(1);
  await expect(entries.first()).toContainText("Cuota 4/6");
  await calendar.getByRole("button", { name: "Ver todas las fechas" }).click();
  await expect(entries).toHaveCount(6);
  await page.screenshot({ path: testInfo.outputPath("installment-calendar-light.png"), fullPage: true });
  await calendar.getByRole("button", { name: "Abrir plan" }).click();
  const details = page.getByRole("dialog", { name: "Detalle del plan", exact: true });
  await details.getByRole("button", { name: "Registrar pago", exact: true }).click();
  await details.getByRole("button", { name: "Registrar pago", exact: true }).click();
  await expect(details.locator(".finance-plan-details")).toContainText("2027-02-28");
  await details.getByRole("button", { name: "Cerrar", exact: true }).click();
  await expect(calendar.getByRole("progressbar")).toHaveAttribute("value", "4");
  await expect(calendar.getByText("Pagada antes de registrar el plan", { exact: true })).toHaveCount(3);
  await expect(entries.filter({ hasText: "Cuota 4/6" })).toContainText("Pago registrado");
  await filters.getByRole("button", { name: "Pendientes", exact: true }).click();
  await expect(entries).toHaveCount(2);
  await page.getByRole("button", { name: "Cambiar tema", exact: true }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath("installment-calendar-dark.png"), fullPage: true });
  expect(calls.filter((call) => call.path.endsWith("/pagos") && call.method === "POST")).toHaveLength(1);
  expect(errors).toEqual([]);
});

test("finance views and sheets fit both themes without horizontal scrolling", async ({
  page,
}, testInfo) => {
  const { errors } = await setup(page);
  for (const theme of ["light", "dark"]) {
    await ready(page, "/cuentas");
    if ((await page.locator("html").getAttribute("data-theme")) !== theme)
      await page
        .getByRole("button", { name: "Cambiar tema", exact: true })
        .click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    for (const [path, row] of [
      ["/cuentas", ".finance-row"],
      ["/categorias", ".finance-row"],
      ["/presupuestos", ".finance-budget-card"],
      ["/recurrentes", ".finance-plan-row"],
    ]) {
      await ready(page, path);
      await expect(page.locator(row).first()).toBeVisible();
      expect(await page.evaluate(() => innerWidth)).toBe(
        page.viewportSize()!.width,
      );
      await page.screenshot({
        path: testInfo.outputPath(`${path.slice(1)}-${theme}.png`),
      });
      await page.locator(row).first().click();
      const dialog = page.locator("dialog[open]");
      await expect(dialog).toBeVisible();
      expect(
        await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
      ).toBe(true);
      await page.screenshot({
        path: testInfo.outputPath(`${path.slice(1)}-edit-${theme}.png`),
      });
      await dialog.getByRole("button", { name: "Cerrar", exact: true }).click();
    }
  }
  expect(errors).toEqual([]);
});
