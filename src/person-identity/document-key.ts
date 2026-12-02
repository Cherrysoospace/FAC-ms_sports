// Clave canónica de un documento: sin espacios, puntos ni guiones y en mayúsculas.
// Permite comparar documentos entre perfiles que se normalizan distinto.
export function toDocumentKey(documentNumber: string): string {
  return documentNumber.replace(/[\s.-]/g, '').toUpperCase();
}
