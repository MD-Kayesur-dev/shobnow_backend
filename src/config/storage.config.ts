import { registerAs } from '@nestjs/config';
import { join } from 'path';

export default registerAs('storage', () => ({
  root: process.env.UPLOAD_DIR || join(process.cwd(), 'uploads'),
  publicPath: '/uploads',
  brandsFolder: 'brands',
  maxFileSize: 2 * 1024 * 1024, // 2MB
  allowedMimeTypes: [
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/svg+xml',
  ] as string[],
}));
