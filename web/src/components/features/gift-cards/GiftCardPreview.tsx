import {
  CARD_HEADING,
  CARD_HEIGHT,
  CARD_PANEL,
  CARD_TEXT,
  CARD_WIDTH,
  eventLine,
  findGiftCardDesign,
  messageFontSize,
  senderLine,
  singleLineFontSize,
} from '@/lib/giftCardDesigns';
import { cn } from '@/lib/utils';
import type { GiftCard } from '@/types/catalog';

interface GiftCardPreviewProps {
  card: GiftCard;
  className?: string;
}

interface CardLineProps {
  text: string;
  color: string;
  y: number;
  height: number;
  size: number;
}

function CardLine({ text, color, y, height, size }: CardLineProps) {
  return (
    <text
      x={CARD_WIDTH / 2}
      y={y + height / 2}
      textAnchor="middle"
      dominantBaseline="central"
      fontSize={size}
      fill={color}
    >
      {text}
    </text>
  );
}

/** The thank-you card as it will be printed. */
export function GiftCardPreview({ card, className }: GiftCardPreviewProps) {
  const design = findGiftCardDesign(card.designId);
  const { heading, message, sender, event } = CARD_TEXT;
  const senderText = senderLine(card);
  const eventText = eventLine(card);

  return (
    <svg
      viewBox={`0 0 ${CARD_WIDTH} ${CARD_HEIGHT}`}
      role="img"
      aria-label={`${design.label} card: ${card.message} ${senderText}. ${eventText}`}
      className={cn('block w-full overflow-hidden rounded-[10px] font-sans font-bold', className)}
    >
      <rect width={CARD_WIDTH} height={CARD_HEIGHT} fill={design.background} />
      {design.back.map((s, i) => (
        <path key={i} d={s.d} fill={s.fill} />
      ))}
      <rect
        x={CARD_PANEL.x}
        y={CARD_PANEL.y}
        width={CARD_PANEL.width}
        height={CARD_PANEL.height}
        rx={CARD_PANEL.radius}
        fill="#ffffff"
      />
      {design.front.map((s, i) => (
        <path key={i} d={s.d} fill={s.fill} />
      ))}
      <CardLine text={CARD_HEADING} color={design.heading} {...heading} />
      <foreignObject x={message.x} y={message.y} width={message.width} height={message.height}>
        <div
          className="flex h-full items-center justify-center text-center"
          style={{
            fontSize: messageFontSize(card.message),
            lineHeight: 1.15,
            color: design.text,
            overflowWrap: 'anywhere',
          }}
        >
          {card.message}
        </div>
      </foreignObject>
      <CardLine
        text={senderText}
        color={design.heading}
        y={sender.y}
        height={sender.height}
        size={singleLineFontSize(senderText, sender.width, sender.size)}
      />
      <CardLine
        text={eventText}
        color={design.text}
        y={event.y}
        height={event.height}
        size={singleLineFontSize(eventText, event.width, event.size)}
      />
    </svg>
  );
}
