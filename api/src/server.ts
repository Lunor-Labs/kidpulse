import { app } from './app';
import { env } from './config/env';
import { logger } from './lib/logger';

app.listen(env.PORT, () => {
  logger.info({ port: env.PORT }, 'API listening');
  if (!env.META_CAPI_ACCESS_TOKEN) {
    logger.warn('Meta Conversions API is OFF: META_CAPI_ACCESS_TOKEN is not set');
  } else if (env.META_TEST_EVENT_CODE) {
    logger.warn(
      { testEventCode: env.META_TEST_EVENT_CODE },
      'Meta Conversions API is in TEST mode: events go to Test events only and are not counted'
    );
  } else {
    logger.info({ pixelId: env.META_PIXEL_ID }, 'Meta Conversions API is on');
  }
});
