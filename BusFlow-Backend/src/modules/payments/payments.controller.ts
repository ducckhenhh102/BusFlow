import { Body, Controller, Headers, HttpCode, Param, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../middleware/jwt-auth.guard';
import { CreateCheckoutDto } from './payments.dto';
import { PaymentsService } from './payments.service';

@Controller('api/v1/payments')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Post('checkout')
  @UseGuards(JwtAuthGuard)
  createCheckout(@Body() dto: CreateCheckoutDto) {
    return this.payments.createCheckout(dto);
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
}
