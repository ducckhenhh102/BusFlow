import { Body, Controller, Get, Headers, HttpCode, Param, Post, UseGuards } from '@nestjs/common';
import { ChucVu, VaiTro } from '@prisma/client';
import { CurrentUser, JwtAuthGuard } from '../../middleware/jwt-auth.guard';
import { Positions, PositionsGuard } from '../../middleware/positions.guard';
import { Roles, RolesGuard } from '../../middleware/roles.guard';
import { JwtPayload } from '../rbac/perms';
import { CreateCheckoutDto } from './payments.dto';
import { PaymentsService } from './payments.service';
import { ReconciliationService } from './reconciliation.service';

@Controller('api/v1/payments')
export class PaymentsController {
  constructor(
    private readonly payments: PaymentsService,
    private readonly reconciliation: ReconciliationService,
  ) {}

  @Post('checkout')
  @UseGuards(JwtAuthGuard)
  createCheckout(@Body() dto: CreateCheckoutDto) {
    return this.payments.createCheckout(dto);
  }

  @Post('sandbox/confirm')
  @UseGuards(JwtAuthGuard)
  confirmSandbox(
    @Body() body: { maDatVe: string; maGiaoDich: string; trangThai?: 'THANH_CONG' | 'THAT_BAI' },
    @CurrentUser() user: JwtPayload,
  ) {
    return this.payments.confirmSandboxCheckout(body, user);
  }

  @Post('webhook/:provider')
  @HttpCode(200)
  handleWebhook(
    @Param('provider') provider: string,
    @Body() payload: Record<string, unknown>,
    @Headers('x-busflow-signature') signature: string,
  ) {
    return this.payments.handleWebhook(provider, payload, signature);
  }

  @Get('reconciliation')
  @UseGuards(JwtAuthGuard, RolesGuard, PositionsGuard)
  @Roles(VaiTro.ADMIN)
  @Positions(ChucVu.KE_TOAN, ChucVu.ADMIN)
  listReconciliation() {
    return this.reconciliation.listReconciliationQueue();
  }

  @Post('reconciliation/:maDatVe/refund')
  @UseGuards(JwtAuthGuard, RolesGuard, PositionsGuard)
  @Roles(VaiTro.ADMIN)
  @Positions(ChucVu.KE_TOAN, ChucVu.ADMIN)
  refundDoiSoat(
    @Param('maDatVe') maDatVe: string,
    @Body() body: { lyDo?: string },
    @CurrentUser() user: JwtPayload,
  ) {
    return this.reconciliation.refundDoiSoat(maDatVe, body?.lyDo || 'Hoàn tiền đối soát đến muộn', user.sub);
  }
}
