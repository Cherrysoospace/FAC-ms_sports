import { Module } from '@nestjs/common';
import { GatewaysSharedModule } from '../shared/gateways-shared.module';
import { MatchPositionsGateway } from './match-positions.gateway';

@Module({
  imports: [GatewaysSharedModule],
  providers: [MatchPositionsGateway],
  exports: [MatchPositionsGateway],
})
export class MatchPositionsGatewayModule {}
