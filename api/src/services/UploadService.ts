import { randomUUID } from 'node:crypto';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import sharp from 'sharp';
import { AppError } from '../lib/AppError';
import { logger } from '../lib/logger';
import { env } from '../config/env';
import type { ImageUploadInput } from '../types/adminSchemas';
import type { ImageUploadResult } from '../types/dto';

const EXT_BY_MIME: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

function getS3Client(): S3Client {
  return new S3Client({
    endpoint: env.S3_ENDPOINT,
    region: env.S3_REGION,
    credentials: {
      accessKeyId: env.S3_ACCESS_KEY_ID,
      secretAccessKey: env.S3_SECRET_ACCESS_KEY,
    },
    forcePathStyle: true,
  });
}

/** Longest side, in pixels, an uploaded image is scaled down to. */
const MAX_DIMENSION = 1600;
const WEBP_QUALITY = 82;

interface ProcessedImage {
  buffer: Buffer;
  contentType: string;
  ext: string;
}

/**
 * Images are served to visitors as stored (the site does not use an image
 * optimizer), so shrink them here: fix phone-camera rotation, cap the longest
 * side at MAX_DIMENSION and re-encode as WebP. GIFs are kept as-is so
 * animations survive. A small image that WebP would not make smaller is kept
 * in its original format.
 */
export async function processImage(input: Buffer, contentType: string): Promise<ProcessedImage> {
  const type = contentType.toLowerCase();
  const original: ProcessedImage = { buffer: input, contentType: type, ext: EXT_BY_MIME[type] ?? 'bin' };
  if (type === 'image/gif') return original;

  try {
    const image = sharp(input, { failOn: 'error' });
    const { width = 0, height = 0 } = await image.metadata();
    const needsResize = Math.max(width, height) > MAX_DIMENSION;

    const webp = await image
      .rotate()
      .resize({
        width: MAX_DIMENSION,
        height: MAX_DIMENSION,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .webp({ quality: WEBP_QUALITY })
      .toBuffer();

    if (!needsResize && webp.length >= input.length) return original;
    return { buffer: webp, contentType: 'image/webp', ext: 'webp' };
  } catch (error) {
    logger.warn({ error }, 'Uploaded image could not be decoded');
    throw new AppError('This image could not be read. Try a different file.', 400);
  }
}

export class UploadService {
  async uploadImage(input: ImageUploadInput): Promise<ImageUploadResult> {
    let raw: Buffer;
    try {
      raw = Buffer.from(input.dataBase64, 'base64');
    } catch {
      throw new AppError('Invalid image data', 400);
    }

    if (raw.length === 0) throw new AppError('Empty image data', 400);

    const start = Date.now();
    const { buffer, contentType, ext } = await processImage(raw, input.contentType);
    logger.info(
      { bytesIn: raw.length, bytesOut: buffer.length, contentType, ms: Date.now() - start },
      'Image processed for upload'
    );
    const path = `${input.folder}/${new Date().toISOString().slice(0, 10)}/${randomUUID()}.${ext}`;

    const client = getS3Client();

    try {
      await client.send(
        new PutObjectCommand({
          Bucket: env.S3_BUCKET,
          Key: path,
          Body: buffer,
          ContentType: contentType,
        })
      );
    } catch (error) {
      logger.error({ error, path }, 'S3 upload failed');
      throw new AppError('Unable to upload image', 500);
    }

    const url = `${env.S3_PUBLIC_URL.replace(/\/+$/, '')}/${path}`;
    return { url, path };
  }
}