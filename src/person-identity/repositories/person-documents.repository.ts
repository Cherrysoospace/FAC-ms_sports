import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Not, Repository } from 'typeorm';
import { Fan } from '../../fans/entities/fan.entity';
import { Player } from '../../players/entities/player.entity';

// Expresión SQL de la clave canónica (ver toDocumentKey).
const keyExpression = (alias: string) =>
  `REPLACE(REPLACE(REPLACE(UPPER(${alias}.documentNumber), '.', ''), ' ', ''), '-', '')`;

// Consultas de documentos compartidas entre los perfiles de hincha y jugador.
@Injectable()
export class PersonDocumentsRepository {
  constructor(
    @InjectRepository(Fan)
    private readonly fanRepository: Repository<Fan>,
    @InjectRepository(Player)
    private readonly playerRepository: Repository<Player>,
  ) {}

  findFanByDocumentKey(key: string, excludeId?: number): Promise<Fan | null> {
    const qb = this.fanRepository
      .createQueryBuilder('fan')
      .where(`${keyExpression('fan')} = :key`, { key });
    if (excludeId !== undefined) {
      qb.andWhere('fan.id <> :excludeId', { excludeId });
    }
    return qb.getOne();
  }

  findPlayerByDocumentKey(
    key: string,
    excludeId?: number,
  ): Promise<Player | null> {
    const qb = this.playerRepository
      .createQueryBuilder('player')
      .where(`${keyExpression('player')} = :key`, { key });
    if (excludeId !== undefined) {
      qb.andWhere('player.id <> :excludeId', { excludeId });
    }
    return qb.getOne();
  }

  findFanByUserId(securityUserId: number): Promise<Fan | null> {
    return this.fanRepository.findOne({ where: { securityUserId } });
  }

  findPlayerByUserId(securityUserId: number): Promise<Player | null> {
    return this.playerRepository.findOne({ where: { securityUserId } });
  }

  // Actualiza el documento del perfil "hermano" y devuelve cuántos perfiles cambió.
  async updateSiblingDocument(
    manager: EntityManager,
    target: 'FAN' | 'PLAYER',
    securityUserId: number,
    documentNumber: string,
  ): Promise<number> {
    const entity = target === 'FAN' ? Fan : Player;
    const result = await manager.update(
      entity,
      { securityUserId, documentNumber: Not(documentNumber) },
      { documentNumber },
    );
    return result.affected ?? 0;
  }
}
