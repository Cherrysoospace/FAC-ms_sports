import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Player } from './entities/player.entity';
import { TeamPlayer } from '../team-players/entities/team-player.entity';
import { PlayerSkill } from '../player-skills/entities/player-skill.entity';
import { Goal } from '../goals/entities/goal.entity';
import { MatchPosition } from '../match-positions/entities/match-position.entity';
import { PlayersController } from './players.controller';
import { MePlayerController } from './me-player.controller';
import { PlayersService } from './players.service';
import { PlayerProfileService } from './player-profile.service';
import { PlayersRepository } from './repositories/players.repository';
import { PersonIdentityModule } from '../person-identity/person-identity.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Player,
      TeamPlayer,
      PlayerSkill,
      Goal,
      MatchPosition,
    ]),
    PersonIdentityModule,
  ],
  controllers: [PlayersController, MePlayerController],
  providers: [PlayersService, PlayerProfileService, PlayersRepository],
  // Lo usan Equipo-Jugador, Habilidad-Jugador y Anotación (getActivePlayerOrFail).
  exports: [PlayersService],
})
export class PlayersModule {}
