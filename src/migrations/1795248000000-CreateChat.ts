import { MigrationInterface, QueryRunner } from 'typeorm';

// Chat entre usuarios (HU-GH-01). Tablas fuera del diagrama de clases.
export class CreateChat1795248000000 implements MigrationInterface {
  name = 'CreateChat1795248000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE \`conversations\` (\`id\` int NOT NULL AUTO_INCREMENT, \`participant_one_user_id\` int NOT NULL, \`participant_two_user_id\` int NOT NULL, \`created_at\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), \`last_message_at\` datetime(3) NULL, INDEX \`IDX_conversations_participant_two\` (\`participant_two_user_id\`), UNIQUE INDEX \`UQ_conversations_participants\` (\`participant_one_user_id\`, \`participant_two_user_id\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `ALTER TABLE \`conversations\` ADD CONSTRAINT \`CHK_conversations_two_people\` CHECK (\`participant_one_user_id\` < \`participant_two_user_id\`)`,
    );
    await queryRunner.query(
      `CREATE TABLE \`messages\` (\`id\` int NOT NULL AUTO_INCREMENT, \`conversation_id\` int NOT NULL, \`sender_user_id\` int NOT NULL, \`content\` varchar(1000) NOT NULL, \`sent_at\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), \`read_at\` datetime(3) NULL, INDEX \`IDX_messages_conversation_sent\` (\`conversation_id\`, \`sent_at\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `ALTER TABLE \`messages\` ADD CONSTRAINT \`FK_messages_conversation\` FOREIGN KEY (\`conversation_id\`) REFERENCES \`conversations\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`messages\` DROP FOREIGN KEY \`FK_messages_conversation\``,
    );
    await queryRunner.query(`DROP TABLE \`messages\``);
    await queryRunner.query(
      `ALTER TABLE \`conversations\` DROP CHECK \`CHK_conversations_two_people\``,
    );
    await queryRunner.query(`DROP TABLE \`conversations\``);
  }
}
