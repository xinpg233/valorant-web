// S5 对局内核（一）：回合状态机 —— 购买 → 屏障 → 交战 → 已下包 → 回合结算 → 下一回合 / 换边 / 加时 / 终局
// 纯逻辑模块（不依赖 three.js / DOM），供对局模拟、HUD、音效与 node 脚本测试共用。
import { TIMERS, RULES } from '../data/rules.js?v=277ed842';

const other = (t) => (t === 'team0' ? 'team1' : 'team0');

export function createMatch(opts = {}) {
  const mode = opts.mode || 'unrated';
  const isTdm = mode === 'tdm'; // 死斗：单场 9 分钟 / 先 40 杀，无购买、无爆能器、无换边
  const cfg = {
    mode,
    teamSize: opts.teamSize || 5,
    roundsToWin: opts.roundsToWin ?? (isTdm ? RULES.tdmKills : (mode === 'swift' ? RULES.swiftRoundsToWin : RULES.roundsToWin)),
    half: opts.half ?? (isTdm ? 999 : (mode === 'swift' ? RULES.swiftHalfRounds : RULES.halfRounds)),
    ot: opts.ot ?? (mode === 'competitive'),
    endgame: opts.endgame ?? (!isTdm && mode !== 'competitive'),
    otScore: opts.otScore ?? RULES.overtimeScore,
    buyTime: opts.buyTime ?? (isTdm ? 0 : TIMERS.buy),
    firstBuyTime: opts.firstBuyTime ?? (isTdm ? 0 : (opts.buyTime != null ? opts.buyTime : TIMERS.firstBuy)),
    roundTime: opts.roundTime ?? (isTdm ? RULES.tdmSeconds : TIMERS.round),
    plantTime: opts.plantTime ?? TIMERS.plant,
    spikeTime: opts.spikeTime ?? TIMERS.spike,
    defuseTime: opts.defuseTime ?? TIMERS.defuse,
    defuseHalf: opts.defuseHalf ?? TIMERS.defuseHalf,
    postRound: opts.postRound ?? (isTdm ? RULES.tdmPostRound : TIMERS.postRound),
    otBuyTime: opts.otBuyTime ?? TIMERS.overtimeBuy,
    autoCarry: !!opts.autoCarry, // 仅测试/演示兼容：跳过地面生成直接给首个进攻方（正式对局为 false）
  };

  const listeners = new Map();
  function on(type, fn) { (listeners.get(type) || listeners.set(type, []).get(type)).push(fn); return () => off(type, fn); }
  function off(type, fn) { const a = listeners.get(type); if (!a) return; const i = a.indexOf(fn); if (i >= 0) a.splice(i, 1); }
  function emit(type, payload) {
    log.push({ t: +state.elapsed.toFixed(3), type, ...payload });
    const a = listeners.get(type);
    if (a) for (const fn of a.slice()) fn(payload, state);
    const any = listeners.get('*');
    if (any) for (const fn of any.slice()) fn({ type, payload, state });
  }

  const players = new Map();
  function addPlayer(id, team) {
    players.set(id, { id, team, alive: true, hp: 100, armor: 0 });
    return players.get(id);
  }
  if (opts.players && opts.players.length) {
    for (const p of opts.players) addPlayer(p.id, p.team);
  } else {
    for (let i = 1; i <= cfg.teamSize; i++) { addPlayer('t0_p' + i, 'team0'); addPlayer('t1_p' + i, 'team1'); }
  }

  const state = {
    mode: cfg.mode,
    cfg,
    tdm: isTdm,
    phase: 'idle',            // idle | buy | live | planted | roundEnd | matchEnd
    round: 0,
    timer: 0,
    spikeTimer: 0,
    score: { team0: 0, team1: 0 },
    sides: { team0: 'attack', team1: 'defend' },
    overtime: false,
    endgame: false,
    pendingEndgame: false,
    elapsed: 0,
    lastRound: null,
    pendingWinner: null,
    spike: { state: 'carried', carrierId: null, pos: null, planterId: null, plantedAtRound: 0 },
    defusing: null,            // { playerId, progress }
    defuseKept: 0,             // 松手后保留的半拆进度（≤ 3.5s）
    winner: null,
  };
  const log = [];

  const attackers = () => (state.sides.team0 === 'attack' ? 'team0' : 'team1');
  const defenders = () => other(attackers());
  const aliveOf = (team) => { let n = 0; for (const p of players.values()) if (p.team === team && p.alive) n++; return n; };
  const alivePlayers = (team) => [...players.values()].filter(p => p.team === team && p.alive);

  function resetPlayers() {
    for (const p of players.values()) { p.alive = true; p.hp = 100; }
  }

  function startRound() {
    const isOtRound = state.overtime;
    const isEndgame = state.endgame;
    const nextRoundNo = state.round + 1;
    const isFirstOfHalf = !isOtRound && !isEndgame && (nextRoundNo === 1 || nextRoundNo === cfg.half + 1);
    resetPlayers();
    state.round++;
    state.phase = 'buy';
    // 官方：购买阶段 30 秒；每半场首回合与决胜局（Endgame）为 45 秒
    state.timer = isOtRound ? cfg.otBuyTime : (isEndgame || isFirstOfHalf) ? cfg.firstBuyTime : cfg.buyTime;
    // 官方 Unrated：爆能器生成在进攻方出生点前方地面上，由进攻方走过去拾取（不自动塞给某个队员）
    state.spike = { state: 'ground', carrierId: null, pos: null, planterId: null, plantedAtRound: state.round };
    if (cfg.autoCarry) { const atk = alivePlayers(attackers()); state.spike.state = 'carried'; state.spike.carrierId = atk.length ? atk[0].id : null; }
    state.defusing = null;
    state.defuseKept = 0;
    state.pendingWinner = null;
    state.lastRound = null;
    state.spikeTimer = 0;
    emit('roundStart', { round: state.round, sides: { ...state.sides }, overtime: state.overtime, endgame: state.endgame });
    emit('phase', { phase: 'buy', timer: state.timer, round: state.round });
  }

  function start() {
    state.elapsed = 0;
    state.score = { team0: 0, team1: 0 };
    state.sides = { team0: 'attack', team1: 'defend' };
    state.overtime = false;
    state.endgame = false;
    state.pendingEndgame = false;
    state.winner = null;
    state.round = 0;
    state.phase = 'idle';
    log.length = 0;
    if (isTdm) {
      // 死斗：没有购买阶段/爆能器/换边，开局即交战，击杀直接累计队伍比分
      state.round = 1;
      state.phase = 'live';
      state.timer = cfg.roundTime;
      state.spike = { state: 'none', carrierId: null, pos: null, planterId: null, plantedAtRound: 1 };
      state.defusing = null; state.defuseKept = 0; state.pendingWinner = null; state.lastRound = null; state.spikeTimer = 0;
      emit('roundStart', { round: 1, sides: { ...state.sides }, overtime: false, endgame: false, tdm: true });
      emit('phase', { phase: 'live', timer: state.timer, round: 1 });
      return state;
    }
    startRound();
    return state;
  }

  function forceLive() {
    if (state.phase !== 'buy') return false;
    beginLive();
    return true;
  }

  function beginLive() {
    state.phase = 'live';
    state.timer = cfg.roundTime;
    emit('phase', { phase: 'live', timer: state.timer, round: state.round });
  }

  // ── 下包 / 拆包 ──
  function plant(playerId, pos = null) {
    // 官方 Post-Round：回合后阶段才完成下包的进攻方仍获得下包经济与终极点，但不会再赢得该回合
    const postRound = state.phase === 'roundEnd';
    if (state.phase !== 'live' && !postRound) return false;
    const p = players.get(playerId);
    if (!p || !p.alive || p.team !== attackers()) return false;
    // 官方规则：必须由当前携带爆能器的进攻方队员下包
    if (state.spike.state !== 'carried' || state.spike.carrierId !== playerId) return false;
    state.spike.state = 'planted';
    state.spike.pos = pos ? { ...pos } : (state.spike.pos || { x: 0, y: 0, z: 0 });
    state.spike.planterId = playerId;
    state.spike.plantedAtRound = state.round;
    state.spikeTimer = cfg.spikeTime;
    if (!postRound) {
      state.phase = 'planted';
      state.timer = 0;
      state.defusing = null;
      state.defuseKept = 0;
    }
    emit('spikePlanted', { playerId, pos: state.spike.pos, round: state.round, postRound });
    if (!postRound) emit('phase', { phase: 'planted', timer: state.spikeTimer, round: state.round });
    return true;
  }

  function defuseStart(playerId) {
    if (state.phase !== 'planted' || state.defusing) return false;
    const p = players.get(playerId);
    if (!p || !p.alive || p.team !== defenders()) return false;
    state.defusing = { playerId, progress: state.defuseKept || 0 };
    emit('defuseStart', { playerId, resumeFrom: state.defuseKept || 0 });
    return true;
  }
  function cancelDefuse() {
    if (!state.defusing) return false;
    const kept = Math.min(state.defusing.progress, cfg.defuseHalf);
    const playerId = state.defusing.playerId;
    state.defusing = null;
    state.defuseKept = kept;
    emit('defuseCancel', { playerId, kept });
    return true;
  }
  function defuseProgress() { return state.defusing ? state.defusing.progress : 0; }

  // ── 击杀 / 淘汰 ──
  function kill(playerId, info = {}) {
    if (isTdm) {
      if (state.phase !== 'live') return false;
      const p = players.get(playerId);
      if (!p || !p.alive) return false;
      p.alive = false; p.hp = 0;
      emit('playerKilled', { playerId, team: p.team, ...info, phase: state.phase });
      const kp = info.killerId ? players.get(info.killerId) : null;
      if (kp && kp.team !== p.team) {
        state.score[kp.team]++;
        if (state.score[kp.team] >= cfg.roundsToWin) endRound(kp.team, 'kills');
      }
      return true;
    }
    if (state.phase !== 'live' && state.phase !== 'planted') return false;
    const p = players.get(playerId);
    if (!p || !p.alive) return false;
    p.alive = false;
    p.hp = 0;
    emit('playerKilled', { playerId, team: p.team, ...info, phase: state.phase });
    if (state.spike.carrierId === playerId && state.spike.state === 'carried') {
      state.spike.state = 'dropped';
      state.spike.carrierId = null;
      emit('spikeDropped', { playerId, pos: info.pos || null });
    }
    // 拆包者阵亡：立即中断拆包并保留半拆进度（3.5s 检查点）
    if (state.defusing && state.defusing.playerId === playerId) {
      const kept = Math.min(state.defusing.progress, cfg.defuseHalf);
      state.defusing = null;
      state.defuseKept = kept;
      emit('defuseCancel', { playerId, kept, reason: 'death' });
    }
    checkElimination();
    return true;
  }

  function pickUpSpike(playerId) {
    // 购买阶段也可在己方出生区拾取爆能器；回合阶段可捡起地面/掉落的爆能器
    if (state.phase !== 'live' && state.phase !== 'buy') return false;
    if (state.spike.state !== 'dropped' && state.spike.state !== 'ground') return false;
    const p = players.get(playerId);
    if (!p || !p.alive || p.team !== attackers()) return false;
    state.spike.state = 'carried';
    state.spike.carrierId = playerId;
    emit('spikePickedUp', { playerId });
    return true;
  }

  function checkElimination() {
    if (isTdm) return;
    if (state.phase !== 'live' && state.phase !== 'planted') return;
    const aA = aliveOf(attackers()), dA = aliveOf(defenders());
    if (state.phase === 'live') {
      if (dA === 0) endRound(attackers(), 'elimination');
      else if (aA === 0) endRound(defenders(), 'elimination');
    } else {
      // 已下包：防守方全灭 → 进攻方直接获胜；进攻方全灭则等待拆包 / 引爆
      if (dA === 0) endRound(attackers(), 'elimination');
    }
  }

  // ── 回合结束 / 结算 ──
  function endRound(winnerTeam, reason) {
    if (state.phase === 'roundEnd' || state.phase === 'matchEnd' || state.phase === 'idle') return;
    if (isTdm) {
      // 死斗：比分就是击杀数（不额外 +1），达到 40 杀或 9 分钟时间到即结束
      state.phase = 'roundEnd';
      state.timer = cfg.postRound;
      state.lastRound = { round: 1, winner: winnerTeam, reason, score: { ...state.score } };
      state.pendingWinner = winnerTeam;
      emit('roundEnd', { round: 1, winner: winnerTeam, reason, score: { ...state.score }, overtime: false, endgame: false, tdm: true });
      emit('phase', { phase: 'roundEnd', timer: state.timer, round: 1 });
      return;
    }
    state.phase = 'roundEnd';
    state.timer = cfg.postRound;
    state.score[winnerTeam]++;
    state.lastRound = { round: state.round, winner: winnerTeam, reason, score: { ...state.score } };
    if (state.defusing) state.defusing = null;
    emit('roundEnd', { round: state.round, winner: winnerTeam, reason, score: { ...state.score }, overtime: state.overtime, endgame: state.endgame });

    const [s0, s1] = [state.score.team0, state.score.team1];
    // 竞技模式：12-12 进入加时（Overtime，每回合换边、净胜 2 分）
    const isOtTrigger = cfg.ot && !state.overtime && !state.endgame && s0 >= cfg.otScore && s1 >= cfg.otScore;
    if (isOtTrigger) { state.overtime = true; emit('overtime', { score: { ...state.score } }); }
    // 普通 / 极速模式：12-12 / 4-4 不进入加时，而是单回合决胜局（Endgame / Sudden Death），保持下半场阵营，每人 5000
    if (cfg.endgame && !cfg.ot && !state.overtime && !state.endgame) {
      const tieAt = cfg.half;
      if (s0 >= tieAt && s1 >= tieAt && s0 === s1) {
        state.pendingEndgame = true;
        emit('endgame', { score: { ...state.score }, round: state.round });
      }
    }

    let winNow;
    const maxS = Math.max(s0, s1), diff = Math.abs(s0 - s1);
    if (state.endgame) winNow = true; // 决胜局胜者直接赢下整场比赛
    else if (state.overtime) winNow = diff >= 2 && maxS >= cfg.roundsToWin;
    else winNow = maxS >= cfg.roundsToWin;
    if (winNow) {
      state.pendingWinner = s0 > s1 ? 'team0' : 'team1';
      emit('matchPoint', { winner: state.pendingWinner, score: { ...state.score } });
    }
    emit('phase', { phase: 'roundEnd', timer: state.timer, round: state.round });
  }

  function nextRound() {
    const prev = state.round;
    // 换边：半场（第 half 回合结束后）或加时每回合结束后
    if (state.pendingWinner) {
      state.phase = 'matchEnd';
      state.winner = state.pendingWinner;
      state.timer = 0;
      emit('matchEnd', { winner: state.winner, score: { ...state.score }, rounds: state.round, overtime: state.overtime, endgame: state.endgame });
      emit('phase', { phase: 'matchEnd', timer: 0, round: state.round });
      return;
    }
    // 决胜局：保持下半场阵营不换边，开启 45s 购买 + 每人 5000
    if (state.pendingEndgame) {
      state.pendingEndgame = false;
      state.endgame = true;
      emit('endgameStart', { round: state.round + 1, sides: { ...state.sides } });
      startRound();
      return;
    }
    const swap = state.overtime ? true : (prev === cfg.half && !state.endgame);
    if (swap) {
      state.sides = { team0: state.sides.team1, team1: state.sides.team0 };
      emit('sideSwitch', { round: prev + 1, sides: { ...state.sides }, overtime: state.overtime });
    }
    startRound();
  }

  function tick(dt) {
    if (state.phase === 'idle' || state.phase === 'matchEnd') return state;
    state.elapsed += dt;
    if (state.phase === 'buy') {
      state.timer -= dt;
      if (state.timer <= 1e-9) beginLive();
    } else if (state.phase === 'live') {
      state.timer -= dt;
      if (state.timer <= 1e-9) {
        state.timer = 0;
        if (isTdm) endRound(state.score.team0 >= state.score.team1 ? 'team0' : 'team1', 'timeout');
        else endRound(defenders(), 'timeout');
      }
    } else if (state.phase === 'planted') {
      state.spikeTimer -= dt;
      if (state.defusing) {
        state.defusing.progress += dt;
        const need = cfg.defuseTime;
        if (state.defusing.progress >= need - 1e-9) {
          const pid = state.defusing.playerId;
          state.spike.state = 'defused';
          state.spikeTimer = 0;
          emit('spikeDefused', { playerId: pid, progress: state.defusing.progress });
          endRound(defenders(), 'defuse');
          return state;
        }
      }
      if (state.spikeTimer <= 1e-9) {
        state.spikeTimer = 0;
        state.spike.state = 'detonated';
        emit('spikeDetonated', { round: state.round, pos: state.spike.pos });
        endRound(attackers(), 'detonation');
      }
    } else if (state.phase === 'roundEnd') {
      state.timer -= dt;
      if (state.timer <= 1e-9) nextRound();
    }
    return state;
  }

  // HUD / 测试快照
  function snapshot() {
    return {
      phase: state.phase, round: state.round, timer: state.timer, spikeTimer: state.spikeTimer,
      score: { ...state.score }, sides: { ...state.sides }, overtime: state.overtime, endgame: state.endgame, pendingEndgame: state.pendingEndgame,
      alive: { team0: aliveOf('team0'), team1: aliveOf('team1') },
      attackersAlive: aliveOf(attackers()), defendersAlive: aliveOf(defenders()),
      attackTeam: attackers(), defendTeam: defenders(),
      spike: { ...state.spike, pos: state.spike.pos ? { ...state.spike.pos } : null },
      defuse: state.defusing ? { ...state.defusing } : null,
      winner: state.winner, lastRound: state.lastRound,
    };
  }

  return {
    state, cfg, players, log,
    start, tick, forceLive, plant, defuseStart, cancelDefuse, defuseProgress, kill, pickUpSpike,
    on, off, snapshot,
    get attackers() { return attackers(); }, get defenders() { return defenders(); },
    aliveOf, alivePlayers,
    // 测试辅助
    _endRound: endRound,
  };
}