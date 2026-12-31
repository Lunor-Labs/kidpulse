import Link from 'next/link';
import { SHOP_PROMISES } from '@/components/features/promises/shopPromises';
import { freeDeliveryText, getDeliverySettings } from '@/lib/api';

/** Delivery, payment, returns and support, beside each product; same icons as the home page. */
export async function TrustBadges() {
  const delivery = await getDeliverySettings();
  return (
    <ul className="divide-y divide-brand-line overflow-hidden rounded-[18px] border border-brand-line bg-white shadow-[0_6px_24px_rgba(27,11,128,0.05)]">
      {SHOP_PROMISES.map(({ title, short: shortText, isDelivery, href, icon, tint }) => {
        const short = isDelivery ? freeDeliveryText(delivery, 'short') : shortText;
        const body = (
          <>
            <span
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-transform duration-300 group-hover:scale-110 ${tint}`}
            >
              {icon}
            </span>
            <span className="min-w-0">
              <span className="block text-[0.86rem] font-bold leading-tight text-brand-indigo">
                {title}
              </span>
              <span className="mt-0.5 block text-[0.76rem] leading-snug text-brand-ink-soft">
                {short}
              </span>
            </span>
          </>
        );
        const className = 'group flex items-center gap-3 px-4 py-3';
        return (
          <li key={title}>
            {href === null ? (
              <div className={className}>{body}</div>
            ) : href.startsWith('http') ? (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className={`${className} transition-colors hover:bg-brand-paper`}
              >
                {body}
              </a>
            ) : (
              <Link href={href} className={`${className} transition-colors hover:bg-brand-paper`}>
                {body}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}
