import { expect, test, vi } from 'vitest';
import { createApi } from '../../src/api/index.js';
import { dataset } from '../acceptance/data.js';

test('accepts leap days and all documented filter values without normalizing options', async () => {
  const filter = vi.fn(async () => []);
  const app = createApi(dataset, filter);
  for (const mode of ['online', 'in-person', 'hybrid', 'unknown']) {
    for (const eligibility of ['open', 'student-only', 'students', 'unknown']) {
      const response = await app.request(`/api/events?mode=${mode}&eligibility=${eligibility}&after=2000-02-29`);
      expect(response.status).toBe(200);
      expect(filter).toHaveBeenLastCalledWith(dataset.events, { mode, eligibility, after: '2000-02-29' });
    }
  }
});

test('non-list routes ignore query filters without invoking filtering', async () => {
  const filter = vi.fn(() => dataset.events);
  const app = createApi(dataset, filter);
  for (const path of ['/api/dataset', '/api/evidence', `/api/events/${dataset.events[0].id}`]) {
    expect((await app.request(`${path}?mode=invalid`)).status).toBe(200);
  }
  expect(filter).not.toHaveBeenCalled();
});
