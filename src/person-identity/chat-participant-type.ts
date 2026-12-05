import { ChatParticipantType } from '../common/contracts';

/** Tipo de participante del chat según los perfiles que tiene el usuario. */
export function chatParticipantTypeOf(
  hasFan: boolean,
  hasPlayer: boolean,
): ChatParticipantType | null {
  if (hasFan && hasPlayer) return ChatParticipantType.FAN_AND_PLAYER;
  if (hasFan) return ChatParticipantType.FAN;
  if (hasPlayer) return ChatParticipantType.PLAYER;
  return null;
}
