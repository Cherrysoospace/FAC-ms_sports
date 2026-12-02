import { toDocumentKey } from './document-key';

describe('toDocumentKey', () => {
  it('da la misma clave con y sin separadores', () => {
    expect(toDocumentKey('1.053-245 678')).toBe('1053245678');
    expect(toDocumentKey('1.053-245 678')).toBe(toDocumentKey('1053245678'));
  });

  it('pasa a mayúsculas', () => {
    expect(toDocumentKey('ab-12')).toBe('AB12');
  });
});
