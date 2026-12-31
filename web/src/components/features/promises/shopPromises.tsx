import { whatsappLink } from '@/lib/contact';

const iconProps = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  className: 'h-[22px] w-[22px]',
  'aria-hidden': true,
};

function TruckIcon() {
  return (
    <svg {...iconProps}>
      <path d="M3 6.5A1.5 1.5 0 0 1 4.5 5h9A1.5 1.5 0 0 1 15 6.5V16H3z" />
      <path d="M15 9h3.4a1.5 1.5 0 0 1 1.25.67L21 11.7V16h-6" />
      <circle cx="7" cy="17" r="2" />
      <circle cx="17.5" cy="17" r="2" />
    </svg>
  );
}

function ShieldIcon() {
  return (
    <svg {...iconProps}>
      <path d="M12 3 5 6v5.5c0 4.2 2.9 7.9 7 9.5 4.1-1.6 7-5.3 7-9.5V6z" />
      <path d="m9 12 2.2 2.2L15.5 10" />
    </svg>
  );
}

function ReturnIcon() {
  return (
    <svg {...iconProps}>
      <path d="M9 14 4 9l5-5" />
      <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
    </svg>
  );
}

function ChatIcon() {
  return (
    <svg {...iconProps}>
      <path d="M20 11.5a8 8 0 0 1-11.8 7L4 20l1.5-4A8 8 0 1 1 20 11.5z" />
      <path d="M9 10.5h.01M12 10.5h.01M15 10.5h.01" strokeWidth={2.6} />
    </svg>
  );
}

export interface ShopPromise {
  title: string;
  /** Line under the title on the home page. */
  text: string;
  /** Shorter line for the product page sidebar. */
  short: string;
  /** The delivery promise: pages show the free-delivery threshold from Settings in its place. */
  isDelivery?: boolean;
  href: string | null;
  icon: React.ReactNode;
  /** Background and icon colour of the round badge. */
  tint: string;
}

/** What every order gets: shown under the home hero and beside each product. */
export const SHOP_PROMISES: ShopPromise[] = [
  {
    title: 'Islandwide delivery',
    text: 'To your door, anywhere in Sri Lanka',
    short: 'Free delivery on bigger orders',
    isDelivery: true,
    href: '/shipping',
    icon: <TruckIcon />,
    tint: 'bg-brand-gold/15 text-[#b07f00]',
  },
  {
    title: 'Secure payments',
    text: 'Card, bank transfer or cash',
    short: 'Card, bank or cash',
    href: null,
    icon: <ShieldIcon />,
    tint: 'bg-brand-berry/10 text-brand-berry',
  },
  {
    title: '7-day easy returns',
    text: 'Not right? Send it back',
    short: 'Not right? Send it back',
    href: '/returns',
    icon: <ReturnIcon />,
    tint: 'bg-brand-sky/15 text-brand-sky-deep',
  },
  {
    title: 'WhatsApp support',
    text: 'Real people, quick replies',
    short: 'Real people, quick replies',
    href: whatsappLink(),
    icon: <ChatIcon />,
    tint: 'bg-brand-olive/15 text-[#5f7d12]',
  },
];
