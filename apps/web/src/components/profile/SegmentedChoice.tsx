import SlidingIndicator from '../SlidingIndicator';

interface SegmentedChoiceProps<T extends string> {
  /** The radio group's name; keep it unique on the page. */
  name: string;
  legend: string;
  options: readonly { value: T; label: string }[];
  /** Null while nothing is picked yet. */
  value: T | null;
  onChange: (value: T) => void;
  /** The document did not say this and it is still empty: drawn with a warning border. */
  unread?: boolean;
  /** Id of the element that explains an error; set only while there is one. */
  errorId?: string;
}

/** A row of mutually exclusive choices, built on radio buttons. */
export default function SegmentedChoice<T extends string>({ name, legend, options, value, onChange, unread = false, errorId }: SegmentedChoiceProps<T>) {
  return (
    <fieldset className={`profile-segmented${unread ? ' is-unread' : ''}`} aria-describedby={errorId}>
      <legend className="form-label">{legend}</legend>
      <div className="profile-segmented__rail">
        {options.map((option) => (
          <label key={option.value} className={`profile-segmented__option${option.value === value ? ' is-selected' : ''}`}>
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
              className="visually-hidden"
              aria-invalid={errorId ? true : undefined}
            />
            {option.value === value && <SlidingIndicator id={name} choice={option.value} className="profile-segmented__mark" layout="position" radius={6} />}
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
