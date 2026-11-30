import { expect, test } from 'vitest';
import { filterEvents } from '../../src/filter/index.js';
import type { EventFilters } from '../../src/types.js';
import { dataset, field, fixture, ids } from './data.js';

test('optional filters combine with AND and leave matching events in input order', () => {
  const events = [
    fixture('late-open', 'online', 'open', '2026-12-03T00:00:00Z'),
    fixture('in-person-open', 'in-person', 'open', '2026-12-02T00:00:00Z'),
    fixture('online-students', 'online', 'student-only', '2026-12-02T00:00:00Z'),
    fixture('hybrid-students', 'hybrid', 'student-only', '2026-12-02T00:00:00Z'),
    fixture('past-open', 'online', 'open', '2026-11-30T23:59:59Z'),
    fixture('midnight-open', 'online', 'open', '2026-12-01T00:00:00Z'),
  ];
  const original = structuredClone(events);
  const cases: [EventFilters, string[]][] = [
    [{}, ['late-open', 'in-person-open', 'online-students', 'hybrid-students', 'past-open', 'midnight-open']],
    [{ mode: 'in-person' }, ['in-person-open']],
    [{ mode: 'hybrid' }, ['hybrid-students']],
    [{ eligibility: 'student-only' }, ['online-students', 'hybrid-students']],
    [{ after: '2026-12-01' }, ['late-open', 'in-person-open', 'online-students', 'hybrid-students', 'midnight-open']],
    [{ mode: 'online', eligibility: 'open', after: '2026-12-01' }, ['late-open', 'midnight-open']],
  ];
  for (const [filters, expected] of cases) {
    expect(ids(filterEvents(events, filters)), JSON.stringify(filters)).toEqual(expected);
  }
  expect(events).toEqual(original);
});

test('after includes UTC midnight, handles offsets and excludes earlier or invalid deadlines', () => {
  const events = [
    fixture('one-millisecond-before', 'online', 'open', '2026-11-11T23:59:59.999Z'),
    fixture('equal', 'online', 'open', '2026-11-12T00:00:00Z'),
    fixture('equal-positive-offset', 'online', 'open', '2026-11-12T01:00:00+01:00'),
    fixture('equal-negative-offset', 'online', 'open', '2026-11-11T23:00:00-01:00'),
    fixture('offset-before', 'online', 'open', '2026-11-12T00:30:00+01:00'),
    fixture('offset-after', 'online', 'open', '2026-11-11T23:30:00-01:00'),
    fixture('invalid', 'online', 'open', 'not-a-date'),
  ];
  expect(ids(filterEvents(events, { after: '2026-11-12' }))).toEqual([
    'equal', 'equal-positive-offset', 'equal-negative-offset', 'offset-after',
  ]);
});

test('uncertain fields are excluded only when constrained; supplied unknowns stay unknown', () => {
  for (const status of ['unknown', 'conflict'] as const) {
    const event = fixture(status, 'online', 'open', '2026-12-01T00:00:00Z');
    event.fields.attendanceMode = field('online', status);
    event.fields.eligibility = field('open', status);
    event.fields.deadline = field('2026-12-01T00:00:00Z', status);
    expect(ids(filterEvents([event], {}))).toEqual([status]);
    for (const options of [{ mode: 'online' as const }, { eligibility: 'open' as const }, { after: '2026-11-12' }]) {
      expect(filterEvents([event], options)).toEqual([]);
    }
  }
  const nullEvent = fixture('null', 'online', 'open', '2026-12-01T00:00:00Z');
  nullEvent.fields.deadline = field(null, 'unknown');
  expect(filterEvents([nullEvent], { after: '2026-11-12' })).toEqual([]);
  expect(ids(filterEvents(dataset.events, { eligibility: 'open' }))).toEqual(
    dataset.events.filter((e) => e.fields.eligibility.status === 'verified' && e.fields.eligibility.value === 'open').map((e) => e.id),
  );
});

test('invalid filter options throw instead of silently returning misleading matches', () => {
  for (const options of [{ mode: 'remote' }, { eligibility: '' }, { after: '2026-02-30' }, { after: '2026-2-01' }]) {
    expect(() => filterEvents([], options as Parameters<typeof filterEvents>[1])).toThrow();
  }
});
