import type { EntityManager } from 'typeorm';
import type { Fan } from '../fans/entities/fan.entity';
import type { Player } from '../players/entities/player.entity';
import type { PersonDocumentsRepository } from './repositories/person-documents.repository';
import { PersonDocumentPolicy } from './person-document.policy';

const fan = (o: Partial<Fan> = {}) =>
  ({ id: 1, securityUserId: 10, documentNumber: '1053245678', ...o }) as Fan;
const player = (o: Partial<Player> = {}) =>
  ({ id: 2, securityUserId: 10, documentNumber: '1053245678', ...o }) as Player;

describe('PersonDocumentPolicy', () => {
  const repo = {
    findFanByDocumentKey: jest.fn(async (): Promise<Fan | null> => null),
    findPlayerByDocumentKey: jest.fn(async (): Promise<Player | null> => null),
    findFanByUserId: jest.fn(async (): Promise<Fan | null> => null),
    findPlayerByUserId: jest.fn(async (): Promise<Player | null> => null),
    updateSiblingDocument: jest.fn(async () => 1),
  };
  let policy: PersonDocumentPolicy;

  beforeEach(() => {
    jest.clearAllMocks();
    policy = new PersonDocumentPolicy(
      repo as unknown as PersonDocumentsRepository,
    );
  });

  it('rechaza registrar jugador con documento distinto al de su hincha', async () => {
    repo.findFanByUserId.mockResolvedValueOnce(fan());
    await expect(
      policy.assertDocumentBelongsTo({
        userId: 10,
        documentNumber: '999',
        profile: 'PLAYER',
      }),
    ).rejects.toThrow('debe ser el mismo');
  });

  it('acepta el mismo documento que su hincha', async () => {
    repo.findFanByUserId.mockResolvedValueOnce(fan());
    repo.findFanByDocumentKey.mockResolvedValueOnce(fan());
    await expect(
      policy.assertDocumentBelongsTo({
        userId: 10,
        documentNumber: '1.053.245.678',
        profile: 'PLAYER',
      }),
    ).resolves.toBeUndefined();
  });

  it('rechaza un documento de otro usuario (hincha o jugador)', async () => {
    repo.findFanByDocumentKey.mockResolvedValueOnce(
      fan({ securityUserId: 99 }),
    );
    await expect(
      policy.assertDocumentBelongsTo({
        userId: 10,
        documentNumber: '1053245678',
        profile: 'PLAYER',
      }),
    ).rejects.toThrow('ya está registrado por otra persona');

    repo.findPlayerByDocumentKey.mockResolvedValueOnce(
      player({ securityUserId: 99 }),
    );
    await expect(
      policy.assertDocumentBelongsTo({
        userId: 10,
        documentNumber: '1053245678',
        profile: 'FAN',
      }),
    ).rejects.toThrow('otra persona');
  });

  it('rechaza jugador sin usuario con documento de un hincha con usuario', async () => {
    repo.findFanByDocumentKey.mockResolvedValueOnce(fan());
    await expect(
      policy.assertDocumentBelongsTo({
        userId: null,
        documentNumber: '1053245678',
        profile: 'PLAYER',
      }),
    ).rejects.toThrow('otra persona');
  });

  it('en actualización permite documento distinto al del otro perfil propio', async () => {
    repo.findFanByUserId.mockResolvedValue(fan());
    await expect(
      policy.assertDocumentBelongsTo({
        userId: 10,
        documentNumber: '777',
        profile: 'PLAYER',
        profileId: 2,
      }),
    ).resolves.toBeUndefined();
    expect(repo.findFanByUserId).not.toHaveBeenCalled();
  });

  describe('propagateDocument', () => {
    const manager = {} as EntityManager;

    it('actualiza el perfil hermano con la clave canónica', async () => {
      await policy.propagateDocument(manager, {
        userId: 10,
        documentNumber: '1.053-245 678',
        from: 'FAN',
      });
      expect(repo.updateSiblingDocument).toHaveBeenCalledWith(
        manager,
        'PLAYER',
        10,
        '1053245678',
      );
    });

    it('no hace nada sin usuario', async () => {
      await policy.propagateDocument(manager, {
        userId: null,
        documentNumber: '1',
        from: 'PLAYER',
      });
      expect(repo.updateSiblingDocument).not.toHaveBeenCalled();
    });

    it('no falla si no existe el perfil hermano', async () => {
      repo.updateSiblingDocument.mockResolvedValueOnce(0);
      await expect(
        policy.propagateDocument(manager, {
          userId: 10,
          documentNumber: '1',
          from: 'PLAYER',
        }),
      ).resolves.toBeUndefined();
    });
  });
});
