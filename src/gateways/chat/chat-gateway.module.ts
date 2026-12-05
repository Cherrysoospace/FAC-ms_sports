import { Module } from '@nestjs/common';
import { ChatModule } from '../../chat/chat.module';
import { GatewaysSharedModule } from '../shared/gateways-shared.module';
import { ChatGateway } from './chat.gateway';
import { ChatRealtimeModule } from './chat-realtime.module';

// Namespace /chat. Depende de ChatModule (casos de uso) y no al revés.
@Module({
  imports: [GatewaysSharedModule, ChatModule, ChatRealtimeModule],
  providers: [ChatGateway],
})
export class ChatGatewayModule {}
