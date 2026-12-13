import { MAX_MESSAGE_LENGTH, MAX_NAME_LENGTH, READY_MADE_MESSAGES } from '@/lib/giftCard';
import type { GiftCardDraftState } from '@/hooks/useGiftCardDraft';

interface GiftCardFieldsProps {
  state: GiftCardDraftState;
}

interface FieldProps {
  id: string;
  label: string;
  error?: string;
  className?: string;
  children: React.ReactNode;
}

const OWN_MESSAGE = 'own';

const inputClass =
  'w-full rounded-[10px] border border-brand-line bg-white px-3 py-2 text-[1rem] text-brand-ink focus:border-brand-indigo focus:outline-none';

function Field({ id, label, error, className, children }: FieldProps) {
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-[0.82rem] font-semibold text-brand-ink">
        {label}
      </label>
      {children}
      {error && (
        <p id={`${id}-error`} className="mt-1 text-[0.78rem] text-brand-berry">
          {error}
        </p>
      )}
    </div>
  );
}

/** The wording on the card: name, age, party date and message. */
export function GiftCardFields({ state }: GiftCardFieldsProps) {
  const { draft, errors, today, update } = state;
  const ownMessage = !READY_MADE_MESSAGES.includes(draft.message);

  return (
    <div className="grid grid-cols-2 gap-3">
      <Field id="gc-name" label="Child's name" error={errors.childName} className="col-span-2">
        <input
          id="gc-name"
          className={inputClass}
          value={draft.childName}
          maxLength={MAX_NAME_LENGTH}
          placeholder="e.g. Senuri"
          aria-invalid={!!errors.childName}
          aria-describedby={errors.childName ? 'gc-name-error' : undefined}
          onChange={(e) => update({ childName: e.target.value })}
        />
      </Field>
      <Field id="gc-date" label="Party date" error={errors.partyDate}>
        <input
          id="gc-date"
          type="date"
          className={inputClass}
          value={draft.partyDate}
          min={today || undefined}
          aria-invalid={!!errors.partyDate}
          aria-describedby={errors.partyDate ? 'gc-date-error' : undefined}
          onChange={(e) => update({ partyDate: e.target.value })}
        />
      </Field>
      <Field id="gc-age" label="Age (optional)" error={errors.age}>
        <input
          id="gc-age"
          type="number"
          inputMode="numeric"
          min={1}
          max={18}
          className={inputClass}
          value={draft.age}
          placeholder="e.g. 5"
          aria-invalid={!!errors.age}
          aria-describedby={errors.age ? 'gc-age-error' : undefined}
          onChange={(e) => update({ age: e.target.value })}
        />
      </Field>
      <Field
        id="gc-whatsapp"
        label="Your WhatsApp number"
        error={errors.whatsapp}
        className="col-span-2"
      >
        <input
          id="gc-whatsapp"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          className={inputClass}
          value={draft.whatsapp}
          placeholder="e.g. 0771234567"
          aria-invalid={!!errors.whatsapp}
          aria-describedby={errors.whatsapp ? 'gc-whatsapp-error' : 'gc-whatsapp-hint'}
          onChange={(e) => update({ whatsapp: e.target.value })}
        />
        {!errors.whatsapp && (
          <p id="gc-whatsapp-hint" className="mt-1 text-[0.76rem] text-brand-ink-soft">
            Only so we can reach you about your cards. Not printed.
          </p>
        )}
      </Field>
      <Field
        id="gc-message"
        label="Message"
        error={ownMessage ? undefined : errors.message}
        className="col-span-2"
      >
        <select
          id="gc-message"
          className={inputClass}
          value={ownMessage ? OWN_MESSAGE : draft.message}
          onChange={(e) => update({ message: e.target.value === OWN_MESSAGE ? '' : e.target.value })}
        >
          {READY_MADE_MESSAGES.map((message) => (
            <option key={message}>{message}</option>
          ))}
          <option value={OWN_MESSAGE}>Write my own…</option>
        </select>
      </Field>
      {ownMessage && (
        <Field
          id="gc-own-message"
          label={`Your words (${draft.message.length}/${MAX_MESSAGE_LENGTH})`}
          error={errors.message}
          className="col-span-2"
        >
          <textarea
            id="gc-own-message"
            rows={2}
            className={inputClass}
            value={draft.message}
            maxLength={MAX_MESSAGE_LENGTH}
            aria-invalid={!!errors.message}
            aria-describedby={errors.message ? 'gc-own-message-error' : undefined}
            onChange={(e) => update({ message: e.target.value })}
          />
        </Field>
      )}
    </div>
  );
}
