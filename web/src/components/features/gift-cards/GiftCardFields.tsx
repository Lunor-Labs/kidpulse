import { MAX_MESSAGE_LENGTH, MAX_NAME_LENGTH, READY_MADE_MESSAGES } from '@/lib/giftCard';
import type { GiftCardDraftState } from '@/hooks/useGiftCardDraft';
import { cn } from '@/lib/utils';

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
      <Field id="gc-age" label="Birthday age (optional)" error={errors.age}>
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
        id="gc-message"
        label={`Message (${draft.message.length}/${MAX_MESSAGE_LENGTH})`}
        error={errors.message}
        className="col-span-2"
      >
        <div className="mb-2 flex flex-wrap gap-1.5">
          {READY_MADE_MESSAGES.map((message) => (
            <button
              key={message}
              type="button"
              aria-pressed={message === draft.message}
              onClick={() => update({ message })}
              className={cn(
                'rounded-full border px-2.5 py-1 text-left text-[0.76rem] transition-colors',
                message === draft.message
                  ? 'border-brand-indigo bg-brand-indigo/10 font-semibold text-brand-indigo'
                  : 'border-brand-line bg-white text-brand-ink-soft hover:border-brand-indigo/50'
              )}
            >
              {message}
            </button>
          ))}
        </div>
        <textarea
          id="gc-message"
          rows={2}
          className={inputClass}
          value={draft.message}
          maxLength={MAX_MESSAGE_LENGTH}
          placeholder="Or write your own message"
          aria-invalid={!!errors.message}
          aria-describedby={errors.message ? 'gc-message-error' : undefined}
          onChange={(e) => update({ message: e.target.value })}
        />
      </Field>
    </div>
  );
}
