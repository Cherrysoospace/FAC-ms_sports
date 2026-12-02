import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddUserIdToFansAndPlayers1795246000000 implements MigrationInterface {
  name = 'AddUserIdToFansAndPlayers1795246000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`fans\` RENAME COLUMN \`security_user_id\` TO \`user_id\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`fans\` RENAME INDEX \`UQ_fans_security_user_id\` TO \`UQ_fans_user_id\``,
    );
    await queryRunner.query(`ALTER TABLE \`players\` ADD \`user_id\` int NULL`);
    await queryRunner.query(
      `ALTER TABLE \`players\` ADD \`email\` varchar(150) NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX \`UQ_players_user_id\` ON \`players\` (\`user_id\`)`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX \`UQ_players_email\` ON \`players\` (\`email\`)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX \`UQ_players_email\` ON \`players\``);
    await queryRunner.query(`DROP INDEX \`UQ_players_user_id\` ON \`players\``);
    await queryRunner.query(`ALTER TABLE \`players\` DROP COLUMN \`email\``);
    await queryRunner.query(`ALTER TABLE \`players\` DROP COLUMN \`user_id\``);
    await queryRunner.query(
      `ALTER TABLE \`fans\` RENAME INDEX \`UQ_fans_user_id\` TO \`UQ_fans_security_user_id\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`fans\` RENAME COLUMN \`user_id\` TO \`security_user_id\``,
    );
  }
}
