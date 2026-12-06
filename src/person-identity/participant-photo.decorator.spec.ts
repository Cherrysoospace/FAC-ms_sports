import {
  ChatParticipantType,
  type ChatParticipant,
  type IProfilePhotoLookupPort,
} from '../common/contracts';
import { ParticipantPhotoDecorator } from './participant-photo.decorator';
import type { ChatParticipantsRepository } from './repositories/chat-participants.repository';

const participant = (userId: number): ChatParticipant => ({
  userId,
  fullName: `Usuario ${userId}`,
  email: `u${userId}@uc.edu.co`,
  type: ChatParticipantType.FAN,
  active: true,
  photoUrl: null,
});

describe('ParticipantPhotoDecorator', () => {
  const findByEmail = jest.fn<Promise<ChatParticipant | null>, [string]>();
  const findByUserIds = jest.fn<
    Promise<Map<number, ChatParticipant>>,
    [readonly number[]]
  >();
  const findPhotoUrls = jest.fn<
    Promise<Map<number, string>>,
    [readonly number[]]
  >();
  const repository = {
    findByEmail,
    findByUserIds,
  } as unknown as ChatParticipantsRepository;
  const photos: IProfilePhotoLookupPort = { findPhotoUrls };
  const decorator = new ParticipantPhotoDecorator(repository, photos);

  beforeEach(() => jest.resetAllMocks());

  it('completa la foto de varios participantes con una sola llamada', async () => {
    findByUserIds.mockResolvedValue(
      new Map([
        [1, participant(1)],
        [2, participant(2)],
      ]),
    );
    findPhotoUrls.mockResolvedValue(
      new Map([[1, '/api/profile/photos/uno.png']]),
    );

    const result = await decorator.findByUserIds([1, 2, 9]);

    expect(findPhotoUrls).toHaveBeenCalledTimes(1);
    expect(findPhotoUrls).toHaveBeenCalledWith([1, 2]);
    expect(result.get(1)?.photoUrl).toBe('/api/profile/photos/uno.png');
    // Sin foto en ms_security queda null (la vista muestra las iniciales)
    expect(result.get(2)?.photoUrl).toBeNull();
    expect(result.get(2)?.fullName).toBe('Usuario 2');
  });

  it('no consulta fotos si no hay participantes', async () => {
    findByUserIds.mockResolvedValue(new Map());

    const result = await decorator.findByUserIds([]);

    expect(result.size).toBe(0);
    expect(findPhotoUrls).not.toHaveBeenCalled();
  });

  it('completa la foto del destinatario buscado por correo', async () => {
    findByEmail.mockResolvedValue(participant(4));
    findPhotoUrls.mockResolvedValue(
      new Map([[4, 'https://lh3.googleusercontent.com/a/x']]),
    );

    const result = await decorator.findByEmail('u4@uc.edu.co');

    expect(findPhotoUrls).toHaveBeenCalledWith([4]);
    expect(result?.photoUrl).toBe('https://lh3.googleusercontent.com/a/x');
  });

  it('si el correo no es de un participante no consulta fotos', async () => {
    findByEmail.mockResolvedValue(null);

    await expect(decorator.findByEmail('nadie@uc.edu.co')).resolves.toBeNull();
    expect(findPhotoUrls).not.toHaveBeenCalled();
  });
});
