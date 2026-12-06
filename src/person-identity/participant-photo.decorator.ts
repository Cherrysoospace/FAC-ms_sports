import { Inject, Injectable } from '@nestjs/common';
import {
  PROFILE_PHOTO_LOOKUP_PORT,
  type ChatParticipant,
  type IChatParticipantLookupPort,
  type IProfilePhotoLookupPort,
} from '../common/contracts';
import { ChatParticipantsRepository } from './repositories/chat-participants.repository';

/**
 * Decorador de CHAT_PARTICIPANT_LOOKUP_PORT: delega en el adaptador que lee la
 * base (hincha/jugador) y completa `photoUrl` con UNA consulta por lote a
 * ms_security. Los servicios del chat no cambian (abierto/cerrado).
 */
@Injectable()
export class ParticipantPhotoDecorator implements IChatParticipantLookupPort {
  constructor(
    private readonly participants: ChatParticipantsRepository,
    @Inject(PROFILE_PHOTO_LOOKUP_PORT)
    private readonly photos: IProfilePhotoLookupPort,
  ) {}

  async findByEmail(email: string): Promise<ChatParticipant | null> {
    const participant = await this.participants.findByEmail(email);
    if (!participant) return null;
    const photos = await this.photos.findPhotoUrls([participant.userId]);
    return this.withPhoto(participant, photos);
  }

  async findByUserIds(
    userIds: readonly number[],
  ): Promise<Map<number, ChatParticipant>> {
    const found = await this.participants.findByUserIds(userIds);
    if (found.size === 0) return found;
    const photos = await this.photos.findPhotoUrls([...found.keys()]);
    const result = new Map<number, ChatParticipant>();
    for (const [userId, participant] of found) {
      result.set(userId, this.withPhoto(participant, photos));
    }
    return result;
  }

  private withPhoto(
    participant: ChatParticipant,
    photos: Map<number, string>,
  ): ChatParticipant {
    return { ...participant, photoUrl: photos.get(participant.userId) ?? null };
  }
}
