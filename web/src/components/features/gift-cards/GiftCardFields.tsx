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
        label="Message on the card"
        error={errors.message}
        className="col-span-2"
      >
        <textarea
          id="gc-message"
          rows={2}
          className={`${inputClass} resize-none leading-snug`}
          value={draft.message}
          maxLength={MAX_MESSAGE_LENGTH}
          placeholder="Type your own message"
          aria-invalid={!!errors.message}
          aria-describedby={errors.message ? 'gc-message-error' : 'gc-message-hint'}
          onChange={(e) => update({ message: e.target.value })}
        />
        <div
          id="gc-message-hint"
          className="mt-1 flex justify-between gap-2 text-[0.76rem] text-brand-ink-soft"
        >
          <span>Type your own, or tap one below.</span>
          <span>
            {draft.message.length}/{MAX_MESSAGE_LENGTH}
          </span>
        </div>
        <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Ready-made messages">
          {READY_MADE_MESSAGES.map((message) => {
            const chosen = draft.message.trim() === message;
            return (
              <button
                key={message}
                type="button"
                aria-pressed={chosen}
                onClick={() => update({ message })}
                className={`rounded-full border px-3 py-1.5 text-left text-[0.82rem] leading-snug transition-colors ${
                  chosen
                    ? 'border-brand-indigo bg-brand-indigo text-white'
                    : 'border-brand-line bg-white text-brand-ink hover:border-brand-indigo'
                }`}
              >
                {message}
              </button>
            );
          })}
        </div>
      </Field>
    </div>
  );
}
