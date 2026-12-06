/**
 * Token de inyección para obtener las fotos de perfil de ms_security sin que el
 * chat conozca el cliente HTTP (DIP). La implementación vive en `security/`.
 */
export const PROFILE_PHOTO_LOOKUP_PORT = Symbol('PROFILE_PHOTO_LOOKUP_PORT');

export interface IProfilePhotoLookupPort {
  /**
   * Foto de perfil por id de ms_security, solo para los usuarios que tienen una.
   * Nunca falla: si ms_security no responde devuelve un mapa vacío.
   */
  findPhotoUrls(userIds: readonly number[]): Promise<Map<number, string>>;
}
