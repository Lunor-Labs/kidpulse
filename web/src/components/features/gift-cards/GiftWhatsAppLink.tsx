import { WhatsappIcon } from '@/components/features/layout/SocialIcons';
import { whatsappLink } from '@/lib/contact';

interface GiftWhatsAppLinkProps {
  productName: string;
  variantLabel: string | null;
  quantity: number;
}

/** For customers who want to talk about their gifts before ordering. */
export function GiftWhatsAppLink({ productName, variantLabel, quantity }: GiftWhatsAppLinkProps) {
  const gift = variantLabel ? `${productName} (${variantLabel})` : productName;
  // One gift is the starting value, so it says nothing about the party yet.
  const gifts = quantity > 1 ? `: ${quantity} gifts` : '';

  return (
    <a
      href={whatsappLink(`Hi KidPulse, I'd like to talk about ${gift}${gifts}.`)}
      target="_blank"
      rel="noopener noreferrer"
      className="mb-3 flex w-full items-center justify-center gap-2 rounded-[14px] border-2 border-[#25d366] bg-white px-4 py-3 text-[0.95rem] font-bold text-[#128c4b] transition-colors hover:bg-[#25d366]/10"
    >
      <WhatsappIcon className="h-5 w-5 shrink-0" />
      Want something special? Chat with us
    </a>
  );
}
