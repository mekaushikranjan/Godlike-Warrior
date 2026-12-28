import { Router } from 'express';
import multer from 'multer';
import {
  collegePublicProfileSchema,
  collegeRegistrationSchema,
  collegeReviewSchema,
  DEFAULT_OPEN_DECISIONS,
  PERMISSIONS,
} from '../shared';
import { prisma } from '../lib/prisma';
import {
  assertCollegeOwnership,
  authenticate,
  requireAdminTotp,
  requirePermission,
} from '../middleware/auth';
import { recordAuditLog } from '../lib/audit';
import { readEncryptedFile, saveEncryptedFile } from '../services/storage.service';
import { generateAuthorisationPdf } from '../services/pdf.service';
import { dispatchNotification, notifyAllSuperAdmins, notifyAnnouncementAudience } from '../services/notifications.service';
import { expireElapsedCollegeAdmins, parseCourseEndMonth } from '../services/college-tenure.service';

const router = Router();
const ALLOWED_DOC_MIMES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_DOC_MIMES.has(file.mimetype)) {
      cb(new Error('Only PDF, JPG, PNG, or WebP files are allowed for institutional proofs.'));
      return;
    }
    cb(null, true);
  },
});

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

// Search listed colleges that have no admin yet (PDF §2.2 step 3)
router.get('/search-claimable', authenticate, async (req, res) => {
  await expireElapsedCollegeAdmins().catch(() => {});
  const q = String(req.query.q || '').trim();
  const searchFilter = q
    ? {
        OR: [
          { name: { contains: q, mode: 'insensitive' as const } },
          { city: { contains: q, mode: 'insensitive' as const } },
        ],
      }
    : {};

  const [colleges, alreadyRegistered] = await Promise.all([
    prisma.college.findMany({
      where: {
        adminUserId: null,
        mergedIntoCollegeId: null,
        ...searchFilter,
      },
      select: {
        id: true,
        name: true,
        type: true,
        affiliatedUniversity: true,
        address: true,
        city: true,
        state: true,
        pinCode: true,
        officialWebsite: true,
        officialEmailDomain: true,
        logoUrl: true,
        registrationNumber: true,
        principalName: true,
        principalContact: true,
        status: true,
      },
      take: 20,
    }),
    q
      ? prisma.college.findMany({
          where: {
            adminUserId: { not: null },
            mergedIntoCollegeId: null,
            ...searchFilter,
          },
          select: {
            id: true,
            name: true,
            city: true,
            state: true,
            status: true,
          },
          take: 10,
        })
      : Promise.resolve([]),
  ]);
  return res.json({ colleges, alreadyRegistered });
});

// Register or claim a college (PDF §2.2 & §2.3)
router.post('/register', authenticate, async (req, res) => {
  const parsed = collegeRegistrationSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten() });
  }
  const data = parsed.data;

  const settings = await prisma.platformSetting.findUnique({ where: { key: 'open_decisions' } });
  const openDecisions = (settings?.value as any) || DEFAULT_OPEN_DECISIONS;

  if (!data.existingCollegeId && !openDecisions.allowCollegeAdminNewUnlistedCollege) {
    return res.status(403).json({
      error: 'Adding unlisted colleges by college admins is disabled; contact Super Admin.',
    });
  }

  const parsedTenure = parseCourseEndMonth(data.adminCourseEndMonth);
  if (data.submitNow && !parsedTenure) {
    return res.status(400).json({
      error: 'Valid course completion month (MM/YY) is required to appoint a Campus Admin.',
    });
  }
  if (parsedTenure && parsedTenure.endDate <= new Date()) {
    return res.status(400).json({
      error: 'Course completion month (MM/YY) must be in the future.',
    });
  }

  const existingForUser = await prisma.college.findUnique({
    where: { adminUserId: req.user!.id },
  });

  if (data.submitNow) {
    const targetCollegeId = data.existingCollegeId || existingForUser?.id;
    const uploadedDocs = targetCollegeId
      ? await prisma.collegeDocument.findMany({
          where: { collegeId: targetCollegeId },
          select: { category: true },
        })
      : [];
    const uploadedCategories = new Set(uploadedDocs.map((d) => d.category));
    const requiredCategories = ['SIGNED_AUTHORISATION', 'ADMIN_GOVT_ID', 'ADMIN_COLLEGE_ID'];
    const missingCategories = requiredCategories.filter((c) => !uploadedCategories.has(c));
    if (missingCategories.length > 0) {
      return res.status(400).json({
        error:
          'Save your draft and upload all 3 required documents (Signed Authorisation PDF, Government ID, and College ID) before submitting for review.',
        missingCategories,
      });
    }
  }

  let college;
  if (data.existingCollegeId) {
    const existing = await prisma.college.findUnique({ where: { id: data.existingCollegeId } });
    if (!existing) return res.status(404).json({ error: 'Selected college not found' });
    if (existing.adminUserId && existing.adminUserId !== req.user!.id) {
      return res.status(409).json({ error: 'This college already has an assigned admin.' });
    }
    college = await prisma.college.update({
      where: { id: existing.id },
      data: {
        adminUserId: req.user!.id,
        adminCourseEndMonth: parsedTenure?.normalized ?? existing.adminCourseEndMonth,
        adminAppointedUntil: parsedTenure?.endDate ?? existing.adminAppointedUntil,
        status: data.submitNow ? 'SUBMITTED' : 'DRAFT',
        ...(data.logoUrl ? { logoUrl: data.logoUrl } : {}),
        principalName: data.principalName,
        principalContact: data.principalContact,
        facultyAdvisorName: data.facultyAdvisorName || null,
        facultyAdvisorContact: data.facultyAdvisorContact || null,
      },
    });
  } else {
    // Prevent duplicate registration if another Campus Admin is already assigned to this college
    const duplicateConditions: any[] = [];
    if (data.name && data.city) {
      duplicateConditions.push({
        AND: [
          { name: { equals: data.name, mode: 'insensitive' } },
          { city: { equals: data.city, mode: 'insensitive' } },
        ],
      });
    } else if (data.name) {
      duplicateConditions.push({ name: { equals: data.name, mode: 'insensitive' } });
    }
    if (data.officialEmailDomain) {
      duplicateConditions.push({
        officialEmailDomain: { equals: data.officialEmailDomain, mode: 'insensitive' },
      });
    }
    if (data.registrationNumber) {
      duplicateConditions.push({
        registrationNumber: { equals: data.registrationNumber, mode: 'insensitive' },
      });
    }

    if (duplicateConditions.length > 0) {
      const takenCollege = await prisma.college.findFirst({
        where: {
          adminUserId: { not: null },
          NOT: { adminUserId: req.user!.id },
          mergedIntoCollegeId: null,
          OR: duplicateConditions,
        },
        select: { id: true, name: true, city: true },
      });
      if (takenCollege) {
        return res.status(409).json({
          error: `${takenCollege.name}${takenCollege.city ? ` (${takenCollege.city})` : ''} is already registered with an assigned Campus Admin. Multiple Campus Admins cannot apply for the same college.`,
        });
      }
    }

    if (existingForUser) {
      college = await prisma.college.update({
        where: { id: existingForUser.id },
        data: {
          name: data.name,
          type: data.type,
          affiliatedUniversity: data.affiliatedUniversity,
          address: data.address,
          city: data.city,
          state: data.state,
          pinCode: data.pinCode,
          officialWebsite: data.officialWebsite,
          officialEmailDomain: data.officialEmailDomain,
          logoUrl: data.logoUrl || null,
          registrationNumber: data.registrationNumber || null,
          principalName: data.principalName,
          principalContact: data.principalContact,
          facultyAdvisorName: data.facultyAdvisorName || null,
          facultyAdvisorContact: data.facultyAdvisorContact || null,
          status: data.submitNow ? 'SUBMITTED' : 'DRAFT',
        },
      });
    } else {
      const baseSlug = slugify(data.name);
      const uniqueSlug = `${baseSlug}-${Date.now().toString(36).slice(-4)}`;
      college = await prisma.college.create({
        data: {
          slug: uniqueSlug,
          name: data.name,
          type: data.type,
          affiliatedUniversity: data.affiliatedUniversity,
          address: data.address,
          city: data.city,
          state: data.state,
          pinCode: data.pinCode,
          officialWebsite: data.officialWebsite,
          officialEmailDomain: data.officialEmailDomain,
          logoUrl: data.logoUrl || null,
          registrationNumber: data.registrationNumber || null,
          principalName: data.principalName,
          principalContact: data.principalContact,
          facultyAdvisorName: data.facultyAdvisorName || null,
          facultyAdvisorContact: data.facultyAdvisorContact || null,
          status: data.submitNow ? 'SUBMITTED' : 'DRAFT',
          isPublicLive: false,
          adminUserId: req.user!.id,
          adminCourseEndMonth: parsedTenure?.normalized ?? null,
          adminAppointedUntil: parsedTenure?.endDate ?? null,
        },
      });
    }
  }

  const registration = await prisma.collegeRegistration.create({
    data: {
      collegeId: college.id,
      submittedByUserId: req.user!.id,
      status: data.submitNow ? 'SUBMITTED' : 'DRAFT',
      preferredGames: data.preferredGames,
      adminName: data.adminName,
      adminDesignation: data.adminDesignation,
      adminOfficialEmail: data.adminOfficialEmail,
      adminPhone: data.adminPhone,
      adminCourseEndMonth: parsedTenure?.normalized ?? null,
      adminAppointedUntil: parsedTenure?.endDate ?? null,
      acceptedCodeOfConduct: data.acceptedCodeOfConduct,
      acceptedDataProtection: data.acceptedDataProtection,
      acceptedPlatformTerms: data.acceptedPlatformTerms,
      submittedAt: data.submitNow ? new Date() : null,
    },
  });

  if (data.submitNow) {
    await notifyAllSuperAdmins(
      'New College Registration Submitted',
      `${college.name} (${college.city}, ${college.state}) submitted registration for review.`,
      'COLLEGE_REGISTRATION',
      '/super-admin/colleges'
    );
  }

  await recordAuditLog({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    action: data.submitNow ? 'COLLEGE_REGISTRATION_SUBMITTED' : 'COLLEGE_REGISTRATION_DRAFT',
    entityType: 'College',
    entityId: college.id,
    afterValue: { status: college.status, registrationId: registration.id },
    ipAddress: req.ip,
  });

  return res.status(201).json({ college, registration });
});

// Prefilled authorisation form PDF download (PDF §2.2 step 5)
router.post('/my-college/authorisation-pdf', authenticate, async (req, res) => {
  const college = await prisma.college.findUnique({ where: { adminUserId: req.user!.id } });
  const payload = {
    college: college || req.body.college || {},
    adminName: req.body.adminName || req.user!.name,
    adminDesignation: req.body.adminDesignation || 'Esports Coordinator',
    adminOfficialEmail: req.body.adminOfficialEmail || req.user!.email || '',
    adminPhone: req.body.adminPhone || req.user!.phone || '',
  };

  const pdfBuffer = await generateAuthorisationPdf(payload);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', 'attachment; filename="college-authorisation-form.pdf"');
  return res.send(pdfBuffer);
});

// Encrypted upload of Admin Govt ID, College ID, or Signed Authorisation PDF (PDF §2.3 & §7)
router.post(
  '/my-college/documents',
  authenticate,
  upload.single('file'),
  async (req, res) => {
    const college = await prisma.college.findUnique({ where: { adminUserId: req.user!.id } });
    if (!college) {
      return res.status(400).json({ error: 'Save college registration draft before uploading proofs.' });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'File is required' });
    }
    const category = String(req.body.category || 'SIGNED_AUTHORISATION');
    const ext = req.file.originalname.includes('.')
      ? `.${req.file.originalname.split('.').pop()}`
      : '.bin';
    const stored = await saveEncryptedFile(req.file.buffer, `${college.id}-${category}`, ext);

    const doc = await prisma.collegeDocument.create({
      data: {
        collegeId: college.id,
        uploadedByUserId: req.user!.id,
        category,
        originalFilename: req.file.originalname,
        mimeType: req.file.mimetype,
        sizeBytes: req.file.size,
        storageKey: stored.storageKey,
        encryptionIv: stored.encryptionIv,
        encryptionTag: stored.encryptionTag,
      },
    });

    return res.status(201).json({
      document: {
        id: doc.id,
        category: doc.category,
        originalFilename: doc.originalFilename,
        mimeType: doc.mimeType,
        sizeBytes: doc.sizeBytes,
        createdAt: doc.createdAt,
      },
    });
  }
);

// Decrypted document download — strictly restricted to uploader or 2FA-verified Super Admin (PDF §7)
router.get('/documents/:docId', authenticate, async (req, res) => {
  const doc = await prisma.collegeDocument.findUnique({ where: { id: req.params.docId } });
  if (!doc) return res.status(404).json({ error: 'Document not found' });

  const isSuperAdmin = req.user!.role === 'SUPER_ADMIN';
  const isUploader = doc.uploadedByUserId === req.user!.id;
  if (!isSuperAdmin && !isUploader) {
    return res.status(403).json({
      error: 'Documents are encrypted and visible only to Super Admin and the uploading admin.',
    });
  }
  if (isSuperAdmin && !req.user!.totpVerified) {
    return res.status(403).json({
      error: 'Two-factor authentication (TOTP) is required to view encrypted documents.',
    });
  }

  await recordAuditLog({
    actorUserId: req.user!.id,
    actorRole: req.user!.role,
    action: 'COLLEGE_DOCUMENT_VIEWED',
    entityType: 'CollegeDocument',
    entityId: doc.id,
    ipAddress: req.ip,
  });

  const plain = await readEncryptedFile(doc.storageKey, doc.encryptionIv, doc.encryptionTag);
  const safeName = doc.originalFilename.replace(/["\r\n]/g, '_');
  res.setHeader('Content-Type', doc.mimeType);
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
  return res.send(plain);
});

// College Admin Status Tracker & Dashboard (PDF §2.4 & §2.7)
router.get('/my-college', authenticate, async (req, res) => {
  const college = await prisma.college.findUnique({
    where: { adminUserId: req.user!.id },
    include: {
      registrations: { orderBy: { createdAt: 'desc' }, take: 5 },
      documents: {
        select: {
          id: true,
          category: true,
          originalFilename: true,
          mimeType: true,
          sizeBytes: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
      },
      changeRequests: { orderBy: { createdAt: 'desc' } },
      seasonConfirmations: { include: { season: true } },
      announcements: { orderBy: { createdAt: 'desc' }, take: 10 },
      _count: { select: { players: true, teams: true, tournamentEntries: true } },
    },
  });

  const activeSeasons = await prisma.season.findMany({
    where: { status: { in: ['CONFIRMED', 'PUBLISHED', 'RUNNING'] } },
    orderBy: { startDate: 'desc' },
  });

  return res.json({ college, activeSeasons });
});

// Edit college profile (public fields directly; name/address/affiliation require Super Admin approval per §2.5)
router.patch(
  '/my-college/profile',
  authenticate,
  requireAdminTotp,
  requirePermission(PERMISSIONS.COLLEGE_EDIT_OWN_PUBLIC),
  async (req, res) => {
    const college = await prisma.college.findUnique({ where: { adminUserId: req.user!.id } });
    if (!college) return res.status(404).json({ error: 'College not found' });

    const { restrictedChanges, reason, ...publicInput } = req.body;
    const parsedPublic = collegePublicProfileSchema.safeParse(publicInput);
    if (!parsedPublic.success) {
      return res.status(400).json({ error: parsedPublic.error.flatten() });
    }

    const updated = await prisma.college.update({
      where: { id: college.id },
      data: parsedPublic.data,
    });

    let changeRequest = null;
    if (restrictedChanges && Object.keys(restrictedChanges).length > 0) {
      changeRequest = await prisma.collegeChangeRequest.create({
        data: {
          collegeId: college.id,
          requestedFields: restrictedChanges,
          reason: reason || 'College admin requested update to verified institution fields.',
        },
      });
      await notifyAllSuperAdmins(
        'College Restricted Profile Edit Request',
        `${college.name} requested changes to name/address/affiliation.`,
        'COLLEGE_CHANGE',
        '/super-admin/colleges'
      );
    }

    return res.json({ college: updated, changeRequest });
  }
);

// Season confirmation by College Admin (PDF §4.6)
router.post(
  '/my-college/confirm-season',
  authenticate,
  requireAdminTotp,
  requirePermission(PERMISSIONS.SEASON_VIEW_AND_CONFIRM_OWN),
  async (req, res) => {
    const college = await prisma.college.findUnique({ where: { adminUserId: req.user!.id } });
    if (!college) return res.status(404).json({ error: 'College not found' });
    const { seasonId, authorisationValid = true } = req.body;
    if (!seasonId) return res.status(400).json({ error: 'seasonId required' });

    const confirmation = await prisma.collegeSeasonConfirmation.upsert({
      where: { collegeId_seasonId: { collegeId: college.id, seasonId } },
      update: { authorisationValid, confirmedAt: new Date(), confirmedByUserId: req.user!.id },
      create: {
        collegeId: college.id,
        seasonId,
        confirmedByUserId: req.user!.id,
        authorisationValid,
      },
    });

    if (college.status === 'RENEWAL_DUE' && authorisationValid) {
      await prisma.college.update({ where: { id: college.id }, data: { status: 'APPROVED' } });
    }

    await recordAuditLog({
      actorUserId: req.user!.id,
      actorRole: req.user!.role,
      action: 'COLLEGE_SEASON_CONFIRMED',
      entityType: 'CollegeSeasonConfirmation',
      entityId: confirmation.id,
      afterValue: { seasonId, authorisationValid },
      ipAddress: req.ip,
    });

    return res.json({ confirmation });
  }
);

// College Reports Export with mandatory logged reason (PDF §2.5 & §3.3)
router.post(
  '/my-college/reports/export',
  authenticate,
  requireAdminTotp,
  requirePermission(PERMISSIONS.REPORT_OWN_COLLEGE),
  async (req, res) => {
    const college = await prisma.college.findUnique({ where: { adminUserId: req.user!.id } });
    if (!college) return res.status(404).json({ error: 'College not found' });
    const reason = String(req.body?.reason || '').trim();
    if (reason.length < 5) {
      return res.status(400).json({ error: 'A written reason (min 5 chars) is required to export reports.' });
    }

    const [players, teams, entries] = await Promise.all([
      prisma.player.findMany({ where: { collegeId: college.id } }),
      prisma.team.findMany({ where: { collegeId: college.id }, include: { game: true, members: true } }),
      prisma.tournamentEntry.findMany({
        where: { collegeId: college.id },
        include: { tournament: true, team: true },
      }),
    ]);

    await recordAuditLog({
      actorUserId: req.user!.id,
      actorRole: req.user!.role,
      action: 'COLLEGE_REPORT_EXPORTED',
      entityType: 'College',
      entityId: college.id,
      reason,
      afterValue: { playerCount: players.length, teamCount: teams.length, entryCount: entries.length },
      ipAddress: req.ip,
    });

    return res.json({
      exportedAt: new Date().toISOString(),
      reason,
      college: { id: college.id, name: college.name },
      summary: { players: players.length, teams: teams.length, entries: entries.length },
      players,
      teams,
      entries,
    });
  }
);

// College announcements to college's players (PDF §2.5)
router.post(
  '/my-college/announcements',
  authenticate,
  requireAdminTotp,
  requirePermission(PERMISSIONS.ANNOUNCEMENT_SEND_OWN_COLLEGE),
  async (req, res) => {
    const college = await prisma.college.findUnique({ where: { adminUserId: req.user!.id } });
    if (!college) return res.status(404).json({ error: 'College not found' });

    const { title, message } = req.body;
    if (!title || !message) return res.status(400).json({ error: 'title and message required' });

    const announcement = await prisma.announcement.create({
      data: {
        collegeId: college.id,
        createdByUserId: req.user!.id,
        title,
        message,
        audience: 'COLLEGE_PLAYERS',
      },
    });

    notifyAnnouncementAudience({
      audience: 'COLLEGE_PLAYERS',
      collegeId: college.id,
      title: `[${college.name}] ${title}`,
      message,
      link: '/dashboard',
    }).catch((err) => console.error('College announcement notify failed:', err));

    return res.status(201).json({ announcement });
  }
);

// ==============================================================================
// SUPER ADMIN COLLEGE MANAGEMENT (PDF §3.2, §3.4, §5)
// ==============================================================================

router.get(
  '/admin/queue',
  authenticate,
  requireAdminTotp,
  requirePermission(PERMISSIONS.COLLEGE_REVIEW_REGISTRATIONS),
  async (_req, res) => {
    const [colleges, changeRequests] = await Promise.all([
      prisma.college.findMany({
        include: {
          adminUser: { select: { id: true, name: true, email: true, phone: true, totpEnabled: true } },
          registrations: { orderBy: { createdAt: 'desc' }, take: 1 },
          documents: {
            select: {
              id: true,
              category: true,
              originalFilename: true,
              mimeType: true,
              createdAt: true,
            },
          },
          _count: { select: { players: true, teams: true } },
        },
        orderBy: { updatedAt: 'desc' },
      }),
      prisma.collegeChangeRequest.findMany({
        where: { status: 'PENDING' },
        include: { college: { select: { id: true, name: true } } },
      }),
    ]);

    return res.json({ colleges, changeRequests });
  }
);

router.post(
  '/admin/:collegeId/review',
  authenticate,
  requireAdminTotp,
  requirePermission(PERMISSIONS.COLLEGE_REVIEW_REGISTRATIONS),
  async (req, res) => {
    const parsed = collegeReviewSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

    const college = await prisma.college.findUnique({
      where: { id: req.params.collegeId },
      include: { adminUser: true },
    });
    if (!college) return res.status(404).json({ error: 'College not found' });

    const beforeStatus = college.status;
    const isApproved = parsed.data.status === 'APPROVED';

    const latestReg = await prisma.collegeRegistration.findFirst({
      where: { collegeId: college.id },
      orderBy: { createdAt: 'desc' },
    });

    const updated = await prisma.college.update({
      where: { id: college.id },
      data: {
        status: parsed.data.status,
        isPublicLive: isApproved,
        adminCourseEndMonth: latestReg?.adminCourseEndMonth ?? college.adminCourseEndMonth,
        adminAppointedUntil: latestReg?.adminAppointedUntil ?? college.adminAppointedUntil,
        authorisationValidUntil: parsed.data.authorisationValidUntil
          ? new Date(parsed.data.authorisationValidUntil)
          : isApproved
          ? latestReg?.adminAppointedUntil || new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)
          : college.authorisationValidUntil,
      },
    });
    if (latestReg) {
      await prisma.collegeRegistration.update({
        where: { id: latestReg.id },
        data: {
          status: parsed.data.status,
          reviewedByUserId: req.user!.id,
          decisionReason: parsed.data.reason,
          reviewedAt: new Date(),
        },
      });
    }

    if (isApproved && college.adminUserId && college.adminUser?.role === 'PLAYER') {
      await prisma.user.update({
        where: { id: college.adminUserId },
        data: { role: 'COLLEGE_ADMIN' },
      });
    }

    if (college.adminUserId) {
      await dispatchNotification({
        userId: college.adminUserId,
        email: college.adminUser?.email ?? undefined,
        title: `College Registration: ${parsed.data.status}`,
        message: `${college.name} status updated to ${parsed.data.status}. Reason: ${parsed.data.reason}`,
        category: 'COLLEGE_REGISTRATION',
        link: '/dashboard',
      });
    }

    await recordAuditLog({
      actorUserId: req.user!.id,
      actorRole: req.user!.role,
      action: 'COLLEGE_REGISTRATION_REVIEWED',
      entityType: 'College',
      entityId: college.id,
      beforeValue: { status: beforeStatus },
      afterValue: { status: parsed.data.status },
      reason: parsed.data.reason,
      ipAddress: req.ip,
    });

    return res.json({ college: updated });
  }
);

router.post(
  '/admin/merge',
  authenticate,
  requireAdminTotp,
  requirePermission(PERMISSIONS.COLLEGE_MERGE_DUPLICATES),
  async (req, res) => {
    const { sourceCollegeId, targetCollegeId, reason } = req.body;
    if (!sourceCollegeId || !targetCollegeId || !reason) {
      return res.status(400).json({ error: 'sourceCollegeId, targetCollegeId, and reason required' });
    }
    if (sourceCollegeId === targetCollegeId) {
      return res.status(400).json({ error: 'Cannot merge a college into itself' });
    }

    await prisma.$transaction([
      prisma.player.updateMany({ where: { collegeId: sourceCollegeId }, data: { collegeId: targetCollegeId } }),
      prisma.team.updateMany({ where: { collegeId: sourceCollegeId }, data: { collegeId: targetCollegeId } }),
      prisma.college.update({
        where: { id: sourceCollegeId },
        data: { mergedIntoCollegeId: targetCollegeId, isPublicLive: false, status: 'SUSPENDED' },
      }),
    ]);

    await recordAuditLog({
      actorUserId: req.user!.id,
      actorRole: req.user!.role,
      action: 'COLLEGES_MERGED',
      entityType: 'College',
      entityId: targetCollegeId,
      beforeValue: { sourceCollegeId },
      afterValue: { targetCollegeId },
      reason,
      ipAddress: req.ip,
    });

    return res.json({ merged: true, sourceCollegeId, targetCollegeId });
  }
);

router.post(
  '/admin/:collegeId/reassign-admin',
  authenticate,
  requireAdminTotp,
  requirePermission(PERMISSIONS.COLLEGE_REASSIGN_ADMIN),
  async (req, res) => {
    const { newAdminUserId, reason } = req.body;
    if (!reason) return res.status(400).json({ error: 'Written reason required' });
    const college = await prisma.college.findUnique({ where: { id: req.params.collegeId } });
    if (!college) return res.status(404).json({ error: 'College not found' });

    const updated = await prisma.college.update({
      where: { id: college.id },
      data: { adminUserId: newAdminUserId || null },
    });

    await recordAuditLog({
      actorUserId: req.user!.id,
      actorRole: req.user!.role,
      action: 'COLLEGE_ADMIN_REASSIGNED',
      entityType: 'College',
      entityId: college.id,
      beforeValue: { adminUserId: college.adminUserId },
      afterValue: { adminUserId: newAdminUserId || null },
      reason,
      ipAddress: req.ip,
    });

    return res.json({ college: updated });
  }
);

router.post(
  '/admin/change-requests/:reqId/review',
  authenticate,
  requireAdminTotp,
  requirePermission(PERMISSIONS.COLLEGE_EDIT_ANY),
  async (req, res) => {
    const { approve, reason } = req.body;
    const changeReq = await prisma.collegeChangeRequest.findUnique({
      where: { id: req.params.reqId },
    });
    if (!changeReq) return res.status(404).json({ error: 'Change request not found' });

    if (approve) {
      await prisma.college.update({
        where: { id: changeReq.collegeId },
        data: changeReq.requestedFields as any,
      });
    }

    const updated = await prisma.collegeChangeRequest.update({
      where: { id: changeReq.id },
      data: {
        status: approve ? 'APPROVED' : 'REJECTED',
        reviewedBy: req.user!.id,
        reviewReason: reason || '',
      },
    });

    return res.json({ changeRequest: updated });
  }
);

// Helper check exposed for tests/verification
export { assertCollegeOwnership };
export default router;
