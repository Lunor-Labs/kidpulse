import PDFDocument from 'pdfkit';
import type { Response } from 'express';
import { AppError } from '../lib/AppError';
import { BALOO_BOLD_TTF_BASE64 } from '../lib/balooFont';
import { type GiftCard, parseStoredGiftCard } from '../lib/giftCard';
import {
  CARD_HEADING,
  CARD_HEIGHT,
  CARD_PANEL,
  CARD_TEXT,
  CARD_WIDTH,
  type CardShape,
  eventLine,
  findGiftCardDesign,
  messageFontSize,
  senderLine,
} from '../lib/giftCardDesigns';

interface CardOrder {
  orderNumber: string;
  items: Array<{ giftCard: unknown; quantity: number }>;
}

type Doc = InstanceType<typeof PDFDocument>;

const MM = 72 / 25.4;
const CARD_W = 90 * MM;
const CARD_H = 64 * MM;
const COLUMNS = 2;
const ROWS = 4;
const PER_PAGE = COLUMNS * ROWS;
const PAGE_W = 210 * MM;
const PAGE_H = 297 * MM;
const LEFT = (PAGE_W - COLUMNS * CARD_W) / 2;
const TOP = (PAGE_H - ROWS * CARD_H) / 2;
const FONT = 'Baloo';

export class GiftCardPdfService {
  /**
   * A4 sheets with one card per gift, eight to a page, with marks for cutting.
   * `designId` is the artwork staff picked; without it the order's own is used.
   */
  streamCards(order: CardOrder, res: Response, designId?: string): void {
    const cards = order.items.flatMap((item) => {
      const card = parseStoredGiftCard(item.giftCard);
      return card ? Array.from({ length: item.quantity }, () => ({ ...card, designId: designId ?? card.designId })) : [];
    });
    if (cards.length === 0) throw new AppError('This order has no cards to print', 404);

    const doc = new PDFDocument({ size: 'A4', margin: 0, autoFirstPage: false });
    doc.registerFont(FONT, Buffer.from(BALOO_BOLD_TTF_BASE64, 'base64'));
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="cards-${order.orderNumber}.pdf"`);
    doc.pipe(res);

    cards.forEach((card, i) => {
      const slot = i % PER_PAGE;
      if (slot === 0) {
        doc.addPage();
        this.drawCutMarks(doc);
      }
      const x = LEFT + (slot % COLUMNS) * CARD_W;
      const y = TOP + Math.floor(slot / COLUMNS) * CARD_H;
      this.drawCard(doc, card, x, y);
    });
    doc.end();
  }

  /** Short lines in the page margin showing where to cut. */
  private drawCutMarks(doc: Doc): void {
    const length = 5 * MM;
    const gap = 1.5 * MM;
    doc.lineWidth(0.5).strokeColor('#888888');
    for (let c = 0; c <= COLUMNS; c++) {
      const x = LEFT + c * CARD_W;
      doc.moveTo(x, TOP - gap - length).lineTo(x, TOP - gap).stroke();
      doc.moveTo(x, PAGE_H - TOP + gap).lineTo(x, PAGE_H - TOP + gap + length).stroke();
    }
    for (let r = 0; r <= ROWS; r++) {
      const y = TOP + r * CARD_H;
      doc.moveTo(LEFT - gap - length, y).lineTo(LEFT - gap, y).stroke();
      doc.moveTo(PAGE_W - LEFT + gap, y).lineTo(PAGE_W - LEFT + gap + length, y).stroke();
    }
  }

  private drawCard(doc: Doc, card: GiftCard, x: number, y: number): void {
    const design = findGiftCardDesign(card.designId);
    doc.save();
    doc.translate(x, y).scale(CARD_W / CARD_WIDTH);
    doc.rect(0, 0, CARD_WIDTH, CARD_HEIGHT).clip();
    doc.rect(0, 0, CARD_WIDTH, CARD_HEIGHT).fill(design.background);
    this.drawShapes(doc, design.back);
    doc
      .roundedRect(CARD_PANEL.x, CARD_PANEL.y, CARD_PANEL.width, CARD_PANEL.height, CARD_PANEL.radius)
      .fill('#ffffff');
    this.drawShapes(doc, design.front);

    const { heading, message, sender, event } = CARD_TEXT;
    this.drawLine(doc, CARD_HEADING, design.heading, {
      x: message.x,
      width: message.width,
      ...heading,
    });
    this.drawMessage(doc, card.message, design.text);
    this.drawLine(doc, senderLine(card), design.heading, sender);
    this.drawLine(doc, eventLine(card), design.text, event);
    doc.restore();
  }

  private drawShapes(doc: Doc, shapes: CardShape[]): void {
    for (const shape of shapes) doc.path(shape.d).fill(shape.fill);
  }

  /** One centred line, made smaller until it fits. */
  private drawLine(
    doc: Doc,
    text: string,
    color: string,
    box: { x: number; y: number; width: number; height: number; size: number }
  ): void {
    doc.font(FONT).fontSize(box.size);
    const size = Math.min(box.size, (box.size * box.width) / doc.widthOfString(text));
    doc.fontSize(size).fillColor(color);
    const textX = box.x + (box.width - doc.widthOfString(text)) / 2;
    doc.text(text, textX, box.y + (box.height - doc.currentLineHeight()) / 2, { lineBreak: false });
  }

  /** The customer's message: wrapped, centred, and made smaller until it fits. */
  private drawMessage(doc: Doc, text: string, color: string): void {
    const box = CARD_TEXT.message;
    let size = messageFontSize(text);
    let lineGap = 0;
    let height = 0;
    doc.font(FONT).fillColor(color);
    for (; size > 12; size -= 2) {
      doc.fontSize(size);
      lineGap = size * 1.15 - doc.currentLineHeight();
      height = doc.heightOfString(text, { width: box.width, lineGap });
      if (height <= box.height) break;
    }
    const y = box.y + (box.height - height) / 2 + lineGap / 2;
    doc.text(text, box.x, y, { width: box.width, align: 'center', lineGap });
  }
}
