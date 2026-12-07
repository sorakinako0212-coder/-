import express from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import { computeWeaponSetBonuses, WEAPONS, WEAPON_BY_ID } from './src/data/weapons.ts';
import {
  computeArmorBonuses,
  getStatusAilmentScale,
  pickRandomHighRankArmorLoadout,
} from './src/data/armors.ts';
import { GADGET_BY_ID } from './src/data/gadgets.ts';
import {
  getArenaFloorHeight,
  getArenaStage,
  hitsArenaWall,
  isStageId,
  segmentHitsArenaObstacle,
} from './src/data/arenaLayout.ts';
import type { ArmorLoadoutMap, EnemyArchetype, WeaponDef } from './src/types/game.ts';
import type {
  MpClientMsg,
  MpDuelInfo,
  MpGameMode,
  MpLobbyPlayer,
  MpNetActorState,
  MpRoomPhase,
  MpRoomSettings,
  MpRoomSnapshot,
  MpServerMsg,
} from './src/types/multiplayer.ts';

function parseCliPort(): number | null {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--port' && i + 1 < args.length) {
      const n = Number(args[i + 1]);
      if (Number.isInteger(n) && n > 0) return n;
    } else if (arg.startsWith('--port=')) {
      const n = Number(arg.slice('--port='.length));
      if (Number.isInteger(n) && n > 0) return n;
    }
  }
  return null;
}

function resolveDistDir(): string | null {
  const candidates: string[] = [path.resolve(process.cwd(), 'dist')];
  try {
    if (typeof __dirname === 'string' && __dirname.length > 0) {
      candidates.push(path.resolve(__dirname, 'dist'), __dirname);
    }
  } catch {
    // ignore in ESM runtime
  }
  try {
    if (typeof import.meta !== 'undefined' && typeof import.meta.url === 'string' && import.meta.url.length > 0) {
      const esmDir = path.dirname(fileURLToPath(import.meta.url));
      candidates.push(path.resolve(esmDir, 'dist'), esmDir);
    }
  } catch {
    // ignore in CJS runtime
  }
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'index.html'))) {
      return dir;
    }
  }
  return null;
}

const PORT = parseCliPort() ?? Number(process.env.PORT || process.env.DEFAULT_APP_PORT || 3000);
const isDev = process.env.NODE_ENV === 'development';

const BOT_CALLSIGNS = [
  'VIPER',
  'TITAN',
  'SPECTRE',
  'FALCON',
  'NOVA',
  'REAPER',
  'ORION',
  'GHOST',
  'BLAZE',
  'APEX',
];

interface ServerPlayer {
  id: string;
  reconnectToken: string;
  disconnectedAt: number | null;
  ws: WebSocket;
  name: string;
  lobbyTeam: 1 | 2;
  combatTeam: number;
  isHost: boolean;
  ready: boolean;
  weaponId: string;
  loadoutIds: string[];
  armorLoadout: ArmorLoadoutMap;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  shieldRegenDelay: number;
  isDead: boolean;
  respawnTimer: number;
  invulnTimer: number;
  stealth: boolean;
  stealthTimer: number;
  pseudoStealth: boolean;
  wasReloadStealth: boolean;
  guardTimer: number;
  guardCooldown: number;
  lastStateAt: number;
  orbitShield: boolean;
  crowBuffTimer: number;
  cyanSpiritsBuffTimer: number;
  antiAimAssist: boolean;
  dlxxxviReviveCooldown: number;
  dlxxxviRevivePending: boolean;
  dlxxxviVoidFall: boolean;
  lastDamagedById: string;
  lastDamagedAt: number;
  burnTimer: number;
  burnTick: number;
  burnDps: number;
  burnOwnerId: string;
  slowTimer: number;
  noJumpTimer: number;
  bleedTimer: number;
  bleedTick: number;
  bleedDps: number;
  bleedOwnerId: string;
  sensDownTimer: number;
  atkWeakTimer: number;
  atkWeakMult: number;
  electrifiedTimer: number;
  electrifiedWeaponId: string | null;
  fatalDamageCutTimer: number;
  fatalErrorProcAt: number;
  fatalBombsByAttacker: Record<string, number>;
  kills: number;
  deaths: number;
  score: number;
}

interface ServerBot {
  id: string;
  name: string;
  archetype: EnemyArchetype;
  team: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  hp: number;
  maxHp: number;
  speed: number;
  weapon: WeaponDef;
  armorLoadout: ArmorLoadoutMap;
  damageMult: number;
  reloadSpeedMult: number;
  moveSpeedMult: number;
  jumpMult: number;
  fireCooldown: number;
  windupTimer: number;
  isWindingUp: boolean;
  burstLeft: number;
  weaponSwitchTimer: number;
  strafeSign: number;
  strafeTimer: number;
  slowTimer: number;
  stunTimer: number;
  blindTimer: number;
  softBlindTimer: number;
  noJumpTimer: number;
  sensDownTimer: number;
  atkWeakTimer: number;
  atkWeakMult: number;
  electrifiedTimer: number;
  electrifiedWeaponId: string | null;
  burnTimer: number;
  burnTick: number;
  burnDps: number;
  burnOwnerId: string;
  bleedTimer: number;
  bleedTick: number;
  bleedDps: number;
  bleedOwnerId: string;
  isDead: boolean;
  respawnTimer: number;
  invulnTimer: number;
  lastDamagedById: string;
  lastDamagedAt: number;
  kills: number;
  deaths: number;
  score: number;
  isDuelBot?: boolean;
  guardTimer?: number;
  guardCooldown?: number;
  pseudoStealth?: boolean;
  airJumpsLeft?: number;
  fatalBombsByAttacker: Record<string, number>;
}

interface DuelBrain {
  targetPlayerId: string;
  adaptPoints: number;
  level: number;
  lastPlayerX: number;
  lastPlayerY: number;
  lastPlayerZ: number;
  lastMoveDx: number;
  lastMoveDz: number;
  lastObservedAt: number;
  lastWeaponId: string;
  weaponUseCounts: Record<string, number>;
  preferredDistSum: number;
  preferredDistSamples: number;
  jumpAffinity: number;
  dashAffinity: number;
  strafeAggression: number;
  guardAffinity: number;
  stealthAffinity: number;
  mimicStyle: string;
  weaponSyncCooldown: number;
  dashCooldown: number;
  stealthTimer: number;
  stealthCooldown: number;
  guardCooldown: number;
}

interface ServerRoom {
  code: string;
  hostId: string;
  phase: MpRoomPhase;
  settings: MpRoomSettings;
  players: Map<string, ServerPlayer>;
  bots: ServerBot[];
  duelBrain?: DuelBrain;
  matchTimeRemaining: number;
  team1Score: number;
  team2Score: number;
  nextKillFeedId: number;
  nextChatId: number;
  nextFfaTeamSeq: number;
  emptyAt: number | null;
}

const rooms = new Map<string, ServerRoom>();
const clientRoomMap = new WeakMap<WebSocket, { roomCode: string; playerId: string }>();
const socketAliveMap = new WeakMap<WebSocket, boolean>();
let globalPlayerSeq = 1;

function generateReconnectToken(): string {
  return `${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 24; attempt++) {
    let code = '';
    for (let i = 0; i < 5; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return `R${Date.now().toString(36).slice(-4).toUpperCase()}`;
}

function sanitizeName(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim().slice(0, 16);
  return trimmed.length > 0 ? trimmed : fallback;
}

function sanitizeWeaponId(raw: unknown): string {
  if (typeof raw === 'string' && WEAPON_BY_ID[raw]) return raw;
  return 'pulse_smg';
}

function sanitizeArmorLoadout(raw: unknown): ArmorLoadoutMap {
  if (!raw || typeof raw !== 'object') return {};
  const input = raw as Record<string, unknown>;
  const out: ArmorLoadoutMap = {};
  if (typeof input.head === 'string') out.head = input.head;
  if (typeof input.chest === 'string') out.chest = input.chest;
  if (typeof input.arms === 'string') out.arms = input.arms;
  if (typeof input.legs === 'string') out.legs = input.legs;
  return out;
}

function sanitizeSettings(raw: Partial<MpRoomSettings> | undefined, base?: MpRoomSettings): MpRoomSettings {
  const prev = base ?? {
    mode: 'team_5v5',
    stageId: 'standard',
    botCount: 6,
    durationSec: 180,
    botHpMatch: false,
  };
  const mode: MpGameMode =
    raw?.mode === 'free_for_all' || raw?.mode === 'team_5v5' || raw?.mode === 'duel'
      ? raw.mode
      : prev.mode;
  const stageId = isStageId(raw?.stageId)
    ? raw.stageId
    : isStageId(prev.stageId)
    ? prev.stageId
    : 'standard';
  const botCount =
    mode === 'duel'
      ? 1
      : typeof raw?.botCount === 'number' && Number.isFinite(raw.botCount)
      ? Math.max(0, Math.min(9, Math.round(raw.botCount)))
      : prev.botCount;
  const durationSec =
    raw?.durationSec === 120 || raw?.durationSec === 180 || raw?.durationSec === 300
      ? raw.durationSec
      : prev.durationSec;
  const botHpMatch = typeof raw?.botHpMatch === 'boolean' ? raw.botHpMatch : prev.botHpMatch;
  return { mode, stageId, botCount, durationSec, botHpMatch };
}

function sendMsg(ws: WebSocket, msg: MpServerMsg) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function broadcastRoom(room: ServerRoom, msg: MpServerMsg, excludePlayerId?: string) {
  const payload = JSON.stringify(msg);
  for (const p of room.players.values()) {
    if (excludePlayerId && p.id === excludePlayerId) continue;
    if (p.ws.readyState === WebSocket.OPEN) {
      p.ws.send(payload);
    }
  }
}

function toLobbySnapshot(room: ServerRoom): MpRoomSnapshot {
  const players: MpLobbyPlayer[] = Array.from(room.players.values()).map((p) => ({
    id: p.id,
    name: p.name,
    team: p.lobbyTeam,
    isHost: p.isHost,
    ready: p.ready,
    weaponId: p.weaponId,
    armorLoadout: p.armorLoadout,
    kills: p.kills,
    deaths: p.deaths,
    score: p.score,
    isDisconnected: p.disconnectedAt !== null,
  }));
  return {
    roomCode: room.code,
    phase: room.phase,
    hostId: room.hostId,
    settings: room.settings,
    players,
    matchTimeRemaining: room.matchTimeRemaining,
    team1Score: room.team1Score,
    team2Score: room.team2Score,
  };
}

function getTotalPlantedBombs(room: ServerRoom, attackerId: string): number {
  let total = 0;
  for (const p of room.players.values()) {
    if (!p.isDead) {
      total += p.fatalBombsByAttacker[attackerId] ?? 0;
    }
  }
  for (const b of room.bots) {
    if (!b.isDead) {
      total += b.fatalBombsByAttacker[attackerId] ?? 0;
    }
  }
  return total;
}

function maybeTriggerFatalErrorSet(
  room: ServerRoom,
  attacker: ServerPlayer,
  targetWeaponRank: number,
): { triggered: boolean; hpHeal: number; shHeal: number; damageCutSec: number } {
  if (attacker.isDead) return { triggered: false, hpHeal: 0, shHeal: 0, damageCutSec: 0 };
  if (!computeWeaponSetBonuses(attacker.loadoutIds).fatalError) {
    return { triggered: false, hpHeal: 0, shHeal: 0, damageCutSec: 0 };
  }
  const heldRank = WEAPON_BY_ID[attacker.weaponId]?.rank ?? 1;
  if (targetWeaponRank <= heldRank) {
    return { triggered: false, hpHeal: 0, shHeal: 0, damageCutSec: 0 };
  }
  const now = Date.now();
  if (now - attacker.fatalErrorProcAt < 160) {
    return { triggered: false, hpHeal: 0, shHeal: 0, damageCutSec: 0 };
  }
  attacker.fatalErrorProcAt = now;
  const hpHeal = Math.max(20, Math.round(attacker.maxHp * 0.24));
  const shHeal = Math.max(18, Math.round(attacker.maxShield * 0.36));
  attacker.hp = Math.min(attacker.maxHp, attacker.hp + hpHeal);
  attacker.shield = Math.min(attacker.maxShield, attacker.shield + shHeal);
  attacker.fatalDamageCutTimer = Math.max(attacker.fatalDamageCutTimer, 4.5);
  return { triggered: true, hpHeal, shHeal, damageCutSec: 4.5 };
}

function toActorList(room: ServerRoom): MpNetActorState[] {
  const list: MpNetActorState[] = [];
  for (const p of room.players.values()) {
    const px = Number.isFinite(p.x) ? p.x : 0;
    const py = Number.isFinite(p.y) ? p.y : 0;
    const pz = Number.isFinite(p.z) ? p.z : 26;
    const pyaw = Number.isFinite(p.yaw) ? p.yaw : 0;
    const ppitch = Number.isFinite(p.pitch) ? p.pitch : 0;
    list.push({
      id: p.id,
      isBot: false,
      name: p.name,
      team: p.combatTeam,
      x: px,
      y: py,
      z: pz,
      yaw: pyaw,
      pitch: ppitch,
      hp: Math.ceil(p.hp),
      maxHp: p.maxHp,
      shield: Math.ceil(p.shield),
      maxShield: p.maxShield,
      isDead: p.isDead,
      invuln: p.invulnTimer > 0,
      stealth: !p.isDead && p.stealth && p.stealthTimer > 0,
      pseudoStealth: !p.isDead && p.pseudoStealth,
      orbitShield: !p.isDead && p.orbitShield,
      guarding: !p.isDead && p.guardTimer > 0,
      electrified: !p.isDead && p.electrifiedTimer > 0 && p.electrifiedWeaponId === p.weaponId,
      crowBuffTimer: p.isDead ? 0 : p.crowBuffTimer,
      cyanSpiritsBuffTimer: p.isDead ? 0 : p.cyanSpiritsBuffTimer,
      fatalDamageCutTimer: p.isDead ? 0 : p.fatalDamageCutTimer,
      fatalBombCount: getTotalPlantedBombs(room, p.id),
      antiAimAssist: !p.isDead && p.antiAimAssist,
      weaponId: p.weaponId,
      archetype: 'trooper',
      armorLoadout: p.armorLoadout,
      kills: p.kills,
      deaths: p.deaths,
      score: p.score,
      isDisconnected: p.disconnectedAt !== null,
    });
  }
  for (const b of room.bots) {
    list.push({
      id: b.id,
      isBot: true,
      name: b.name,
      team: b.team,
      x: b.x,
      y: b.y,
      z: b.z,
      yaw: b.yaw,
      pitch: 0,
      hp: Math.ceil(b.hp),
      maxHp: b.maxHp,
      shield: 0,
      maxShield: 0,
      isDead: b.isDead,
      invuln: b.invulnTimer > 0,
      stealth: false,
      pseudoStealth: !b.isDead && Boolean(b.pseudoStealth),
      orbitShield: false,
      guarding: !b.isDead && (b.guardTimer ?? 0) > 0,
      electrified: !b.isDead && b.electrifiedTimer > 0 && b.electrifiedWeaponId === b.weapon.id,
      weaponId: b.weapon.id,
      archetype: b.archetype,
      armorLoadout: b.armorLoadout,
      kills: b.kills,
      deaths: b.deaths,
      score: b.score,
    });
  }
  return list;
}

function toDuelInfo(room: ServerRoom): MpDuelInfo | undefined {
  if (room.settings.mode !== 'duel' || !room.duelBrain) return undefined;
  const duelBot = room.bots.find((b) => b.isDuelBot);
  if (!duelBot) return undefined;
  return {
    botLevel: room.duelBrain.level,
    mimicStyle: room.duelBrain.mimicStyle,
    mimicWeaponId: duelBot.weapon.id,
    botScore: duelBot.score,
    botKills: duelBot.kills,
    botDeaths: duelBot.deaths,
  };
}

function isHostile(room: ServerRoom, teamA: number, idA: string, teamB: number, idB: string): boolean {
  if (idA === idB) return false;
  if (room.settings.mode === 'free_for_all') return true;
  return teamA !== teamB;
}

function pickSafeSpawn(room: ServerRoom, forId: string, forTeam: number): { x: number; y: number; z: number; yaw: number } {
  const stage = getArenaStage(room.settings.stageId);
  const spawnList = stage.spawns;
  let best = spawnList[Math.floor(Math.random() * spawnList.length)];
  let bestMinDist = -1;

  for (const sp of spawnList) {
    let minHostile = 999;
    for (const p of room.players.values()) {
      if (p.isDead || !isHostile(room, forTeam, forId, p.combatTeam, p.id)) continue;
      const d = Math.hypot(sp.x - p.x, sp.z - p.z);
      if (d < minHostile) minHostile = d;
    }
    for (const b of room.bots) {
      if (b.isDead || !isHostile(room, forTeam, forId, b.team, b.id)) continue;
      const d = Math.hypot(sp.x - b.x, sp.z - b.z);
      if (d < minHostile) minHostile = d;
    }
    const jitter = minHostile + Math.random() * 6;
    if (jitter > bestMinDist) {
      bestMinDist = jitter;
      best = sp;
    }
  }

  const jitterSpread = stage.hasSolidGround ? 3.2 : 1.4;
  let x = best.x;
  let z = best.z;
  for (let attempt = 0; attempt < 6; attempt++) {
    const cx = best.x + (Math.random() - 0.5) * jitterSpread;
    const cz = best.z + (Math.random() - 0.5) * jitterSpread;
    if (getArenaFloorHeight(cx, cz, best.y + 0.5, stage.id) > -500) {
      x = cx;
      z = cz;
      break;
    }
  }
  const yaw = Math.atan2(-x, -z);
  return { x, y: best.y, z, yaw };
}

function pickRandomWeapon(): WeaponDef {
  return WEAPONS[Math.floor(Math.random() * WEAPONS.length)];
}

function pickDuelBotWeapon(room: ServerRoom, duelBot: ServerBot, distToTarget: number): WeaponDef {
  const brain = room.duelBrain;
  if (!brain) return pickRandomWeapon();
  const targetPlayer = room.players.get(brain.targetPlayerId);
  const candidateIds = new Set<string>();
  if (targetPlayer) {
    candidateIds.add(targetPlayer.weaponId);
    for (const id of targetPlayer.loadoutIds) {
      if (WEAPON_BY_ID[id]) candidateIds.add(id);
    }
  }
  for (const id of Object.keys(brain.weaponUseCounts)) {
    if (WEAPON_BY_ID[id]) candidateIds.add(id);
  }
  if (candidateIds.size === 0) return duelBot.weapon;

  let bestId = targetPlayer?.weaponId ?? duelBot.weapon.id;
  let bestScore = -Infinity;
  for (const id of candidateIds) {
    const def = WEAPON_BY_ID[id];
    if (!def) continue;
    const usage = brain.weaponUseCounts[id] ?? 0;
    let s = usage * 0.65 + Math.random() * (brain.level <= 3 ? 2.2 : 0.9);
    if (targetPlayer && id === targetPlayer.weaponId) {
      s += 2.2 + brain.level * 0.45;
    }
    // Tactical range affinity as adaptation grows
    if (brain.level >= 2) {
      if (distToTarget < 9.5) {
        if (def.category === 'melee' || def.archetype === 'shotgun' || def.category === 'auto') s += 2.4;
        if (def.category === 'sniper') s -= 2.0;
      } else if (distToTarget > 21) {
        if (def.category === 'sniper' || def.special === 'wind_infinite_slash' || def.category === 'special') s += 2.6;
        if (def.category === 'melee' && def.special !== 'prototype_kq_h4ru') s -= 3.2;
      } else {
        if (def.category === 'auto' || def.category === 'semi' || def.category === 'special' || def.category === 'heavy') s += 1.6;
      }
    }
    if (s > bestScore) {
      bestScore = s;
      bestId = id;
    }
  }
  return WEAPON_BY_ID[bestId] ?? duelBot.weapon;
}

function updateDuelBotStatsForLevel(room: ServerRoom, b: ServerBot) {
  const brain = room.duelBrain;
  if (!brain) return;
  const targetPlayer = room.players.get(brain.targetPlayerId);
  const armorLoadout =
    targetPlayer && Object.keys(targetPlayer.armorLoadout).length > 0
      ? { ...targetPlayer.armorLoadout }
      : b.armorLoadout;
  b.armorLoadout = armorLoadout;
  const armorBonuses = computeArmorBonuses(armorLoadout);
  const tierBonus = Math.max(0, brain.level - 1);
  const baseHp = room.settings.botHpMatch ? 150 : 135;
  const nextMaxHp = baseHp + armorBonuses.bonusHp + armorBonuses.bonusShield + tierBonus * 6;
  if (nextMaxHp !== b.maxHp) {
    const ratio = b.maxHp > 0 ? b.hp / b.maxHp : 1;
    b.maxHp = nextMaxHp;
    if (!b.isDead) {
      b.hp = Math.min(b.maxHp, Math.max(1, Math.round(b.maxHp * ratio)));
    }
  }
  b.damageMult = armorBonuses.damageMult * (1 + tierBonus * 0.036);
  b.moveSpeedMult = armorBonuses.moveSpeedMult * (1 + tierBonus * 0.032);
  b.reloadSpeedMult = armorBonuses.reloadSpeedMult * (1 + tierBonus * 0.055);
  b.jumpMult = armorBonuses.jumpMult * (1 + Math.min(0.26, brain.jumpAffinity * 0.18 + tierBonus * 0.015));
}

function computeDuelMimicStyle(brain: DuelBrain): string {
  const avgDist =
    brain.preferredDistSamples > 0 ? brain.preferredDistSum / brain.preferredDistSamples : 15;
  if (brain.stealthAffinity >= 0.34) return 'ステルス奇襲・遊撃';
  if (brain.guardAffinity >= 0.34) return '正面ガード・反撃';
  if (avgDist < 9.5 && brain.dashAffinity >= 0.25) return '近接ラッシュ・突撃';
  if (avgDist > 21.5) return '遠距離狙撃・引き撃ち';
  if (brain.jumpAffinity >= 0.38) return '立体機動・空中戦';
  if (brain.strafeAggression >= 0.38) return '高速切り返し回避';
  return '戦術解析・適応中';
}

function refreshDuelAdaptationLevel(room: ServerRoom) {
  const brain = room.duelBrain;
  if (!brain) return;
  brain.mimicStyle = computeDuelMimicStyle(brain);
  const nextLevel = Math.min(10, 1 + Math.floor(brain.adaptPoints / 18));
  if (nextLevel > brain.level) {
    brain.level = nextLevel;
    const duelBot = room.bots.find((b) => b.isDuelBot);
    if (duelBot) {
      updateDuelBotStatsForLevel(room, duelBot);
      if (!duelBot.isDead) {
        broadcastRoom(room, {
          type: 'match:fx',
          fx: {
            senderId: duelBot.id,
            kind: 'shockwave',
            startX: duelBot.x,
            startY: duelBot.y + 1.0,
            startZ: duelBot.z,
            colorHex: '#f43f5e',
            radius: 4.0,
          },
        });
      }
    }
  }
}

function startMatch(room: ServerRoom) {
  room.phase = 'playing';
  room.matchTimeRemaining = room.settings.durationSec;
  room.team1Score = 0;
  room.team2Score = 0;
  room.bots = [];
  room.duelBrain = undefined;

  room.nextFfaTeamSeq = 10;
  let team1Humans = 0;
  let team2Humans = 0;
  let playerIdx = 0;
  for (const p of room.players.values()) {
    const bonuses = computeArmorBonuses(p.armorLoadout);
    if (room.settings.mode === 'duel') {
      p.combatTeam = room.players.size === 1 ? 1 : playerIdx % 2 === 0 ? 1 : 2;
    } else {
      p.combatTeam = room.settings.mode === 'free_for_all' ? room.nextFfaTeamSeq++ : p.lobbyTeam;
    }
    playerIdx++;
    if (p.combatTeam === 1) team1Humans++;
    else if (p.combatTeam === 2) team2Humans++;
    p.maxHp = 100 + bonuses.bonusHp;
    p.maxShield =
      50 + bonuses.bonusShield + (computeWeaponSetBonuses(p.loadoutIds).cyanSpirits ? 50 : 0);
    p.hp = p.maxHp;
    p.shield = p.maxShield;
    p.shieldRegenDelay = 0;
    p.isDead = false;
    p.respawnTimer = 0;
    p.invulnTimer = 1.6;
    p.stealth = false;
    p.stealthTimer = 0;
    p.pseudoStealth = false;
    p.wasReloadStealth = false;
    p.guardTimer = 0;
    p.guardCooldown = 0;
    p.lastStateAt = Date.now();
    p.orbitShield = false;
    p.crowBuffTimer = 0;
    p.cyanSpiritsBuffTimer = 0;
    p.antiAimAssist = false;
    p.dlxxxviReviveCooldown = 0;
    p.dlxxxviRevivePending = false;
    p.dlxxxviVoidFall = false;
    p.lastDamagedById = '';
    p.lastDamagedAt = 0;
    p.burnTimer = 0;
    p.burnTick = 0;
    p.slowTimer = 0;
    p.noJumpTimer = 0;
    p.bleedTimer = 0;
    p.bleedTick = 0;
    p.sensDownTimer = 0;
    p.atkWeakTimer = 0;
    p.atkWeakMult = 1;
    p.electrifiedTimer = 0;
    p.electrifiedWeaponId = null;
    p.fatalDamageCutTimer = 0;
    p.fatalErrorProcAt = 0;
    p.fatalBombsByAttacker = {};
    p.kills = 0;
    p.deaths = 0;
    p.score = 0;
  }

  // Spawn players at safe points
  const spawns = new Map<string, { x: number; y: number; z: number; yaw: number }>();
  for (const p of room.players.values()) {
    const sp = pickSafeSpawn(room, p.id, p.combatTeam);
    p.x = sp.x;
    p.y = sp.y;
    p.z = sp.z;
    p.yaw = sp.yaw;
    p.pitch = 0;
    spawns.set(p.id, sp);
  }

  if (room.settings.mode === 'duel' && room.players.size <= 1) {
    const targetPlayer = room.players.values().next().value as ServerPlayer | undefined;
    if (targetPlayer) {
      const startWeapon = WEAPON_BY_ID[targetPlayer.weaponId] ?? pickRandomWeapon();
      const armorLoadout =
        Object.keys(targetPlayer.armorLoadout).length > 0
          ? { ...targetPlayer.armorLoadout }
          : pickRandomHighRankArmorLoadout();
      const armorBonuses = computeArmorBonuses(armorLoadout);
      const baseHp = room.settings.botHpMatch ? 150 : 135;
      const maxHp = baseHp + armorBonuses.bonusHp + armorBonuses.bonusShield;
      const botId = 'b_duel_1';
      const sp = pickSafeSpawn(room, botId, 2);

      room.duelBrain = {
        targetPlayerId: targetPlayer.id,
        adaptPoints: 0,
        level: 1,
        lastPlayerX: targetPlayer.x,
        lastPlayerY: targetPlayer.y,
        lastPlayerZ: targetPlayer.z,
        lastMoveDx: 0,
        lastMoveDz: 0,
        lastObservedAt: Date.now(),
        lastWeaponId: targetPlayer.weaponId,
        weaponUseCounts: { [targetPlayer.weaponId]: 2.0 },
        preferredDistSum: 16,
        preferredDistSamples: 1,
        jumpAffinity: 0.1,
        dashAffinity: 0.1,
        strafeAggression: 0.15,
        guardAffinity: 0,
        stealthAffinity: 0,
        mimicStyle: '戦術解析・適応中',
        weaponSyncCooldown: 2.5,
        dashCooldown: 2.2,
        stealthTimer: 0,
        stealthCooldown: 6.0,
        guardCooldown: 4.5,
      };

      room.bots.push({
        id: botId,
        name: 'DUEL NEMESIS',
        archetype: 'trooper',
        team: 2,
        x: sp.x,
        y: sp.y,
        z: sp.z,
        vx: 0,
        vy: 0,
        vz: 0,
        yaw: sp.yaw,
        hp: maxHp,
        maxHp,
        speed: 6.6,
        weapon: startWeapon,
        armorLoadout,
        damageMult: armorBonuses.damageMult,
        reloadSpeedMult: armorBonuses.reloadSpeedMult,
        moveSpeedMult: armorBonuses.moveSpeedMult,
        jumpMult: armorBonuses.jumpMult,
        fireCooldown: 0.85,
        windupTimer: 0,
        isWindingUp: false,
        burstLeft: 0,
        weaponSwitchTimer: 3.5,
        strafeSign: Math.random() > 0.5 ? 1 : -1,
        strafeTimer: 1.4,
        slowTimer: 0,
        stunTimer: 0,
        blindTimer: 0,
        softBlindTimer: 0,
        noJumpTimer: 0,
        sensDownTimer: 0,
        atkWeakTimer: 0,
        atkWeakMult: 1,
        electrifiedTimer: 0,
        electrifiedWeaponId: null,
        burnTimer: 0,
        burnTick: 0,
        burnDps: 18,
        burnOwnerId: '',
        bleedTimer: 0,
        bleedTick: 0,
        bleedDps: 26,
        bleedOwnerId: '',
        isDead: false,
        respawnTimer: 0,
        invulnTimer: 1.6,
        lastDamagedById: '',
        lastDamagedAt: 0,
        kills: 0,
        deaths: 0,
        score: 0,
        isDuelBot: true,
        guardTimer: 0,
        guardCooldown: 0,
        pseudoStealth: false,
        airJumpsLeft: armorBonuses.doubleJump ? 1 : 0,
        fatalBombsByAttacker: {},
      });
    }
  } else {
    // Create balanced bots
    let team1Total = team1Humans;
    let team2Total = team2Humans;
    for (let i = 0; i < room.settings.botCount; i++) {
      let team: number;
      if (room.settings.mode === 'team_5v5') {
        if (team1Total <= team2Total) {
          team = 1;
          team1Total++;
        } else {
          team = 2;
          team2Total++;
        }
      } else {
        team = 100 + i;
      }

      const archetype: EnemyArchetype = i % 4 === 1 ? 'scout' : i % 4 === 3 ? 'sniper' : 'trooper';
      const armorLoadout = pickRandomHighRankArmorLoadout();
      const armorBonuses = computeArmorBonuses(armorLoadout);
      const baseHp = room.settings.botHpMatch ? 150 : 125;
      const maxHp = baseHp + armorBonuses.bonusHp + armorBonuses.bonusShield;
      const speed = archetype === 'scout' ? 9.2 : archetype === 'sniper' ? 4.8 : 6.2;
      const botId = `b_${i + 1}`;
      const sp = pickSafeSpawn(room, botId, team);

      room.bots.push({
        id: botId,
        name: `BOT ${BOT_CALLSIGNS[i % BOT_CALLSIGNS.length]}`,
        archetype,
        team,
        x: sp.x,
        y: sp.y,
        z: sp.z,
        vx: 0,
        vy: 0,
        vz: 0,
        yaw: sp.yaw,
        hp: maxHp,
        maxHp,
        speed,
        weapon: pickRandomWeapon(),
        armorLoadout,
        damageMult: armorBonuses.damageMult,
        reloadSpeedMult: armorBonuses.reloadSpeedMult,
        moveSpeedMult: armorBonuses.moveSpeedMult,
        jumpMult: armorBonuses.jumpMult,
        fireCooldown: 0.7 + Math.random() * 0.9,
        windupTimer: 0,
        isWindingUp: false,
        burstLeft: 0,
        weaponSwitchTimer: 6 + Math.random() * 7,
        strafeSign: Math.random() > 0.5 ? 1 : -1,
        strafeTimer: 1.5 + Math.random() * 2,
        slowTimer: 0,
        stunTimer: 0,
        blindTimer: 0,
        softBlindTimer: 0,
        noJumpTimer: 0,
        sensDownTimer: 0,
        atkWeakTimer: 0,
        atkWeakMult: 1,
        electrifiedTimer: 0,
        electrifiedWeaponId: null,
        burnTimer: 0,
        burnTick: 0,
        burnDps: 18,
        burnOwnerId: '',
        bleedTimer: 0,
        bleedTick: 0,
        bleedDps: 26,
        bleedOwnerId: '',
        isDead: false,
        respawnTimer: 0,
        invulnTimer: 1.4,
        lastDamagedById: '',
        lastDamagedAt: 0,
        kills: 0,
        deaths: 0,
        score: 0,
        fatalBombsByAttacker: {},
      });
    }
  }

  const snap = toLobbySnapshot(room);
  const actors = toActorList(room);
  const duelInfo = toDuelInfo(room);
  for (const p of room.players.values()) {
    const sp = spawns.get(p.id) ?? { x: 0, y: 0, z: 26, yaw: 0 };
    sendMsg(p.ws, {
      type: 'match:started',
      playerId: p.id,
      room: snap,
      localTeam: p.combatTeam,
      spawn: sp,
      actors,
      duelInfo,
    });
  }
}

function endMatch(room: ServerRoom) {
  if (room.phase !== 'playing') return;
  room.phase = 'ended';
  for (const p of room.players.values()) {
    p.ready = p.isHost;
  }
  broadcastRoom(room, {
    type: 'match:ended',
    room: toLobbySnapshot(room),
    team1Score: room.team1Score,
    team2Score: room.team2Score,
    actors: toActorList(room),
    duelInfo: toDuelInfo(room),
  });
}

function getActorInfo(room: ServerRoom, id: string): { name: string; team: number } {
  const p = room.players.get(id);
  if (p) return { name: p.name, team: p.combatTeam };
  const b = room.bots.find((bot) => bot.id === id);
  if (b) return { name: b.name, team: b.team };
  return { name: 'SYSTEM', team: 0 };
}

function getActorCoords(room: ServerRoom, id: string): { x: number; z: number } | null {
  const p = room.players.get(id);
  if (p) return { x: p.x, z: p.z };
  const b = room.bots.find((bot) => bot.id === id);
  if (b) return { x: b.x, z: b.z };
  return null;
}

function awardKill(room: ServerRoom, attackerId: string, isHeadshot: boolean, scoreMult = 1) {
  const pts = Math.round((100 + (isHeadshot ? 25 : 0)) * scoreMult);
  const p = room.players.get(attackerId);
  if (p) {
    p.kills += 1;
    p.score += pts;
    const killerSets = computeWeaponSetBonuses(p.loadoutIds);
    if (killerSets.crowMomentum) {
      p.crowBuffTimer = 10.0;
    }
    if (killerSets.cyanSpirits) {
      p.hp = Math.min(p.maxHp, p.hp + 30);
      p.shield = Math.min(p.maxShield, p.shield + 50);
      p.cyanSpiritsBuffTimer = 6.0;
    }
    if (room.settings.mode === 'team_5v5' || room.settings.mode === 'duel') {
      if (p.combatTeam === 1) room.team1Score += pts;
      else if (p.combatTeam === 2) room.team2Score += pts;
    }
    return;
  }
  const b = room.bots.find((bot) => bot.id === attackerId);
  if (b) {
    b.kills += 1;
    b.score += pts;
    if (b.isDuelBot && room.duelBrain) {
      room.duelBrain.adaptPoints += 4.5;
      refreshDuelAdaptationLevel(room);
    }
    if (room.settings.mode === 'team_5v5' || room.settings.mode === 'duel') {
      if (b.team === 1) room.team1Score += pts;
      else if (b.team === 2) room.team2Score += pts;
    }
  }
}

function applyDamageToPlayer(
  room: ServerRoom,
  victim: ServerPlayer,
  amount: number,
  attackerId: string,
  weaponName: string,
  isHeadshot: boolean,
  isBurn: boolean,
  pushX?: number,
  pushZ?: number,
  burnDps?: number,
  blindSec?: number,
  sensDownSec?: number,
  atkWeakSec?: number,
  halveAmmo?: boolean,
  killScoreMult = 1,
  atkWeakFactor = 0.5,
  onBlocked?: () => void,
  electrifySec?: number,
  slowSec?: number,
  bleedDps?: number,
  noJumpSec?: number,
  canBeGuarded = true,
  electrifyPierceImmune = false,
): boolean {
  if (victim.isDead || victim.invulnTimer > 0) return false;
  const attacker = getActorInfo(room, attackerId);
  if (attackerId && !isHostile(room, attacker.team, attackerId, victim.combatTeam, victim.id)) {
    return false;
  }

  const setBonuses = computeWeaponSetBonuses(victim.loadoutIds);
  const armorBonuses = computeArmorBonuses(victim.armorLoadout);

  // Active Frontal Guard: nullify frontal non-burn attacks, extend duration by +0.5s, and reflect 100% damage with Prototype set
  if (canBeGuarded && victim.guardTimer > 0 && !isBurn && attackerId) {
    const atkCoords = getActorCoords(room, attackerId);
    if (atkCoords) {
      const dx = atkCoords.x - victim.x;
      const dz = atkCoords.z - victim.z;
      const horizLen = Math.hypot(dx, dz);
      const fwdX = -Math.sin(victim.yaw);
      const fwdZ = -Math.cos(victim.yaw);
      const dot = horizLen < 0.35 ? 1.0 : (dx / horizLen) * fwdX + (dz / horizLen) * fwdZ;
      if (dot >= 0.2) {
        victim.guardTimer = Math.min(12.0, victim.guardTimer + 0.5);
        const reflectDamage = setBonuses.prototypeResonance
          ? Math.max(1, Math.round(amount))
          : 0;
        sendMsg(victim.ws, {
          type: 'match:guard_blocked',
          guardRemaining: victim.guardTimer,
          attackerId,
          attackerName: attacker.name,
          attackerX: atkCoords.x,
          attackerZ: atkCoords.z,
          reflectDamage: reflectDamage > 0 ? reflectDamage : undefined,
        });
        if (reflectDamage > 0 && attackerId !== victim.id) {
          const attackerPlayer = room.players.get(attackerId);
          if (attackerPlayer && !attackerPlayer.isDead) {
            applyDamageToPlayer(
              room,
              attackerPlayer,
              reflectDamage,
              victim.id,
              'プロトタイプ共鳴反射',
              false,
              false,
              undefined,
              undefined,
              undefined,
              undefined,
              undefined,
              undefined,
              undefined,
              1,
              0.5,
              undefined,
              undefined,
              undefined,
              undefined,
              undefined,
              false,
            );
          } else {
            const attackerBot = room.bots.find((b) => b.id === attackerId);
            if (attackerBot && !attackerBot.isDead) {
              applyDamageToBot(
                room,
                attackerBot,
                reflectDamage,
                victim.id,
                'プロトタイプ共鳴反射',
                false,
              );
            }
          }
          broadcastRoom(room, {
            type: 'match:fx',
            fx: {
              senderId: victim.id,
              kind: 'tracer',
              startX: victim.x,
              startY: victim.y + 1.05,
              startZ: victim.z,
              endX: atkCoords.x,
              endY: 1.05,
              endZ: atkCoords.z,
              colorHex: '#7b68ee',
              widthScale: 1.45,
              duration: 0.26,
            },
          });
        }
        onBlocked?.();
        return false;
      }
    }
  }

  const burnScale = getStatusAilmentScale(armorBonuses, 'burn');
  const slowScale = getStatusAilmentScale(armorBonuses, 'slow');
  const bleedScale = getStatusAilmentScale(armorBonuses, 'bleed');
  const noJumpScale = getStatusAilmentScale(armorBonuses, 'noJump');
  const blindScale = getStatusAilmentScale(armorBonuses, 'blind');
  const sensDownScale = getStatusAilmentScale(armorBonuses, 'sensDown');
  const atkWeakScale = getStatusAilmentScale(armorBonuses, 'atkWeak');
  const electrifyRawScale = getStatusAilmentScale(armorBonuses, 'electrify');
  const electrifyScale = electrifyPierceImmune
    ? Math.max(0.5, electrifyRawScale)
    : electrifyRawScale;
  const halveAmmoScale = getStatusAilmentScale(armorBonuses, 'halveAmmo');

  let finalDmg = Math.max(1, Math.round(amount));
  if (victim.orbitShield && !isBurn) {
    finalDmg = Math.max(1, Math.round(finalDmg * 0.45));
  }
  if (victim.crowBuffTimer > 0) {
    finalDmg = Math.max(1, Math.round(finalDmg * 0.7));
  }
  if (victim.fatalDamageCutTimer > 0) {
    finalDmg = Math.max(1, Math.round(finalDmg * 0.6));
  }

  victim.shieldRegenDelay = 3.6;
  if (attackerId && attackerId !== victim.id) {
    victim.lastDamagedById = attackerId;
    victim.lastDamagedAt = Date.now();
  }
  let rem = finalDmg;
  if (victim.shield > 0) {
    const absorb = Math.min(victim.shield, rem);
    victim.shield -= absorb;
    rem -= absorb;
  }
  victim.hp = Math.max(0, victim.hp - rem);

  if (burnScale > 0 && burnDps && burnDps > 0 && !isBurn) {
    victim.burnTimer = Math.max(victim.burnTimer, 2.6 * burnScale);
    victim.burnDps = Math.max(1, Math.min(35, burnDps) * burnScale);
    victim.burnOwnerId = attackerId;
  }
  const adjSlowSec =
    slowScale > 0 && slowSec && slowSec > 0 ? slowSec * slowScale : undefined;
  if (adjSlowSec && adjSlowSec > 0) {
    victim.slowTimer = Math.max(victim.slowTimer, adjSlowSec);
  }
  const adjBleedSec =
    bleedScale > 0 && bleedDps && bleedDps > 0 && !isBurn
      ? 4.0 * bleedScale
      : undefined;
  const adjBleedDps =
    bleedScale > 0 && bleedDps && bleedDps > 0 && !isBurn
      ? Math.max(1, Math.min(36, bleedDps) * bleedScale)
      : undefined;
  if (adjBleedSec && adjBleedDps) {
    victim.bleedTimer = Math.max(victim.bleedTimer, adjBleedSec);
    victim.bleedDps = adjBleedDps;
    victim.bleedOwnerId = attackerId;
  }
  const adjNoJumpSec =
    noJumpScale > 0 && noJumpSec && noJumpSec > 0
      ? noJumpSec * noJumpScale
      : undefined;
  if (adjNoJumpSec && adjNoJumpSec > 0) {
    victim.noJumpTimer = Math.max(victim.noJumpTimer, adjNoJumpSec);
  }
  const adjBlindSec =
    blindScale > 0 && blindSec && blindSec > 0
      ? blindSec * blindScale
      : undefined;
  const adjSensDownSec =
    sensDownScale > 0 && sensDownSec && sensDownSec > 0
      ? sensDownSec * sensDownScale
      : undefined;
  if (adjSensDownSec && adjSensDownSec > 0) {
    victim.sensDownTimer = Math.max(victim.sensDownTimer, adjSensDownSec);
  }
  const adjAtkWeakSec =
    atkWeakScale > 0 && atkWeakSec && atkWeakSec > 0
      ? atkWeakSec * atkWeakScale
      : undefined;
  if (adjAtkWeakSec && adjAtkWeakSec > 0) {
    const effectiveWeakFactor = 1 - (1 - atkWeakFactor) * atkWeakScale;
    victim.atkWeakTimer = Math.max(victim.atkWeakTimer, adjAtkWeakSec);
    victim.atkWeakMult = Math.min(victim.atkWeakMult, effectiveWeakFactor);
  }
  const adjElectrifySec =
    electrifyScale > 0 && electrifySec && electrifySec > 0
      ? Math.max(0.2, electrifySec * electrifyScale)
      : undefined;
  const appliedElectrifyWeaponId =
    adjElectrifySec && adjElectrifySec > 0 ? victim.weaponId : undefined;
  if (adjElectrifySec && adjElectrifySec > 0 && appliedElectrifyWeaponId) {
    victim.electrifiedWeaponId = appliedElectrifyWeaponId;
    victim.electrifiedTimer = Math.max(victim.electrifiedTimer, adjElectrifySec);
  }
  const adjHalveAmmo = halveAmmoScale <= 0 ? false : halveAmmo;
  const adjPushX = pushX;
  const adjPushZ = pushZ;

  sendMsg(victim.ws, {
    type: 'match:you_damaged',
    amount: finalDmg,
    hp: Math.ceil(victim.hp),
    shield: Math.ceil(victim.shield),
    attackerId,
    attackerName: attacker.name,
    isHeadshot,
    isBurn,
    pushX: adjPushX,
    pushZ: adjPushZ,
    blindSec: adjBlindSec,
    sensDownSec: adjSensDownSec,
    atkWeakSec: adjAtkWeakSec,
    atkWeakFactor: adjAtkWeakSec && adjAtkWeakSec > 0 ? victim.atkWeakMult : undefined,
    halveAmmo: adjHalveAmmo,
    electrifySec: adjElectrifySec,
    electrifyWeaponId: appliedElectrifyWeaponId,
    electrifyPierceImmune: adjElectrifySec && electrifyPierceImmune ? true : undefined,
    slowSec: adjSlowSec,
    bleedSec: adjBleedSec,
    bleedDps: adjBleedDps,
    noJumpSec: adjNoJumpSec,
  });

  if (victim.hp <= 0) {
    const canDlxxxviRevive =
      (victim.loadoutIds.includes('prototype_dlxxxvi') || victim.weaponId === 'prototype_dlxxxvi') &&
      victim.dlxxxviReviveCooldown <= 0;

    victim.isDead = true;
    victim.burnTimer = 0;
    victim.slowTimer = 0;
    victim.noJumpTimer = 0;
    victim.bleedTimer = 0;
    victim.sensDownTimer = 0;
    victim.atkWeakTimer = 0;
    victim.atkWeakMult = 1;
    victim.electrifiedTimer = 0;
    victim.electrifiedWeaponId = null;
    victim.stealth = false;
    victim.stealthTimer = 0;
    victim.pseudoStealth = false;
    victim.wasReloadStealth = false;
    victim.guardTimer = 0;
    victim.guardCooldown = 0;
    victim.orbitShield = false;
    victim.crowBuffTimer = 0;
    victim.cyanSpiritsBuffTimer = 0;
    victim.fatalDamageCutTimer = 0;
    victim.fatalBombsByAttacker = {};
    victim.antiAimAssist = false;

    if (canDlxxxviRevive) {
      victim.dlxxxviRevivePending = true;
      victim.dlxxxviReviveCooldown = 44.0;
      victim.respawnTimer = 3.0;
      broadcastRoom(room, {
        type: 'match:fx',
        fx: {
          senderId: victim.id,
          kind: 'shockwave',
          startX: victim.x,
          startY: victim.y + 0.9,
          startZ: victim.z,
          colorHex: '#7b68ee',
          radius: 4.5,
        },
      });
      sendMsg(victim.ws, {
        type: 'match:you_killed',
        respawnTimer: 3.0,
        killerName: attacker.name,
        isDlxxxviRevive: true,
        reviveCooldown: 44.0,
      });
      return false;
    }

    victim.deaths += 1;
    victim.respawnTimer = 2.5;
    if (attackerId && attackerId !== victim.id) {
      awardKill(room, attackerId, isHeadshot, killScoreMult);
    }
    sendMsg(victim.ws, {
      type: 'match:you_killed',
      respawnTimer: 2.5,
      killerName: attacker.name,
    });
    broadcastRoom(room, {
      type: 'match:killfeed',
      entry: {
        id: room.nextKillFeedId++,
        killerName: attacker.name,
        killerTeam: attacker.team,
        victimName: victim.name,
        victimTeam: victim.combatTeam,
        weaponName,
        isHeadshot,
        timestamp: Date.now(),
      },
    });
    return true;
  }
  return false;
}

function applyDamageToBot(
  room: ServerRoom,
  victim: ServerBot,
  amount: number,
  attackerId: string,
  weaponName: string,
  isHeadshot: boolean,
  special?: string,
  pushX?: number,
  pushZ?: number,
  burnDps?: number,
  killScoreMult = 1,
  sensDownSec?: number,
  onBlocked?: () => void,
  canBeGuarded = true,
): boolean {
  if (victim.isDead || victim.invulnTimer > 0) return false;
  const attacker = getActorInfo(room, attackerId);
  if (attackerId && !isHostile(room, attacker.team, attackerId, victim.team, victim.id)) {
    return false;
  }

  if (canBeGuarded && (victim.guardTimer ?? 0) > 0 && attackerId) {
    const atkCoords = getActorCoords(room, attackerId);
    if (atkCoords) {
      const dx = atkCoords.x - victim.x;
      const dz = atkCoords.z - victim.z;
      const len = Math.hypot(dx, dz);
      const fwdX = Math.sin(victim.yaw);
      const fwdZ = Math.cos(victim.yaw);
      const dot = len < 0.35 ? 1.0 : (dx / len) * fwdX + (dz / len) * fwdZ;
      if (dot >= 0.2) {
        victim.guardTimer = Math.min(3.5, (victim.guardTimer ?? 0) + 0.3);
        onBlocked?.();
        return false;
      }
    }
  }

  const finalDmg = Math.max(1, Math.round(amount));
  victim.hp -= finalDmg;
  if (attackerId && attackerId !== victim.id) {
    victim.lastDamagedById = attackerId;
    victim.lastDamagedAt = Date.now();
  }

  if (pushX && pushZ && (special === 'knockback' || special === 'lunge' || special === 'cyan_nova')) {
    victim.vx += pushX * 7.5;
    victim.vz += pushZ * 7.5;
  }
  const victimArmor = computeArmorBonuses(victim.armorLoadout);
  const bSlowScale = getStatusAilmentScale(victimArmor, 'slow');
  const bBlindScale = getStatusAilmentScale(victimArmor, 'blind');
  const bSensScale = getStatusAilmentScale(victimArmor, 'sensDown');
  const bWeakScale = getStatusAilmentScale(victimArmor, 'atkWeak');
  const bBurnScale = getStatusAilmentScale(victimArmor, 'burn');
  const bBleedScale = getStatusAilmentScale(victimArmor, 'bleed');
  const bNoJumpScale = getStatusAilmentScale(victimArmor, 'noJump');

  if (special === 'cryo' && bSlowScale > 0) {
    victim.slowTimer = Math.max(victim.slowTimer, 3.2 * bSlowScale);
  }
  if (special === 'cyan_frost' && bSlowScale > 0) {
    victim.slowTimer = Math.max(victim.slowTimer, 2.4 * bSlowScale);
  }
  if (special === 'cyan_echo' && bSlowScale > 0) {
    victim.slowTimer = Math.max(victim.slowTimer, 1.8 * bSlowScale);
  }
  if (special === 'cyan_nova' && bSlowScale > 0) {
    victim.slowTimer = Math.max(victim.slowTimer, 3.0 * bSlowScale);
  }
  if (special === 'prototype_dlxxxvi' && bSlowScale > 0) {
    victim.slowTimer = Math.max(victim.slowTimer, 4.2 * bSlowScale);
  }
  if (special === 'deadly_access') {
    if (bSlowScale > 0) victim.slowTimer = Math.max(victim.slowTimer, 4.5 * bSlowScale);
    if (bSensScale > 0) victim.sensDownTimer = Math.max(victim.sensDownTimer, 4.5 * bSensScale);
  }
  if (special === 'stun') victim.stunTimer = 1.5;
  if (special === 'wind_blind' && bBlindScale > 0) {
    victim.blindTimer = Math.max(victim.blindTimer, 3.2 * bBlindScale);
  }
  if (special === 'sens_down' && bSensScale > 0) {
    victim.sensDownTimer = Math.max(victim.sensDownTimer, 4.5 * bSensScale);
  } else if (sensDownSec && sensDownSec > 0 && bSensScale > 0) {
    victim.sensDownTimer = Math.max(victim.sensDownTimer, sensDownSec * bSensScale);
  }
  if (special === 'atk_halve' && bWeakScale > 0) {
    victim.atkWeakTimer = Math.max(victim.atkWeakTimer, 5.0 * bWeakScale);
    victim.atkWeakMult = Math.min(victim.atkWeakMult, 1 - 0.5 * bWeakScale);
  }
  if (special === 'atk_weaken_33' && bWeakScale > 0) {
    victim.atkWeakTimer = Math.max(victim.atkWeakTimer, 5.0 * bWeakScale);
    victim.atkWeakMult = Math.min(victim.atkWeakMult, 1 - 0.33 * bWeakScale);
  }
  if (special === 'naginata_curse') {
    victim.burstLeft = 0;
    victim.fireCooldown = Math.max(victim.fireCooldown, 0.95);
  }
  if (special === 'crimson_lightning' || special === 'emp_pulse') {
    const attackerPlayer = room.players.get(attackerId);
    const attackerSakuraSet = attackerPlayer
      ? computeWeaponSetBonuses(attackerPlayer.loadoutIds).sakuraResist
      : false;
    const rawElecScale = getStatusAilmentScale(victimArmor, 'electrify');
    const effElecScale = attackerSakuraSet ? Math.max(0.5, rawElecScale) : rawElecScale;
    if (effElecScale > 0) {
      const electrifyDur = Math.max(0.2, 4.0 * effElecScale);
      victim.electrifiedWeaponId = victim.weapon.id;
      victim.electrifiedTimer = Math.max(victim.electrifiedTimer, electrifyDur);
      victim.isWindingUp = false;
      victim.burstLeft = 0;
    }
  }
  if (special === 'emp_pulse' && bWeakScale > 0) {
    victim.atkWeakTimer = Math.max(victim.atkWeakTimer, 5.0 * bWeakScale);
    victim.atkWeakMult = Math.min(victim.atkWeakMult, 1 - 0.5 * bWeakScale);
  }
  if ((special === 'burn' || (burnDps && burnDps > 0)) && bBurnScale > 0) {
    victim.burnTimer = Math.max(victim.burnTimer, 3.0 * bBurnScale);
    victim.burnDps = Math.max(1, Math.min(38, burnDps ?? 18) * bBurnScale);
    victim.burnOwnerId = attackerId;
  }
  if (special === 'slow_bleed') {
    if (bSlowScale > 0) victim.slowTimer = Math.max(victim.slowTimer, 3.8 * bSlowScale);
    if (bBleedScale > 0) {
      victim.bleedTimer = Math.max(victim.bleedTimer, 4.0 * bBleedScale);
      victim.bleedDps = Math.max(1, 26 * bBleedScale);
      victim.bleedOwnerId = attackerId;
    }
  }
  if (special === 'blind_nojump') {
    if (bBlindScale > 0) victim.blindTimer = Math.max(victim.blindTimer, 3.0 * bBlindScale);
    if (bNoJumpScale > 0) victim.noJumpTimer = Math.max(victim.noJumpTimer, 4.5 * bNoJumpScale);
  }

  if (victim.hp <= 0) {
    victim.hp = 0;
    victim.isDead = true;
    victim.deaths += 1;
    victim.respawnTimer = victim.isDuelBot ? 2.2 : 2.6;
    victim.isWindingUp = false;
    victim.guardTimer = 0;
    victim.pseudoStealth = false;
    victim.burnTimer = 0;
    victim.bleedTimer = 0;
    victim.slowTimer = 0;
    victim.stunTimer = 0;
    victim.blindTimer = 0;
    victim.noJumpTimer = 0;
    victim.sensDownTimer = 0;
    victim.atkWeakTimer = 0;
    victim.atkWeakMult = 1;
    victim.electrifiedTimer = 0;
    victim.electrifiedWeaponId = null;
    victim.fatalBombsByAttacker = {};
    if (victim.isDuelBot && room.duelBrain) {
      room.duelBrain.adaptPoints += 14;
      refreshDuelAdaptationLevel(room);
    }
    if (attackerId && attackerId !== victim.id) {
      awardKill(room, attackerId, isHeadshot, killScoreMult);
    }
    broadcastRoom(room, {
      type: 'match:killfeed',
      entry: {
        id: room.nextKillFeedId++,
        killerName: attacker.name,
        killerTeam: attacker.team,
        victimName: victim.name,
        victimTeam: victim.team,
        weaponName,
        isHeadshot,
        timestamp: Date.now(),
      },
    });
    return true;
  }
  return false;
}

function handlePlayerVoidFall(room: ServerRoom, player: ServerPlayer) {
  const stage = getArenaStage(room.settings.stageId);
  if (stage.voidFallY === null || player.isDead || room.phase !== 'playing') return;

  const canDlxxxviRevive =
    (player.loadoutIds.includes('prototype_dlxxxvi') || player.weaponId === 'prototype_dlxxxvi') &&
    player.dlxxxviReviveCooldown <= 0;

  player.isDead = true;
  player.hp = 0;
  player.shield = 0;
  player.burnTimer = 0;
  player.slowTimer = 0;
  player.noJumpTimer = 0;
  player.bleedTimer = 0;
  player.sensDownTimer = 0;
  player.atkWeakTimer = 0;
  player.atkWeakMult = 1;
  player.electrifiedTimer = 0;
  player.electrifiedWeaponId = null;
  player.stealth = false;
  player.stealthTimer = 0;
  player.pseudoStealth = false;
  player.wasReloadStealth = false;
  player.guardTimer = 0;
  player.guardCooldown = 0;
  player.orbitShield = false;
  player.crowBuffTimer = 0;
  player.cyanSpiritsBuffTimer = 0;
  player.fatalDamageCutTimer = 0;
  player.fatalBombsByAttacker = {};
  player.antiAimAssist = false;

  if (canDlxxxviRevive) {
    player.dlxxxviRevivePending = true;
    player.dlxxxviVoidFall = true;
    player.dlxxxviReviveCooldown = 44.0;
    player.respawnTimer = 3.0;
    sendMsg(player.ws, {
      type: 'match:you_killed',
      respawnTimer: 3.0,
      killerName: '奈落',
      isDlxxxviRevive: true,
      reviveCooldown: 44.0,
    });
    return;
  }

  player.deaths += 1;
  player.respawnTimer = 2.5;
  const creditedId =
    player.lastDamagedById &&
    player.lastDamagedById !== player.id &&
    Date.now() - player.lastDamagedAt <= 6000
      ? player.lastDamagedById
      : '';
  let killerName = '奈落';
  let killerTeam = 0;
  if (creditedId) {
    const info = getActorInfo(room, creditedId);
    if (isHostile(room, info.team, creditedId, player.combatTeam, player.id)) {
      awardKill(room, creditedId, false, 1);
      killerName = info.name;
      killerTeam = info.team;
    }
  }
  sendMsg(player.ws, {
    type: 'match:you_killed',
    respawnTimer: 2.5,
    killerName,
  });
  broadcastRoom(room, {
    type: 'match:killfeed',
    entry: {
      id: room.nextKillFeedId++,
      killerName,
      killerTeam,
      victimName: player.name,
      victimTeam: player.combatTeam,
      weaponName: '奈落落下',
      isHeadshot: false,
      timestamp: Date.now(),
    },
  });
}

function tickRoom(room: ServerRoom, dt: number) {
  if (room.phase !== 'playing') return;
  const stage = getArenaStage(room.settings.stageId);

  room.matchTimeRemaining = Math.max(0, room.matchTimeRemaining - dt);
  if (room.matchTimeRemaining <= 0) {
    endMatch(room);
    return;
  }

  // Update human players' server-side timers (respawn, shield regen, burn)
  for (const p of room.players.values()) {
    if (p.isDead) {
      p.stealth = false;
      p.stealthTimer = 0;
      p.pseudoStealth = false;
      p.wasReloadStealth = false;
      p.guardTimer = 0;
      p.guardCooldown = 0;
      p.respawnTimer -= dt;
      if (p.respawnTimer <= 0) {
        const isSelfRevive = p.dlxxxviRevivePending;
        const wasVoidRevive = p.dlxxxviVoidFall;
        p.dlxxxviRevivePending = false;
        p.dlxxxviVoidFall = false;
        p.isDead = false;
        p.respawnTimer = 0;
        p.invulnTimer = isSelfRevive ? 3.0 : 1.6;
        p.hp = p.maxHp;
        p.shield = p.maxShield;
        p.stealth = false;
        p.stealthTimer = 0;
        p.pseudoStealth = false;
        p.wasReloadStealth = false;
        p.guardTimer = 0;
        p.guardCooldown = 0;
        p.orbitShield = false;
        if (!isSelfRevive || wasVoidRevive) {
          const sp = pickSafeSpawn(room, p.id, p.combatTeam);
          p.x = sp.x;
          p.y = sp.y;
          p.z = sp.z;
          p.yaw = sp.yaw;
        }
        if (isSelfRevive) {
          broadcastRoom(room, {
            type: 'match:fx',
            fx: {
              senderId: p.id,
              kind: 'shockwave',
              startX: p.x,
              startY: p.y + 0.9,
              startZ: p.z,
              colorHex: '#7b68ee',
              radius: 5.2,
            },
          });
        }
        sendMsg(p.ws, {
          type: 'match:you_respawn',
          x: p.x,
          y: p.y,
          z: p.z,
          yaw: p.yaw,
          hp: p.hp,
          maxHp: p.maxHp,
          shield: p.shield,
          maxShield: p.maxShield,
          isDlxxxviRevive: isSelfRevive,
          reviveCooldown: p.dlxxxviReviveCooldown,
        });
      }
      continue;
    }

    if (p.stealthTimer > 0) {
      p.stealthTimer = Math.max(0, p.stealthTimer - dt);
      if (p.stealthTimer <= 0) {
        p.stealth = false;
      }
    } else if (p.stealth) {
      p.stealth = false;
    }

    if (p.guardTimer > 0) {
      p.guardTimer = Math.max(0, p.guardTimer - dt);
      if (p.guardTimer <= 0) {
        p.guardCooldown = 4.0;
      }
    } else if (p.guardCooldown > 0) {
      p.guardCooldown = Math.max(0, p.guardCooldown - dt);
    }

    if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    if (p.slowTimer > 0) p.slowTimer = Math.max(0, p.slowTimer - dt);
    if (p.noJumpTimer > 0) p.noJumpTimer = Math.max(0, p.noJumpTimer - dt);
    if (p.sensDownTimer > 0) p.sensDownTimer = Math.max(0, p.sensDownTimer - dt);
    if (p.atkWeakTimer > 0) {
      p.atkWeakTimer = Math.max(0, p.atkWeakTimer - dt);
      if (p.atkWeakTimer <= 0) p.atkWeakMult = 1;
    }
    if (p.electrifiedTimer > 0) {
      p.electrifiedTimer = Math.max(0, p.electrifiedTimer - dt);
      if (p.electrifiedTimer <= 0) p.electrifiedWeaponId = null;
    }
    if (p.crowBuffTimer > 0) {
      p.crowBuffTimer = Math.max(0, p.crowBuffTimer - dt);
    }
    if (p.cyanSpiritsBuffTimer > 0) {
      p.cyanSpiritsBuffTimer = Math.max(0, p.cyanSpiritsBuffTimer - dt);
    }
    if (p.fatalDamageCutTimer > 0) {
      p.fatalDamageCutTimer = Math.max(0, p.fatalDamageCutTimer - dt);
    }
    if (p.dlxxxviReviveCooldown > 0) {
      p.dlxxxviReviveCooldown = Math.max(0, p.dlxxxviReviveCooldown - dt);
    }
    if (p.shieldRegenDelay > 0) {
      p.shieldRegenDelay -= dt;
    } else if (p.shield < p.maxShield) {
      p.shield = Math.min(p.maxShield, p.shield + dt * 14);
    }

    if (p.burnTimer > 0) {
      p.burnTimer -= dt;
      p.burnTick += dt;
      if (p.burnTick >= 0.4) {
        p.burnTick -= 0.4;
        applyDamageToPlayer(
          room,
          p,
          Math.max(1, Math.round(p.burnDps * 0.4)),
          p.burnOwnerId,
          '燃焼',
          false,
          true,
        );
      }
    }
    if (!p.isDead && p.bleedTimer > 0) {
      p.bleedTimer -= dt;
      p.bleedTick += dt;
      if (p.bleedTick >= 0.4) {
        p.bleedTick -= 0.4;
        applyDamageToPlayer(
          room,
          p,
          Math.max(1, Math.round(p.bleedDps * 0.4)),
          p.bleedOwnerId,
          '出血',
          false,
          true,
        );
      }
    }
  }

  if (room.settings.mode === 'duel' && room.duelBrain) {
    room.duelBrain.adaptPoints += dt * 0.85;
    if (room.duelBrain.weaponSyncCooldown > 0) {
      room.duelBrain.weaponSyncCooldown = Math.max(0, room.duelBrain.weaponSyncCooldown - dt);
    }
    if (room.duelBrain.dashCooldown > 0) {
      room.duelBrain.dashCooldown = Math.max(0, room.duelBrain.dashCooldown - dt);
    }
    if (room.duelBrain.stealthTimer > 0) {
      room.duelBrain.stealthTimer = Math.max(0, room.duelBrain.stealthTimer - dt);
    }
    if (room.duelBrain.stealthCooldown > 0) {
      room.duelBrain.stealthCooldown = Math.max(0, room.duelBrain.stealthCooldown - dt);
    }
    if (room.duelBrain.guardCooldown > 0) {
      room.duelBrain.guardCooldown = Math.max(0, room.duelBrain.guardCooldown - dt);
    }
    refreshDuelAdaptationLevel(room);
  }

  // Update server Bots
  for (const b of room.bots) {
    if (b.isDead) {
      b.respawnTimer -= dt;
      if (b.respawnTimer <= 0) {
        const sp = pickSafeSpawn(room, b.id, b.team);
        b.isDead = false;
        b.hp = b.maxHp;
        b.invulnTimer = 1.2;
        b.x = sp.x;
        b.y = sp.y;
        b.z = sp.z;
        b.vx = 0;
        b.vy = 0;
        b.vz = 0;
        b.yaw = sp.yaw;
        b.guardTimer = 0;
        b.pseudoStealth = false;
        b.fatalBombsByAttacker = {};
        if (b.isDuelBot && room.duelBrain) {
          const targetP = room.players.get(room.duelBrain.targetPlayerId);
          const dToTarget = targetP ? Math.hypot(targetP.x - b.x, targetP.z - b.z) : 16;
          b.weapon = pickDuelBotWeapon(room, b, dToTarget);
          b.weaponSwitchTimer = Math.max(2.0, 5.2 - room.duelBrain.level * 0.3);
        } else {
          b.weapon = pickRandomWeapon();
          b.weaponSwitchTimer = 6 + Math.random() * 7;
        }
        b.fireCooldown = 0.55 + Math.random() * 0.45;
        b.softBlindTimer = 0;
      }
      continue;
    }

    if (b.invulnTimer > 0) b.invulnTimer = Math.max(0, b.invulnTimer - dt);
    if (b.slowTimer > 0) b.slowTimer = Math.max(0, b.slowTimer - dt);
    if (b.softBlindTimer > 0) b.softBlindTimer = Math.max(0, b.softBlindTimer - dt);
    if (b.noJumpTimer > 0) b.noJumpTimer = Math.max(0, b.noJumpTimer - dt);
    if (b.sensDownTimer > 0) b.sensDownTimer = Math.max(0, b.sensDownTimer - dt);
    if (b.atkWeakTimer > 0) {
      b.atkWeakTimer = Math.max(0, b.atkWeakTimer - dt);
      if (b.atkWeakTimer <= 0) b.atkWeakMult = 1;
    }
    if (b.electrifiedTimer > 0) {
      b.electrifiedTimer = Math.max(0, b.electrifiedTimer - dt);
      if (b.electrifiedTimer <= 0) b.electrifiedWeaponId = null;
    }
    if ((b.guardTimer ?? 0) > 0) {
      b.guardTimer = Math.max(0, (b.guardTimer ?? 0) - dt);
      if (b.guardTimer <= 0 && b.isDuelBot && room.duelBrain) {
        room.duelBrain.guardCooldown = Math.max(4.5, 8.5 - room.duelBrain.level * 0.35);
      }
    }
    if (b.isDuelBot && room.duelBrain) {
      b.pseudoStealth = room.duelBrain.stealthTimer > 0;
    }

    b.weaponSwitchTimer -= dt;
    if (b.isDuelBot && room.duelBrain) {
      if (b.weaponSwitchTimer <= 0 || room.duelBrain.weaponSyncCooldown <= 0) {
        const targetP = room.players.get(room.duelBrain.targetPlayerId);
        const dToTarget = targetP ? Math.hypot(targetP.x - b.x, targetP.z - b.z) : 16;
        const nextW = pickDuelBotWeapon(room, b, dToTarget);
        if (nextW.id !== b.weapon.id) {
          b.weapon = nextW;
          b.burstLeft = 0;
        }
        const interval = Math.max(2.2, 5.5 - room.duelBrain.level * 0.32);
        b.weaponSwitchTimer = interval;
        room.duelBrain.weaponSyncCooldown = interval;
      }
    } else if (b.weaponSwitchTimer <= 0) {
      b.weaponSwitchTimer = 6.5 + Math.random() * 7.5;
      b.weapon = pickRandomWeapon();
      b.burstLeft = 0;
    }

    if (b.burnTimer > 0) {
      b.burnTimer -= dt;
      b.burnTick += dt;
      if (b.burnTick >= 0.4) {
        b.burnTick -= 0.4;
        applyDamageToBot(
          room,
          b,
          Math.max(2, Math.round(b.burnDps * 0.4)),
          b.burnOwnerId,
          '燃焼',
          false,
        );
        if (b.isDead) continue;
      }
    }
    if (b.bleedTimer > 0) {
      b.bleedTimer -= dt;
      b.bleedTick += dt;
      if (b.bleedTick >= 0.4) {
        b.bleedTick -= 0.4;
        applyDamageToBot(
          room,
          b,
          Math.max(2, Math.round(b.bleedDps * 0.4)),
          b.bleedOwnerId,
          '出血',
          false,
        );
        if (b.isDead) continue;
      }
    }

    if (b.stunTimer > 0) {
      b.stunTimer = Math.max(0, b.stunTimer - dt);
      continue;
    }

    if (b.blindTimer > 0) {
      b.blindTimer = Math.max(0, b.blindTimer - dt);
      b.isWindingUp = false;
      b.burstLeft = 0;
      b.yaw += dt * 4.5;
      const nx = Math.sin(b.yaw) * b.speed * 0.35;
      const nz = Math.cos(b.yaw) * b.speed * 0.35;
      const tryX = b.x + nx * dt;
      const tryZ = b.z + nz * dt;
      if (
        !hitsArenaWall(tryX, b.z, b.y, 0.72, stage.id) &&
        (stage.hasSolidGround || getArenaFloorHeight(tryX, b.z, b.y + 0.5, stage.id) > -500)
      ) {
        b.x = tryX;
      }
      if (
        !hitsArenaWall(b.x, tryZ, b.y, 0.72, stage.id) &&
        (stage.hasSolidGround || getArenaFloorHeight(b.x, tryZ, b.y + 0.5, stage.id) > -500)
      ) {
        b.z = tryZ;
      }
      continue;
    }

    // Find nearest alive hostile actor (player or bot)
    let bestTarget:
      | { kind: 'player'; ref: ServerPlayer; x: number; y: number; z: number; dist: number }
      | { kind: 'bot'; ref: ServerBot; x: number; y: number; z: number; dist: number }
      | null = null;
    let bestDist = Infinity;

    for (const p of room.players.values()) {
      if (p.isDead || p.stealth || !isHostile(room, b.team, b.id, p.combatTeam, p.id)) continue;
      const d = Math.hypot(p.x - b.x, p.z - b.z);
      if (d < bestDist) {
        bestDist = d;
        bestTarget = { kind: 'player', ref: p, x: p.x, y: p.y + 1.15, z: p.z, dist: d };
      }
    }
    for (const other of room.bots) {
      if (other.isDead || other.id === b.id || !isHostile(room, b.team, b.id, other.team, other.id)) continue;
      const d = Math.hypot(other.x - b.x, other.z - b.z);
      if (d < bestDist) {
        bestDist = d;
        bestTarget = { kind: 'bot', ref: other, x: other.x, y: other.y + 1.05, z: other.z, dist: d };
      }
    }

    if (!bestTarget) {
      b.isWindingUp = false;
      b.burstLeft = 0;
      continue;
    }

    const toX = bestTarget.x - b.x;
    const toZ = bestTarget.z - b.z;
    const horizDist = Math.hypot(toX, toZ);
    b.yaw = Math.atan2(toX, toZ);

    const slowFactor = b.slowTimer > 0 ? 0.45 : 1.0;
    const w = b.weapon;
    const duelBrain = b.isDuelBot ? room.duelBrain : undefined;
    let preferredDist =
      w.special === 'crimson_lightning'
        ? 12.0
        : w.special === 'naginata_curse'
        ? 22.0
        : w.category === 'melee'
        ? 2.6
        : w.archetype === 'flamethrower' || w.archetype === 'shotgun' || w.archetype === 'tesla'
        ? 10.5
        : w.category === 'sniper'
        ? 26.0
        : 16.5;

    if (duelBrain) {
      const avgPlayerDist =
        duelBrain.preferredDistSamples > 0
          ? duelBrain.preferredDistSum / duelBrain.preferredDistSamples
          : preferredDist;
      const blend = Math.min(0.55, 0.15 + (duelBrain.level - 1) * 0.045);
      preferredDist = preferredDist * (1 - blend) + avgPlayerDist * blend;
      if (w.category === 'melee' && w.special !== 'prototype_kq_h4ru') {
        preferredDist = Math.min(preferredDist, 3.2);
      } else if (w.special === 'prototype_kq_h4ru') {
        preferredDist = Math.min(preferredDist, 9.5);
      }

      // Duel BOT mimicked tactical stealth shimmer
      if (
        duelBrain.level >= 4 &&
        duelBrain.stealthAffinity >= 0.3 &&
        duelBrain.stealthCooldown <= 0 &&
        horizDist > 6 &&
        horizDist < 34
      ) {
        duelBrain.stealthTimer = 2.2;
        duelBrain.stealthCooldown = Math.max(9.5, 16 - duelBrain.level * 0.55);
        b.pseudoStealth = true;
      }

      // Duel BOT mimicked Frontal Guard
      if (
        duelBrain.level >= 3 &&
        (b.guardTimer ?? 0) <= 0 &&
        duelBrain.guardCooldown <= 0 &&
        (duelBrain.guardAffinity >= 0.25 || b.hp < b.maxHp * 0.55) &&
        horizDist < 28 &&
        bestTarget.kind === 'player'
      ) {
        const pRef = bestTarget.ref;
        const toBotX = b.x - pRef.x;
        const toBotZ = b.z - pRef.z;
        const pFwdX = -Math.sin(pRef.yaw);
        const pFwdZ = -Math.cos(pRef.yaw);
        const lenToBot = Math.hypot(toBotX, toBotZ) || 1;
        const playerAimDot = (toBotX / lenToBot) * pFwdX + (toBotZ / lenToBot) * pFwdZ;
        if (playerAimDot > 0.72 && Math.random() < dt * (1.2 + duelBrain.guardAffinity * 2.5)) {
          b.guardTimer = 1.25;
          b.isWindingUp = false;
          b.burstLeft = 0;
        }
      }
    }

    b.strafeTimer -= dt;
    if (b.strafeTimer <= 0) {
      b.strafeSign *= -1;
      if (duelBrain) {
        const minStrafe = Math.max(0.42, 1.35 - duelBrain.level * 0.08 - duelBrain.strafeAggression * 0.35);
        b.strafeTimer = minStrafe + Math.random() * 0.75;
      } else {
        b.strafeTimer = 1.4 + Math.random() * 2.0;
      }
    }

    if (horizDist > 0.1) {
      const nx = toX / horizDist;
      const nz = toZ / horizDist;
      const px = -nz * b.strafeSign;
      const pz = nx * b.strafeSign;

      let moveX = 0;
      let moveZ = 0;
      if (horizDist > preferredDist + 2) {
        moveX += nx;
        moveZ += nz;
      } else if (horizDist < preferredDist - 3 && (w.category === 'sniper' || (duelBrain && preferredDist > 18))) {
        moveX -= nx * 0.85;
        moveZ -= nz * 0.85;
      }
      const strafeWeight = duelBrain ? 0.65 + duelBrain.strafeAggression * 0.5 : 0.55;
      moveX += px * strafeWeight;
      moveZ += pz * strafeWeight;

      const mLen = Math.hypot(moveX, moveZ) || 1;
      const spd = b.speed * w.moveSpeedMult * b.moveSpeedMult * slowFactor;
      const damp = 1 - Math.exp(-(duelBrain ? 10.5 : 8) * dt);
      b.vx += ((moveX / mLen) * spd - b.vx) * damp;
      b.vz += ((moveZ / mLen) * spd - b.vz) * damp;

      // Duel BOT mimicked dash / grapple-lunge burst
      if (
        duelBrain &&
        duelBrain.dashCooldown <= 0 &&
        duelBrain.level >= 2 &&
        (duelBrain.dashAffinity >= 0.22 ||
          w.special === 'prototype_kq_h4ru' ||
          w.special === 'dual_crow_charge' ||
          w.special === 'lunge')
      ) {
        const isGrappleOrLunge =
          (w.special === 'prototype_kq_h4ru' || w.special === 'dual_crow_charge' || w.special === 'lunge') &&
          horizDist > 3.2 &&
          horizDist < 25;
        if (isGrappleOrLunge || Math.random() < dt * (0.9 + duelBrain.dashAffinity * 2.2)) {
          const rushScale = isGrappleOrLunge ? 19.5 : 13.5 + duelBrain.level * 0.45;
          const dashDirX = isGrappleOrLunge ? nx : moveX / mLen;
          const dashDirZ = isGrappleOrLunge ? nz : moveZ / mLen;
          b.vx = dashDirX * rushScale * slowFactor;
          b.vz = dashDirZ * rushScale * slowFactor;
          if (isGrappleOrLunge && b.noJumpTimer <= 0) {
            b.vy = Math.max(b.vy, 5.8);
            broadcastRoom(room, {
              type: 'match:fx',
              fx: {
                senderId: b.id,
                kind: 'tracer',
                startX: b.x,
                startY: b.y + 1.0,
                startZ: b.z,
                endX: bestTarget.x,
                endY: bestTarget.y,
                endZ: bestTarget.z,
                colorHex: w.accentColor,
                widthScale: 1.5,
                duration: 0.2,
              },
            });
          }
          duelBrain.dashCooldown = Math.max(1.8, 4.2 - duelBrain.level * 0.22);
        }
      }
    }

    b.vy -= 22 * dt;
    const hitR = b.archetype === 'scout' ? 0.62 : 0.72;
    const groundedBefore = getArenaFloorHeight(b.x, b.z, b.y + 0.45, stage.id) > -500;
    const nextX = b.x + b.vx * dt;
    if (!hitsArenaWall(nextX, b.z, b.y, hitR, stage.id)) {
      if (stage.hasSolidGround || !groundedBefore || getArenaFloorHeight(nextX, b.z, b.y + 0.6, stage.id) > -500) {
        b.x = nextX;
      } else {
        b.vx = 0;
      }
    }
    const nextZ = b.z + b.vz * dt;
    if (!hitsArenaWall(b.x, nextZ, b.y, hitR, stage.id)) {
      if (stage.hasSolidGround || !groundedBefore || getArenaFloorHeight(b.x, nextZ, b.y + 0.6, stage.id) > -500) {
        b.z = nextZ;
      } else {
        b.vz = 0;
      }
    }

    b.y += b.vy * dt;
    const floorY = getArenaFloorHeight(b.x, b.z, b.y, stage.id);
    if (b.y <= floorY) {
      b.y = floorY;
      b.vy = 0;
      if (duelBrain) {
        b.airJumpsLeft = duelBrain.level >= 5 || computeArmorBonuses(b.armorLoadout).doubleJump ? 1 : 0;
      }
      const jumpProbRate = duelBrain
        ? (0.18 + duelBrain.jumpAffinity * 1.45 + (duelBrain.level - 1) * 0.04) * b.jumpMult
        : 0.22 * b.jumpMult;
      if (b.noJumpTimer <= 0 && Math.random() < dt * jumpProbRate) {
        b.vy = 7.4 * b.jumpMult;
      }
    } else if (
      duelBrain &&
      (b.airJumpsLeft ?? 0) > 0 &&
      b.vy < -1.5 &&
      b.noJumpTimer <= 0 &&
      duelBrain.jumpAffinity >= 0.35 &&
      Math.random() < dt * 1.6
    ) {
      b.airJumpsLeft = (b.airJumpsLeft ?? 1) - 1;
      b.vy = 7.4 * b.jumpMult;
    }

    for (let j = 0; j < stage.jumpPads.length; j++) {
      const jp = stage.jumpPads[j];
      if (
        Math.hypot(b.x - jp.x, b.z - jp.z) <= jp.radius + 0.45 &&
        Math.abs(b.y - jp.y) < 1.25 &&
        b.vy <= 1.5
      ) {
        b.vy = jp.boostY;
        break;
      }
    }

    const maxBotY = stage.ceilingY - 2.1;
    if (b.y > maxBotY) {
      b.y = maxBotY;
      if (b.vy > 0) b.vy = 0;
    }

    if (stage.voidFallY !== null && b.y < stage.voidFallY) {
      b.isDead = true;
      b.hp = 0;
      b.deaths += 1;
      b.respawnTimer = 2.6;
      b.isWindingUp = false;
      b.burnTimer = 0;
      b.bleedTimer = 0;
      b.slowTimer = 0;
      b.stunTimer = 0;
      b.blindTimer = 0;
      b.noJumpTimer = 0;
      b.sensDownTimer = 0;
      b.atkWeakTimer = 0;
      b.atkWeakMult = 1;
      b.electrifiedTimer = 0;
      b.electrifiedWeaponId = null;
      const creditedId =
        b.lastDamagedById &&
        b.lastDamagedById !== b.id &&
        Date.now() - b.lastDamagedAt <= 6000
          ? b.lastDamagedById
          : '';
      let killerName = '奈落';
      let killerTeam = 0;
      if (creditedId) {
        const info = getActorInfo(room, creditedId);
        if (isHostile(room, info.team, creditedId, b.team, b.id)) {
          awardKill(room, creditedId, false, 1);
          killerName = info.name;
          killerTeam = info.team;
        }
      }
      broadcastRoom(room, {
        type: 'match:killfeed',
        entry: {
          id: room.nextKillFeedId++,
          killerName,
          killerTeam,
          victimName: b.name,
          victimTeam: b.team,
          weaponName: '奈落落下',
          isHeadshot: false,
          timestamp: Date.now(),
        },
      });
      continue;
    }

    const rSq = b.x * b.x + b.z * b.z;
    if (rSq > (stage.arenaRadius - 1.5) ** 2) {
      const d = Math.sqrt(rSq);
      b.x = (b.x / d) * (stage.arenaRadius - 1.5);
      b.z = (b.z / d) * (stage.arenaRadius - 1.5);
    }

    // Attack logic
    const originY = b.y + 1.1;
    const isWindInf = w.special === 'wind_infinite_slash';
    const isCrimsonLightning = w.special === 'crimson_lightning';
    const effectiveRange = isWindInf ? 999 : Math.min(w.range, 56);
    const hasLoS =
      w.special === 'wall_pierce' ||
      isWindInf ||
      isCrimsonLightning ||
      !segmentHitsArenaObstacle(b.x, originY, b.z, bestTarget.x, bestTarget.y, bestTarget.z, stage.id);

    const fireServerBotShot = () => {
      if (!bestTarget) return;
      const dx = bestTarget.x - b.x;
      const dy = bestTarget.y - originY;
      const dz = bestTarget.z - b.z;
      const dist3d = Math.hypot(dx, dy, dz) || 1;
      const dirX = dx / dist3d;
      const dirZ = dz / dist3d;

      // Accuracy scales with distance and weapon spread (+ progressive adaptation in Duel mode)
      const isBotNaginata = w.special === 'naginata_curse';
      const hitChanceBase =
        isWindInf
          ? Math.max(0.28, 0.84 - dist3d * 0.008)
          : isCrimsonLightning
          ? Math.max(0.28, Math.min(0.86, 0.86 - dist3d * 0.009))
          : isBotNaginata
          ? Math.max(0.26, Math.min(0.88, 0.88 - dist3d * 0.009))
          : w.category === 'melee'
          ? dist3d <= w.range + 0.8
            ? 0.88
            : 0
          : Math.max(0.18, Math.min(0.86, 0.88 - dist3d * 0.011 - w.spread * 2.5));
      const duelAccMult = duelBrain ? 0.86 + (duelBrain.level - 1) * 0.032 : 1.0;
      const hitChance = Math.min(
        0.93,
        hitChanceBase *
          duelAccMult *
          (b.sensDownTimer > 0 ? 0.52 : 1) *
          (b.softBlindTimer > 0 ? 0.72 : 1) *
          (bestTarget.kind === 'player' && bestTarget.ref.antiAimAssist ? 0.65 : 1),
      );

      const didHit = hasLoS && dist3d <= effectiveRange + 2 && Math.random() <= hitChance;
      const dirY = dy / dist3d;

      if (w.special === 'prototype_spring') {
        if (Math.random() < 0.42) {
          const rightLen = Math.hypot(-dirZ, dirX) || 1;
          const rx = -dirZ / rightLen;
          const rz = dirX / rightLen;
          const beamReach = Math.max(dist3d + 4, 34);
          for (const yawAngle of [-0.38, 0, 0.38]) {
            const c = Math.cos(yawAngle);
            const s = Math.sin(yawAngle);
            const bx = dirX * c + rx * s;
            const by = dirY * c;
            const bz = dirZ * c + rz * s;
            const bLen = Math.hypot(bx, by, bz) || 1;
            broadcastRoom(room, {
              type: 'match:fx',
              fx: {
                senderId: b.id,
                kind: 'tracer',
                startX: b.x,
                startY: originY,
                startZ: b.z,
                endX: b.x + (bx / bLen) * beamReach,
                endY: originY + (by / bLen) * beamReach,
                endZ: b.z + (bz / bLen) * beamReach,
                colorHex: '#7b68ee',
                widthScale: 4.2,
                duration: 0.34,
              },
            });
          }
        } else {
          const orbSpeed = Math.max(22, w.projectileSpeed);
          const rightLen = Math.hypot(-dirZ, dirX) || 1;
          const rx = -dirZ / rightLen;
          const rz = dirX / rightLen;
          const orbCount = 5;
          for (let i = 0; i < orbCount; i++) {
            const ang = (i / orbCount) * Math.PI * 2;
            const cone = 0.14;
            const ox = dirX + rx * Math.cos(ang) * cone;
            const oy = dirY + Math.sin(ang) * cone * 0.65;
            const oz = dirZ + rz * Math.cos(ang) * cone;
            const oLen = Math.hypot(ox, oy, oz) || 1;
            broadcastRoom(room, {
              type: 'match:fx',
              fx: {
                senderId: b.id,
                kind: 'projectile',
                startX: b.x + (ox / oLen) * 0.55,
                startY: originY + (oy / oLen) * 0.55,
                startZ: b.z + (oz / oLen) * 0.55,
                vx: (ox / oLen) * orbSpeed,
                vy: (oy / oLen) * orbSpeed,
                vz: (oz / oLen) * orbSpeed,
                gravityScale: 0,
                homing: true,
                homingTurnRate: 4.2,
                targetNetId: bestTarget.ref.id,
                team: b.team,
                colorHex: '#7b68ee',
                widthScale: 1.55,
                duration: 3.4,
              },
            });
          }
        }
      } else if (w.special === 'lethal_drone') {
        const droneSpeed = Math.max(24, w.projectileSpeed);
        const rightLen = Math.hypot(-dirZ, dirX) || 1;
        const rx = -dirZ / rightLen;
        const rz = dirX / rightLen;
        for (const side of [-1, 1]) {
          const dxSide = dirX + rx * side * 0.16;
          const dySide = dirY + 0.06;
          const dzSide = dirZ + rz * side * 0.16;
          const dLen = Math.hypot(dxSide, dySide, dzSide) || 1;
          broadcastRoom(room, {
            type: 'match:fx',
            fx: {
              senderId: b.id,
              kind: 'projectile',
              startX: b.x + (dxSide / dLen) * 0.55 + rx * side * 0.2,
              startY: originY + (dySide / dLen) * 0.55,
              startZ: b.z + (dzSide / dLen) * 0.55 + rz * side * 0.2,
              vx: (dxSide / dLen) * droneSpeed,
              vy: (dySide / dLen) * droneSpeed,
              vz: (dzSide / dLen) * droneSpeed,
              gravityScale: 0,
              homing: true,
              homingTurnRate: 5.5,
              isMissile: true,
              isDrone: true,
              targetNetId: bestTarget.ref.id,
              team: b.team,
              colorHex: w.accentColor,
              radius: w.explosionRadius > 0 ? w.explosionRadius : undefined,
              widthScale: 1.4,
              duration: 4.0,
            },
          });
        }
      } else if (w.delivery === 'projectile') {
        const projSpeed = Math.max(22, w.projectileSpeed);
        const isFlame = w.archetype === 'flamethrower';
        const isDisc = w.archetype === 'disc_launcher';
        const isVortex = w.special === 'vortex';
        const lobY = w.gravityScale > 0 ? Math.min(0.45, dist3d * 0.008 * w.gravityScale) : 0;
        const px = dirX;
        const py = dirY + lobY;
        const pz = dirZ;
        const pLen = Math.hypot(px, py, pz) || 1;
        broadcastRoom(room, {
          type: 'match:fx',
          fx: {
            senderId: b.id,
            kind: 'projectile',
            startX: b.x + (px / pLen) * 0.55,
            startY: originY + (py / pLen) * 0.55,
            startZ: b.z + (pz / pLen) * 0.55,
            vx: (px / pLen) * projSpeed,
            vy: (py / pLen) * projSpeed,
            vz: (pz / pLen) * projSpeed,
            gravityScale: w.gravityScale,
            isDisc,
            isVortex,
            isFlame,
            team: b.team,
            colorHex: w.accentColor,
            radius: w.explosionRadius > 0 ? w.explosionRadius : undefined,
            widthScale: isFlame ? 1.5 : isVortex ? 1.65 : w.archetype === 'mortar' ? 1.55 : 1.3,
            duration: isFlame ? 0.72 : 3.6,
          },
        });
      } else {
        const endX = bestTarget.x + (Math.random() - 0.5) * 0.6;
        const endY = bestTarget.y + (Math.random() - 0.5) * 0.4;
        const endZ = bestTarget.z + (Math.random() - 0.5) * 0.6;
        broadcastRoom(room, {
          type: 'match:fx',
          fx: {
            senderId: b.id,
            kind: isCrimsonLightning ? 'lightning' : 'tracer',
            startX: b.x,
            startY: originY,
            startZ: b.z,
            endX,
            endY,
            endZ,
            colorHex: w.accentColor,
            widthScale: isWindInf
              ? 1.8
              : isCrimsonLightning
              ? 2.2
              : isBotNaginata || w.archetype === 'inori_kouka' || w.archetype === 'anima_ghostwriter' || w.archetype === 'sloth_creature'
              ? 1.55
              : w.category === 'sniper'
              ? 1.5
              : 1.0,
            duration: isWindInf || isCrimsonLightning || isBotNaginata ? 0.28 : w.category === 'sniper' ? 0.2 : 0.11,
          },
        });
        if (w.explosionRadius > 0 && !isWindInf && didHit) {
          broadcastRoom(room, {
            type: 'match:fx',
            fx: {
              senderId: b.id,
              kind: 'shockwave',
              startX: endX,
              startY: endY,
              startZ: endZ,
              colorHex: w.accentColor,
              radius: w.explosionRadius,
            },
          });
        }
      }

      if (!didHit) return;

      if (isCrimsonLightning) {
        broadcastRoom(room, {
          type: 'match:fx',
          fx: {
            senderId: b.id,
            kind: 'crimson_drop',
            startX: bestTarget.ref.x,
            startY: bestTarget.ref.y,
            startZ: bestTarget.ref.z,
            colorHex: w.accentColor,
          },
        });
      }

      if (w.special === 'naginata_curse') {
        broadcastRoom(room, {
          type: 'match:fx',
          fx: {
            senderId: b.id,
            kind: 'feet_aura',
            startX: bestTarget.ref.x,
            startY: bestTarget.ref.y,
            startZ: bestTarget.ref.z,
            colorHex: w.accentColor,
          },
        });
      }

      const isHead = Math.random() < (w.category === 'sniper' ? 0.26 : 0.14);
      const scaleFactor = w.category === 'melee' ? 0.4 : w.pellets > 1 ? Math.min(w.pellets, 4) * 0.45 : 0.36;
      const weakBotScale = b.atkWeakTimer > 0 ? b.atkWeakMult : 1.0;
      const rawDmg = Math.max(8, Math.round(w.damage * scaleFactor * b.damageMult * weakBotScale * (isHead ? 1.5 : 1)));
      const botKillScoreMult =
        room.settings.mode === 'free_for_all' && w.special === 'naginata_curse' ? 1.2 : 1;

      if (w.special === 'shotgun_lifesteal' || w.special === 'prototype_spring') {
        b.hp = Math.min(b.maxHp, b.hp + 12);
      }

      const botSensDown =
        w.special === 'sens_down' || w.special === 'deadly_access'
          ? 4.5
          : w.special === 'prototype_spring' && Math.random() < 0.33
          ? 4.2
          : undefined;

      if (bestTarget.kind === 'player') {
        const pDmg = Math.max(6, Math.round(rawDmg * 0.78));
        const botWeakSec = w.special === 'atk_halve' || w.special === 'atk_weaken_33' ? 5.0 : undefined;
        const botWeakFactor = w.special === 'atk_weaken_33' ? 0.67 : 0.5;
        applyDamageToPlayer(
          room,
          bestTarget.ref,
          pDmg,
          b.id,
          b.weapon.jpName,
          isHead,
          false,
          dirX,
          dirZ,
          w.special === 'burn' ? 10 : undefined,
          w.special === 'wind_blind' ? 2.5 : w.special === 'blind_nojump' ? 2.4 : undefined,
          botSensDown,
          botWeakSec,
          w.special === 'naginata_curse' ? true : undefined,
          botKillScoreMult,
          botWeakFactor,
          undefined,
          isCrimsonLightning ? 4.0 : undefined,
          w.special === 'slow_bleed'
            ? 3.5
            : w.special === 'deadly_access'
            ? 4.2
            : w.special === 'prototype_dlxxxvi'
            ? 3.5
            : w.special === 'cyan_frost'
            ? 2.4
            : w.special === 'cyan_echo'
            ? 1.8
            : w.special === 'cyan_nova'
            ? 3.0
            : undefined,
          w.special === 'slow_bleed' ? 16 : undefined,
          w.special === 'blind_nojump' ? 4.2 : undefined,
        );
      } else {
        applyDamageToBot(
          room,
          bestTarget.ref,
          rawDmg,
          b.id,
          b.weapon.jpName,
          isHead,
          w.special,
          dirX,
          dirZ,
          w.special === 'burn' ? 18 : undefined,
          botKillScoreMult,
          botSensDown,
        );
      }
    };

    const isBotElectrified = b.electrifiedTimer > 0 && b.electrifiedWeaponId === b.weapon.id;
    const isBotGuarding = (b.guardTimer ?? 0) > 0;
    if (isBotElectrified || isBotGuarding) {
      b.isWindingUp = false;
      b.burstLeft = 0;
    } else if (b.isWindingUp) {
      b.windupTimer -= dt;
      if (b.windupTimer <= 0) {
        b.isWindingUp = false;
        fireServerBotShot();
        if (w.fireMode === 'auto' && b.burstLeft <= 0) {
          b.burstLeft = w.archetype === 'flamethrower' ? 4 : 3;
        }
        if (b.burstLeft > 0) {
          b.burstLeft--;
          b.fireCooldown = Math.max(0.14, 1 / Math.min(w.fireRate, 6.5));
        } else {
          const baseCd =
            w.category === 'sniper'
              ? 1.9 + Math.random() * 0.6
              : w.category === 'heavy'
              ? 1.5 + Math.random() * 0.6
              : 0.75 + Math.random() * 0.7;
          b.fireCooldown = baseCd / b.reloadSpeedMult;
        }
      }
    } else {
      b.fireCooldown -= dt * slowFactor * b.reloadSpeedMult;
      if (b.fireCooldown <= 0 && bestTarget.dist <= effectiveRange + 2) {
        if (b.burstLeft > 0) {
          fireServerBotShot();
          b.burstLeft--;
          b.fireCooldown =
            b.burstLeft > 0
              ? Math.max(0.14, 1 / Math.min(w.fireRate, 6.5))
              : (0.85 + Math.random() * 0.75) / b.reloadSpeedMult;
        } else if (hasLoS) {
          b.isWindingUp = true;
          if (duelBrain) {
            const tier = duelBrain.level - 1;
            b.windupTimer =
              w.category === 'sniper'
                ? Math.max(0.28, 0.66 - tier * 0.04)
                : Math.max(0.13, 0.34 - tier * 0.022);
          } else {
            b.windupTimer = w.category === 'sniper' ? 0.68 : 0.28;
          }
        } else {
          b.fireCooldown = 0.35;
        }
      }
    }
  }

  broadcastRoom(room, {
    type: 'match:tick',
    matchTimeRemaining: room.matchTimeRemaining,
    team1Score: room.team1Score,
    team2Score: room.team2Score,
    actors: toActorList(room),
    duelInfo: toDuelInfo(room),
  });
}

function leaveCurrentRoom(ws: WebSocket) {
  const binding = clientRoomMap.get(ws);
  if (!binding) return;
  clientRoomMap.delete(ws);

  const room = rooms.get(binding.roomCode);
  if (!room) return;
  const player = room.players.get(binding.playerId);
  if (player && player.ws !== ws) return;
  room.players.delete(binding.playerId);

  if (room.players.size === 0) {
    room.emptyAt = Date.now();
    return;
  }

  if (room.hostId === binding.playerId) {
    const nextHost = room.players.values().next().value as ServerPlayer | undefined;
    if (nextHost) {
      nextHost.isHost = true;
      nextHost.ready = true;
      room.hostId = nextHost.id;
    }
  }

  broadcastRoom(room, {
    type: 'room:updated',
    room: toLobbySnapshot(room),
  });
}

function markSocketDisconnected(ws: WebSocket) {
  const binding = clientRoomMap.get(ws);
  if (!binding) return;
  clientRoomMap.delete(ws);

  const room = rooms.get(binding.roomCode);
  if (!room) return;
  const player = room.players.get(binding.playerId);
  if (!player || player.ws !== ws) return;
  player.disconnectedAt = Date.now();
  player.stealth = false;
  player.stealthTimer = 0;
  broadcastRoom(
    room,
    {
      type: 'room:updated',
      room: toLobbySnapshot(room),
    },
    player.id,
  );
}

async function bootstrap() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  app.get('/api/rooms/:code', (req, res) => {
    const code = String(req.params.code || '').trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ exists: false });
      return;
    }
    res.json({
      exists: true,
      phase: room.phase,
      playerCount: room.players.size,
      settings: room.settings,
    });
  });

  const serveDist = () => {
    const distDir = resolveDistDir();
    if (distDir) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
      return true;
    }
    return false;
  };

  if (isDev) {
    try {
      const vitePkg = 'vite';
      const { createServer: createViteServer } = await import(/* @vite-ignore */ vitePkg);
      const vite = await createViteServer({
        server: { middlewareMode: true, hmr: false },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } catch (err) {
      console.warn('Vite dev middleware unavailable, falling back to static dist:', err);
      serveDist();
    }
  } else {
    serveDist();
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });
  wss.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') return;
    console.error('WebSocket server error:', err);
  });

  wss.on('connection', (ws) => {
    socketAliveMap.set(ws, true);
    ws.on('pong', () => {
      socketAliveMap.set(ws, true);
    });

    ws.on('message', (rawBuf) => {
      socketAliveMap.set(ws, true);
      let msg: MpClientMsg;
      try {
        msg = JSON.parse(rawBuf.toString()) as MpClientMsg;
      } catch {
        return;
      }

      if (!msg || typeof msg.type !== 'string') return;

      if (msg.type === 'ping') {
        sendMsg(ws, { type: 'pong' });
        return;
      }

      if (msg.type === 'room:create') {
        leaveCurrentRoom(ws);
        const code = generateRoomCode();
        const playerId = `p_${globalPlayerSeq++}`;
        const reconnectToken = generateReconnectToken();
        const armorLoadout = sanitizeArmorLoadout(msg.armorLoadout);
        const bonuses = computeArmorBonuses(armorLoadout);

        const player: ServerPlayer = {
          id: playerId,
          reconnectToken,
          disconnectedAt: null,
          ws,
          name: sanitizeName(msg.playerName, 'HOST'),
          lobbyTeam: 1,
          combatTeam: 1,
          isHost: true,
          ready: true,
          weaponId: sanitizeWeaponId(msg.weaponId),
          loadoutIds: [],
          armorLoadout,
          x: 0,
          y: 0,
          z: 26,
          yaw: 0,
          pitch: 0,
          hp: 100 + bonuses.bonusHp,
          maxHp: 100 + bonuses.bonusHp,
          shield: 50 + bonuses.bonusShield,
          maxShield: 50 + bonuses.bonusShield,
          shieldRegenDelay: 0,
          isDead: false,
          respawnTimer: 0,
          invulnTimer: 0,
          stealth: false,
          stealthTimer: 0,
          pseudoStealth: false,
          wasReloadStealth: false,
          guardTimer: 0,
          guardCooldown: 0,
          lastStateAt: Date.now(),
          orbitShield: false,
          crowBuffTimer: 0,
          cyanSpiritsBuffTimer: 0,
          antiAimAssist: false,
          dlxxxviReviveCooldown: 0,
          dlxxxviRevivePending: false,
          dlxxxviVoidFall: false,
          lastDamagedById: '',
          lastDamagedAt: 0,
          burnTimer: 0,
          burnTick: 0,
          burnDps: 0,
          burnOwnerId: '',
          slowTimer: 0,
          noJumpTimer: 0,
          bleedTimer: 0,
          bleedTick: 0,
          bleedDps: 0,
          bleedOwnerId: '',
          sensDownTimer: 0,
          atkWeakTimer: 0,
          atkWeakMult: 1,
          electrifiedTimer: 0,
          electrifiedWeaponId: null,
          fatalDamageCutTimer: 0,
          fatalErrorProcAt: 0,
          fatalBombsByAttacker: {},
          kills: 0,
          deaths: 0,
          score: 0,
        };

        const room: ServerRoom = {
          code,
          hostId: playerId,
          phase: 'lobby',
          settings: sanitizeSettings(msg.settings),
          players: new Map([[playerId, player]]),
          bots: [],
          matchTimeRemaining: 180,
          team1Score: 0,
          team2Score: 0,
          nextKillFeedId: 1,
          nextChatId: 1,
          nextFfaTeamSeq: 11,
          emptyAt: null,
        };

        rooms.set(code, room);
        clientRoomMap.set(ws, { roomCode: code, playerId });
        sendMsg(ws, {
          type: 'room:joined',
          playerId,
          reconnectToken,
          room: toLobbySnapshot(room),
        });
        return;
      }

      if (msg.type === 'room:rejoin') {
        const code = String(msg.roomCode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
        const room = rooms.get(code);
        if (!room) {
          sendMsg(ws, { type: 'room:error', message: `ルーム「${code}」が見つかりません。` });
          return;
        }
        const player = room.players.get(msg.playerId);
        if (!player || player.reconnectToken !== msg.reconnectToken) {
          sendMsg(ws, { type: 'room:error', message: 'セッションの有効期限が切れました。再度参加してください。' });
          return;
        }
        const prevBinding = clientRoomMap.get(ws);
        if (prevBinding && (prevBinding.roomCode !== code || prevBinding.playerId !== player.id)) {
          leaveCurrentRoom(ws);
        }
        player.ws = ws;
        player.disconnectedAt = null;
        player.lastStateAt = Date.now();
        room.emptyAt = null;
        clientRoomMap.set(ws, { roomCode: code, playerId: player.id });
        const snap = toLobbySnapshot(room);
        sendMsg(ws, {
          type: 'room:joined',
          playerId: player.id,
          reconnectToken: player.reconnectToken,
          room: snap,
        });
        broadcastRoom(room, { type: 'room:updated', room: snap }, player.id);
        if (room.phase === 'playing') {
          sendMsg(ws, {
            type: 'match:started',
            playerId: player.id,
            isResync: true,
            room: snap,
            localTeam: player.combatTeam,
            spawn: { x: player.x, y: player.y, z: player.z, yaw: player.yaw },
            actors: toActorList(room),
            duelInfo: toDuelInfo(room),
          });
          if (player.isDead) {
            sendMsg(ws, {
              type: 'match:you_killed',
              respawnTimer: Math.max(0.2, player.respawnTimer),
              killerName: 'RESYNC',
              isDlxxxviRevive: player.dlxxxviRevivePending,
              reviveCooldown: player.dlxxxviReviveCooldown,
            });
          }
        }
        return;
      }

      if (msg.type === 'room:join') {
        const code = String(msg.roomCode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
        const room = rooms.get(code);
        if (!room) {
          sendMsg(ws, { type: 'room:error', message: `ルーム「${code}」が見つかりません。（公開URL/同じURLで作成されたコードかご確認ください）` });
          return;
        }
        if (room.players.size >= 10) {
          sendMsg(ws, { type: 'room:error', message: 'このルームは満員（最大10人）です。' });
          return;
        }

        leaveCurrentRoom(ws);
        if (room.phase === 'ended') {
          room.phase = 'lobby';
          room.bots = [];
          for (const existing of room.players.values()) {
            existing.ready = existing.isHost;
          }
        }
        room.emptyAt = null;
        const playerId = `p_${globalPlayerSeq++}`;
        const reconnectToken = generateReconnectToken();

        // Auto-balance initial lobby team
        let t1 = 0;
        let t2 = 0;
        for (const existing of room.players.values()) {
          if (existing.lobbyTeam === 1) t1++;
          else t2++;
        }
        const assignedTeam: 1 | 2 = t1 <= t2 ? 1 : 2;
        const armorLoadout = sanitizeArmorLoadout(msg.armorLoadout);
        const bonuses = computeArmorBonuses(armorLoadout);
        const ffaTeam = room.nextFfaTeamSeq++;

        const player: ServerPlayer = {
          id: playerId,
          reconnectToken,
          disconnectedAt: null,
          ws,
          name: sanitizeName(msg.playerName, `PLAYER-${globalPlayerSeq}`),
          lobbyTeam: assignedTeam,
          combatTeam: room.settings.mode === 'free_for_all' ? ffaTeam : assignedTeam,
          isHost: false,
          ready: false,
          weaponId: sanitizeWeaponId(msg.weaponId),
          loadoutIds: [],
          armorLoadout,
          x: 0,
          y: 0,
          z: 26,
          yaw: 0,
          pitch: 0,
          hp: 100 + bonuses.bonusHp,
          maxHp: 100 + bonuses.bonusHp,
          shield: 50 + bonuses.bonusShield,
          maxShield: 50 + bonuses.bonusShield,
          shieldRegenDelay: 0,
          isDead: false,
          respawnTimer: 0,
          invulnTimer: 1.5,
          stealth: false,
          stealthTimer: 0,
          pseudoStealth: false,
          wasReloadStealth: false,
          guardTimer: 0,
          guardCooldown: 0,
          lastStateAt: Date.now(),
          orbitShield: false,
          crowBuffTimer: 0,
          cyanSpiritsBuffTimer: 0,
          antiAimAssist: false,
          dlxxxviReviveCooldown: 0,
          dlxxxviRevivePending: false,
          dlxxxviVoidFall: false,
          lastDamagedById: '',
          lastDamagedAt: 0,
          burnTimer: 0,
          burnTick: 0,
          burnDps: 0,
          burnOwnerId: '',
          slowTimer: 0,
          noJumpTimer: 0,
          bleedTimer: 0,
          bleedTick: 0,
          bleedDps: 0,
          bleedOwnerId: '',
          sensDownTimer: 0,
          atkWeakTimer: 0,
          atkWeakMult: 1,
          electrifiedTimer: 0,
          electrifiedWeaponId: null,
          fatalDamageCutTimer: 0,
          fatalErrorProcAt: 0,
          fatalBombsByAttacker: {},
          kills: 0,
          deaths: 0,
          score: 0,
        };

        room.players.set(playerId, player);
        clientRoomMap.set(ws, { roomCode: code, playerId });

        const snap = toLobbySnapshot(room);
        sendMsg(ws, {
          type: 'room:joined',
          playerId,
          reconnectToken,
          room: snap,
        });
        broadcastRoom(room, { type: 'room:updated', room: snap }, playerId);

        // If joining mid-match, drop right into the live match!
        if (room.phase === 'playing') {
          const sp = pickSafeSpawn(room, playerId, player.combatTeam);
          player.x = sp.x;
          player.y = sp.y;
          player.z = sp.z;
          player.yaw = sp.yaw;
          sendMsg(ws, {
            type: 'match:started',
            playerId,
            room: snap,
            localTeam: player.combatTeam,
            spawn: sp,
            actors: toActorList(room),
            duelInfo: toDuelInfo(room),
          });
        }
        return;
      }

      if (msg.type === 'room:leave') {
        leaveCurrentRoom(ws);
        return;
      }

      const binding = clientRoomMap.get(ws);
      if (!binding) return;
      const room = rooms.get(binding.roomCode);
      if (!room) return;
      const player = room.players.get(binding.playerId);
      if (!player) return;

      if (msg.type === 'room:update_settings') {
        if (!player.isHost || room.phase === 'playing') return;
        room.settings = sanitizeSettings(msg.settings, room.settings);
        broadcastRoom(room, { type: 'room:updated', room: toLobbySnapshot(room) });
        return;
      }

      if (msg.type === 'room:switch_team') {
        if (room.phase === 'playing') return;
        player.lobbyTeam = msg.team === 2 ? 2 : 1;
        broadcastRoom(room, { type: 'room:updated', room: toLobbySnapshot(room) });
        return;
      }

      if (msg.type === 'room:toggle_ready') {
        if (room.phase === 'playing') return;
        player.ready = player.isHost ? true : Boolean(msg.ready);
        broadcastRoom(room, { type: 'room:updated', room: toLobbySnapshot(room) });
        return;
      }

      if (msg.type === 'room:update_profile') {
        if (msg.playerName !== undefined) {
          player.name = sanitizeName(msg.playerName, player.name);
        }
        if (msg.weaponId !== undefined) {
          player.weaponId = sanitizeWeaponId(msg.weaponId);
        }
        if (msg.armorLoadout !== undefined) {
          player.armorLoadout = sanitizeArmorLoadout(msg.armorLoadout);
          const bonuses = computeArmorBonuses(player.armorLoadout);
          player.maxHp = 100 + bonuses.bonusHp;
          player.maxShield = 50 + bonuses.bonusShield;
          player.hp = Math.min(player.maxHp, player.hp);
          player.shield = Math.min(player.maxShield, player.shield);
        }
        broadcastRoom(room, { type: 'room:updated', room: toLobbySnapshot(room) });
        return;
      }

      if (msg.type === 'room:chat') {
        const text = typeof msg.text === 'string' ? msg.text.trim().slice(0, 120) : '';
        if (!text) return;
        broadcastRoom(room, {
          type: 'room:chat',
          message: {
            id: room.nextChatId++,
            senderName: player.name,
            senderTeam: room.phase === 'playing' ? player.combatTeam : player.lobbyTeam,
            text,
            timestamp: Date.now(),
          },
        });
        return;
      }

      if (msg.type === 'room:start_match') {
        if (!player.isHost || room.phase === 'playing') return;
        startMatch(room);
        return;
      }

      if (msg.type === 'room:return_lobby') {
        if (room.phase === 'playing' && !player.isHost) {
          sendMsg(ws, { type: 'room:updated', room: toLobbySnapshot(room) });
          return;
        }
        room.phase = 'lobby';
        room.bots = [];
        for (const p of room.players.values()) {
          p.ready = p.isHost;
          p.stealth = false;
          p.stealthTimer = 0;
          p.pseudoStealth = false;
          p.wasReloadStealth = false;
          p.guardTimer = 0;
          p.guardCooldown = 0;
          p.orbitShield = false;
          p.dlxxxviReviveCooldown = 0;
          p.dlxxxviRevivePending = false;
          p.dlxxxviVoidFall = false;
          p.fatalDamageCutTimer = 0;
          p.fatalErrorProcAt = 0;
          p.fatalBombsByAttacker = {};
          p.lastDamagedById = '';
          p.lastDamagedAt = 0;
        }
        broadcastRoom(room, { type: 'room:updated', room: toLobbySnapshot(room) });
        return;
      }

      if (room.phase !== 'playing') return;

      if (msg.type === 'player:state') {
        player.lastStateAt = Date.now();
        player.weaponId = sanitizeWeaponId(msg.weaponId);
        if (!player.isDead) {
          player.x = Number.isFinite(msg.x) ? Math.max(-55, Math.min(55, msg.x)) : player.x;
          player.y = Number.isFinite(msg.y) ? Math.max(-22, Math.min(40, msg.y)) : player.y;
          player.z = Number.isFinite(msg.z) ? Math.max(-55, Math.min(55, msg.z)) : player.z;
          player.yaw = Number.isFinite(msg.yaw) ? msg.yaw : player.yaw;
          player.pitch = Number.isFinite(msg.pitch) ? msg.pitch : player.pitch;
          const wantsStealth = Boolean(msg.stealth);
          const wantsReloadStealth =
            Boolean(msg.reloadStealth) && player.weaponId === 'prototype_spring';
          if (wantsStealth) {
            if (wantsReloadStealth) {
              if (!player.wasReloadStealth) {
                player.stealthTimer = Math.max(player.stealthTimer, 6.2);
              }
              player.wasReloadStealth = true;
            } else {
              player.wasReloadStealth = false;
              if (!player.stealth) {
                player.stealthTimer = 3.2;
              }
            }
          } else {
            player.wasReloadStealth = false;
            player.stealthTimer = 0;
          }
          player.stealth = wantsStealth && player.stealthTimer > 0;
          player.pseudoStealth = false;
          player.orbitShield = Boolean(msg.orbitShield);
        } else {
          player.stealth = false;
          player.stealthTimer = 0;
          player.pseudoStealth = false;
          player.wasReloadStealth = false;
        }
        if (Array.isArray(msg.loadoutIds)) {
          player.loadoutIds = msg.loadoutIds
            .filter((id): id is string => typeof id === 'string' && Boolean(WEAPON_BY_ID[id]))
            .slice(0, 6);
        }
        const bonuses = computeArmorBonuses(player.armorLoadout);
        const weaponSetBonuses = computeWeaponSetBonuses(player.loadoutIds);
        if (msg.armorLoadout) {
          player.armorLoadout = sanitizeArmorLoadout(msg.armorLoadout);
          const nextBonuses = computeArmorBonuses(player.armorLoadout);
          player.maxHp = 100 + nextBonuses.bonusHp;
          player.maxShield = 50 + nextBonuses.bonusShield + (weaponSetBonuses.cyanSpirits ? 50 : 0);
          player.hp = Math.min(player.maxHp, player.hp);
          player.shield = Math.min(player.maxShield, player.shield);
          if (getStatusAilmentScale(nextBonuses, 'burn') <= 0) player.burnTimer = 0;
          if (getStatusAilmentScale(nextBonuses, 'slow') <= 0) player.slowTimer = 0;
          if (getStatusAilmentScale(nextBonuses, 'noJump') <= 0) player.noJumpTimer = 0;
          if (getStatusAilmentScale(nextBonuses, 'bleed') <= 0) player.bleedTimer = 0;
          if (getStatusAilmentScale(nextBonuses, 'sensDown') <= 0) player.sensDownTimer = 0;
          if (getStatusAilmentScale(nextBonuses, 'atkWeak') <= 0) {
            player.atkWeakTimer = 0;
            player.atkWeakMult = 1;
          }
          if (getStatusAilmentScale(nextBonuses, 'electrify') <= 0) {
            player.electrifiedTimer = 0;
            player.electrifiedWeaponId = null;
          }
        } else {
          player.maxShield = 50 + bonuses.bonusShield + (weaponSetBonuses.cyanSpirits ? 50 : 0);
          player.shield = Math.min(player.maxShield, player.shield);
        }
        if (!weaponSetBonuses.cyanSpirits) {
          player.cyanSpiritsBuffTimer = 0;
        }
        player.antiAimAssist =
          !player.isDead && Boolean(msg.antiAimAssist) && weaponSetBonuses.sakuraResist;
        if (room.settings.mode === 'duel' && room.duelBrain && room.duelBrain.targetPlayerId === player.id) {
          const brain = room.duelBrain;
          const now = Date.now();
          const dtObs = Math.max(0.02, Math.min(0.4, (now - brain.lastObservedAt) / 1000));
          const dx = player.x - brain.lastPlayerX;
          const dy = player.y - brain.lastPlayerY;
          const dz = player.z - brain.lastPlayerZ;
          const hDist = Math.hypot(dx, dz);
          const hSpeed = hDist / dtObs;
          if (hSpeed > 11.2) {
            brain.dashAffinity = Math.min(1, brain.dashAffinity + 0.08);
            brain.adaptPoints += 0.25;
          } else {
            brain.dashAffinity = Math.max(0.05, brain.dashAffinity * 0.996);
          }
          if (hDist > 0.08 && (brain.lastMoveDx !== 0 || brain.lastMoveDz !== 0)) {
            const dot =
              (dx / hDist) * brain.lastMoveDx + (dz / hDist) * brain.lastMoveDz;
            if (dot < -0.15) {
              brain.strafeAggression = Math.min(1, brain.strafeAggression + 0.09);
            } else {
              brain.strafeAggression = Math.max(0.1, brain.strafeAggression * 0.994);
            }
          }
          if (hDist > 0.08) {
            brain.lastMoveDx = dx / hDist;
            brain.lastMoveDz = dz / hDist;
          }
          const stageFloorY = getArenaFloorHeight(
            player.x,
            player.z,
            player.y + 0.4,
            room.settings.stageId,
          );
          if (player.y - stageFloorY > 0.45 || dy / dtObs > 2.2) {
            brain.jumpAffinity = Math.min(1, brain.jumpAffinity + 0.07);
          } else {
            brain.jumpAffinity = Math.max(0.08, brain.jumpAffinity * 0.995);
          }
          if (player.stealth || player.pseudoStealth) {
            brain.stealthAffinity = Math.min(1, brain.stealthAffinity + 0.14);
            brain.adaptPoints += 0.35;
          } else {
            brain.stealthAffinity = Math.max(0, brain.stealthAffinity * 0.997);
          }
          if (player.weaponId !== brain.lastWeaponId) {
            brain.lastWeaponId = player.weaponId;
            brain.weaponUseCounts[player.weaponId] =
              (brain.weaponUseCounts[player.weaponId] ?? 0) + 1.5;
            brain.adaptPoints += 1.8;
            brain.weaponSyncCooldown = Math.min(
              brain.weaponSyncCooldown,
              Math.max(0.6, 2.8 - brain.level * 0.22),
            );
          } else {
            brain.weaponUseCounts[player.weaponId] =
              (brain.weaponUseCounts[player.weaponId] ?? 0) + dtObs * 0.4;
          }
          brain.lastPlayerX = player.x;
          brain.lastPlayerY = player.y;
          brain.lastPlayerZ = player.z;
          brain.lastObservedAt = now;
        }
        return;
      }

      if (msg.type === 'player:guard') {
        if (player.isDead) return;
        if (player.guardTimer <= 0 && player.guardCooldown <= 0) {
          const protoBonus = computeWeaponSetBonuses(player.loadoutIds).prototypeResonance;
          player.guardTimer = protoBonus ? 2.5 : 1.5;
          if (room.settings.mode === 'duel' && room.duelBrain && room.duelBrain.targetPlayerId === player.id) {
            room.duelBrain.guardAffinity = Math.min(1, room.duelBrain.guardAffinity + 0.24);
            room.duelBrain.adaptPoints += 2.0;
          }
        }
        return;
      }

      if (msg.type === 'player:heal') {
        if (player.isDead) return;
        const hpDelta = Number.isFinite(msg.hpDelta) ? Math.max(0, Math.min(90, msg.hpDelta)) : 0;
        const shDelta = Number.isFinite(msg.shieldDelta) ? Math.max(0, Math.min(60, msg.shieldDelta)) : 0;
        player.hp = Math.min(player.maxHp, player.hp + hpDelta);
        player.shield = Math.min(player.maxShield, player.shield + shDelta);
        return;
      }

      if (msg.type === 'player:fall_void') {
        handlePlayerVoidFall(room, player);
        return;
      }

      if (msg.type === 'combat:fx') {
        if (
          !Number.isFinite(msg.startX) ||
          !Number.isFinite(msg.startY) ||
          !Number.isFinite(msg.startZ)
        ) {
          return;
        }
        broadcastRoom(
          room,
          {
            type: 'match:fx',
            fx: {
              senderId: player.id,
              kind: msg.kind,
              startX: msg.startX,
              startY: msg.startY,
              startZ: msg.startZ,
              endX: typeof msg.endX === 'number' && Number.isFinite(msg.endX) ? msg.endX : undefined,
              endY: typeof msg.endY === 'number' && Number.isFinite(msg.endY) ? msg.endY : undefined,
              endZ: typeof msg.endZ === 'number' && Number.isFinite(msg.endZ) ? msg.endZ : undefined,
              vx: typeof msg.vx === 'number' && Number.isFinite(msg.vx) ? msg.vx : undefined,
              vy: typeof msg.vy === 'number' && Number.isFinite(msg.vy) ? msg.vy : undefined,
              vz: typeof msg.vz === 'number' && Number.isFinite(msg.vz) ? msg.vz : undefined,
              gravityScale:
                typeof msg.gravityScale === 'number' && Number.isFinite(msg.gravityScale)
                  ? msg.gravityScale
                  : undefined,
              homing: typeof msg.homing === 'boolean' ? msg.homing : undefined,
              homingTurnRate:
                typeof msg.homingTurnRate === 'number' && Number.isFinite(msg.homingTurnRate)
                  ? msg.homingTurnRate
                  : undefined,
              isDisc: typeof msg.isDisc === 'boolean' ? msg.isDisc : undefined,
              isVortex: typeof msg.isVortex === 'boolean' ? msg.isVortex : undefined,
              isFlame: typeof msg.isFlame === 'boolean' ? msg.isFlame : undefined,
              isMissile: typeof msg.isMissile === 'boolean' ? msg.isMissile : undefined,
              isDrone: typeof msg.isDrone === 'boolean' ? msg.isDrone : undefined,
              targetNetId: typeof msg.targetNetId === 'string' ? msg.targetNetId.slice(0, 64) : undefined,
              yaw: typeof msg.yaw === 'number' && Number.isFinite(msg.yaw) ? msg.yaw : undefined,
              team: typeof msg.team === 'number' && Number.isFinite(msg.team) ? msg.team : player.combatTeam,
              defId: typeof msg.defId === 'string' ? msg.defId.slice(0, 48) : undefined,
              entityId: typeof msg.entityId === 'string' ? msg.entityId.slice(0, 64) : undefined,
              primaryHex: typeof msg.primaryHex === 'string' ? msg.primaryHex.slice(0, 16) : undefined,
              colorHex: typeof msg.colorHex === 'string' ? msg.colorHex : '#38bdf8',
              radius:
                typeof msg.radius === 'number' && Number.isFinite(msg.radius)
                  ? Math.max(0.2, Math.min(40, msg.radius))
                  : undefined,
              widthScale:
                typeof msg.widthScale === 'number' && Number.isFinite(msg.widthScale)
                  ? Math.max(0.2, Math.min(12, msg.widthScale))
                  : undefined,
              duration:
                typeof msg.duration === 'number' && Number.isFinite(msg.duration)
                  ? Math.max(0.02, Math.min(45, msg.duration))
                  : undefined,
            },
          },
          player.id,
        );
        return;
      }

      if (msg.type === 'combat:attack') {
        if (player.isDead) return;
        if (!Number.isFinite(msg.damage)) return;
        const w = WEAPON_BY_ID[msg.weaponId];
        const g = GADGET_BY_ID[msg.weaponId];
        const weaponName = w?.jpName ?? g?.jpName ?? '攻撃';
        const effectiveSpecial = w?.special ?? msg.special;
        const baseMax = w?.special === 'prototype_spring' ? 900 : w ? w.damage * 2.8 : g ? g.damage * 1.6 : 180;
        let clampedDmg = Math.max(1, Math.min(Math.round(baseMax * 1.6), Math.round(msg.damage)));
        if (player.atkWeakTimer > 0) {
          if (msg.atkWeakApplied) {
            clampedDmg = Math.max(1, Math.min(Math.round(baseMax * Math.max(0.85, player.atkWeakMult * 1.6)), clampedDmg));
          } else {
            clampedDmg = Math.max(1, Math.round(clampedDmg * player.atkWeakMult));
          }
        }
        const killScoreMult =
          room.settings.mode === 'free_for_all' && effectiveSpecial === 'naginata_curse' ? 1.2 : 1;
        const explicitSensDown =
          typeof msg.sensDownSec === 'number' && Number.isFinite(msg.sensDownSec)
            ? Math.max(0, Math.min(6, msg.sensDownSec))
            : undefined;
        const resolvedSensDown =
          effectiveSpecial === 'sens_down' || effectiveSpecial === 'deadly_access'
            ? 4.5
            : explicitSensDown;

        const isEmpPulse = msg.weaponId === 'gadget_emp_pulse';
        const attackerSetBonuses = computeWeaponSetBonuses(player.loadoutIds);
        const isElectrifyAttack = effectiveSpecial === 'crimson_lightning' || isEmpPulse;
        const electrifySec = isElectrifyAttack
          ? attackerSetBonuses.sakuraResist
            ? 2.0
            : 4.0
          : undefined;
        const electrifyPierceImmune = isElectrifyAttack && attackerSetBonuses.sakuraResist;

        const targetPlayer = room.players.get(msg.targetId);
        if (targetPlayer) {
          const weakSec =
            effectiveSpecial === 'atk_halve' || effectiveSpecial === 'atk_weaken_33' || isEmpPulse
              ? 5.0
              : undefined;
          const weakFactor = effectiveSpecial === 'atk_weaken_33' ? 0.67 : 0.5;
          let blockedByGuard = false;
          const killed = applyDamageToPlayer(
            room,
            targetPlayer,
            clampedDmg,
            player.id,
            weaponName,
            Boolean(msg.isHeadshot),
            false,
            msg.pushX,
            msg.pushZ,
            msg.burnDps,
            effectiveSpecial === 'wind_blind' ? 2.8 : effectiveSpecial === 'blind_nojump' ? 2.8 : undefined,
            resolvedSensDown,
            weakSec,
            effectiveSpecial === 'naginata_curse' ? true : undefined,
            killScoreMult,
            weakFactor,
            () => {
              blockedByGuard = true;
            },
            electrifySec,
            effectiveSpecial === 'cryo'
              ? 3.2
              : effectiveSpecial === 'cyan_frost'
              ? 2.4
              : effectiveSpecial === 'cyan_echo'
              ? 1.8
              : effectiveSpecial === 'cyan_nova'
              ? 3.0
              : effectiveSpecial === 'slow_bleed'
              ? 3.8
              : effectiveSpecial === 'prototype_dlxxxvi'
              ? 4.2
              : effectiveSpecial === 'deadly_access'
              ? 4.5
              : undefined,
            effectiveSpecial === 'slow_bleed' ? 24 : undefined,
            effectiveSpecial === 'blind_nojump' ? 4.5 : undefined,
            true,
            electrifyPierceImmune,
          );
          if (!blockedByGuard && !targetPlayer.isDead && effectiveSpecial === 'fatal_disaster') {
            targetPlayer.fatalBombsByAttacker[player.id] =
              (targetPlayer.fatalBombsByAttacker[player.id] ?? 0) + 1;
          }
          const targetWeaponRank = WEAPON_BY_ID[targetPlayer.weaponId]?.rank ?? 1;
          const fatalRes = blockedByGuard
            ? { triggered: false, hpHeal: 0, shHeal: 0, damageCutSec: 0 }
            : maybeTriggerFatalErrorSet(room, player, targetWeaponRank);
          if (killed && w?.special === 'kill_stealth') {
            player.stealth = true;
            player.stealthTimer = 3.2;
          }
          if (!targetPlayer.isDead || killed || targetPlayer.dlxxxviRevivePending) {
            sendMsg(ws, {
              type: 'match:hit_confirm',
              targetId: targetPlayer.id,
              damage: blockedByGuard ? 0 : clampedDmg,
              isHeadshot: blockedByGuard ? false : Boolean(msg.isHeadshot),
              killed,
              blocked: blockedByGuard,
              fatalErrorTriggered: fatalRes.triggered || undefined,
              fatalHealHp: fatalRes.triggered ? fatalRes.hpHeal : undefined,
              fatalHealShield: fatalRes.triggered ? fatalRes.shHeal : undefined,
              fatalDamageCutSec: fatalRes.triggered ? fatalRes.damageCutSec : undefined,
            });
          }
          return;
        }

        const targetBot = room.bots.find((b) => b.id === msg.targetId);
        if (targetBot) {
          if (
            room.settings.mode === 'duel' &&
            room.duelBrain &&
            room.duelBrain.targetPlayerId === player.id &&
            targetBot.isDuelBot
          ) {
            const brain = room.duelBrain;
            const dToBot = Math.hypot(targetBot.x - player.x, targetBot.z - player.z);
            brain.preferredDistSum += dToBot;
            brain.preferredDistSamples += 1;
            if (WEAPON_BY_ID[msg.weaponId]) {
              brain.weaponUseCounts[msg.weaponId] =
                (brain.weaponUseCounts[msg.weaponId] ?? 0) + 2.2;
            }
            brain.adaptPoints += msg.isHeadshot ? 5.5 : 3.2;
            if (
              brain.level >= 3 &&
              brain.guardAffinity >= 0.28 &&
              (targetBot.guardTimer ?? 0) <= 0 &&
              brain.guardCooldown <= 0 &&
              !targetBot.isDead &&
              Math.random() < 0.35 + brain.guardAffinity * 0.35
            ) {
              targetBot.guardTimer = 1.25;
              targetBot.isWindingUp = false;
              targetBot.burstLeft = 0;
            }
          }
          const botSpecial = isEmpPulse ? 'emp_pulse' : effectiveSpecial;
          let blockedBotGuard = false;
          const killed = applyDamageToBot(
            room,
            targetBot,
            clampedDmg,
            player.id,
            weaponName,
            Boolean(msg.isHeadshot),
            botSpecial,
            msg.pushX,
            msg.pushZ,
            msg.burnDps,
            killScoreMult,
            resolvedSensDown,
            () => {
              blockedBotGuard = true;
            },
          );
          if (!blockedBotGuard && !targetBot.isDead && effectiveSpecial === 'fatal_disaster') {
            targetBot.fatalBombsByAttacker[player.id] =
              (targetBot.fatalBombsByAttacker[player.id] ?? 0) + 1;
          }
          const fatalRes = blockedBotGuard
            ? { triggered: false, hpHeal: 0, shHeal: 0, damageCutSec: 0 }
            : maybeTriggerFatalErrorSet(room, player, targetBot.weapon.rank);
          if (killed && w?.special === 'kill_stealth') {
            player.stealth = true;
            player.stealthTimer = 3.2;
          }
          if (!targetBot.isDead || killed) {
            sendMsg(ws, {
              type: 'match:hit_confirm',
              targetId: targetBot.id,
              damage: blockedBotGuard ? 0 : clampedDmg,
              isHeadshot: blockedBotGuard ? false : Boolean(msg.isHeadshot),
              killed,
              blocked: blockedBotGuard,
              fatalErrorTriggered: fatalRes.triggered || undefined,
              fatalHealHp: fatalRes.triggered ? fatalRes.hpHeal : undefined,
              fatalHealShield: fatalRes.triggered ? fatalRes.shHeal : undefined,
              fatalDamageCutSec: fatalRes.triggered ? fatalRes.damageCutSec : undefined,
            });
          }
        }
      }

      if (msg.type === 'combat:detonate_bombs') {
        if (player.isDead) return;
        const dmgMult = computeArmorBonuses(player.armorLoadout).damageMult;
        for (const targetPlayer of room.players.values()) {
          if (targetPlayer.id === player.id || targetPlayer.isDead) continue;
          const stacks = targetPlayer.fatalBombsByAttacker[player.id] ?? 0;
          if (stacks <= 0) continue;
          delete targetPlayer.fatalBombsByAttacker[player.id];
          const bombDmg = Math.max(150, Math.round(230 * dmgMult * stacks));
          broadcastRoom(room, {
            type: 'match:fx',
            fx: {
              senderId: player.id,
              kind: 'shockwave',
              startX: targetPlayer.x,
              startY: targetPlayer.y + 0.95,
              startZ: targetPlayer.z,
              colorHex: '#2563eb',
              radius: 4.2 + stacks * 0.6,
            },
          });
          const killed = applyDamageToPlayer(
            room,
            targetPlayer,
            bombDmg,
            player.id,
            'フェイタル・ディザスター起爆',
            false,
            false,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            1,
            0.5,
            undefined,
            undefined,
            undefined,
            undefined,
            undefined,
            false,
          );
          const targetWeaponRank = WEAPON_BY_ID[targetPlayer.weaponId]?.rank ?? 1;
          const fatalRes = maybeTriggerFatalErrorSet(room, player, targetWeaponRank);
          sendMsg(ws, {
            type: 'match:hit_confirm',
            targetId: targetPlayer.id,
            damage: bombDmg,
            isHeadshot: false,
            killed,
            fatalErrorTriggered: fatalRes.triggered || undefined,
            fatalHealHp: fatalRes.triggered ? fatalRes.hpHeal : undefined,
            fatalHealShield: fatalRes.triggered ? fatalRes.shHeal : undefined,
            fatalDamageCutSec: fatalRes.triggered ? fatalRes.damageCutSec : undefined,
          });
        }

        for (const targetBot of room.bots) {
          if (targetBot.isDead) continue;
          const stacks = targetBot.fatalBombsByAttacker[player.id] ?? 0;
          if (stacks <= 0) continue;
          delete targetBot.fatalBombsByAttacker[player.id];
          const bombDmg = Math.max(150, Math.round(230 * dmgMult * stacks));
          broadcastRoom(room, {
            type: 'match:fx',
            fx: {
              senderId: player.id,
              kind: 'shockwave',
              startX: targetBot.x,
              startY: targetBot.y + 0.95,
              startZ: targetBot.z,
              colorHex: '#2563eb',
              radius: 4.2 + stacks * 0.6,
            },
          });
          const killed = applyDamageToBot(
            room,
            targetBot,
            bombDmg,
            player.id,
            'フェイタル・ディザスター起爆',
            false,
            'none',
            undefined,
            undefined,
            undefined,
            1,
            undefined,
            undefined,
            false,
          );
          const fatalRes = maybeTriggerFatalErrorSet(room, player, targetBot.weapon.rank);
          sendMsg(ws, {
            type: 'match:hit_confirm',
            targetId: targetBot.id,
            damage: bombDmg,
            isHeadshot: false,
            killed,
            fatalErrorTriggered: fatalRes.triggered || undefined,
            fatalHealHp: fatalRes.triggered ? fatalRes.hpHeal : undefined,
            fatalHealShield: fatalRes.triggered ? fatalRes.shHeal : undefined,
            fatalDamageCutSec: fatalRes.triggered ? fatalRes.damageCutSec : undefined,
          });
        }
        return;
      }
    });

    ws.on('close', () => {
      markSocketDisconnected(ws);
    });
  });

  // WebSocket keepalive ping + dead-connection sweep every 15s
  setInterval(() => {
    for (const client of wss.clients) {
      if (socketAliveMap.get(client) === false) {
        try {
          client.terminate();
        } catch {
          // Ignore
        }
        continue;
      }
      socketAliveMap.set(client, false);
      if (client.readyState === WebSocket.OPEN) {
        try {
          client.ping();
        } catch {
          // Ignore
        }
      }
    }
  }, 15_000);

  // 20Hz authoritative room simulation & snapshot broadcast
  let lastTick = Date.now();
  setInterval(() => {
    const now = Date.now();
    const dt = Math.min(0.1, (now - lastTick) / 1000);
    lastTick = now;

    for (const [code, room] of rooms.entries()) {
      // Remove players whose socket stayed disconnected past grace window
      const maxDisconnectMs = room.phase === 'playing' ? 18_000 : 60_000;
      let removedAny = false;
      for (const [pid, p] of room.players.entries()) {
        if (p.disconnectedAt !== null && now - p.disconnectedAt > maxDisconnectMs) {
          room.players.delete(pid);
          removedAny = true;
        }
      }
      if (removedAny) {
        if (room.players.size === 0) {
          room.emptyAt = now;
        } else {
          if (!room.players.has(room.hostId)) {
            const nextHost = room.players.values().next().value as ServerPlayer | undefined;
            if (nextHost) {
              nextHost.isHost = true;
              nextHost.ready = true;
              room.hostId = nextHost.id;
            }
          }
          broadcastRoom(room, { type: 'room:updated', room: toLobbySnapshot(room) });
        }
      }

      if (room.emptyAt !== null && now - room.emptyAt > 300_000) {
        rooms.delete(code);
        continue;
      }
      if (room.phase === 'playing') {
        tickRoom(room, dt);
      }
    }
  }, 50);

  let activePort = PORT;
  let retriedFallbackPort = false;
  server.on('error', (err: NodeJS.ErrnoException) => {
    const fallbackPort = Number(process.env.DEFAULT_APP_PORT || 3000);
    if (err.code === 'EADDRINUSE' && !retriedFallbackPort && activePort !== fallbackPort && fallbackPort > 0) {
      retriedFallbackPort = true;
      activePort = fallbackPort;
      console.warn(`Port ${PORT} in use, falling back to port ${activePort}`);
      server.listen(activePort, '0.0.0.0');
      return;
    }
    console.error('Server listen error:', err);
    process.exit(1);
  });

  server.listen(activePort, '0.0.0.0', () => {
    console.log(`Vanguard Six server listening on http://0.0.0.0:${activePort}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
