import { Body, Controller, Get, Query, Post, Req } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { AdminAuth } from '../../common/decorators/admin-auth.decorator';
import { NewsletterQueryDto } from './dto/newsletter-query.dto';
import { SubscribeNewsletterDto } from './dto/subscribe-newsletter.dto';
import { NewsletterService } from './newsletter.service';

@ApiTags('Newsletter')
@Controller('newsletter')
export class NewsletterController {
  constructor(private readonly newsletterService: NewsletterService) {}

  @Post('subscribe')
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @ApiOperation({ summary: 'Subscribe a public visitor to Shop Now email updates' })
  subscribe(@Body() dto: SubscribeNewsletterDto, @Req() request: Request) {
    return this.newsletterService.subscribe(dto, request.get('x-visitor-id'));
  }
}

@ApiTags('Admin Newsletter')
@AdminAuth()
@Controller('admin/newsletter/subscribers')
export class AdminNewsletterController {
  constructor(private readonly newsletterService: NewsletterService) {}

  @Get()
  @ApiOperation({ summary: 'List, search, filter, and count newsletter subscribers' })
  list(@Query() query: NewsletterQueryDto) {
    return this.newsletterService.list(query);
  }
}
