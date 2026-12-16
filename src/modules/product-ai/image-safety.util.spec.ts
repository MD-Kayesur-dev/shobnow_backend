import { BadRequestException } from '@nestjs/common';
import { sanitizeTryOnImage } from './image-safety.util';

const pngChunk = (name: string, data = Buffer.alloc(0)) => {
  const header = Buffer.alloc(8);
  header.writeUInt32BE(data.length, 0);
  header.write(name, 4, 4, 'ascii');
  return Buffer.concat([header, data, Buffer.alloc(4)]);
};

const validPng = (width = 3, height = 2) => {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const dimensions = Buffer.alloc(13);
  dimensions.writeUInt32BE(width, 0); dimensions.writeUInt32BE(height, 4); dimensions[8] = 8; dimensions[9] = 2;
  return Buffer.concat([signature, pngChunk('IHDR', dimensions), pngChunk('eXIf', Buffer.from('private metadata')), pngChunk('IDAT'), pngChunk('IEND')]);
};

const validJpeg = () => Buffer.from([
  0xff, 0xd8,
  0xff, 0xe1, 0x00, 0x06, 0x45, 0x58, 0x49, 0x46,
  0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x02, 0x00, 0x03, 0x01, 0x01, 0x11, 0x00,
  0xff, 0xda, 0x00, 0x02, 0x01, 0x02, 0xff, 0xd9,
]);

describe('sanitizeTryOnImage', () => {
  it('validates PNG dimensions and removes EXIF metadata chunks', () => {
    const result = sanitizeTryOnImage(validPng(), 'image/png');
    expect(result).toMatchObject({ mimeType: 'image/png', width: 3, height: 2 });
    expect(result.buffer.includes(Buffer.from('private metadata'))).toBe(false);
  });

  it('validates JPEG dimensions and removes APP1 metadata segments', () => {
    const result = sanitizeTryOnImage(validJpeg(), 'image/jpeg');
    expect(result).toMatchObject({ mimeType: 'image/jpeg', width: 3, height: 2 });
    expect(result.buffer.includes(Buffer.from('EXIF'))).toBe(false);
  });

  it('rejects mismatched declared types, malformed images, and oversized dimensions', () => {
    expect(() => sanitizeTryOnImage(validPng(), 'image/jpeg')).toThrow(BadRequestException);
    expect(() => sanitizeTryOnImage(Buffer.from('not an image'), 'image/png')).toThrow(BadRequestException);
    expect(() => sanitizeTryOnImage(validPng(12_001, 2), 'image/png')).toThrow(BadRequestException);
  });
});
