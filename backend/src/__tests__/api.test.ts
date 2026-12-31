import { describe, it, expect } from 'vitest';
import request from 'supertest';
import app from '../app';

describe('GodLike Warriors Backend API', () => {
  it('GET /health returns ok status', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.service).toBe('gw-backend');
  });

  it('Public GET endpoints return 200', async () => {
    const paths = [
      '/api/v1/public/overview',
      '/api/v1/public/colleges',
      '/api/v1/public/tournaments',
      '/api/v1/public/leaderboards',
      '/api/v1/public/calendar',
      '/api/v1/public/calendar.ics',
      '/api/v1/public/sponsors/live',
      '/api/v1/games',
    ];

    for (const p of paths) {
      const res = await request(app).get(p);
      expect(res.status, `Expected 200 for ${p}`).toBe(200);
    }
  }, 30000);

  it('Protected endpoints enforce authentication (401)', async () => {
    const protectedGetPaths = [
      '/api/v1/auth/me',
      '/api/v1/auth/realtime-config',
      '/api/v1/notifications',
      '/api/v1/colleges/my-college',
      '/api/v1/players',
      '/api/v1/teams',
      '/api/v1/player/me',
      '/api/v1/super-admin/dashboard',
      '/api/v1/admin/webhooks',
    ];

    for (const p of protectedGetPaths) {
      const res = await request(app).get(p);
      expect(res.status, `Expected 401 for ${p}`).toBe(401);
    }

    const readAllRes = await request(app).post('/api/v1/notifications/read-all');
    expect(readAllRes.status).toBe(401);
  });

  it('Validation errors return 400 on malformed auth payloads', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'a', password: '1' });
    expect(res.status).toBe(400);
  });
});
