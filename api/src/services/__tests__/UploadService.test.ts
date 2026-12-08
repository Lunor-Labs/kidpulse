import sharp from 'sharp';
import { processImage } from '../UploadService';
import { AppError } from '../../lib/AppError';

jest.mock('../../lib/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));
jest.mock('../../config/env', () => ({ env: {} }));

/** Noisy pixels so the JPEG is realistically large rather than trivially compressible. */
async function makeJpeg(width: number, height: number): Promise<Buffer> {
  const raw = Buffer.alloc(width * height * 3);
  for (let i = 0; i < raw.length; i++) raw[i] = (i * 2654435761) % 256;
  return sharp(raw, { raw: { width, height, channels: 3 } }).jpeg({ quality: 95 }).toBuffer();
}

describe('processImage', () => {
  it('scales a large photo down to 1600px and converts it to WebP', async () => {
    const input = await makeJpeg(3200, 2400);
    const out = await processImage(input, 'image/jpeg');

    expect(out.contentType).toBe('image/webp');
    expect(out.ext).toBe('webp');
    const meta = await sharp(out.buffer).metadata();
    expect(meta.width).toBe(1600);
    expect(meta.height).toBe(1200);
    expect(out.buffer.length).toBeLessThan(input.length);
  });

  it('does not enlarge a small image', async () => {
    const input = await makeJpeg(400, 300);
    const out = await processImage(input, 'image/jpeg');
    const meta = await sharp(out.buffer).metadata();
    expect(meta.width).toBe(400);
  });

  it('keeps GIFs untouched so animations survive', async () => {
    const gif = await sharp({
      create: { width: 10, height: 10, channels: 3, background: '#ff0000' },
    })
      .gif()
      .toBuffer();
    const out = await processImage(gif, 'image/gif');
    expect(out.buffer).toBe(gif);
    expect(out.contentType).toBe('image/gif');
  });

  it('rejects data that is not a readable image', async () => {
    await expect(processImage(Buffer.from('not an image'), 'image/png')).rejects.toThrow(AppError);
  });
});
