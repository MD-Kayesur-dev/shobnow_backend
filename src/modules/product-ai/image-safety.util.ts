import { BadRequestException } from '@nestjs/common';

type SafeImage = { buffer: Buffer; mimeType: 'image/jpeg' | 'image/png'; width: number; height: number };

const jpegStarts = (bytes: Buffer) => bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes.at(-2) === 0xff && bytes.at(-1) === 0xd9;
const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function sanitizeJpeg(input: Buffer): SafeImage {
  if (!jpegStarts(input)) throw new BadRequestException('The uploaded JPEG file is invalid');
  const chunks: Buffer[] = [input.subarray(0, 2)];
  let offset = 2;
  let width = 0;
  let height = 0;
  while (offset < input.length - 2) {
    if (input[offset] !== 0xff) throw new BadRequestException('The uploaded JPEG file is malformed');
    let markerEnd = offset + 1;
    while (markerEnd < input.length && input[markerEnd] === 0xff) markerEnd++;
    const marker = input[markerEnd];
    if (marker === undefined) break;
    if (marker === 0xda) { chunks.push(input.subarray(offset)); offset = input.length - 2; break; }
    if ([0xd8, 0xd9, 0x01, ...Array.from({ length: 7 }, (_, i) => 0xd0 + i)].includes(marker)) {
      const end = markerEnd + 1;
      if (![0xe1, 0xed, 0xfe].includes(marker)) chunks.push(input.subarray(offset, end));
      offset = end;
      continue;
    }
    if (markerEnd + 2 >= input.length) throw new BadRequestException('The uploaded JPEG file is malformed');
    const length = input.readUInt16BE(markerEnd + 1);
    const end = markerEnd + 1 + length;
    if (length < 2 || end > input.length) throw new BadRequestException('The uploaded JPEG file is malformed');
    if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
      height = input.readUInt16BE(markerEnd + 4); width = input.readUInt16BE(markerEnd + 6);
    }
    if (![0xe1, 0xed, 0xfe].includes(marker)) chunks.push(input.subarray(offset, end));
    offset = end;
  }
  if (!width || !height) throw new BadRequestException('The JPEG has no valid image dimensions');
  return { buffer: Buffer.concat(chunks), mimeType: 'image/jpeg', width, height };
}

function sanitizePng(input: Buffer): SafeImage {
  if (input.length < 33 || !input.subarray(0, 8).equals(pngSignature)) throw new BadRequestException('The uploaded PNG file is invalid');
  if (input.toString('ascii', 12, 16) !== 'IHDR') throw new BadRequestException('The uploaded PNG file is malformed');
  const width = input.readUInt32BE(16); const height = input.readUInt32BE(20);
  const chunks: Buffer[] = [input.subarray(0, 8)];
  let offset = 8; let sawEnd = false;
  while (offset + 12 <= input.length) {
    const length = input.readUInt32BE(offset);
    const end = offset + 12 + length;
    if (end > input.length) throw new BadRequestException('The uploaded PNG file is malformed');
    const name = input.toString('ascii', offset + 4, offset + 8);
    if (!['eXIf', 'tEXt', 'zTXt', 'iTXt'].includes(name)) chunks.push(input.subarray(offset, end));
    offset = end;
    if (name === 'IEND') { sawEnd = true; break; }
  }
  if (!sawEnd || !width || !height) throw new BadRequestException('The uploaded PNG file is incomplete or has invalid dimensions');
  return { buffer: Buffer.concat(chunks), mimeType: 'image/png', width, height };
}

export function sanitizeTryOnImage(input: Buffer, declaredMime: string): SafeImage {
  if (!Buffer.isBuffer(input)) throw new BadRequestException('Upload a JPEG or PNG photo');
  const safe = jpegStarts(input) ? sanitizeJpeg(input) : input.subarray(0, 8).equals(pngSignature) ? sanitizePng(input) : null;
  if (!safe || safe.mimeType !== declaredMime) throw new BadRequestException('The photo file type does not match its contents. Upload a valid JPEG or PNG image.');
  if (safe.width > 12000 || safe.height > 12000 || safe.width * safe.height > 40_000_000) throw new BadRequestException('Photo dimensions must be 12,000 pixels per side or 40 megapixels total or less');
  return safe;
}
