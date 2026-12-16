import { Router } from 'express';
import multer from 'multer';
import { authenticate } from '../middleware/auth';
import { savePublicMedia } from '../services/storage.service';

const router = Router();

const ALLOWED_FOLDERS = new Set([
  'avatars',
  'teams',
  'colleges',
  'tournaments',
  'matches',
  'games',
  'about',
  'general',
]);

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(new Error('Only JPG, PNG, WebP, or GIF images are allowed for public media.'));
      return;
    }
    cb(null, true);
  },
});

router.post('/upload', authenticate, upload.single('file'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'Media file is required.' });
  }
  const rawFolder = String(req.body.folder || 'general').toLowerCase().trim();
  const folder = ALLOWED_FOLDERS.has(rawFolder) ? rawFolder : 'general';

  const result = await savePublicMedia({
    buffer: req.file.buffer,
    folder,
    originalFilename: req.file.originalname,
    mimeType: req.file.mimetype,
  });

  return res.status(201).json(result);
});

export default router;
