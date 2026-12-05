import type { ChatParticipant } from '../../common/contracts';

/**
 * Buscador de la lista de conversaciones: coincide por nombre o correo del
 * otro participante, sin distinguir mayúsculas ni tildes. Función pura.
 */
export function matchesConversationSearch(
  participant: ChatParticipant | undefined,
  search: string | undefined,
): boolean {
  const term = normalize(search ?? '');
  if (!term) return true;
  if (!participant) return false;
  return (
    normalize(participant.fullName).includes(term) ||
    normalize(participant.email ?? '').includes(term)
  );
}

function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}
