/**
 * Web access to the single Romanian resource (NFR1). Components never hold text.
 */
import type { Category, Location, Plan, PlanId, ReceiptFailureReason, ReceiptStatus, Unit, Urgency } from '../../shared/domain.ts';
import { t } from '../../shared/i18n/ro.ts';

export { t };

export const categoryLabel = (value: Category): string => t(`category.${value}`);
export const locationLabel = (value: Location): string => t(`location.${value}`);
export const unitLabel = (value: Unit): string => t(`unit.${value}`);
export const urgencyLabel = (value: Urgency): string => t(`urgency.${value}`);
export const receiptStatusLabel = (value: ReceiptStatus): string => t(`receipt.status.${value}`);
export const receiptFailureLabel = (value: ReceiptFailureReason): string => t(`receipt.failure.${value}`);
export const planName = (value: PlanId | Plan): string => t(`plans.${value}.name`);
export const planDescription = (value: PlanId | Plan): string => t(`plans.${value}.description`);

/** Formats a quantity with its unit, e.g. "300 g". */
export function formatAmount(quantity: number | null, unit: string | null): string {
  if (quantity === null) return '';
  const known = unit && ['pcs', 'g', 'kg', 'ml', 'l', 'pack'].includes(unit) ? unitLabel(unit as Unit) : (unit ?? '');
  return `${quantity.toLocaleString('ro-RO')} ${known}`.trim();
}
