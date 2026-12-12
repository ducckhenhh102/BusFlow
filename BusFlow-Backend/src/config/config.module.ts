import { Global, Module } from '@nestjs/common';
import { PrismaReadService, PrismaService } from './db';
import { RedisService } from './redis';
import { RabbitMqService } from './rabbitmq';
import { MinioService } from './minio';

@Global()
@Module({
  providers: [PrismaService, PrismaReadService, RedisService, RabbitMqService, MinioService],
  exports: [PrismaService, PrismaReadService, RedisService, RabbitMqService, MinioService],
})
export class AppConfigModule {}
