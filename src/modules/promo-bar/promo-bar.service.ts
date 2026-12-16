import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { ResponseHelper } from '../../common/helpers/response.helper';
import { SavePromoBarDto } from './dto/save-promo-bar.dto';

const PROMO_BAR_ID = 'main';

@Injectable()
export class PromoBarService {
  constructor(private readonly prisma: PrismaService) {}

  async findPublic() {
    const now = new Date();
    const promoBar = await this.prisma.promoBar.findFirst({
      where: {
        id: PROMO_BAR_ID,
        isActive: true,
        AND: [
          { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
          { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
        ],
      },
    });
    return ResponseHelper.success(promoBar, 'Active promo bar retrieved successfully');
  }

  async findAdmin() {
    const promoBar = await this.prisma.promoBar.findUnique({ where: { id: PROMO_BAR_ID } });
    return ResponseHelper.success(promoBar, 'Promo bar settings retrieved successfully');
  }

  async save(dto: SavePromoBarDto) {
    const startsAt = dto.startsAt ? new Date(dto.startsAt) : null;
    const endsAt = dto.endsAt ? new Date(dto.endsAt) : null;
    if (startsAt && endsAt && endsAt <= startsAt) {
      throw new BadRequestException('Promo bar end time must be after its start time.');
    }

    const promoBar = await this.prisma.promoBar.upsert({
      where: { id: PROMO_BAR_ID },
      create: {
        id: PROMO_BAR_ID,
        headline: dto.headline.trim(),
        offerText: dto.offerText?.trim() || null,
        deliveryText: dto.deliveryText?.trim() || null,
        isActive: dto.isActive,
        startsAt,
        endsAt,
      },
      update: {
        headline: dto.headline.trim(),
        offerText: dto.offerText?.trim() || null,
        deliveryText: dto.deliveryText?.trim() || null,
        isActive: dto.isActive,
        startsAt,
        endsAt,
      },
    });
    return ResponseHelper.success(promoBar, 'Promo bar settings saved successfully');
  }

  async delete() {
    await this.prisma.promoBar.deleteMany({ where: { id: PROMO_BAR_ID } });
    return ResponseHelper.success(null, 'Promotional bar deleted successfully');
  }
}
