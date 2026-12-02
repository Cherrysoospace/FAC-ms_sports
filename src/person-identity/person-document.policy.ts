import { Injectable } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import { PersonDocumentsRepository } from './repositories/person-documents.repository';
import { toDocumentKey } from './document-key';
import { ApplicationException, ErrorCase } from '../common/exceptions';

export type PersonProfile = 'FAN' | 'PLAYER';

// Regla: un documento de identidad pertenece a una sola persona (un solo usuario).
@Injectable()
export class PersonDocumentPolicy {
  constructor(private readonly documents: PersonDocumentsRepository) {}

  async assertDocumentBelongsTo(input: {
    userId: number | null;
    documentNumber: string;
    profile: PersonProfile;
    profileId?: number;
  }): Promise<void> {
    const { userId, documentNumber, profile, profileId } = input;
    const key = toDocumentKey(documentNumber);

    // En actualizaciones el documento se propaga al otro perfil, no se compara.
    if (userId !== null && profileId === undefined) {
      const other =
        profile === 'FAN'
          ? await this.documents.findPlayerByUserId(userId)
          : await this.documents.findFanByUserId(userId);
      if (other && toDocumentKey(other.documentNumber) !== key) {
        throw new ApplicationException(
          ErrorCase.ALREADY_EXISTS,
          'Tu documento debe ser el mismo en tus perfiles de hincha y de jugador ' +
            `(registrado: ${other.documentNumber})`,
        );
      }
    }

    const [fan, player] = await Promise.all([
      this.documents.findFanByDocumentKey(
        key,
        profile === 'FAN' ? profileId : undefined,
      ),
      this.documents.findPlayerByDocumentKey(
        key,
        profile === 'PLAYER' ? profileId : undefined,
      ),
    ]);
    const heldByOther = [fan, player].some(
      (p) => p !== null && p.securityUserId !== userId,
    );
    if (heldByOther) {
      throw new ApplicationException(
        ErrorCase.ALREADY_EXISTS,
        `El documento ${documentNumber} ya está registrado por otra persona`,
      );
    }
  }

  async propagateDocument(
    manager: EntityManager,
    input: {
      userId: number | null;
      documentNumber: string;
      from: PersonProfile;
    },
  ): Promise<void> {
    if (input.userId === null) return;
    await this.documents.updateSiblingDocument(
      manager,
      input.from === 'FAN' ? 'PLAYER' : 'FAN',
      input.userId,
      toDocumentKey(input.documentNumber),
    );
  }
}
