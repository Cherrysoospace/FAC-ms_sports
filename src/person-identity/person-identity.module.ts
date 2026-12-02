import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Fan } from '../fans/entities/fan.entity';
import { Player } from '../players/entities/player.entity';
import { PersonDocumentsRepository } from './repositories/person-documents.repository';
import { PersonDocumentPolicy } from './person-document.policy';

@Module({
  imports: [TypeOrmModule.forFeature([Fan, Player])],
  providers: [PersonDocumentsRepository, PersonDocumentPolicy],
  exports: [PersonDocumentPolicy],
})
export class PersonIdentityModule {}
