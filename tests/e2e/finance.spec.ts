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
  await row.locator("..").getByRole("button", { name: "Editar", exact: true }).click();
  const edit = page.getByRole("dialog", { name: "Editar plan", exact: true });
  await expect(edit.getByLabel("Cuotas ya pagadas")).toHaveValue("3");
  await edit.getByLabel("Nombre del plan").fill("Computadora corregida");
  await edit.getByLabel("Monto de cada pago").fill("26000");
  await edit.getByLabel("Número de cuotas").fill("8");
  await edit.getByLabel("Cuotas ya pagadas").fill("5");
  await edit.getByLabel("Próximo vencimiento", { exact: true }).fill("15/03/2027");
  await edit.getByRole("button", { name: "Guardar cambios", exact: true }).click();
  await expect(edit).toHaveCount(0);
  const updated = calls.find((c) => c.path === "planes-recurrentes/new-planes-recurrentes" && c.method === "PATCH");
  expect(updated?.body).toMatchObject({ paidCount: 5, totalInstallments: 8, name: "Computadora corregida", amount: "26000", nextDueDate: "2027-03-15" });
  const corrected = page.locator(".finance-plan-row").filter({ hasText: "Computadora corregida" });
  await expect(corrected).toContainText("5/8");
  await expect(corrected).toContainText("2027-03-15");
  await corrected.locator("..").getByRole("button", { name: "Editar", exact: true }).click();
  await expect(edit.getByLabel("Cuotas ya pagadas")).toHaveValue("5");
  await expect(edit.getByLabel("Monto de cada pago")).toHaveValue("26000");
  await edit.getByLabel("Cuotas ya pagadas").fill("2");
  await edit.getByRole("button", { name: "Guardar cambios", exact: true }).click();
  await expect(edit).toHaveCount(0);
  await expect(corrected).toContainText("2/8");
  await page.reload();
  const calendar = page.getByRole("region", { name: "Calendario de cuotas", exact: true });
  await expect(calendar.getByRole("progressbar", { name: "Progreso: Computadora corregida", exact: true })).toHaveAttribute("value", "2");
  await expect(calendar.locator(".installment-entry")).toHaveCount(1);
  await expect(calendar.locator(".installment-entry")).toContainText("Cuota 3/8");
  await calendar.locator(".rdp-button_previous").click();
  await expect(calendar.locator(".installment-entry")).toContainText("Cuota 2/8");
  await expect(calendar.getByText("Pagada antes de registrar el plan", { exact: true })).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("installment calendar shows paid and pending dates and refreshes payment progress", async ({ page }, testInfo) => {
  const { calls, errors } = await setup(page);
  await page.clock.setFixedTime(new Date("2026-12-27T12:00:00-06:00"));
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
  await expect(calendar.getByRole("combobox", { name: "Plan de cuotas" })).toHaveCount(0);
  await expect(calendar.locator(".installment-plan-name, .installment-summary")).toHaveCount(0);
  await expect(calendar.getByRole("progressbar", { name: "Progreso: Calendario computadora", exact: true })).toHaveAttribute("value", "3");
  const selectedCard = calendar.locator(".finance-plan-card").filter({ hasText: "Calendario computadora" });
  await expect(selectedCard.locator(".finance-plan-card-details")).toContainText("31 mar 2027");
  await expect(selectedCard.getByRole("button", { name: "Ver plan", exact: true })).toHaveClass(/icon-button/);
  await expect(selectedCard.getByRole("button", { name: "Editar", exact: true })).toHaveClass(/icon-button/);
  const entries = calendar.locator(".installment-entry");
  await expect(entries).toHaveCount(1);
  await expect(entries).toContainText("Cuota 4/6");
  await expect(calendar.locator(".installment-detail h3")).toContainText("enero 2027");
  const calendarBounds = await calendar.boundingBox();
  const monthBounds = await calendar.locator(".installment-month").boundingBox();
  const detailBounds = await calendar.locator(".installment-detail").boundingBox();
  const plansBounds = await calendar.locator(".installment-plans").boundingBox();
  const availableWidth = await page.locator(".main-content").evaluate((element) => {
    const style = getComputedStyle(element);
    return element.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
  });
  expect(Math.abs(calendarBounds!.width - availableWidth)).toBeLessThanOrEqual(1);
  if (page.viewportSize()!.width > 1200) {
    expect(monthBounds!.width).toBeGreaterThan(detailBounds!.width);
    expect(monthBounds!.width).toBeGreaterThan(plansBounds!.width);
    expect(monthBounds!.x + monthBounds!.width).toBeLessThan(detailBounds!.x);
    expect(detailBounds!.x + detailBounds!.width).toBeLessThan(plansBounds!.x);
    expect(Math.abs(monthBounds!.y - plansBounds!.y)).toBeLessThan(2);
  } else {
    expect(monthBounds!.width).toBeGreaterThan(calendarBounds!.width - 55);
    expect(detailBounds!.y).toBeGreaterThan(monthBounds!.y);
  }
  const filters = calendar.getByRole("group", { name: "Filtrar cuotas" });
  await filters.getByRole("button", { name: "Pendientes", exact: true }).click();
  await expect(entries).toHaveCount(1);
  await filters.getByRole("button", { name: "Pagadas", exact: true }).click();
  await expect(entries).toHaveCount(0);
  await filters.getByRole("button", { name: "Todas", exact: true }).click();
  await calendar.locator(".rdp-day:not(.rdp-outside) .rdp-day_button").filter({ hasText: /^31$/ }).click();
  await expect(entries).toHaveCount(1);
  await expect(entries.first()).toContainText("Cuota 4/6");
  await calendar.locator(".rdp-button_previous").click();
  await expect(calendar.getByRole("button", { name: "Ver todo el mes" })).toHaveCount(0);
  await expect(calendar.locator(".installment-detail h3")).toContainText("diciembre 2026");
  await expect(entries).toHaveCount(1);
  await expect(entries).toContainText("Cuota 3/6");
  await expect(calendar.getByText("Pagada antes de registrar el plan", { exact: true })).toHaveCount(1);
  await calendar.getByRole("button", { name: "Ir a hoy", exact: true }).click();
  const today = calendar.locator(".rdp-today:not(.rdp-outside) .rdp-day_button");
  await expect(today).toHaveText("27");
  await expect(today).toHaveAttribute("aria-label", /Hoy/);
  expect(await today.evaluate((element) => getComputedStyle(element).outlineStyle)).toBe("solid");
  await calendar.locator(".rdp-button_next").click();
  await expect(entries).toContainText("Cuota 4/6");
  await calendar.locator(".rdp-button_next").click();
  await expect(entries).toContainText("Cuota 5/6");
  await expect(entries).toContainText("28 feb 2027");
  await calendar.locator(".rdp-button_next").click();
  await expect(entries).toContainText("Cuota 6/6");
  await calendar.locator(".rdp-button_next").click();
  await expect(entries).toHaveCount(0);
  await expect(calendar.getByText("No hay cuotas para este mes y filtro.", { exact: true })).toBeVisible();
  for (let i = 0; i < 3; i++) await calendar.locator(".rdp-button_previous").click();
  await expect(entries).toContainText("Cuota 4/6");
  await page.screenshot({ path: testInfo.outputPath("installment-calendar-light.png"), fullPage: true });
  await selectedCard.getByRole("button", { name: "Ver plan", exact: true }).click();
  const details = page.getByRole("dialog", { name: "Detalle del plan", exact: true });
  await expect(details.getByLabel("Nombre del plan")).toHaveCount(0);
  await expect(details.getByRole("button", { name: "Editar plan", exact: true })).toBeVisible();
  await details.getByRole("button", { name: "Registrar pago", exact: true }).click();
  await details.getByRole("button", { name: "Registrar pago", exact: true }).click();
  await expect(details.locator(".finance-plan-details")).toContainText("2027-02-28");
  await details.getByRole("button", { name: "Cerrar", exact: true }).click();
  await expect(calendar.getByRole("progressbar", { name: "Progreso: Calendario computadora", exact: true })).toHaveAttribute("value", "4");
  await expect(calendar.getByText("Pagada antes de registrar el plan", { exact: true })).toHaveCount(0);
  await expect(entries.filter({ hasText: "Cuota 4/6" })).toContainText("Pago registrado");
  await filters.getByRole("button", { name: "Pendientes", exact: true }).click();
  await expect(entries).toHaveCount(0);
  await calendar.locator(".rdp-button_next").click();
  await expect(entries).toHaveCount(1);
  await expect(entries).toContainText("Cuota 5/6");
  await page.getByRole("button", { name: "Cambiar tema", exact: true }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath("installment-calendar-dark.png"), fullPage: true });
  expect(calls.filter((call) => call.path.endsWith("/pagos") && call.method === "POST")).toHaveLength(1);
  await page.getByRole("button", { name: "Nuevo plan", exact: true }).click();
  await form.getByRole("button", { name: "Cuotas", exact: true }).click();
  await form.getByLabel("Nombre del plan").fill("Teléfono");
  await form.getByLabel("Monto de cada pago").fill("15000");
  await form.getByLabel("Próximo vencimiento", { exact: true }).fill("31/03/2027");
  await form.getByLabel("Número de cuotas").fill("2");
  await form.getByLabel("Cuotas ya pagadas").fill("1");
  await form.getByRole("button", { name: "Guardar plan", exact: true }).click();
  await expect(form).toHaveCount(0);
  await expect(calendar.locator(".rdp-caption_label")).toHaveText("febrero 2027");
  await filters.getByRole("button", { name: "Todas", exact: true }).click();
  await expect(entries).toHaveCount(2);
  await expect(entries.filter({ hasText: "Calendario computadora" })).toContainText("Cuota 5/6");
  await expect(entries.filter({ hasText: "Teléfono" })).toContainText("Cuota 1/2");
  const sharedDay = calendar.locator(".rdp-day:not(.rdp-outside) .rdp-day_button").filter({ hasText: /^28$/ });
  await expect(sharedDay).toHaveAttribute("aria-label", /Calendario computadora.*Teléfono/);
  await expect(sharedDay.locator("..")).toHaveClass(/installment-day-mixed/);
  await filters.getByRole("button", { name: "Pagadas", exact: true }).click();
  await expect(entries).toHaveCount(1);
  await expect(entries).toContainText("Teléfono");
  await filters.getByRole("button", { name: "Pendientes", exact: true }).click();
  await expect(entries).toHaveCount(1);
  await expect(entries).toContainText("Calendario computadora");
  await filters.getByRole("button", { name: "Todas", exact: true }).click();
  await sharedDay.click();
  await expect(entries).toHaveCount(2);
  await calendar.locator(".rdp-button_next").click();
  await expect(entries).toHaveCount(2);
  await expect(entries.filter({ hasText: "Calendario computadora" })).toContainText("Cuota 6/6");
  await expect(entries.filter({ hasText: "Teléfono" })).toContainText("Cuota 2/2");
  const computer = page.locator(".finance-plan-row").filter({ hasText: "Calendario computadora" });
  await computer.click();
  const view = page.getByRole("dialog", { name: "Detalle del plan", exact: true });
  await expect(view).toBeVisible();
  await view.getByRole("button", { name: "Cerrar", exact: true }).click();
  expect(await computer.getAttribute("aria-pressed")).toBeNull();
  await expect(computer).toContainText("Calendario computadora");
  await expect(calendar.locator(".rdp-caption_label")).toHaveText("marzo 2027");
  await expect(entries).toHaveCount(2);
  await page.screenshot({ path: testInfo.outputPath("all-plans-calendar.png"), fullPage: true });
  expect(errors).toEqual([]);
});

test("editing paid installments preserves the exact count and shows an unconfirmed server response", async ({ page }) => {
  const { errors } = await setup(page);
  await ready(page, "/recurrentes");
  await page.getByRole("button", { name: "Nuevo plan", exact: true }).click();
  const create = page.getByRole("dialog", { name: "Nuevo plan", exact: true });
  await create.getByRole("button", { name: "Cuotas", exact: true }).click();
  await create.getByLabel("Nombre del plan").fill("Prueba guardado");
  await create.getByLabel("Monto de cada pago").fill("10000");
  await create.getByLabel("Próximo vencimiento", { exact: true }).fill("31/01/2027");
  await create.getByLabel("Número de cuotas").fill("6");
  await create.getByLabel("Cuotas ya pagadas").fill("3");
  await create.getByRole("button", { name: "Guardar plan", exact: true }).click();
  await expect(create).toHaveCount(0);
  const row = page.locator(".finance-plan-row").filter({ hasText: "Prueba guardado" });
  await row.locator("..").getByRole("button", { name: "Ver plan", exact: true }).click();
  const view = page.getByRole("dialog", { name: "Detalle del plan", exact: true });
  await view.getByRole("button", { name: "Editar plan", exact: true }).click();
  const edit = page.getByRole("dialog", { name: "Editar plan", exact: true });
  await edit.getByLabel("Cuotas ya pagadas").fill("4");
  const endpoint = "**/api/v1/planes-recurrentes/new-planes-recurrentes";
  await page.route(endpoint, async (route) => {
    if (route.request().method() !== "PATCH") return route.fallback();
    const body = route.request().postDataJSON();
    await route.fulfill({ json: { data: { plan: {
      ...body, id: "new-planes-recurrentes", startDate: body.nextDueDate,
      paidCount: Number(body.paidCount) - 1, active: true,
    } } } });
  });
  await edit.getByRole("button", { name: "Guardar cambios", exact: true }).click();
  await expect(edit).toBeVisible();
  await expect(edit.getByRole("alert")).toContainText("solicitaste 4 cuotas pagadas y el servidor devolvió 3");
  await expect(edit.getByRole("alert")).toBeInViewport();
  await expect(edit.getByLabel("Cuotas ya pagadas")).toHaveValue("4");
  await page.unroute(endpoint);
  await edit.getByRole("button", { name: "Guardar cambios", exact: true }).click();
  await expect(edit).toHaveCount(0);
  await expect(row).toContainText("4/6");
  await page.reload();
  await expect(row).toContainText("4/6");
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
