import { Module } from '@nestjs/common';
import { SecurityModule } from '../../security/security.module';
import { SocketAuthenticator } from './socket-authenticator';

// Piezas comunes de los gateways (autenticación del handshake).
@Module({
  imports: [SecurityModule],
  providers: [SocketAuthenticator],
  exports: [SocketAuthenticator],
})
export class GatewaysSharedModule {}
