import { useT } from '../i18n/context';
import type { DataSource } from '../lib/types';

export function SourceBadge({ source }: { source: DataSource }) {
  const t = useT();
  if (source === 'official') {
    return (
      <span className="inline-flex items-center rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700">
        {t.badge.official}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">
      {t.badge.user}
    </span>
  );
}
