import { Controller, Get, Param, UseGuards } from '@nestjs/common';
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

  @Get(':maVe/pdf')
  getTicketPdf(@Param('maVe') maVe: string, @CurrentUser() user: JwtPayload) {
    return this.tickets.getTicketPdfUrl(maVe, user.sub, user.vaiTro);
  }
}
