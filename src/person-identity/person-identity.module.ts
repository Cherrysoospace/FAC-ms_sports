import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CHAT_PARTICIPANT_LOOKUP_PORT } from '../common/contracts';
import { Fan } from '../fans/entities/fan.entity';
import { Player } from '../players/entities/player.entity';
import { PersonDocumentsRepository } from './repositories/person-documents.repository';
import { ChatParticipantsRepository } from './repositories/chat-participants.repository';
import { PersonDocumentPolicy } from './person-document.policy';
import { ParticipantPhotoDecorator } from './participant-photo.decorator';
import { SecurityModule } from '../security/security.module';

@Module({
  imports: [TypeOrmModule.forFeature([Fan, Player]), SecurityModule],
  providers: [
    PersonDocumentsRepository,
    PersonDocumentPolicy,
    ChatParticipantsRepository,
    ParticipantPhotoDecorator,
    // Puerto del chat (HU-GH-01): hincha y jugador con el mismo trato, con su
    // foto de ms_security (el decorador envuelve al repositorio)
    {
      provide: CHAT_PARTICIPANT_LOOKUP_PORT,
      useExisting: ParticipantPhotoDecorator,
    },
  ],
  exports: [PersonDocumentPolicy, CHAT_PARTICIPANT_LOOKUP_PORT],
})
export class PersonIdentityModule {}
