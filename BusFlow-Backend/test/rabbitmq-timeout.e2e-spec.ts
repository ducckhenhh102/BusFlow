import * as net from 'net';

describe('RabbitMqService finite timeout & silent TCP handshake hang (QA-006)', () => {
  it('fails ping() within finite timeout and completes onModuleDestroy() cleanly when TCP accepts without AMQP handshake', async () => {
    const sockets = new Set<net.Socket>();
    const server = net.createServer((socket) => {
      sockets.add(socket);
      socket.on('close', () => sockets.delete(socket));
      // Intentionally accept TCP and never send AMQP protocol header
    });

    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as net.AddressInfo).port;

    const prevUrl = process.env.RABBITMQ_URL;
    const prevTimeout = process.env.RABBITMQ_CONNECT_TIMEOUT_MS;
    process.env.RABBITMQ_URL = `amqp://busflow:busflow@127.0.0.1:${port}`;
    process.env.RABBITMQ_CONNECT_TIMEOUT_MS = '300';

    try {
      let service: { ping: () => Promise<boolean>; getChannel: () => Promise<unknown>; onModuleDestroy: () => Promise<void> } | null = null;
      jest.isolateModules(() => {
        const { RabbitMqService } = require('../src/config/rabbitmq');
        service = new RabbitMqService();
      });

      const start = Date.now();
      const healthy = await service!.ping();
      const elapsed = Date.now() - start;

      expect(healthy).toBe(false);
      expect(elapsed).toBeLessThan(2000);

      // Trigger another hanging connect and call onModuleDestroy() immediately
      const pending = service!.getChannel().catch((e: Error) => e);
      const destroyStart = Date.now();
      await service!.onModuleDestroy();
      const destroyElapsed = Date.now() - destroyStart;

      expect(destroyElapsed).toBeLessThan(1500);
      const err = await pending;
      expect(err).toBeInstanceOf(Error);
    } finally {
      if (prevUrl === undefined) delete process.env.RABBITMQ_URL;
      else process.env.RABBITMQ_URL = prevUrl;
      if (prevTimeout === undefined) delete process.env.RABBITMQ_CONNECT_TIMEOUT_MS;
      else process.env.RABBITMQ_CONNECT_TIMEOUT_MS = prevTimeout;

      for (const s of sockets) s.destroy();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
