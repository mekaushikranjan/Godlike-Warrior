import 'dotenv/config';
import fs from 'fs/promises';
import path from 'path';
import { uploadPublicAssetAtKey } from '../src/services/storage.service';

const MIME_BY_EXT: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
};

async function walkFiles(dir: string): Promise<string[]> {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await walkFiles(full)));
    } else if (entry.isFile() && !entry.name.startsWith('.')) {
      files.push(full);
    }
  }
  return files;
}

async function main() {
  const imagesRoot = path.resolve(process.cwd(), '../frontend/public/images');
  const files = await walkFiles(imagesRoot);
  console.log(`Found ${files.length} media files in ${imagesRoot}`);

  for (const fullPath of files) {
    const rel = path.relative(imagesRoot, fullPath).replace(/\\/g, '/');
    const ext = path.extname(rel).toLowerCase();
    const contentType = MIME_BY_EXT[ext] || 'application/octet-stream';
    const key = `images/${rel}`;
    const buf = await fs.readFile(fullPath);
    const { url } = await uploadPublicAssetAtKey(buf, key, contentType);
    console.log(`Uploaded ${key} -> ${url}`);
  }
  console.log('Done syncing all site media to Cloudflare R2.');
}

main().catch((err) => {
  console.error('Failed to sync media to R2:', err.message);
  process.exit(1);
});
