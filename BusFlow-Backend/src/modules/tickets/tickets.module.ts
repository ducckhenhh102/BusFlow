import { Module } from '@nestjs/common';
import { TicketPdfService } from './ticket-pdf.service';
import { TicketsController } from './tickets.controller';
import { TicketsService } from './tickets.service';

@Module({
  controllers: [TicketsController],
  providers: [TicketsService, TicketPdfService],
  exports: [TicketsService, TicketPdfService],
})
export class TicketsModule {}
