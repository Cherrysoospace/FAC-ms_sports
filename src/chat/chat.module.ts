import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ChatRealtimeModule } from '../gateways/chat/chat-realtime.module';
import { PersonIdentityModule } from '../person-identity/person-identity.module';
import { Conversation } from './entities/conversation.entity';
import { Message } from './entities/message.entity';
import { ConversationsRepository } from './repositories/conversations.repository';
import { MessagesRepository } from './repositories/messages.repository';
import { ChatMapper } from './mappers/chat.mapper';
import { ConversationsService } from './conversations.service';
import { MessagesService } from './messages.service';
import { MeConversationsController } from './me-conversations.controller';

/**
 * Chat entre usuarios (HU-GH-01). FUERA DEL DIAGRAMA DE CLASES: módulo
 * aislado que no modifica ninguna entidad del diagrama. Conoce a hinchas y
 * jugadores solo por CHAT_PARTICIPANT_LOOKUP_PORT (PersonIdentityModule).
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([Conversation, Message]),
    PersonIdentityModule,
    ChatRealtimeModule,
  ],
  controllers: [MeConversationsController],
  providers: [
    ConversationsRepository,
    MessagesRepository,
    ChatMapper,
    ConversationsService,
    MessagesService,
  ],
  // Los usa el gateway /chat
  exports: [ConversationsService, MessagesService],
})
export class ChatModule {}
