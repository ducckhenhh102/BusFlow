import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';

export interface SeatUpdatedEvent {
  maChuyen: string;
  maGheList: string[];
  status: 'HELD' | 'SOLD' | 'RELEASED';
  thuTuLen: number;
  thuTuXuong: number;
}

@WebSocketGateway({
  cors: { origin: '*' },
  namespace: '/',
})
export class SeatEventsGateway {
  @WebSocketServer()
  server?: Server;

  @SubscribeMessage('trip:join')
  handleJoinTrip(@ConnectedSocket() client: Socket, @MessageBody() data: { maChuyen?: string }) {
    if (data?.maChuyen) {
      client.join(`trip:${data.maChuyen}`);
    }
    return { joined: data?.maChuyen ?? null };
  }

  emitSeatUpdated(payload: SeatUpdatedEvent) {
    this.server?.to(`trip:${payload.maChuyen}`).emit('seat:updated', payload);
  }
}
