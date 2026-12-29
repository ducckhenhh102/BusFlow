import { Controller, Get, Param, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { CurrentUser, JwtAuthGuard } from '../../middleware/jwt-auth.guard';
import { JwtPayload } from '../rbac/perms';
import { TicketsService } from './tickets.service';

@UseGuards(JwtAuthGuard)
@Controller('api/v1/tickets')
export class TicketsController {
  constructor(private readonly tickets: TicketsService) {}

  @Get('my')
  getMyTickets(@CurrentUser() user: JwtPayload) {
    return this.tickets.getMyTickets(user.sub);
  }

  @Get(':maVe')
  getTicket(@Param('maVe') maVe: string, @CurrentUser() user: JwtPayload) {
    return this.tickets.getTicketById(maVe, user.sub, user.vaiTro);
  }

  @Get(':maVe/qr')
  getTicketQr(@Param('maVe') maVe: string, @CurrentUser() user: JwtPayload) {
    return this.tickets.getTicketQr(maVe, user.sub, user.vaiTro);
  }

  @Get(':maVe/pdf')
  getTicketPdf(@Param('maVe') maVe: string, @CurrentUser() user: JwtPayload) {
    return this.tickets.getTicketPdfUrl(maVe, user.sub, user.vaiTro);
  }

  @Get(':maVe/pdf/file')
  async downloadTicketPdf(
    @Param('maVe') maVe: string,
    @CurrentUser() user: JwtPayload,
    @Res() res: Response,
  ) {
    const buffer = await this.tickets.getTicketPdfBuffer(maVe, user.sub, user.vaiTro);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="ve-busflow-${maVe.slice(0, 8)}.pdf"`);
    res.send(buffer);
  }
}
