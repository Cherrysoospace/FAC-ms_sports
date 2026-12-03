/**
 * Datos de prueba para HU-GC-09 (pizarra): verificar que se dibuja la cancha
 * según el deporte del partido.
 *
 * Uso: npx ts-node seeds/board-sports.seed.ts
 *
 * Por cada deporte (Baloncesto, Voleibol, Fútbol de salón y Balonmano) crea:
 * - Un torneo IN_PROGRESS con una fase FINAL y dos equipos con inscripción
 *   ACTIVE (asociados al deporte), cada uno con sus jugadores de contrato
 *   vigente y posiciones propias del deporte.
 * - Un escenario (asignado al torneo) y una pelota propia del partido.
 * - UN partido IN_PROGRESS programado para hoy, listo para el simulador
 *   (scripts/simulator).
 *
 * Es idempotente: cada torneo se identifica por su nombre; si ya existe no se
 * crea nada de ese deporte y solo se imprime su partido. Cada deporte se crea
 * en su propia transacción, así que una falla no deja datos a medias.
 * Los deportes se buscan por nombre (sin distinguir mayúsculas); si no existen
 * se crean. Está fuera de src/ y de las migraciones para que no se cargue en
 * producción.
 */
import { EntityManager } from 'typeorm';
import dataSource from '../typeorm.config';
import { Sport } from '../src/sports/entities/sport.entity';
import { TeamSport } from '../src/team-sports/entities/team-sport.entity';
import { Tournament } from '../src/tournaments/entities/tournament.entity';
import { TournamentStatus } from '../src/tournaments/enums/tournament-status.enum';
import { TournamentVenue } from '../src/tournament-venues/entities/tournament-venue.entity';
import { Team } from '../src/teams/entities/team.entity';
import { TeamModality } from '../src/teams/enums/team-modality.enum';
import { Registration } from '../src/registrations/entities/registration.entity';
import { RegistrationStatus } from '../src/registrations/enums/registration-status.enum';
import { Player } from '../src/players/entities/player.entity';
import { TeamPlayer } from '../src/team-players/entities/team-player.entity';
import { Venue } from '../src/venues/entities/venue.entity';
import { Ball } from '../src/balls/entities/ball.entity';
import { FinalPhase } from '../src/phases/entities/final-phase.entity';
import { FinalRound } from '../src/phases/enums/final-round.enum';
import { Match } from '../src/matches/entities/match.entity';
import { MatchStatus } from '../src/matches/enums/match-status.enum';

interface SportSeed {
  sportName: string;
  sportDescription: string;
  tournamentName: string;
  teamNames: [string, string];
  docPrefix: string;
  positions: string[];
  playersPerTeam: number;
  venueName: string;
  venueAddress: string;
  ball: { brand: string; model: string; size: string };
}

const SPORTS: SportSeed[] = [
  {
    sportName: 'Baloncesto',
    sportDescription: 'Baloncesto cinco contra cinco',
    tournamentName: 'Copa Pizarra Baloncesto (seed)',
    teamNames: ['Seed Basket Rojo', 'Seed Basket Azul'],
    docPrefix: 'SEEDBRD-BAS',
    positions: ['Base', 'Escolta', 'Alero', 'Ala-pívot', 'Pívot'],
    playersPerTeam: 5,
    venueName: 'Coliseo Seed Baloncesto',
    venueAddress: 'Carrera 23 # 62-10',
    ball: { brand: 'Spalding', model: 'TF-1000 Legacy', size: '7' },
  },
  {
    sportName: 'Voleibol',
    sportDescription: 'Voleibol seis contra seis',
    tournamentName: 'Copa Pizarra Voleibol (seed)',
    teamNames: ['Seed Voley Rojo', 'Seed Voley Azul'],
    docPrefix: 'SEEDBRD-VOL',
    positions: ['Armador', 'Opuesto', 'Central', 'Receptor', 'Central', 'Líbero'],
    playersPerTeam: 6,
    venueName: 'Coliseo Seed Voleibol',
    venueAddress: 'Calle 65 # 24-30',
    ball: { brand: 'Mikasa', model: 'V200W', size: '5' },
  },
  {
    sportName: 'Fútbol de salón',
    sportDescription: 'Fútbol de salón cinco contra cinco',
    tournamentName: 'Copa Pizarra Futsal (seed)',
    teamNames: ['Seed Futsal Rojo', 'Seed Futsal Azul'],
    docPrefix: 'SEEDBRD-FUT',
    positions: ['Portero', 'Cierre', 'Ala', 'Ala', 'Pívot'],
    playersPerTeam: 5,
    venueName: 'Cancha Seed Futsal',
    venueAddress: 'Avenida Santander # 50-12',
    ball: { brand: 'Golty', model: 'Sala Pro', size: '4' },
  },
  {
    sportName: 'Balonmano',
    sportDescription: 'Balonmano siete contra siete',
    tournamentName: 'Copa Pizarra Balonmano (seed)',
    teamNames: ['Seed Balonmano Rojo', 'Seed Balonmano Azul'],
    docPrefix: 'SEEDBRD-BAL',
    positions: [
      'Portero',
      'Extremo',
      'Lateral',
      'Central',
      'Lateral',
      'Extremo',
      'Pivote',
    ],
    playersPerTeam: 7,
    venueName: 'Coliseo Seed Balonmano',
    venueAddress: 'Carrera 19 # 45-80',
    ball: { brand: 'Molten', model: 'H3X5001', size: '3' },
  },
];

// Nombres realistas; se toma una ventana distinta por equipo para variarlos.
const FIRST_NAMES = [
  'Juan', 'Carlos', 'Andrés', 'Santiago', 'Mateo', 'Sebastián', 'Camilo',
  'Daniel', 'Felipe', 'Esteban', 'Julián', 'Nicolás', 'David', 'Alejandro',
  'Diego', 'Samuel', 'Miguel', 'Tomás', 'Jorge', 'Luis', 'Óscar', 'Iván',
  'Mauricio', 'Cristian', 'Ricardo', 'Hernán', 'Gustavo', 'Fabián',
  'Brayan', 'Kevin', 'Jhon', 'Wilson', 'Édgar', 'Rubén', 'Pablo',
  'Sergio', 'Héctor', 'Leonardo', 'Manuel', 'Adrián', 'Emilio', 'Rafael',
  'Álvaro', 'Víctor', 'Yeison', 'Duván', 'Jaime', 'Andrey', 'Cesar', 'Bruno',
];
const LAST_NAMES = [
  'Gómez', 'Rodríguez', 'Martínez', 'López', 'García', 'Hernández', 'Ramírez',
  'Torres', 'Vargas', 'Castaño', 'Ospina', 'Giraldo', 'Zapata', 'Marín',
  'Arango', 'Cardona', 'Botero', 'Montoya', 'Restrepo', 'Quintero', 'Londoño',
  'Henao', 'Ocampo', 'Duque', 'Salazar', 'Valencia', 'Jaramillo', 'Patiño',
  'Aristizábal', 'Orozco', 'Mejía', 'Cifuentes', 'Rojas', 'Cortés', 'Peña',
  'Aguirre', 'Soto', 'Velásquez', 'Betancur', 'Naranjo', 'Gallego', 'Franco',
  'Suárez', 'Moreno', 'Castro', 'Rincón', 'Parra', 'Murillo', 'Echeverri',
  'Bedoya',
];

async function getOrCreateSport(
  manager: EntityManager,
  seed: SportSeed,
): Promise<Sport> {
  const existing = await manager
    .getRepository(Sport)
    .createQueryBuilder('sport')
    .where('LOWER(sport.name) = LOWER(:name)', { name: seed.sportName })
    .getOne();
  if (existing) return existing;
  return manager.getRepository(Sport).save(
    manager.getRepository(Sport).create({
      name: seed.sportName,
      description: seed.sportDescription,
      active: true,
    }),
  );
}

// Crea los equipos, sus inscripciones y sus jugadores con contrato vigente.
async function createTeam(
  manager: EntityManager,
  seed: SportSeed,
  sport: Sport,
  tournament: Tournament,
  name: string,
  teamIndex: number,
  playerOffset: number,
): Promise<Team> {
  const team = await manager.getRepository(Team).save(
    manager.getRepository(Team).create({
      name,
      city: 'Manizales',
      modality: TeamModality.MALE,
      active: true,
    }),
  );
  // Una inscripción exige que el equipo juegue el deporte del torneo.
  await manager
    .getRepository(TeamSport)
    .save(manager.getRepository(TeamSport).create({ team, sport }));
  await manager.getRepository(Registration).save(
    manager.getRepository(Registration).create({
      tournament,
      team,
      status: RegistrationStatus.ACTIVE,
    }),
  );

  for (let i = 0; i < seed.playersPerTeam; i++) {
    const n = playerOffset + i;
    const player = await manager.getRepository(Player).save(
      manager.getRepository(Player).create({
        securityUserId: null,
        email: null,
        fullName: `${FIRST_NAMES[n % FIRST_NAMES.length]} ${
          LAST_NAMES[(n * 7 + teamIndex) % LAST_NAMES.length]
        } ${LAST_NAMES[(n * 3 + 11) % LAST_NAMES.length]}`,
        // Documento ya normalizado (sin puntos ni espacios) y único.
        documentNumber: `${seed.docPrefix}-${String(n + 1).padStart(2, '0')}`,
        birthDate: `${1996 + (n % 8)}-${String((n % 12) + 1).padStart(2, '0')}-${String((n % 27) + 1).padStart(2, '0')}`,
        nationality: 'Colombiana',
        position: seed.positions[i % seed.positions.length],
        heightCm: 170 + ((n * 5) % 25),
        dominantFoot: null,
        active: true,
      }),
    );
    await manager.getRepository(TeamPlayer).save(
      manager.getRepository(TeamPlayer).create({
        team,
        player,
        startDate: '2026-01-01',
        endDate: '2027-12-31',
      }),
    );
  }
  return team;
}

async function seedSport(
  manager: EntityManager,
  seed: SportSeed,
): Promise<Match> {
  const sport = await getOrCreateSport(manager, seed);

  const tournament = await manager.getRepository(Tournament).save(
    manager.getRepository(Tournament).create({
      name: seed.tournamentName,
      sport,
      startDate: '2026-12-01',
      endDate: '2026-12-31',
      registrationOpensAt: new Date('2026-11-01T00:00:00'),
      registrationClosesAt: new Date('2026-11-25T23:59:59'),
      status: TournamentStatus.IN_PROGRESS,
      active: true,
    }),
  );

  const venue = await manager.getRepository(Venue).save(
    manager.getRepository(Venue).create({
      name: seed.venueName,
      address: seed.venueAddress,
      active: true,
    }),
  );
  await manager
    .getRepository(TournamentVenue)
    .save(
      manager.getRepository(TournamentVenue).create({ tournament, venue }),
    );

  const finalPhase = await manager.getRepository(FinalPhase).save(
    manager.getRepository(FinalPhase).create({
      tournament,
      name: 'Final',
      order: 1,
      round: FinalRound.FINAL,
      startDate: '2026-12-01',
      endDate: '2026-12-31',
    }),
  );

  const home = await createTeam(
    manager, seed, sport, tournament, seed.teamNames[0], 0, 0,
  );
  const away = await createTeam(
    manager, seed, sport, tournament, seed.teamNames[1], 1, seed.playersPerTeam,
  );

  const ball = await manager.getRepository(Ball).save(
    manager.getRepository(Ball).create({ ...seed.ball, active: true }),
  );

  // Partido en curso hoy: una hora atrás, para que ya figure como iniciado.
  const scheduledAt = new Date(Date.now() - 60 * 60 * 1000);
  return manager.getRepository(Match).save(
    manager.getRepository(Match).create({
      phase: finalPhase,
      venue,
      homeTeam: home,
      awayTeam: away,
      ball,
      scheduledAt,
      status: MatchStatus.IN_PROGRESS,
      bettingOpen: false,
    }),
  );
}

async function findMatchId(tournamentId: number): Promise<number | null> {
  const match = await dataSource
    .getRepository(Match)
    .createQueryBuilder('match')
    .innerJoin('match.phase', 'phase')
    .where('phase.tournament_id = :tournamentId', { tournamentId })
    .orderBy('match.id', 'ASC')
    .getOne();
  return match?.id ?? null;
}

async function main(): Promise<void> {
  await dataSource.initialize();
  try {
    const rows: { sport: string; matchId: number | null; created: boolean }[] =
      [];
    for (const seed of SPORTS) {
      const existing = await dataSource
        .getRepository(Tournament)
        .findOne({ where: { name: seed.tournamentName } });
      if (existing) {
        console.log(`= ${seed.tournamentName} (ya existe)`);
        rows.push({
          sport: seed.sportName,
          matchId: await findMatchId(existing.id),
          created: false,
        });
        continue;
      }
      const match = await dataSource.transaction((manager) =>
        seedSport(manager, seed),
      );
      console.log(`+ ${seed.tournamentName}: partido ${match.id}`);
      rows.push({ sport: seed.sportName, matchId: match.id, created: true });
    }

    console.log('\nDeporte -> partido -> comando');
    for (const row of rows) {
      console.log(
        `${row.sport.padEnd(16)} ${String(row.matchId ?? '-').padEnd(6)} ./.venv/Scripts/python simulate_positions.py ${row.matchId ?? '<sin partido>'}`,
      );
    }
  } finally {
    await dataSource.destroy();
  }
}

void main().catch((error: unknown) => {
  console.error('No se pudieron crear los datos de la pizarra:', error);
  process.exit(1);
});
