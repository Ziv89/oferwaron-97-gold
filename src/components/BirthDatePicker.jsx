// ============================================
// BirthDatePicker.jsx - date of birth on the register form
//
// Two quick ways, no scrolling through years one by one:
//   type it - 15031985 becomes 15/03/1985
//   calendar button - tap the decade, year, month, then day
// onChange gets YYYY-MM-DD, or '' while the date is incomplete / not valid.
// ============================================
import React, { useEffect, useRef, useState } from 'react';
import { FaCalendarAlt } from 'react-icons/fa';
import { useBackClose } from '../utils/nativeApp';
import {
  MIN_AGE, ageFrom, daysInMonth, formatTyped, isoToText, latestBirthDate, parseTyped, toIso,
} from '../utils/birthDate';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December'];
const START_DECADE = 1980;
const DECADES_SHOWN = 8;

const spelledOut = (iso) => {
  const [year, month, day] = iso.split('-').map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
};

const range = (from, count) => Array.from({ length: count }, (_, i) => from + i);

export default function BirthDatePicker({ id, value, onChange, onKeyDown }) {
  const [text, setText] = useState(() => isoToText(value));
  const [open, setOpen] = useState(false);
  const [view, setView] = useState('year'); // 'year' | 'month' | 'day'
  const [decade, setDecade] = useState(START_DECADE);
  const [year, setYear] = useState(null);
  const [month, setMonth] = useState(null);
  const panelRef = useRef(null);
  const toggleRef = useRef(null);

  const latest = latestBirthDate();
  const maxYear = Number(latest.slice(0, 4));
  const firstDecade = Math.floor(maxYear / 10) * 10 - (DECADES_SHOWN - 1) * 10;
  const decades = range(0, DECADES_SHOWN).map((i) => firstDecade + i * 10);
  const { error } = parseTyped(text);

  const close = () => {
    setOpen(false);
    toggleRef.current?.focus();
  };
  useBackClose(open, close);

  // Each step replaces the buttons, so move the focus to the new ones
  useEffect(() => {
    if (open) panelRef.current?.focus({ preventScroll: true });
  }, [open, view]);

  const toggle = () => {
    if (open) {
      close();
      return;
    }
    const [y, m] = value ? value.split('-').map(Number) : [null, null];
    setYear(y);
    setMonth(m);
    setDecade(y ? Math.max(firstDecade, Math.floor(y / 10) * 10) : START_DECADE);
    setView('year');
    setOpen(true);
  };

  const type = (e) => {
    const next = formatTyped(e.target.value, text);
    setText(next);
    onChange(parseTyped(next).iso);
  };

  const pickDay = (day) => {
    const iso = toIso(year, month, day);
    setText(isoToText(iso));
    onChange(iso);
    close();
  };

  const cell = (key, label, selected, disabled, onClick, ariaLabel) => (
    <button
      key={key}
      type="button"
      className={`dob-cell${selected ? ' is-selected' : ''}`}
      aria-pressed={selected}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={onClick}
    >
      {label}
    </button>
  );

  return (
    <div className="dob-picker">
      <div className="dob-field">
        <input
          id={id}
          type="text"
          className="contact-input"
          placeholder="DD/MM/YYYY"
          value={text}
          onChange={type}
          onKeyDown={onKeyDown}
          autoComplete="bday"
          inputMode="numeric"
          aria-invalid={Boolean(error)}
          aria-describedby={`${id}-hint`}
        />
        <button
          ref={toggleRef}
          type="button"
          className="dob-toggle"
          onClick={toggle}
          aria-expanded={open}
          aria-label={open ? 'Close calendar' : 'Choose date of birth from calendar'}
        >
          <FaCalendarAlt aria-hidden="true" />
        </button>
      </div>

      <p id={`${id}-hint`} className={`dob-hint${error ? ' is-error' : ''}`} aria-live="polite">
        {error
          || (value
            ? `${spelledOut(value)} (age ${ageFrom(value)})`
            : `Type day, month, year or tap the calendar. Members must be ${MIN_AGE} or older.`)}
      </p>

      {open && (
        <div
          ref={panelRef}
          className="dob-panel"
          role="group"
          aria-label={`Choose your birth ${view}`}
          tabIndex={-1}
          onKeyDown={(e) => {
            if (e.key === 'Escape') close();
          }}
        >
          {/* Tap a step to go back and change it */}
          <div className="dob-steps">
            <button type="button" className={view === 'year' ? 'is-current' : ''} onClick={() => setView('year')}>
              {year || 'Year'}
            </button>
            <button
              type="button"
              className={view === 'month' ? 'is-current' : ''}
              disabled={!year}
              onClick={() => setView('month')}
            >
              {month ? MONTHS[month - 1] : 'Month'}
            </button>
            <button
              type="button"
              className={view === 'day' ? 'is-current' : ''}
              disabled={!year || !month}
              onClick={() => setView('day')}
            >
              Day
            </button>
          </div>

          {view === 'year' && (
            <>
              <p className="dob-caption">Decade</p>
              <div className="dob-grid dob-grid--decades">
                {decades.map((d) => cell(d, `${d}s`, d === decade, false, () => setDecade(d)))}
              </div>
              <p className="dob-caption">Year</p>
              <div className="dob-grid dob-grid--years">
                {range(decade, 10).map((y) => cell(y, y, y === year, y > maxYear, () => {
                  setYear(y);
                  setMonth(null);
                  setView('month');
                }))}
              </div>
            </>
          )}

          {view === 'month' && (
            <div className="dob-grid dob-grid--months">
              {MONTHS.map((name, i) => cell(
                name, name.slice(0, 3), i + 1 === month, toIso(year, i + 1, 1) > latest,
                () => {
                  setMonth(i + 1);
                  setView('day');
                },
                name
              ))}
            </div>
          )}

          {view === 'day' && (
            <div className="dob-grid dob-grid--days">
              {range(1, daysInMonth(year, month)).map((d) => {
                const iso = toIso(year, month, d);
                return cell(d, d, iso === value, iso > latest, () => pickDay(d));
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
