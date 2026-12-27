import { apiRequest } from "@/lib/api/client";
import type { RecurringPlan, InstallmentPayment } from "@/lib/recurring";

export type PlanRecurrenteInput = Pick<
  RecurringPlan,
  | "name"
  | "kind"
  | "frequency"
  | "amount"
  | "currencyId"
  | "accountId"
  | "categoryId"
  | "totalInstallments"
> & { nextDueDate: string };

const base = "/api/v1/planes-recurrentes";

export const listarPagosRecurrentes = (token: string, profileId: string, id: string) =>
  apiRequest<{ payments: InstallmentPayment[] }>(`${base}/${id}/pagos`, { token, profileId });

export const listarPlanesRecurrentes = (token: string, profileId: string) =>
  apiRequest<{ plans: RecurringPlan[] }>(base, { token, profileId });

export const crearPlanRecurrente = (
  token: string,
  profileId: string,
  body: PlanRecurrenteInput & { paidCount?: number },
) =>
  apiRequest<{ plan: RecurringPlan }>(base, {
    method: "POST",
    token,
    profileId,
    body,
  });

export const actualizarPlanRecurrente = (
  token: string,
  profileId: string,
  id: string,
  body: Partial<PlanRecurrenteInput> & { active?: boolean; paidCount?: number },
) =>
  apiRequest<{ plan: RecurringPlan }>(`${base}/${id}`, {
    method: "PATCH",
    token,
    profileId,
    body,
  });

export const eliminarPlanRecurrente = (
  token: string,
  profileId: string,
  id: string,
) =>
  apiRequest<{ deleted: boolean }>(`${base}/${id}`, {
    method: "DELETE",
    token,
    profileId,
  });

export const registrarPagoRecurrente = (
  token: string,
  profileId: string,
  id: string,
  sequence?: number,
) =>
  apiRequest<{ plan: RecurringPlan; movementId: string }>(
    `${base}/${id}/pagos`,
    { method: "POST", token, profileId, ...(sequence !== undefined ? { body: { sequence } } : {}) },
  );

export const importarPlanesRecurrentes = (
  token: string,
  profileId: string,
  plans: RecurringPlan[],
) =>
  apiRequest<{ plans: RecurringPlan[] }>(`${base}/importar`, {
    method: "POST",
    token,
    profileId,
    body: { plans },
  });
