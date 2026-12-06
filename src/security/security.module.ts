import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { PROFILE_PHOTO_LOOKUP_PORT } from '../common/contracts';
import { PermissionValidationClient } from './permission-validation.client';
import { RequestTokenInterceptor } from './request-token.interceptor';
import { SecurityGuard } from './security.guard';
import { SecurityProfilePhotoClient } from './security-profile-photo.client';

// Protege todas las rutas con ms_security. Las públicas se marcan con @Public().
@Module({
  providers: [
    PermissionValidationClient,
    { provide: APP_GUARD, useClass: SecurityGuard },
    { provide: APP_INTERCEPTOR, useClass: RequestTokenInterceptor },
    // Fotos de perfil para el chat (HU-GH-01); el chat solo conoce el puerto
    {
      provide: PROFILE_PHOTO_LOOKUP_PORT,
      useFactory: (config: ConfigService) =>
        new SecurityProfilePhotoClient(config),
      inject: [ConfigService],
    },
  ],
  // Lo reutilizan los gateways para validar permisos de sockets
  exports: [PermissionValidationClient, PROFILE_PHOTO_LOOKUP_PORT],
})
export class SecurityModule {}
