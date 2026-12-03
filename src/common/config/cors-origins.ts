/** Orígenes permitidos (CORS_ORIGINS separados por coma); compartido por HTTP y sockets. */
export function corsOrigins(): string[] {
  return (process.env.CORS_ORIGINS ?? 'http://localhost:3000')
    .split(',')
    .map((origin) => origin.trim());
}
