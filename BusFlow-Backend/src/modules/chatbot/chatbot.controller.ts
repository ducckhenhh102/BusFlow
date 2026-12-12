import { Body, Controller, Headers, HttpCode, Post } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { loadEnv } from '../../config/env';
import { ChatbotMessageDto } from './chatbot.dto';
import { ChatbotService } from './chatbot.service';

@Controller('api/v1/chatbot')
export class ChatbotController {
  constructor(
    private readonly chatbot: ChatbotService,
    private readonly jwt: JwtService,
  ) {}

  @Post('message')
  @HttpCode(200)
  async sendMessage(
    @Body() dto: ChatbotMessageDto,
    @Headers('authorization') authHeader?: string,
  ) {
    let userId: string | undefined;
    if (authHeader?.startsWith('Bearer ')) {
      try {
        const payload = await this.jwt.verifyAsync(authHeader.slice(7), { secret: loadEnv().JWT_SECRET });
        userId = payload?.sub;
      } catch {
        userId = undefined;
      }
    }
    return this.chatbot.handleMessage(dto.message, userId);
  }
}
