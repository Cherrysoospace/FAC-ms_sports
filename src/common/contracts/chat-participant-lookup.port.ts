/**
 * Token de inyección para desacoplar el chat (HU-GH-01) de los módulos `fans`
 * y `players` (DIP). El chat solo conoce esta interfaz; la implementación
 * consulta los perfiles de hincha y de jugador.
 */
export const CHAT_PARTICIPANT_LOOKUP_PORT = Symbol(
  'CHAT_PARTICIPANT_LOOKUP_PORT',
);

/** Perfil con el que un usuario participa del chat. */
export enum ChatParticipantType {
  FAN = 'FAN',
  PLAYER = 'PLAYER',
  FAN_AND_PLAYER = 'FAN_AND_PLAYER',
}

/** Etiqueta que muestra la vista (lista, encabezado y vista previa del mockup). */
export const CHAT_PARTICIPANT_TYPE_LABELS: Record<ChatParticipantType, string> =
  {
    [ChatParticipantType.FAN]: 'Hincha',
    [ChatParticipantType.PLAYER]: 'Jugador',
    [ChatParticipantType.FAN_AND_PLAYER]: 'Hincha y jugador',
  };

/**
 * Usuario de ms_security que tiene perfil de hincha, de jugador o ambos.
 * `active` es true si al menos uno de sus perfiles está activo.
 */
export interface ChatParticipant {
  userId: number;
  fullName: string;
  email: string | null;
  type: ChatParticipantType;
  active: boolean;
  /** Foto de perfil de ms_security (relativa o absoluta); null si no tiene o no se pudo consultar. */
  photoUrl: string | null;
}

export interface IChatParticipantLookupPort {
  /** Participante dueño del correo (hincha o jugador con cuenta); null si no hay. */
  findByEmail(email: string): Promise<ChatParticipant | null>;

  /** Participantes por id de ms_security; los que no tienen perfil no aparecen. */
  findByUserIds(
    userIds: readonly number[],
  ): Promise<Map<number, ChatParticipant>>;
}
