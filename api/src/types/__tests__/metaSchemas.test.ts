import { checkoutMetaSchema, metaEventSchema } from '../metaSchemas';

describe('checkoutMetaSchema', () => {
  it('keeps a long fbc from a Facebook ad link', () => {
    const fbc = `fb.1.1797149948000.${'IwZXh0bgNhZW0'.repeat(30)}`;
    expect(checkoutMetaSchema.parse({ fbp: 'fb.1.1.2', fbc })).toEqual({ fbp: 'fb.1.1.2', fbc });
  });

  it('drops bad values instead of failing the checkout', () => {
    expect(checkoutMetaSchema.parse({ fbp: 'x'.repeat(5000), fbc: null })).toEqual({
      fbp: null,
      fbc: null,
    });
    expect(checkoutMetaSchema.parse({ fbp: 123 })).toEqual({ fbp: null });
    expect(checkoutMetaSchema.parse('junk')).toBeNull();
    expect(checkoutMetaSchema.parse(undefined)).toBeUndefined();
  });
});

describe('metaEventSchema', () => {
  it('accepts ViewContent with a product name', () => {
    const r = metaEventSchema.safeParse({ eventName: 'ViewContent', eventId: 'abcdefgh', value: 500, contentName: 'Paint Kit', contents: [{ id: 'p', quantity: 1 }] });
    expect(r.success && r.data.contentName).toBe('Paint Kit');
  });


  it('still rejects events that are not ours', () => {
    expect(
      metaEventSchema.safeParse({ eventName: 'Purchase', eventId: 'abcdefgh', value: 1, contents: [{ id: 'p', quantity: 1 }] })
        .success
    ).toBe(false);
  });
});
