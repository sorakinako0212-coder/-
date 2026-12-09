import type { ArenaStageId, ArmorLoadoutMap, EnemyArchetype } from './game.ts';

export type MpGameMode = 'team_5v5' | 'free_for_all' | 'duel';

export type MpRoomPhase = 'lobby' | 'playing' | 'ended';

export interface MpDuelInfo {
  botLevel: number;
  mimicStyle: string;
  mimicWeaponId: string;
  botScore: number;
  botKills: number;
  botDeaths: number;
}

export interface MpRoomSettings {
  mode: MpGameMode;
  stageId?: ArenaStageId;
  botCount: number; // 0..9 (0 = Players only)
  durationSec: number; // 120 | 180 | 300
  botHpMatch: boolean;
}

export interface MpLobbyPlayer {
  id: string;
  name: string;
  team: 1 | 2;
  isHost: boolean;
  ready: boolean;
  weaponId: string;
  armorLoadout: ArmorLoadoutMap;
  kills: number;
  deaths: number;
  score: number;
  isDisconnected?: boolean;
}

export interface MpRoomSnapshot {
  roomCode: string;
  phase: MpRoomPhase;
  hostId: string;
  settings: MpRoomSettings;
  players: MpLobbyPlayer[];
  matchTimeRemaining: number;
  team1Score: number;
  team2Score: number;
}

export interface MpNetActorState {
  id: string;
  isBot: boolean;
  name: string;
  team: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  isDead: boolean;
  invuln: boolean;
  stealth: boolean;
  pseudoStealth?: boolean;
  orbitShield: boolean;
  guarding?: boolean;
  electrified?: boolean;
  cyanSpiritsBuffTimer?: number;
  fatalDamageCutTimer?: number;
  fatalBombCount?: number;
  antiAimAssist?: boolean;
  crowAssistReduce?: boolean;
  weaponId: string;
  archetype: EnemyArchetype;
  armorLoadout: ArmorLoadoutMap;
  kills: number;
  deaths: number;
  score: number;
  isDisconnected?: boolean;
}

export interface MpKillFeedEntry {
  id: number;
  killerName: string;
  killerTeam: number;
  victimName: string;
  victimTeam: number;
  weaponName: string;
  isHeadshot: boolean;
  timestamp: number;
}

export interface MpChatMessage {
  id: number;
  senderName: string;
  senderTeam: number;
  text: string;
  timestamp: number;
}

export type MpFxKind =
  | 'tracer'
  | 'shockwave'
  | 'lightning'
  | 'feet_aura'
  | 'crimson_drop'
  | 'projectile'
  | 'turret_spawn'
  | 'gadget_spawn'
  | 'gadget_remove';

export interface MpFxEvent {
  senderId: string;
  kind: MpFxKind;
  startX: number;
  startY: number;
  startZ: number;
  endX?: number;
  endY?: number;
  endZ?: number;
  vx?: number;
  vy?: number;
  vz?: number;
  gravityScale?: number;
  homing?: boolean;
  homingTurnRate?: number;
  isDisc?: boolean;
  isVortex?: boolean;
  isFlame?: boolean;
  isMissile?: boolean;
  isDrone?: boolean;
  targetNetId?: string;
  yaw?: number;
  team?: number;
  defId?: string;
  entityId?: string;
  primaryHex?: string;
  colorHex: string;
  radius?: number;
  widthScale?: number;
  duration?: number;
}

export type MpClientMsg =
  | {
      type: 'room:create';
      playerName: string;
      weaponId: string;
      armorLoadout: ArmorLoadoutMap;
      settings: MpRoomSettings;
    }
  | {
      type: 'room:join';
      roomCode: string;
      playerName: string;
      weaponId: string;
      armorLoadout: ArmorLoadoutMap;
    }
  | {
      type: 'room:rejoin';
      roomCode: string;
      playerId: string;
      reconnectToken: string;
    }
  | { type: 'room:leave' }
  | { type: 'ping' }
  | { type: 'room:update_settings'; settings: Partial<MpRoomSettings> }
  | { type: 'room:switch_team'; team: 1 | 2 }
  | { type: 'room:toggle_ready'; ready: boolean }
  | {
      type: 'room:update_profile';
      playerName?: string;
      weaponId?: string;
      armorLoadout?: ArmorLoadoutMap;
    }
  | { type: 'room:start_match' }
  | { type: 'room:return_lobby' }
  | { type: 'room:chat'; text: string }
  | {
      type: 'player:state';
      x: number;
      y: number;
      z: number;
      yaw: number;
      pitch: number;
      weaponId: string;
      armorLoadout: ArmorLoadoutMap;
      stealth: boolean;
      pseudoStealth?: boolean;
      reloadStealth?: boolean;
      orbitShield: boolean;
      guarding?: boolean;
      antiAimAssist?: boolean;
      loadoutIds?: string[];
    }
  | {
      type: 'player:guard';
    }
  | {
      type: 'player:heal';
      hpDelta: number;
      shieldDelta: number;
    }
  | {
      type: 'player:fall_void';
    }
  | {
      type: 'combat:attack';
      targetId: string;
      damage: number;
      isHeadshot: boolean;
      weaponId: string;
      special?: string;
      pushX?: number;
      pushZ?: number;
      burnDps?: number;
      sensDownSec?: number;
      atkWeakApplied?: boolean;
      atkWeakFactor?: number;
    }
  | {
      type: 'combat:detonate_bombs';
    }
  | {
      type: 'combat:fx';
      kind: MpFxKind;
      startX: number;
      startY: number;
      startZ: number;
      endX?: number;
      endY?: number;
      endZ?: number;
      vx?: number;
      vy?: number;
      vz?: number;
      gravityScale?: number;
      homing?: boolean;
      homingTurnRate?: number;
      isDisc?: boolean;
      isVortex?: boolean;
      isFlame?: boolean;
      isMissile?: boolean;
      isDrone?: boolean;
      targetNetId?: string;
      yaw?: number;
      team?: number;
      defId?: string;
      entityId?: string;
      primaryHex?: string;
      colorHex: string;
      radius?: number;
      widthScale?: number;
      duration?: number;
    };

export type MpServerMsg =
  | { type: 'pong' }
  | {
      type: 'room:joined';
      playerId: string;
      reconnectToken?: string;
      room: MpRoomSnapshot;
    }
  | {
      type: 'room:updated';
      room: MpRoomSnapshot;
    }
  | {
      type: 'room:error';
      message: string;
    }
  | {
      type: 'room:chat';
      message: MpChatMessage;
    }
  | {
      type: 'match:started';
      playerId?: string;
      isResync?: boolean;
      room: MpRoomSnapshot;
      localTeam: number;
      spawn: { x: number; y: number; z: number; yaw: number };
      actors: MpNetActorState[];
      duelInfo?: MpDuelInfo;
    }
  | {
      type: 'match:tick';
      matchTimeRemaining: number;
      team1Score: number;
      team2Score: number;
      actors: MpNetActorState[];
      duelInfo?: MpDuelInfo;
    }
  | {
      type: 'match:you_damaged';
      amount: number;
      hp: number;
      shield: number;
      attackerId: string;
      attackerName: string;
      isHeadshot: boolean;
      isBurn: boolean;
      pushX?: number;
      pushZ?: number;
      blindSec?: number;
      sensDownSec?: number;
      atkWeakSec?: number;
      atkWeakFactor?: number;
      halveAmmo?: boolean;
      electrifySec?: number;
      electrifyWeaponId?: string;
      electrifyPierceImmune?: boolean;
      slowSec?: number;
      bleedSec?: number;
      bleedDps?: number;
      noJumpSec?: number;
    }
  | {
      type: 'match:you_killed';
      respawnTimer: number;
      killerName: string;
      isDlxxxviRevive?: boolean;
      reviveCooldown?: number;
    }
  | {
      type: 'match:soft_blind';
      duration: number;
      victimName: string;
    }
  | {
      type: 'match:you_respawn';
      x: number;
      y: number;
      z: number;
      yaw: number;
      hp: number;
      maxHp: number;
      shield: number;
      maxShield: number;
      isDlxxxviRevive?: boolean;
      reviveCooldown?: number;
    }
  | {
      type: 'match:guard_blocked';
      guardRemaining: number;
      attackerId: string;
      attackerName: string;
      attackerX: number;
      attackerZ: number;
      reflectDamage?: number;
    }
  | {
      type: 'match:hit_confirm';
      targetId: string;
      damage: number;
      isHeadshot: boolean;
      killed: boolean;
      blocked?: boolean;
      fatalErrorTriggered?: boolean;
      fatalHealHp?: number;
      fatalHealShield?: number;
      fatalDamageCutSec?: number;
    }
  | {
      type: 'match:killfeed';
      entry: MpKillFeedEntry;
    }
  | {
      type: 'match:fx';
      fx: MpFxEvent;
    }
  | {
      type: 'match:ended';
      room: MpRoomSnapshot;
      team1Score: number;
      team2Score: number;
      actors: MpNetActorState[];
      duelInfo?: MpDuelInfo;
    };
