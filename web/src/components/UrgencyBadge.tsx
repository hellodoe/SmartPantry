import { todayInBucharest, urgencyOf } from '../../../shared/domain.ts';
import { urgencyLabel } from '../i18n.ts';

/** FR4.1: expiry urgency of an item, computed against today in Bucharest (R-08). */
export function UrgencyBadge({ expiryDate }: { expiryDate: string | null }) {
  const urgency = urgencyOf(expiryDate, todayInBucharest());
  return (
    <span className={`badge badge-${urgency}`} data-testid="urgency-badge" data-urgency={urgency}>
      {urgencyLabel(urgency)}
    </span>
  );
}
