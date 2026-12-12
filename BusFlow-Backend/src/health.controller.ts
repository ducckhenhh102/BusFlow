import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { PrismaService } from './config/db';
import { RedisService } from './config/redis';
import { RabbitMqService } from './config/rabbitmq';

@Controller()
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly rabbitmq: RabbitMqService,
  ) {}

  @Get('health')
  async check() {
    const [pgOk, redisOk, rabbitOk] = await Promise.all([
      this.prisma.ping(),
      this.redis.ping(),
      this.rabbitmq.ping(),
    ]);

    const body = {
      status: pgOk && redisOk && rabbitOk ? 'ok' : 'degraded',
      postgres: pgOk ? 'up' : 'down',
      redis: redisOk ? 'up' : 'down',
      rabbitmq: rabbitOk ? 'up' : 'down',
    };

    if (!pgOk || !redisOk || !rabbitOk) {
      throw new ServiceUnavailableException(body);
    }

    return body;
  }
}
