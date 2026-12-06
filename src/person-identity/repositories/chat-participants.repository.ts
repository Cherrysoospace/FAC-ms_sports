import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import type {
  ChatParticipant,
  IChatParticipantLookupPort,
} from '../../common/contracts';
import { Fan } from '../../fans/entities/fan.entity';
import { Player } from '../../players/entities/player.entity';
import { chatParticipantTypeOf } from '../chat-participant-type';

/**
 * Adaptador de CHAT_PARTICIPANT_LOOKUP_PORT (HU-GH-01): un participante del
 * chat es un usuario de ms_security con perfil de hincha, de jugador o ambos.
 * Vive aquí porque este módulo ya reúne las consultas compartidas de los dos
 * perfiles; el chat solo conoce la interfaz.
 */
@Injectable()
export class ChatParticipantsRepository implements IChatParticipantLookupPort {
  constructor(
    @InjectRepository(Fan)
    private readonly fanRepository: Repository<Fan>,
    @InjectRepository(Player)
    private readonly playerRepository: Repository<Player>,
  ) {}

  async findByEmail(email: string): Promise<ChatParticipant | null> {
    const [fan, player] = await Promise.all([
      this.fanRepository
        .createQueryBuilder('fan')
        .where('LOWER(fan.email) = LOWER(:email)', { email })
        .getOne(),
      // Un jugador registrado por un administrador sin cuenta no puede chatear
      this.playerRepository
        .createQueryBuilder('player')
        .where('LOWER(player.email) = LOWER(:email)', { email })
        .andWhere('player.securityUserId IS NOT NULL')
        .getOne(),
    ]);
    const userId = fan?.securityUserId ?? player?.securityUserId ?? null;
    if (userId === null) return null;
    // El otro perfil del mismo usuario puede tener otro correo (caso hincha y jugador)
    const found = await this.findByUserIds([userId]);
    return found.get(userId) ?? null;
  }

  async findByUserIds(
    userIds: readonly number[],
  ): Promise<Map<number, ChatParticipant>> {
    const ids = [...new Set(userIds)];
    if (ids.length === 0) return new Map();
    const [fans, players] = await Promise.all([
      this.fanRepository.find({ where: { securityUserId: In(ids) } }),
      this.playerRepository.find({ where: { securityUserId: In(ids) } }),
    ]);
    const fanByUser = new Map(fans.map((fan) => [fan.securityUserId, fan]));
    const playerByUser = new Map(
      players.map((player) => [player.securityUserId as number, player]),
    );

    const result = new Map<number, ChatParticipant>();
    for (const userId of ids) {
      const fan = fanByUser.get(userId);
      const player = playerByUser.get(userId);
      const type = chatParticipantTypeOf(!!fan, !!player);
      if (!type) continue;
      result.set(userId, {
        userId,
        // Se prefieren los datos del perfil de hincha (el chat nace en ese módulo)
        fullName: fan?.fullName ?? player!.fullName,
        email: fan?.email ?? player?.email ?? null,
        type,
        active: !!fan?.active || !!player?.active,
        // La foto vive en ms_security: la completa ParticipantPhotoDecorator
        photoUrl: null,
      });
    }
    return result;
  }
}
