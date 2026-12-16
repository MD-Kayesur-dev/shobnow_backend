import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { mkdir, readFile, unlink, writeFile } from 'fs/promises';
import { extname, join } from 'path';
import { randomUUID } from 'crypto';

@Injectable()
export class StorageService implements OnModuleInit {
  private readonly root: string;
  private readonly publicPath: string;
  private readonly allowedMimeTypes: string[];
  private readonly privateRoot: string;

  constructor(private readonly configService: ConfigService) {
    this.root = this.configService.getOrThrow<string>('storage.root');
    this.publicPath =
      this.configService.getOrThrow<string>('storage.publicPath');
    this.allowedMimeTypes = this.configService.getOrThrow<string[]>(
      'storage.allowedMimeTypes',
    );
    this.privateRoot =
      process.env.PRIVATE_UPLOAD_DIR || join(process.cwd(), 'private-uploads');
  }

  async onModuleInit() {
    await mkdir(this.root, { recursive: true });
    await mkdir(this.privateRoot, { recursive: true });
  }

  /**
   * Uploads an image buffer to ImgBB and returns the hosted image URL.
   */
  async uploadToImgbb(file: Express.Multer.File): Promise<string> {
    if (!file?.buffer?.length) {
      throw new BadRequestException('Uploaded avatar file is empty');
    }

    const allowed = new Set([
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/gif',
    ]);
    if (!allowed.has(file.mimetype)) {
      throw new BadRequestException(
        'Only JPEG, PNG, WebP, or GIF images are allowed for profile photos',
      );
    }

    const apiKey = this.configService.get<string>('IMGBB_API_KEY')?.trim();
    if (!apiKey) {
      throw new ServiceUnavailableException(
        'ImgBB image upload is not configured. Set IMGBB_API_KEY in backend .env.',
      );
    }

    const formData = new FormData();
    formData.append('key', apiKey);
    formData.append('image', file.buffer.toString('base64'));
    if (file.originalname) {
      formData.append(
        'name',
        file.originalname.replace(/\.[^.]+$/, '').slice(0, 64),
      );
    }

    let response: Response;
    try {
      response = await fetch('https://api.imgbb.com/1/upload', {
        method: 'POST',
        body: formData,
      });
    } catch {
      throw new BadGatewayException('Could not connect to ImgBB upload service');
    }

    const result = (await response.json().catch(() => null)) as {
      success?: boolean;
      data?: { url?: string; display_url?: string };
      error?: { message?: string };
    } | null;

    const uploadedUrl = result?.data?.display_url || result?.data?.url;
    if (!response.ok || !result?.success || !uploadedUrl) {
      throw new BadGatewayException(
        result?.error?.message || 'Failed to upload image to ImgBB',
      );
    }

    return uploadedUrl;
  }

  /**
   * Persists an uploaded file under `uploads/<folder>/` and returns its public URL path.
   * Example: `/uploads/brands/a1b2c3.png`
   */
  async save(file: Express.Multer.File, folder: string): Promise<string> {
    this.assertImage(file);

    const destination = join(this.root, folder);
    await mkdir(destination, { recursive: true });

    const extension = this.resolveExtension(file);
    const filename = `${randomUUID()}${extension}`;
    await writeFile(join(destination, filename), file.buffer);

    return `${this.publicPath}/${folder}/${filename}`;
  }

  async delete(publicUrl?: string | null): Promise<void> {
    if (!publicUrl) return;

    const relative = publicUrl.startsWith(this.publicPath)
      ? publicUrl.slice(this.publicPath.length).replace(/^\//, '')
      : publicUrl.replace(/^\//, '');

    if (!relative || relative.includes('..')) return;

    try {
      await unlink(join(this.root, relative));
    } catch {
      // File may already be missing — ignore
    }
  }

  /** Stores user photos and AI outputs outside the public /uploads tree. */
  async savePrivate(
    file: Pick<Express.Multer.File, 'buffer' | 'mimetype' | 'originalname'>,
    folder: string,
  ): Promise<{ key: string; mimeType: string; sizeBytes: number }> {
    this.assertPrivateImage(file);
    const safeFolder = this.safePrivatePath(folder);
    const destination = join(this.privateRoot, safeFolder);
    await mkdir(destination, { recursive: true });
    const extension = file.mimetype === 'image/png' ? '.png' : '.jpg';
    const filename = `${randomUUID()}${extension}`;
    await writeFile(join(destination, filename), file.buffer, { mode: 0o600 });
    return {
      key: `${safeFolder}/${filename}`,
      mimeType: file.mimetype,
      sizeBytes: file.buffer.length,
    };
  }

  async readPrivate(key: string): Promise<Buffer> {
    return readFile(join(this.privateRoot, this.safePrivatePath(key)));
  }

  /** Reads an image from the public uploads tree for catalog-backed try-on references. */
  async readPublicImage(publicUrl: string): Promise<{ buffer: Buffer; mimeType: string }> {
    let pathname = publicUrl.replace(/\\/g, '/');
    if (/^https?:\/\//i.test(pathname)) {
      try {
        pathname = new URL(pathname).pathname;
      } catch {
        throw new BadRequestException('Invalid product image URL');
      }
    }

    let relative = pathname.startsWith(`${this.publicPath}/`)
      ? pathname.slice(this.publicPath.length + 1)
      : '';
    try {
      relative = decodeURIComponent(relative);
    } catch {
      throw new BadRequestException('Invalid product image URL');
    }
    if (!relative || relative.split('/').some((part) => !part || part === '.' || part === '..')) {
      throw new BadRequestException('Product image must be in the public uploads folder');
    }

    const mimeTypeByExtension: Record<string, string> = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.webp': 'image/webp',
    };
    const mimeType = mimeTypeByExtension[extname(relative).toLowerCase()];
    if (!mimeType) throw new BadRequestException('Product image must be a JPEG, PNG, or WebP file');

    return { buffer: await readFile(join(this.root, relative)), mimeType };
  }

  async deletePrivate(key?: string | null): Promise<void> {
    if (!key) return;
    try {
      await unlink(join(this.privateRoot, this.safePrivatePath(key)));
    } catch {
      // Idempotent deletion; database cleanup can retry safely.
    }
  }

  private safePrivatePath(value: string): string {
    const normalized = value.replace(/\\/g, '/');
    if (
      !normalized ||
      normalized.startsWith('/') ||
      normalized.split('/').some((part) => !part || part === '.' || part === '..')
    ) {
      throw new BadRequestException('Invalid private asset key');
    }
    return normalized;
  }

  private assertPrivateImage(
    file: Pick<Express.Multer.File, 'buffer' | 'mimetype'>,
  ) {
    if (!file?.buffer?.length) {
      throw new BadRequestException('Uploaded file is empty');
    }
    const isJpeg =
      file.mimetype === 'image/jpeg' &&
      file.buffer[0] === 0xff &&
      file.buffer[1] === 0xd8 &&
      file.buffer.at(-2) === 0xff &&
      file.buffer.at(-1) === 0xd9;
    const isPng =
      file.mimetype === 'image/png' &&
      file.buffer.subarray(0, 8).equals(
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      );
    if (!isJpeg && !isPng) {
      throw new BadRequestException('Private AI photos must be valid JPEG or PNG images');
    }
  }

  private assertImage(file: Express.Multer.File) {
    if (!file?.buffer?.length) {
      throw new BadRequestException('Uploaded file is empty');
    }

    if (!this.allowedMimeTypes.includes(file.mimetype)) {
      throw new BadRequestException(
        'Only JPEG, PNG, WebP, or SVG images are allowed',
      );
    }
  }

  private resolveExtension(file: Express.Multer.File): string {
    const fromName = extname(file.originalname).toLowerCase();
    if (fromName && fromName.length <= 5) return fromName;

    const mimeMap: Record<string, string> = {
      'image/jpeg': '.jpg',
      'image/png': '.png',
      'image/webp': '.webp',
      'image/svg+xml': '.svg',
    };

    return mimeMap[file.mimetype] ?? '.bin';
  }
}
