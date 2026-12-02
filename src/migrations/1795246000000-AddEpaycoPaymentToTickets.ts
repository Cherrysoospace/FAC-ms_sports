import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddEpaycoPaymentToTickets1795246000000 implements MigrationInterface {
  name = 'AddEpaycoPaymentToTickets1795246000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`tickets\` ` +
        `ADD COLUMN \`fan_payment_method_id\` int NULL, ` +
        `ADD COLUMN \`payment_status\` enum('PENDING','APPROVED','REJECTED') NOT NULL DEFAULT 'PENDING', ` +
        `ADD COLUMN \`epayco_ref\` varchar(80) NULL, ` +
        `ADD COLUMN \`epayco_transaction_id\` varchar(80) NULL, ` +
        `ADD COLUMN \`paid_at\` datetime NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX \`UQ_tickets_epayco_ref\` ON \`tickets\` (\`epayco_ref\`)`,
    );
    await queryRunner.query(
      `CREATE INDEX \`IDX_tickets_fan_payment_method\` ON \`tickets\` (\`fan_payment_method_id\`)`,
    );
    await queryRunner.query(
      `CREATE INDEX \`IDX_tickets_match_location_payment_status\` ON \`tickets\` (\`match_id\`, \`location_id\`, \`payment_status\`)`,
    );
    await queryRunner.query(
      `ALTER TABLE \`tickets\` ADD CONSTRAINT \`FK_tickets_fan_payment_method\` ` +
        `FOREIGN KEY (\`fan_payment_method_id\`) REFERENCES \`fan_payment_methods\`(\`id\`) ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`tickets\` DROP FOREIGN KEY \`FK_tickets_fan_payment_method\``,
    );
    await queryRunner.query(
      `DROP INDEX \`IDX_tickets_match_location_payment_status\` ON \`tickets\``,
    );
    await queryRunner.query(
      `DROP INDEX \`IDX_tickets_fan_payment_method\` ON \`tickets\``,
    );
    await queryRunner.query(
      `DROP INDEX \`UQ_tickets_epayco_ref\` ON \`tickets\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`tickets\` ` +
        `DROP COLUMN \`paid_at\`, ` +
        `DROP COLUMN \`epayco_transaction_id\`, ` +
        `DROP COLUMN \`epayco_ref\`, ` +
        `DROP COLUMN \`payment_status\`, ` +
        `DROP COLUMN \`fan_payment_method_id\``,
    );
  }
}

