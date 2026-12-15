/**
 * The 1 to 5 star question.
 *
 * Five radio buttons, styled to look like stars. No JavaScript: the browser
 * handles selection, and "required" makes the browser itself stop a
 * submission with no rating, so nobody loses a typed comment to a validation
 * round trip.
 *
 * The labels say "1 star" and so on rather than only showing a shape, so it
 * works with a screen reader and when a star does not render.
 */
const VALUES = [1, 2, 3, 4, 5] as const;

/** A word for each star, shown under the row once one is picked. */
const WORDS = ['Poor', 'Fair', 'Good', 'Very good', 'Excellent'] as const;

export function StarRating({
  legend,
  name = 'rating',
  defaultValue,
  compact = false,
  number,
}: {
  legend: string;
  name?: string;
  defaultValue?: number;
  /** Smaller stars and no hint line, for the form on a session page. */
  compact?: boolean;
  /** The question's number on a longer form, shown before the legend. */
  number?: number;
}) {
  return (
    <fieldset className="border-0 p-0">
      <legend className={`block font-semibold text-ink ${compact ? 'mb-1.5 text-sm' : 'mb-2'}`}>
        {number ? <span className="question-number">{number}</span> : null}
        {legend}
      </legend>

      {/* The stars up to the picked one fill gold (see .star-row in attendee.css). */}
      <div className={`star-row grid grid-cols-5 ${compact ? 'max-w-64 gap-1' : 'max-w-80 gap-1'}`}>
        {VALUES.map((value) => (
          <label
            key={value}
            className={`pressable group relative flex ${compact ? 'min-h-11' : 'min-h-12'} min-w-0 cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-transparent has-[:checked]:border-primary has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent`}
          >
            {/*
              The input covers the whole label rather than being hidden off
              screen, so the thing a thumb lands on is the control itself.
              It keeps its place in the accessibility tree, and the focus ring
              is drawn on the label around it.
            */}
            <input
              type="radio"
              name={name}
              value={value}
              required
              defaultChecked={defaultValue === value}
              className="absolute inset-0 m-0 cursor-pointer appearance-none opacity-0"
            />
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              className={`star pointer-events-none ${compact ? 'size-7' : 'size-9'}`}
            >
              <path d="M12 2.6l2.9 6 6.6.8-4.9 4.5 1.3 6.5L12 17.2l-5.9 3.2 1.3-6.5L2.5 9.4l6.6-.8z" />
            </svg>
            <span className="sr-only">
              {value} {value === 1 ? 'star' : 'stars'}, {WORDS[value - 1]}
            </span>
          </label>
        ))}
      </div>

      {compact ? null : (
        <p className="mt-1 text-sm text-ink-soft">
          <span className="star-word" aria-hidden="true">
            {WORDS.map((word, i) => (
              <span key={word} data-star={i + 1}>
                {word}
              </span>
            ))}
          </span>
          <span className="star-hint">Tap a star: 1 is poor, 5 is excellent.</span>
        </p>
      )}
    </fieldset>
  );
}
