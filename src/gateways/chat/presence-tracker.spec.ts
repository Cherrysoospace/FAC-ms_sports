import { PresenceTracker } from './presence-tracker';

describe('PresenceTracker', () => {
  it('el primer socket conecta y el último desconecta (varias pestañas)', () => {
    const tracker = new PresenceTracker();
    expect(tracker.isOnline(1)).toBe(false);
    expect(tracker.connect(1)).toBe(true);
    expect(tracker.connect(1)).toBe(false);
    expect(tracker.isOnline(1)).toBe(true);
    expect(tracker.disconnect(1)).toBe(false);
    expect(tracker.isOnline(1)).toBe(true);
    expect(tracker.disconnect(1)).toBe(true);
    expect(tracker.isOnline(1)).toBe(false);
  });

  it('desconectar a alguien sin sockets no cambia nada', () => {
    const tracker = new PresenceTracker();
    expect(tracker.disconnect(9)).toBe(false);
    expect(tracker.isOnline(9)).toBe(false);
  });

  it('cada usuario lleva su propio conteo', () => {
    const tracker = new PresenceTracker();
    tracker.connect(1);
    tracker.connect(2);
    tracker.disconnect(1);
    expect(tracker.isOnline(1)).toBe(false);
    expect(tracker.isOnline(2)).toBe(true);
  });
});
