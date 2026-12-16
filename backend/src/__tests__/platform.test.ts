import { describe, it, expect } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import { createApp } from '../app';
import { detectSeasonClashes } from '../services/clash.service';
import { prisma } from '../lib/prisma';

const app = createApp();

describe('GodLike Warriors Platform Backend', () => {
  it('returns healthy status from /health', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });

  it('serves public overview and ICS calendar export', async () => {
    const overview = await request(app).get('/api/v1/public/overview');
    expect(overview.status).toBe(200);
    expect(Array.isArray(overview.body.games)).toBe(true);

    const ics = await request(app).get('/api/v1/public/calendar.ics');
    expect(ics.status).toBe(200);
    expect(ics.text).toContain('BEGIN:VCALENDAR');
    expect(ics.text).toContain('END:VCALENDAR');
  });

  it('detects season schedule clashes (level ordering, advancement buffer, exam overlap)', () => {
    const warnings = detectSeasonClashes(
      [
        {
          id: 't1',
          seasonId: 's1',
          gameId: 'g1',
          templateId: null,
          hostCollegeId: null,
          name: 'City Championship',
          bannerUrl: null,
          level: 'CITY',
          type: 'PIPELINE',
          city: 'Mumbai',
          state: 'Maharashtra',
          venueOrOnline: 'ONLINE',
          startDate: new Date('2027-09-10T00:00:00Z'),
          endDate: new Date('2027-09-15T00:00:00Z'),
          registrationStart: new Date('2027-08-20T00:00:00Z'),
          registrationEnd: new Date('2027-09-05T00:00:00Z'),
          rosterLockAt: new Date('2027-09-08T00:00:00Z'),
          advancementDeadline: null,
          maxSlots: 16,
          capPerCollege: 2,
          format: 'SINGLE_ELIMINATION',
          eligibilityRules: {},
          qualificationRules: {},
          prizes: {},
          proofRequirements: {},
          sponsorOpen: false,
          isApproved: true,
          isCancelled: false,
          cancelReason: null,
          status: 'UPCOMING',
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        {
          id: 't2',
          seasonId: 's1',
          gameId: 'g1',
          templateId: null,
          hostCollegeId: null,
          name: 'State Championship',
          bannerUrl: null,
          level: 'STATE',
          type: 'PIPELINE',
          city: null,
          state: 'Maharashtra',
          venueOrOnline: 'ONLINE',
          startDate: new Date('2027-09-12T00:00:00Z'),
          endDate: new Date('2027-09-18T00:00:00Z'),
          registrationStart: new Date('2027-09-01T00:00:00Z'),
          registrationEnd: new Date('2027-09-10T00:00:00Z'),
          rosterLockAt: new Date('2027-09-11T00:00:00Z'),
          advancementDeadline: null,
          maxSlots: 16,
          capPerCollege: 2,
          format: 'SINGLE_ELIMINATION',
          eligibilityRules: {},
          qualificationRules: {},
          prizes: {},
          proofRequirements: {},
          sponsorOpen: false,
          isApproved: true,
          isCancelled: false,
          cancelReason: null,
          status: 'UPCOMING',
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ],
      [
        {
          id: 'h1',
          seasonId: 's1',
          title: 'University Exams',
          category: 'EXAM_PERIOD',
          startDate: new Date('2027-09-14T00:00:00Z'),
          endDate: new Date('2027-09-25T00:00:00Z'),
          state: 'Maharashtra',
          createdAt: new Date(),
        },
      ],
      5
    );

    const types = warnings.map((w) => w.type);
    expect(types).toContain('LEVEL_ORDER_VIOLATION');
    expect(types).toContain('SAME_GAME_DATE_OVERLAP');
    expect(types).toContain('HOLIDAY_OR_EXAM_OVERLAP');
  });

  it('enforces RBAC isolation, Firebase token rejection, and cleans up ephemeral test rows', async () => {
    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const passHash = await bcrypt.hash('TestPass@123', 6);
    const createdUserIds: string[] = [];
    let createdGameId: string | null = null;

    try {
      const collegeUser = await prisma.user.create({
        data: {
          email: `test-ca-${suffix}@example.com`,
          name: 'Ephemeral College Admin',
          passwordHash: passHash,
          role: 'COLLEGE_ADMIN',
        },
      });
      createdUserIds.push(collegeUser.id);

      const game = await prisma.game.create({
        data: {
          slug: `test-game-${suffix}`,
          name: 'Test Game',
          shortCode: 'TG',
        },
      });
      createdGameId = game.id;

      const caLogin = await request(app).post('/api/v1/auth/login').send({
        identifier: collegeUser.email,
        password: 'TestPass@123',
      });
      expect(caLogin.status).toBe(200);
      const caToken = caLogin.body.token;

      const denied = await request(app)
        .get('/api/v1/super-admin/dashboard')
        .set('Authorization', `Bearer ${caToken}`);
      expect(denied.status).toBe(403);

      const badTourney = await request(app)
        .post('/api/v1/tournaments')
        .set('Authorization', `Bearer ${caToken}`)
        .send({
          gameId: game.id,
          name: 'Unauthorized City Event',
          level: 'CITY',
          startDate: '2027-10-01T10:00:00.000Z',
          endDate: '2027-10-03T18:00:00.000Z',
        });
      expect(badTourney.status).toBe(403);

      const fbMissing = await request(app).post('/api/v1/auth/firebase').send({});
      expect(fbMissing.status).toBe(400);
      const fbInvalid = await request(app)
        .post('/api/v1/auth/firebase')
        .send({ idToken: 'not-a-valid-firebase-jwt' });
      expect(fbInvalid.status).toBe(401);
    } finally {
      if (createdGameId) {
        await prisma.game.delete({ where: { id: createdGameId } }).catch(() => {});
      }
      if (createdUserIds.length > 0) {
        await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } }).catch(() => {});
      }
    }
  }, 15000);
});
