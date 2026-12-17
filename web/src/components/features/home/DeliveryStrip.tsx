import Link from 'next/link';
import { SHOP_PROMISES } from '@/components/features/promises/shopPromises';

/** Delivery, payment, returns and support promises, under the hero. */
export function DeliveryStrip() {
  return (
    <section aria-label="Why shop with KidPulse" className="px-5 pb-2 pt-6 sm:px-8">
      <ul className="mx-auto grid max-w-7xl grid-cols-2 gap-px overflow-hidden rounded-[22px] border border-brand-line bg-brand-line shadow-[0_6px_24px_rgba(27,11,128,0.06)] lg:grid-cols-4">
        {SHOP_PROMISES.map(({ title, text, href, icon, tint }) => {
          const body = (
            <>
              <span
                className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-transform duration-300 group-hover:scale-110 ${tint}`}
              >
                {icon}
              </span>
              <span className="min-w-0">
                <span className="block text-[0.88rem] font-bold leading-tight text-brand-indigo sm:text-[0.95rem]">
                  {title}
                </span>
                <span className="mt-0.5 block text-[0.74rem] leading-snug text-brand-ink-soft sm:text-[0.8rem]">
                  {text}
                </span>
              </span>
            </>
          );
          const className =
            'group flex h-full flex-col items-start gap-2.5 bg-white px-4 py-4 sm:flex-row sm:items-center sm:gap-3.5 sm:px-6 sm:py-5';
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
    </section>
  );
}
