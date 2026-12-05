import { ChatParticipantType } from '../common/contracts';
import { chatParticipantTypeOf } from './chat-participant-type';

describe('chatParticipantTypeOf', () => {
  it('distingue hincha, jugador, ambos y ninguno', () => {
    expect(chatParticipantTypeOf(true, false)).toBe(ChatParticipantType.FAN);
    expect(chatParticipantTypeOf(false, true)).toBe(ChatParticipantType.PLAYER);
    expect(chatParticipantTypeOf(true, true)).toBe(
      ChatParticipantType.FAN_AND_PLAYER,
    );
    expect(chatParticipantTypeOf(false, false)).toBeNull();
  });
});
