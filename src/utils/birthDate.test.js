import { ageFrom, formatTyped, latestBirthDate, parseTyped } from './birthDate';

const NOW = new Date(2026, 11, 20);
const type = (keys) => [...keys].reduce((text, key) => formatTyped(text + key, text), '');

test('adds the slashes while typing', () => {
  expect(type('15031985')).toBe('15/03/1985');
  expect(type('5/3/1985')).toBe('05/03/1985');
  expect(type('15.03.1985')).toBe('15/03/1985');
  expect(type('150319859')).toBe('15/03/1985');
});

test('accepts browser autofill and leaves deleting alone', () => {
  expect(formatTyped('1985-03-15')).toBe('15/03/1985');
  expect(formatTyped('1/03/1985', '15/03/1985')).toBe('1/03/1985');
  expect(formatTyped('17/03/1985', '1/03/1985')).toBe('17/03/1985');
  expect(formatTyped('15/0', '15/03')).toBe('15/0');
});

test('checks the date', () => {
  expect(parseTyped('15/03/1985', NOW)).toEqual({ iso: '1985-03-15', error: '' });
  expect(parseTyped('1/3/1985', NOW).iso).toBe('1985-03-01');
  expect(parseTyped('29/02/2000', NOW).iso).toBe('2000-02-29');
  expect(parseTyped('15/03/19', NOW)).toEqual({ iso: '', error: '' });
  expect(parseTyped('31/02/1985', NOW).error).toMatch(/does not look right/);
  expect(parseTyped('03/15/1985', NOW).error).toMatch(/does not look right/);
});

test('18 today is old enough, 18 tomorrow is not', () => {
  expect(latestBirthDate(NOW)).toBe('2008-12-20');
  expect(parseTyped('20/12/2008', NOW).iso).toBe('2008-12-20');
  expect(parseTyped('21/12/2008', NOW).error).toMatch(/18 or older/);
  expect(ageFrom('2008-12-20', NOW)).toBe(18);
  expect(ageFrom('1985-12-21', NOW)).toBe(40);
});
