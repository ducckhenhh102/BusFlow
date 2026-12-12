import { Injectable } from '@nestjs/common';
import PDFDocument from 'pdfkit';
import * as QRCode from 'qrcode';
import { MinioService } from '../../config/minio';

@Injectable()
export class TicketPdfService {
  constructor(private readonly minio: MinioService) {}

  async generateAndUpload(params: {
    maVe: string;
    maQr: string;
    routeLabel: string;
    seatNumber: string;
    departureIso: string;
    amountVnd: number;
  }): Promise<string> {
    const qrDataUrl = await QRCode.toDataURL(params.maQr, { width: 180, margin: 1 });
    const qrBase64 = qrDataUrl.replace(/^data:image\/png;base64,/, '');
    const qrBuffer = Buffer.from(qrBase64, 'base64');

    const pdfBuffer = await new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A5', margin: 32 });
      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      doc.fontSize(18).text('BUSFLOW E-TICKET', { align: 'center' });
      doc.moveDown(0.5);
      doc.fontSize(11).text(`Ma ve: ${params.maVe}`);
      doc.text(`Tuyen: ${params.routeLabel}`);
      doc.text(`Ghe: ${params.seatNumber}`);
      doc.text(`Khoi hanh: ${params.departureIso}`);
      doc.text(`Gia ve: ${params.amountVnd.toLocaleString('vi-VN')} VND`);
      doc.moveDown(0.5);
      doc.image(qrBuffer, { fit: [140, 140], align: 'center' });
      doc.moveDown(0.5);
      doc.fontSize(8).text(params.maQr, { align: 'center' });
      doc.end();
    });

    const objectKey = `tickets/${params.maVe}.pdf`;
    await this.minio
      .getClient()
      .putObject('busflow', objectKey, pdfBuffer, pdfBuffer.length, { 'Content-Type': 'application/pdf' });
    return objectKey;
  }

  async getPresignedPdfUrl(maVe: string): Promise<string> {
    const objectKey = `tickets/${maVe}.pdf`;
    return this.minio.getClient().presignedGetObject('busflow', objectKey, 3600);
  }
}
