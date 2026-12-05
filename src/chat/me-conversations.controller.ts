import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '../security/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../security/authenticated-user';
import { ConversationsService } from './conversations.service';
import { MessagesService } from './messages.service';
import { ConversationQueryDto } from './dto/conversation-query.dto';
import {
  RecipientQueryDto,
  StartConversationDto,
} from './dto/start-conversation.dto';
import { MessageHistoryQueryDto } from './dto/message-history-query.dto';
import { SendMessageDto } from './dto/send-message.dto';

/**
 * Chat del usuario autenticado (HU-GH-01). El usuario sale siempre del token
 * (`@CurrentUser()`), nunca del cuerpo ni de la URL. El tiempo real va por el
 * socket `/chat`; estas rutas son la carga inicial y el respaldo HTTP.
 */
@Controller('me/conversations')
export class MeConversationsController {
  constructor(
    private readonly conversationsService: ConversationsService,
    private readonly messagesService: MessagesService,
  ) {}

  @Get()
  findMine(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ConversationQueryDto,
  ) {
    return this.conversationsService.findMine(user, query);
  }

  @Get('recipient')
  previewRecipient(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: RecipientQueryDto,
  ) {
    return this.conversationsService.previewRecipient(user, query.email);
  }

  @Post()
  start(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: StartConversationDto,
  ) {
    return this.conversationsService.start(user, dto);
  }

  @Get(':id/messages')
  findHistory(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
    @Query() query: MessageHistoryQueryDto,
  ) {
    return this.messagesService.findHistory(user, id, query);
  }

  @Post(':id/messages')
  send(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SendMessageDto,
  ) {
    return this.messagesService.send(user, id, dto.content);
  }

  @Patch(':id/read')
  markRead(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.messagesService.markRead(user, id);
  }
}
