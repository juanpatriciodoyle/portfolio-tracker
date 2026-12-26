/**
 * The day's críptico on a board by the lighthouse door: the clue, a box for each letter, help for whoever asks, and the
 * site it comes from. Spanish only, and ordinary page text: the letters are typed into it.
 */
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { Criptico } from '../../../contracts/criptico';
import { useTranslation } from '../../../i18n/useTranslation';
import { boxes, helpShown, isRight, lettersOf, wordsOf } from '../../../lib/sea/criptico';

/** How long the board stays once solved, showing how the clue worked. */
const EXPLAINED_MS = 6000;

interface Props {
  clue: Criptico;
  /** He has the word: the helps it took. */
  onSolved: (helps: number) => void;
  /** Read and done with. */
  onDone: () => void;
  /** A letter typed. */
  onType?: () => void;
}

export function CripticoBoard({ clue, onSolved, onDone, onType }: Props) {
  const { t } = useTranslation();
  const [helps, setHelps] = useState(0);
  const [typed, setTyped] = useState('');
  const [solved, setSolved] = useState(false);
  const field = useRef<HTMLInputElement>(null);

  const answer = lettersOf(clue.answer);
  const words = wordsOf(clue.answer);
  const shown = helpShown(clue, helps);
  const filled = boxes(clue.answer, shown.letters, typed);
  const next = filled.findIndex((letter) => !letter);
  const wrong = !solved && next < 0 && !isRight(clue.answer, filled);

  useEffect(() => field.current?.focus(), []);
  useEffect(() => {
    if (!solved) return;
    const timer = setTimeout(onDone, EXPLAINED_MS);
    return () => clearTimeout(timer);
  }, [solved, onDone]);

  /** Solved by typing or by the last help, it is told once. */
  const settle = (nextHelps: number, nextTyped: string) => {
    setHelps(nextHelps);
    setTyped(nextTyped);
    if (!isRight(clue.answer, boxes(clue.answer, helpShown(clue, nextHelps).letters, nextTyped))) return;
    setSolved(true);
    onSolved(nextHelps);
  };
  const help = () => {
    const given = helpShown(clue, helps + 1).letters;
    // A letter given takes the place of the first one typed.
    settle(helps + 1, typed.slice(given - shown.letters));
    field.current?.focus();
  };

  return (
    <form className="sea-board" data-solved={solved ? '' : undefined} onSubmit={(event) => event.preventDefault()}>
      <p className="sea-board__clue" lang="es">
        {clue.parts.map((part, index) => (
          <span key={index} data-role={part.role && (solved || (shown.roles as string[]).includes(part.role)) ? part.role : undefined}>
            {part.text}
          </span>
        ))}{' '}
        <span className="sea-board__count">({words.join(', ')})</span>
      </p>
      <div className="sea-board__boxes" data-wrong={wrong ? '' : undefined} style={{ '--longest': Math.max(...words) } as CSSProperties} onClick={() => field.current?.focus()}>
        {words.map((length, word) => {
          const start = words.slice(0, word).reduce((sum, each) => sum + each, 0);
          return (
            <span key={word} className="sea-board__word">
              {Array.from({ length }, (_, letter) => (
                <span key={letter} className="sea-board__box" data-given={start + letter < shown.letters ? '' : undefined} data-next={!solved && start + letter === next ? '' : undefined}>
                  {solved ? answer[start + letter] : filled[start + letter]}
                </span>
              ))}
            </span>
          );
        })}
        <input
          ref={field}
          className="sea-board__field"
          value={typed}
          readOnly={solved}
          aria-label={t('login.sea.answer', { count: answer.length })}
          autoCapitalize="characters"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          onChange={(event) => {
            const next = lettersOf(event.target.value).slice(0, answer.length - shown.letters);
            if (next.length > typed.length) onType?.();
            settle(helps, next);
          }}
          // The boxes show no caret to move: typing always goes on at the end.
          onKeyDown={(event) => event.key.startsWith('Arrow') && event.preventDefault()}
        />
      </div>
      {solved ? (
        <p className="sea-board__explain" role="status">
          <span className="sea-board__unseen">{t('login.sea.solved')} </span>
          {clue.explanation}
        </p>
      ) : (
        <button type="button" className="sea-board__help" onClick={help}>
          {t('login.sea.hint')}
        </button>
      )}
      <p className="sea-board__credit">
        {clue.author && <span>{t('login.sea.by', { author: clue.author })} · </span>}
        <a href={clue.site.url} target="_blank" rel="noreferrer">
          {clue.site.name}
        </a>
      </p>
    </form>
  );
}
