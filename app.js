(() => {
  'use strict';

  const STORAGE_KEY = 'flipcourt_state_v1';
  const ROSTER_KEY = 'flipcourt_roster_v1';
  const STATS_KEY = 'flipcourt_stats_v1';

  const TEAM_COLORS = [
    { id: 'blue', name: 'Blue', hex: '#1d63ff', dark: '#0f3da8', ink: '#ffffff', aliases: ['blue', 'blew', 'blu', 'boo'] },
    { id: 'red', name: 'Red', hex: '#e63946', dark: '#9e1c28', ink: '#ffffff', aliases: ['red', 'read', 'rad', 'fred'] },
    { id: 'green', name: 'Green', hex: '#1ca849', dark: '#0f6b2d', ink: '#ffffff', aliases: ['green', 'grin', 'bean'] },
    { id: 'orange', name: 'Orange', hex: '#f47b20', dark: '#b34f08', ink: '#ffffff', aliases: ['orange'] },
    { id: 'purple', name: 'Purple', hex: '#7c4dff', dark: '#4a23b8', ink: '#ffffff', aliases: ['purple', 'violet', 'lavender'] },
    { id: 'yellow', name: 'Yellow', hex: '#f5c518', dark: '#b58d00', ink: '#111318', aliases: ['yellow', 'gold', 'jello'] },
    { id: 'teal', name: 'Teal', hex: '#0ea5a4', dark: '#086867', ink: '#ffffff', aliases: ['teal', 'till', 'cyan', 'aqua', 'steel'] },
    { id: 'pink', name: 'Pink', hex: '#e84393', dark: '#a61c60', ink: '#ffffff', aliases: ['pink', 'rose', 'magenta'] },
    { id: 'black', name: 'Black', hex: '#232833', dark: '#0d1016', ink: '#f5f7fb', aliases: ['black', 'dark', 'charcoal'] },
    { id: 'white', name: 'White', hex: '#f0f3f8', dark: '#b7c1d1', ink: '#111318', aliases: ['white', 'silver', 'light', 'cream'] }
  ];

  const DEFAULT_STATE = {
    playMode: 'doubles', // 'singles' | 'doubles'
    targetScore: 11,     // 11 | 15
    winByTwo: true,
    sideOutMode: false,
    minusPosition: 'right', // 'left' | 'right' in portrait mode
    scoreAnimation: 'flip', // 'flip' | 'dissolve'
    speakScore: true,
    clickSound: true,
    requireWakeWord: false,
    swapped: false,      // false: slot0=team0, slot1=team1; true: swapped
    teams: [
      { colorId: 'blue', players: ['Player 1', 'Player 2'], score: 0 },
      { colorId: 'red', players: ['Player 3', 'Player 4'], score: 0 }
    ],
    servingTeam: 0,
    lastScoringTeam: null,
    serverNum: 2, // pickleball starts 0-0-2 in doubles
    timerSeconds: 0,
    timerRunning: false,
    timerPaused: false,
    gameOver: false,
    winnerTeam: null,
    currentGameStatsRecorded: false,
    lastGameRecordId: null
  };

  let state = loadState();
  let roster = loadRoster();
  let stats = loadStats();
  let history = [];
  let timerInterval = null;
  let audioCtx = null;
  let wakeLock = null;
  let activePickTarget = null; // { teamIndex, playerIndex }

  // Voice state
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition || null;
  let recognition = null;
  let voiceActive = false;
  let voiceRestartTimer = null;
  let lastVoiceTriggerAt = 0;
  let lastVoiceCommandKey = '';
  let speakingUntil = 0;
  const consumedTokensByResult = new Map();
  let hudResetTimer = null;
  const flipTimers = [null, null];

  // DOM References
  const el = {
    announcer: document.getElementById('announcer'),
    scoreboard: document.querySelector('.scoreboard'),
    formatBadge: document.getElementById('formatBadge'),
    statsBtn: document.getElementById('statsBtn'),
    timerBtn: document.getElementById('timerBtn'),
    timerValue: document.getElementById('timerValue'),
    serverCallout: document.getElementById('serverCallout'),
    voiceHud: document.getElementById('voiceHud'),
    voiceHudText: document.getElementById('voiceHudText'),
    undoBtn: document.getElementById('undoBtn'),
    swapBtn: document.getElementById('swapBtn'),
    voiceBtn: document.getElementById('voiceBtn'),
    voiceBtnLabel: document.getElementById('voiceBtnLabel'),
    resetBtn: document.getElementById('resetBtn'),
    settingsBtn: document.getElementById('settingsBtn'),
    settingsDialog: document.getElementById('settingsDialog'),
    rosterDialog: document.getElementById('rosterDialog'),
    resetDialog: document.getElementById('resetDialog'),
    statsDialog: document.getElementById('statsDialog'),
    clearStatsDialog: document.getElementById('clearStatsDialog'),
    startupStatsDialog: document.getElementById('startupStatsDialog'),
    startupStatsCopy: document.getElementById('startupStatsCopy'),
    winnerDialog: document.getElementById('winnerDialog'),
    teamConfigContainer: document.getElementById('teamConfigContainer'),
    shuffleTeamsBtn: document.getElementById('shuffleTeamsBtn'),
    winByTwoToggle: document.getElementById('winByTwoToggle'),
    sideOutToggle: document.getElementById('sideOutToggle'),
    speakScoreToggle: document.getElementById('speakScoreToggle'),
    clickSoundToggle: document.getElementById('clickSoundToggle'),
    wakeWordToggle: document.getElementById('wakeWordToggle'),
    voiceTestInput: document.getElementById('voiceTestInput'),
    voiceTestBtn: document.getElementById('voiceTestBtn'),
    voiceSupportNote: document.getElementById('voiceSupportNote'),
    rosterCount: document.getElementById('rosterCount'),
    savedRosterList: document.getElementById('savedRosterList'),
    openContactsBtn: document.getElementById('openContactsBtn'),
    openWhatsAppBtn: document.getElementById('openWhatsAppBtn'),
    openStatsFromSettingsBtn: document.getElementById('openStatsFromSettingsBtn'),
    vcfFileInput: document.getElementById('vcfFileInput'),
    waFileInput: document.getElementById('waFileInput'),
    rosterTitle: document.getElementById('rosterTitle'),
    pickerContactsApiBtn: document.getElementById('pickerContactsApiBtn'),
    pickerVcfBtn: document.getElementById('pickerVcfBtn'),
    pickerWaToggleBtn: document.getElementById('pickerWaToggleBtn'),
    waImportPanel: document.getElementById('waImportPanel'),
    waTextArea: document.getElementById('waTextArea'),
    waUploadTxtBtn: document.getElementById('waUploadTxtBtn'),
    waParseBtn: document.getElementById('waParseBtn'),
    manualPlayerInput: document.getElementById('manualPlayerInput'),
    manualAddBtn: document.getElementById('manualAddBtn'),
    pickerStatus: document.getElementById('pickerStatus'),
    pickerRosterList: document.getElementById('pickerRosterList'),
    statsSummaryCards: document.getElementById('statsSummaryCards'),
    playerStatsContainer: document.getElementById('playerStatsContainer'),
    teamStatsContainer: document.getElementById('teamStatsContainer'),
    recentGamesList: document.getElementById('recentGamesList'),
    clearStatsBtn: document.getElementById('clearStatsBtn'),
    winnerTitle: document.getElementById('winnerTitle'),
    winnerScore: document.getElementById('winnerScore'),
    winnerMeta: document.getElementById('winnerMeta'),
    winnerGamesPlayed: document.getElementById('winnerGamesPlayed'),
    winnerRematchBtn: document.getElementById('winnerRematchBtn'),
    winnerNewBtn: document.getElementById('winnerNewBtn'),
    winnerViewStatsBtn: document.getElementById('winnerViewStatsBtn'),
    winnerUndoBtn: document.getElementById('winnerUndoBtn')
  };

  function getColor(colorId) {
    return TEAM_COLORS.find((c) => c.id === colorId) || TEAM_COLORS[0];
  }

  function cloneState(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return cloneState(DEFAULT_STATE);
      const parsed = JSON.parse(raw);
      const loaded = {
        ...cloneState(DEFAULT_STATE),
        ...parsed,
        teams: [
          { ...DEFAULT_STATE.teams[0], ...(parsed.teams?.[0] || {}) },
          { ...DEFAULT_STATE.teams[1], ...(parsed.teams?.[1] || {}) }
        ]
      };
      // Enforce distinct team colors
      if (loaded.teams[0].colorId === loaded.teams[1].colorId) {
        const alt = TEAM_COLORS.find((c) => c.id !== loaded.teams[0].colorId);
        if (alt) loaded.teams[1].colorId = alt.id;
      }
      return loaded;
    } catch {
      return cloneState(DEFAULT_STATE);
    }
  }

  function loadStats() {
    try {
      const raw = localStorage.getItem(STATS_KEY);
      if (!raw) return { games: [], teams: {}, players: {} };
      const parsed = JSON.parse(raw);
      return {
        games: Array.isArray(parsed.games) ? parsed.games : [],
        teams: parsed.teams && typeof parsed.teams === 'object' ? parsed.teams : {},
        players: parsed.players && typeof parsed.players === 'object' ? parsed.players : {}
      };
    } catch {
      return { games: [], teams: {}, players: {} };
    }
  }

  function saveStats() {
    try {
      localStorage.setItem(STATS_KEY, JSON.stringify(stats));
    } catch {
      // Ignore storage quota issues
    }
  }

  function getActiveTeamPlayers(teamIdx) {
    const count = state.playMode === 'singles' ? 1 : 2;
    const team = state.teams[teamIdx];
    const list = [];
    for (let i = 0; i < count; i++) {
      const fallback = `Player ${teamIdx * 2 + i + 1}`;
      list.push(cleanPlayerName(team.players[i] || fallback) || fallback);
    }
    return list;
  }

  function recordGameStats(winnerTeamIdx) {
    if (state.currentGameStatsRecorded) return null;
    const t0Color = getColor(state.teams[0].colorId);
    const t1Color = getColor(state.teams[1].colorId);
    const t0Players = getActiveTeamPlayers(0);
    const t1Players = getActiveTeamPlayers(1);
    const s0 = state.teams[0].score;
    const s1 = state.teams[1].score;
    const recordId = `g_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    const record = {
      id: recordId,
      timestamp: Date.now(),
      playMode: state.playMode,
      targetScore: state.targetScore,
      durationSec: state.timerSeconds,
      winnerTeam: winnerTeamIdx,
      teams: [
        { colorId: t0Color.id, name: t0Color.name, players: t0Players, score: s0, won: winnerTeamIdx === 0 },
        { colorId: t1Color.id, name: t1Color.name, players: t1Players, score: s1, won: winnerTeamIdx === 1 }
      ]
    };

    // Update cumulative team stats (by color)
    record.teams.forEach((teamRec, idx) => {
      const oppRec = record.teams[idx === 0 ? 1 : 0];
      if (!stats.teams[teamRec.colorId]) {
        stats.teams[teamRec.colorId] = {
          colorId: teamRec.colorId,
          name: teamRec.name,
          games: 0,
          wins: 0,
          losses: 0,
          pointsFor: 0,
          pointsAgainst: 0
        };
      }
      const ts = stats.teams[teamRec.colorId];
      ts.name = teamRec.name;
      ts.games += 1;
      if (teamRec.won) ts.wins += 1;
      else ts.losses += 1;
      ts.pointsFor += teamRec.score;
      ts.pointsAgainst += oppRec.score;

      // Update cumulative player stats (by normalized player name)
      teamRec.players.forEach((playerName) => {
        const key = playerName.toLowerCase();
        if (!stats.players[key]) {
          stats.players[key] = {
            name: playerName,
            games: 0,
            wins: 0,
            losses: 0,
            pointsFor: 0,
            pointsAgainst: 0
          };
        }
        const ps = stats.players[key];
        ps.name = playerName;
        ps.games += 1;
        if (teamRec.won) ps.wins += 1;
        else ps.losses += 1;
        ps.pointsFor += teamRec.score;
        ps.pointsAgainst += oppRec.score;
      });
    });

    stats.games.unshift(record);
    if (stats.games.length > 50) stats.games.length = 50;
    state.currentGameStatsRecorded = true;
    state.lastGameRecordId = recordId;
    saveStats();
    return record;
  }

  function revertLastGameStats() {
    if (!state.currentGameStatsRecorded || !state.lastGameRecordId) return;
    const idx = stats.games.findIndex((g) => g.id === state.lastGameRecordId);
    if (idx === -1) {
      state.currentGameStatsRecorded = false;
      state.lastGameRecordId = null;
      return;
    }
    const record = stats.games.splice(idx, 1)[0];
    record.teams.forEach((teamRec, tIdx) => {
      const oppRec = record.teams[tIdx === 0 ? 1 : 0];
      const ts = stats.teams[teamRec.colorId];
      if (ts) {
        ts.games = Math.max(0, ts.games - 1);
        if (teamRec.won) ts.wins = Math.max(0, ts.wins - 1);
        else ts.losses = Math.max(0, ts.losses - 1);
        ts.pointsFor = Math.max(0, ts.pointsFor - teamRec.score);
        ts.pointsAgainst = Math.max(0, ts.pointsAgainst - oppRec.score);
        if (ts.games === 0) delete stats.teams[teamRec.colorId];
      }
      teamRec.players.forEach((playerName) => {
        const key = playerName.toLowerCase();
        const ps = stats.players[key];
        if (ps) {
          ps.games = Math.max(0, ps.games - 1);
          if (teamRec.won) ps.wins = Math.max(0, ps.wins - 1);
          else ps.losses = Math.max(0, ps.losses - 1);
          ps.pointsFor = Math.max(0, ps.pointsFor - teamRec.score);
          ps.pointsAgainst = Math.max(0, ps.pointsAgainst - oppRec.score);
          if (ps.games === 0) delete stats.players[key];
        }
      });
    });
    state.currentGameStatsRecorded = false;
    state.lastGameRecordId = null;
    saveStats();
  }

  function getMatchPlayerGamesList() {
    const names = [...getActiveTeamPlayers(0), ...getActiveTeamPlayers(1)];
    return names.map((name) => {
      const ps = stats.players[name.toLowerCase()];
      return { name, games: ps ? ps.games : 0 };
    });
  }

  function renderStatsDialog() {
    const totalGames = stats.games.length;
    const totalPoints = stats.games.reduce((sum, g) => sum + g.teams[0].score + g.teams[1].score, 0);
    const totalPlayers = Object.keys(stats.players).length;

    el.statsSummaryCards.innerHTML = '';
    [
      { label: 'Games', value: totalGames },
      { label: 'Points', value: totalPoints },
      { label: 'Players', value: totalPlayers }
    ].forEach((item) => {
      const card = document.createElement('div');
      card.className = 'stat-summary-card';
      const val = document.createElement('span');
      val.className = 'stat-summary-value';
      val.textContent = String(item.value);
      const lbl = document.createElement('span');
      lbl.className = 'stat-summary-label';
      lbl.textContent = item.label;
      card.append(val, lbl);
      el.statsSummaryCards.appendChild(card);
    });

    // Players table
    const playerRows = Object.values(stats.players).sort((a, b) => {
      if (b.wins !== a.wins) return b.wins - a.wins;
      if (b.games !== a.games) return b.games - a.games;
      return a.name.localeCompare(b.name);
    });
    renderStatsTable(el.playerStatsContainer, 'Player', playerRows, false, 'No completed games yet. Finish a game to track player stats.');

    // Teams table
    const teamRows = Object.values(stats.teams).sort((a, b) => {
      if (b.wins !== a.wins) return b.wins - a.wins;
      if (b.games !== a.games) return b.games - a.games;
      return a.name.localeCompare(b.name);
    });
    renderStatsTable(el.teamStatsContainer, 'Team', teamRows, true, 'No completed games yet. Finish a game to track team stats.');

    // Recent games
    el.recentGamesList.innerHTML = '';
    if (stats.games.length === 0) {
      const li = document.createElement('li');
      li.className = 'stats-empty';
      li.textContent = 'Finished games will appear here.';
      el.recentGamesList.appendChild(li);
      return;
    }

    stats.games.slice(0, 12).forEach((game) => {
      const li = document.createElement('li');
      li.className = 'recent-game-item';
      const info = document.createElement('div');
      info.className = 'recent-game-info';

      const matchup = document.createElement('span');
      matchup.className = 'recent-game-matchup';
      const winner = game.teams[game.winnerTeam];
      const loser = game.teams[game.winnerTeam === 0 ? 1 : 0];
      matchup.textContent = `${winner.name} def. ${loser.name}`;

      const meta = document.createElement('span');
      meta.className = 'recent-game-meta';
      const dateStr = new Date(game.timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      const modeStr = game.playMode === 'singles' ? 'Singles' : 'Doubles';
      meta.textContent = `${dateStr} · ${modeStr} · ${winner.players.join(' & ')} vs ${loser.players.join(' & ')}`;

      info.append(matchup, meta);

      const scoreEl = document.createElement('span');
      scoreEl.className = 'recent-game-score';
      scoreEl.textContent = `${winner.score}–${loser.score}`;

      li.append(info, scoreEl);
      el.recentGamesList.appendChild(li);
    });
  }

  function renderStatsTable(container, firstHeader, rows, isTeam, emptyText) {
    container.innerHTML = '';
    if (rows.length === 0) {
      const p = document.createElement('p');
      p.className = 'stats-empty';
      p.textContent = emptyText;
      container.appendChild(p);
      return;
    }

    const table = document.createElement('table');
    table.className = 'stats-table';
    const thead = document.createElement('thead');
    const headRow = document.createElement('tr');
    [firstHeader, 'G', 'W', 'L', 'Win%', 'PF–PA'].forEach((label) => {
      const th = document.createElement('th');
      th.scope = 'col';
      th.textContent = label;
      headRow.appendChild(th);
    });
    thead.appendChild(headRow);
    table.appendChild(thead);

    const tbody = document.createElement('tbody');
    rows.forEach((row) => {
      const tr = document.createElement('tr');

      const nameTd = document.createElement('td');
      if (isTeam) {
        const wrap = document.createElement('span');
        wrap.className = 'stats-team-cell';
        const dot = document.createElement('span');
        dot.className = 'dot-chip';
        dot.style.background = getColor(row.colorId).hex;
        dot.setAttribute('aria-hidden', 'true');
        const txt = document.createElement('span');
        txt.textContent = row.name;
        wrap.append(dot, txt);
        nameTd.appendChild(wrap);
      } else {
        nameTd.textContent = row.name;
      }

      const winPct = row.games > 0 ? Math.round((row.wins / row.games) * 100) : 0;
      [
        nameTd,
        String(row.games),
        String(row.wins),
        String(row.losses),
        `${winPct}%`,
        `${row.pointsFor}–${row.pointsAgainst}`
      ].forEach((cellVal, idx) => {
        if (idx === 0) {
          tr.appendChild(cellVal);
          return;
        }
        const td = document.createElement('td');
        td.textContent = cellVal;
        tr.appendChild(td);
      });

      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    container.appendChild(table);
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota issues in private browsing
    }
  }

  function loadRoster() {
    try {
      const raw = localStorage.getItem(ROSTER_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveRoster() {
    try {
      localStorage.setItem(ROSTER_KEY, JSON.stringify(roster));
    } catch {
      // Ignore storage quota issues
    }
  }

  function addRosterEntries(names, source) {
    const existing = new Set(roster.map((r) => r.name.toLowerCase()));
    let added = 0;
    for (const rawName of names) {
      const clean = cleanPlayerName(rawName);
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (existing.has(key)) continue;
      existing.add(key);
      roster.push({ name: clean, source });
      added++;
    }
    if (added > 0) saveRoster();
    return added;
  }

  function cleanPlayerName(name) {
    return String(name || '')
      .replace(/^~+\s*/, '')
      .replace(/[\u200e\u200f\u202a-\u202e]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 32);
  }

  function slotToTeamIndex(slot) {
    return state.swapped ? (slot === 0 ? 1 : 0) : slot;
  }

  function teamIndexToSlot(teamIdx) {
    return state.swapped ? (teamIdx === 0 ? 1 : 0) : teamIdx;
  }

  function formatTime(totalSec) {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  function getPlayersLabel(team) {
    if (state.playMode === 'singles') {
      return team.players[0] || 'Player';
    }
    const p1 = team.players[0] || 'Player 1';
    const p2 = team.players[1] || 'Player 2';
    return `${p1} & ${p2}`;
  }

  function isGamePoint(teamIdx) {
    if (state.gameOver) return false;
    const score = state.teams[teamIdx].score;
    const opp = state.teams[teamIdx === 0 ? 1 : 0].score;
    if (state.winByTwo) {
      return score >= state.targetScore - 1 && score >= opp + 1;
    }
    return score === state.targetScore - 1;
  }

  function hasWon(teamIdx) {
    const score = state.teams[teamIdx].score;
    const opp = state.teams[teamIdx === 0 ? 1 : 0].score;
    if (score < state.targetScore) return false;
    return state.winByTwo ? score - opp >= 2 : true;
  }

  function announce(msg) {
    el.announcer.textContent = '';
    requestAnimationFrame(() => {
      el.announcer.textContent = msg;
    });
  }

  // Synthesized mechanical split-flap click
  function playFlipSound(direction = 'up') {
    if (!state.clickSound) return;
    try {
      if (!audioCtx) {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) return;
        audioCtx = new AudioContextClass();
      }
      if (audioCtx.state === 'suspended') {
        audioCtx.resume();
      }
      const now = audioCtx.currentTime;
      // Short filtered noise burst mimics a plastic flip card snap
      const bufSize = Math.floor(audioCtx.sampleRate * 0.045);
      const buffer = audioCtx.createBuffer(1, bufSize, audioCtx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSize * 0.25));
      }
      const noise = audioCtx.createBufferSource();
      noise.buffer = buffer;

      const filter = audioCtx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = direction === 'up' ? 1450 : 920;
      filter.Q.value = 1.6;

      const gain = audioCtx.createGain();
      gain.gain.setValueAtTime(0.28, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(audioCtx.destination);
      noise.start(now);

      // Subtle second tap for bottom flap landing
      if (direction === 'up') {
        const osc = audioCtx.createOscillator();
        const oGain = audioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(220, now + 0.04);
        osc.frequency.exponentialRampToValueAtTime(90, now + 0.09);
        oGain.gain.setValueAtTime(0.11, now + 0.04);
        oGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
        osc.connect(oGain);
        oGain.connect(audioCtx.destination);
        osc.start(now + 0.04);
        osc.stop(now + 0.1);
      }
    } catch {
      // Ignore audio errors when muted or restricted
    }
  }

  function speakText(text) {
    if (!state.speakScore || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = 1.06;
      utter.pitch = 1.0;
      utter.volume = 1.0;
      // Mute voice trigger matching while speaking (plus brief tail) to avoid speaker self-echo
      const estMs = Math.min(8000, Math.max(1500, text.length * 75));
      speakingUntil = Math.max(speakingUntil, Date.now() + estMs);
      utter.onstart = () => {
        speakingUntil = Math.max(speakingUntil, Date.now() + estMs);
      };
      utter.onend = () => {
        speakingUntil = Date.now() + 650;
      };
      utter.onerror = () => {
        speakingUntil = Date.now() + 300;
      };
      window.speechSynthesis.speak(utter);
    } catch {
      // Speech synthesis unavailable
    }
  }

  function triggerHaptic(pattern = 18) {
    if (typeof navigator.vibrate === 'function') {
      try { navigator.vibrate(pattern); } catch {}
    }
  }

  async function requestWakeLock() {
    if (!('wakeLock' in navigator)) return;
    try {
      if (!wakeLock && document.visibilityState === 'visible') {
        wakeLock = await navigator.wakeLock.request('screen');
        wakeLock.addEventListener('release', () => { wakeLock = null; });
      }
    } catch {
      // Wake lock unsupported or denied
    }
  }

  // Flip Card & Dissolve Animation Controller
  function setCardInstant(slot, value) {
    const str = String(value);
    const card = document.getElementById(`flipCard${slot}`);
    card.classList.remove('is-flipping', 'is-flipping-reverse', 'is-dissolving-out', 'is-dissolving-in');
    document.getElementById(`digit${slot}Top`).textContent = str;
    document.getElementById(`digit${slot}Bottom`).textContent = str;
    document.getElementById(`digit${slot}FlapTop`).textContent = str;
    document.getElementById(`digit${slot}FlapBottom`).textContent = str;
  }

  function animateCardFlip(slot, prevVal, nextVal) {
    if (prevVal === nextVal) {
      setCardInstant(slot, nextVal);
      return;
    }
    const card = document.getElementById(`flipCard${slot}`);
    const topEl = document.getElementById(`digit${slot}Top`);
    const bottomEl = document.getElementById(`digit${slot}Bottom`);
    const flapTopEl = document.getElementById(`digit${slot}FlapTop`);
    const flapBottomEl = document.getElementById(`digit${slot}FlapBottom`);

    if (flipTimers[slot]) {
      clearTimeout(flipTimers[slot]);
      flipTimers[slot] = null;
    }

    const prevStr = String(prevVal);
    const nextStr = String(nextVal);
    const isUp = nextVal > prevVal;

    card.classList.remove('is-flipping', 'is-flipping-reverse', 'is-dissolving-out', 'is-dissolving-in');
    void card.offsetWidth; // restart keyframes cleanly

    if (state.scoreAnimation === 'dissolve') {
      // Phase 1: old number dissolves out cleanly before the new number appears
      topEl.textContent = prevStr;
      bottomEl.textContent = prevStr;
      flapTopEl.textContent = prevStr;
      flapBottomEl.textContent = prevStr;
      card.classList.add('is-dissolving-out');
      flipTimers[slot] = setTimeout(() => {
        // Phase 2: swap to new number and dissolve it in
        topEl.textContent = nextStr;
        bottomEl.textContent = nextStr;
        flapTopEl.textContent = nextStr;
        flapBottomEl.textContent = nextStr;
        card.classList.remove('is-dissolving-out');
        void card.offsetWidth;
        card.classList.add('is-dissolving-in');
        flipTimers[slot] = setTimeout(() => setCardInstant(slot, nextVal), 340);
      }, 260);
      return;
    }

    if (isUp) {
      topEl.textContent = nextStr;
      bottomEl.textContent = prevStr;
      flapTopEl.textContent = prevStr;
      flapBottomEl.textContent = nextStr;
      card.classList.add('is-flipping');
      flipTimers[slot] = setTimeout(() => setCardInstant(slot, nextVal), 610);
    } else {
      topEl.textContent = prevStr;
      bottomEl.textContent = nextStr;
      flapBottomEl.textContent = prevStr;
      flapTopEl.textContent = nextStr;
      card.classList.add('is-flipping-reverse');
      flipTimers[slot] = setTimeout(() => setCardInstant(slot, nextVal), 530);
    }
  }

  function flashPanel(slot) {
    const panel = document.getElementById(`panelSlot${slot}`);
    panel.dataset.flash = 'true';
    setTimeout(() => { delete panel.dataset.flash; }, 380);
  }

  // Timer Management
  function syncTimerInterval() {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
    if (state.timerRunning && !state.timerPaused && !state.gameOver) {
      timerInterval = setInterval(() => {
        state.timerSeconds++;
        el.timerValue.textContent = formatTime(state.timerSeconds);
        saveState();
      }, 1000);
    }
    el.timerValue.textContent = formatTime(state.timerSeconds);
    el.timerBtn.dataset.running = String(state.timerRunning && !state.gameOver);
    el.timerBtn.dataset.paused = String(state.timerPaused);
  }

  // Core Rendering
  function clearAllStats() {
    stats = { games: [], teams: {}, players: {} };
    state.currentGameStatsRecorded = false;
    state.lastGameRecordId = null;
    saveStats();
    saveState();
    if (el.statsDialog.open) renderStatsDialog();
    announce('All statistics cleared.');
  }

  function renderScoreboard(prevScoresByTeam = null) {
    const modeLabel = state.playMode === 'singles' ? 'Singles' : 'Doubles';
    el.formatBadge.textContent = `${modeLabel} · To ${state.targetScore}`;
    el.scoreboard.dataset.minusPos = state.minusPosition === 'left' ? 'left' : 'right';

    for (let slot = 0; slot < 2; slot++) {
      const teamIdx = slotToTeamIndex(slot);
      const team = state.teams[teamIdx];
      const color = getColor(team.colorId);
      const panel = document.getElementById(`panelSlot${slot}`);

      panel.style.setProperty('--team-color', color.hex);
      panel.style.setProperty('--team-dark', color.dark);
      panel.style.setProperty('--team-ink', color.ink);
      panel.style.setProperty('--team-glow', `${color.hex}66`);
      panel.setAttribute('aria-label', `${color.name} team`);

      document.getElementById(`colorName${slot}`).textContent = color.name;
      document.getElementById(`players${slot}`).textContent = getPlayersLabel(team);
      document.getElementById(`hintWord${slot}`).textContent = color.name;

      const scoreBtn = document.getElementById(`scoreBtn${slot}`);
      scoreBtn.setAttribute(
        'aria-label',
        `${color.name} team score ${team.score}. Tap to add 1 point.`
      );
      const minusBtn = panel.querySelector('.corner-minus-btn');
      minusBtn.setAttribute('aria-label', `Subtract 1 point from ${color.name} team`);
      minusBtn.disabled = team.score <= 0;

      if (prevScoresByTeam && prevScoresByTeam[teamIdx] !== team.score) {
        animateCardFlip(slot, prevScoresByTeam[teamIdx], team.score);
      } else {
        setCardInstant(slot, team.score);
      }

      const gp = isGamePoint(teamIdx);
      panel.dataset.gamePoint = String(gp);
      const stateBadge = document.getElementById(`stateBadge${slot}`);
      stateBadge.hidden = !gp;
      stateBadge.textContent = 'Game Point';

      // Highlight the team that should serve next with a ring around its score card
      const shouldShowRing = !state.gameOver && (
        state.sideOutMode
          ? state.servingTeam === teamIdx
          : state.lastScoringTeam === teamIdx
      );
      panel.dataset.serving = String(shouldShowRing);

      const serveBadge = document.getElementById(`serveBadge${slot}`);
      const isServing = state.sideOutMode && state.servingTeam === teamIdx;
      serveBadge.hidden = !isServing;
      if (isServing) {
        serveBadge.querySelector('.serve-text').textContent =
          state.playMode === 'doubles' ? `S${state.serverNum}` : 'Serve';
      }
    }

    // Side-out 3-number callout
    if (state.sideOutMode) {
      const sTeam = state.servingTeam;
      const rTeam = sTeam === 0 ? 1 : 0;
      const sScore = state.teams[sTeam].score;
      const rScore = state.teams[rTeam].score;
      el.serverCallout.textContent =
        state.playMode === 'doubles'
          ? `${sScore}-${rScore}-${state.serverNum}`
          : `${sScore}-${rScore}`;
      el.serverCallout.hidden = false;
    } else {
      el.serverCallout.hidden = true;
    }

    el.undoBtn.disabled = history.length === 0;
    syncTimerInterval();
    updateVoiceHudPrompt();
  }

  function updateVoiceHudPrompt() {
    if (!voiceActive) return;
    const c0 = getColor(state.teams[0].colorId).name;
    const c1 = getColor(state.teams[1].colorId).name;
    const prefix = state.requireWakeWord ? '“Score ' : '“';
    el.voiceHudText.textContent = `Listening: ${prefix}${c0}” or ${prefix}${c1}”`;
    el.voiceHud.dataset.state = 'listening';
  }

  function pushHistory() {
    history.push(cloneState({
      teams: state.teams,
      servingTeam: state.servingTeam,
      lastScoringTeam: state.lastScoringTeam,
      serverNum: state.serverNum,
      gameOver: state.gameOver,
      winnerTeam: state.winnerTeam
    }));
    if (history.length > 60) history.shift();
  }

  function scorePoint(teamIdx, source = 'tap') {
    if (state.gameOver) return;
    const prev = [state.teams[0].score, state.teams[1].score];
    pushHistory();

    if (!state.timerRunning) {
      state.timerRunning = true;
      state.timerPaused = false;
      requestWakeLock();
    }

    state.teams[teamIdx].score += 1;
    state.lastScoringTeam = teamIdx;

    // Simple rally mode awards point on every win; if side-out indicator enabled, track server switch
    if (state.sideOutMode && teamIdx !== state.servingTeam) {
      if (state.playMode === 'doubles') {
        if (state.serverNum === 1) {
          state.serverNum = 2;
        } else {
          state.servingTeam = teamIdx;
          state.serverNum = 1;
        }
      } else {
        state.servingTeam = teamIdx;
      }
    }

    const slot = teamIndexToSlot(teamIdx);
    const color = getColor(state.teams[teamIdx].colorId);
    const oppIdx = teamIdx === 0 ? 1 : 0;

    playFlipSound('up');
    triggerHaptic(source === 'voice' ? [20, 30, 20] : 18);
    flashPanel(slot);

    if (hasWon(teamIdx)) {
      state.gameOver = true;
      state.winnerTeam = teamIdx;
      recordGameStats(teamIdx);
      renderScoreboard(prev);
      saveState();
      const playerGames = getMatchPlayerGamesList();
      const gamesPhrase = playerGames.map((p) => `${p.name} ${p.games}`).join(', ');
      const msg = `${color.name} wins ${state.teams[teamIdx].score} to ${state.teams[oppIdx].score}! Cumulative games played: ${gamesPhrase}.`;
      speakText(msg);
      announce(msg);
      showWinnerModal(teamIdx, playerGames);
      return;
    }

    renderScoreboard(prev);
    saveState();

    const gp = isGamePoint(teamIdx);
    const spoken = gp
      ? `Game point ${color.name}, ${state.teams[teamIdx].score} to ${state.teams[oppIdx].score}`
      : `${color.name}, ${state.teams[teamIdx].score} to ${state.teams[oppIdx].score}`;
    speakText(spoken);
    announce(`${color.name} scored. ${state.teams[0].score} to ${state.teams[1].score}.`);
  }

  function decrementPoint(teamIdx) {
    if (state.teams[teamIdx].score <= 0) return;
    if (state.gameOver) {
      revertLastGameStats();
    }
    const prev = [state.teams[0].score, state.teams[1].score];
    pushHistory();
    state.teams[teamIdx].score -= 1;
    state.gameOver = false;
    state.winnerTeam = null;
    playFlipSound('down');
    triggerHaptic(12);
    renderScoreboard(prev);
    saveState();
    const color = getColor(state.teams[teamIdx].colorId);
    const oppIdx = teamIdx === 0 ? 1 : 0;
    const spoken = `${color.name}, ${state.teams[teamIdx].score} to ${state.teams[oppIdx].score}`;
    speakText(spoken);
    announce(`Removed 1 point from ${color.name}. Score ${state.teams[teamIdx].score} to ${state.teams[oppIdx].score}.`);
  }

  function undoLastPoint() {
    if (history.length === 0) return;
    if (state.gameOver) {
      revertLastGameStats();
    }
    const prevScores = [state.teams[0].score, state.teams[1].score];
    const snap = history.pop();
    state.teams = snap.teams;
    state.servingTeam = snap.servingTeam;
    state.lastScoringTeam = snap.lastScoringTeam ?? null;
    state.serverNum = snap.serverNum;
    state.gameOver = snap.gameOver;
    state.winnerTeam = snap.winnerTeam;
    if (el.winnerDialog.open) el.winnerDialog.close();
    playFlipSound('down');
    triggerHaptic(14);
    renderScoreboard(prevScores);
    saveState();
    speakText(`Undo. ${getColor(state.teams[0].colorId).name} ${state.teams[0].score}, ${getColor(state.teams[1].colorId).name} ${state.teams[1].score}`);
    announce('Undid last point.');
  }

  function swapSides() {
    state.swapped = !state.swapped;
    triggerHaptic(15);
    renderScoreboard();
    saveState();
    announce('Swapped team sides.');
  }

  function resetGame(swap = false) {
    if (swap) state.swapped = !state.swapped;
    history = [];
    state.teams[0].score = 0;
    state.teams[1].score = 0;
    state.servingTeam = 0;
    state.lastScoringTeam = null;
    state.serverNum = state.playMode === 'doubles' ? 2 : 1;
    state.timerSeconds = 0;
    state.timerRunning = false;
    state.timerPaused = false;
    state.gameOver = false;
    state.winnerTeam = null;
    state.currentGameStatsRecorded = false;
    state.lastGameRecordId = null;
    if (el.winnerDialog.open) el.winnerDialog.close();
    if (hudResetTimer) {
      clearTimeout(hudResetTimer);
      hudResetTimer = null;
    }
    if (!voiceActive) {
      el.voiceHud.hidden = true;
    }
    renderScoreboard();
    saveState();
    announce('Game reset to 0 to 0.');
  }

  function showWinnerModal(teamIdx, playerGames = null) {
    const color = getColor(teamIdx === 0 ? state.teams[0].colorId : state.teams[1].colorId);
    const oppIdx = teamIdx === 0 ? 1 : 0;
    el.winnerTitle.textContent = `${color.name} Wins!`;
    el.winnerTitle.style.color = color.id === 'black' ? '#f5f7fb' : color.hex;
    el.winnerScore.textContent = `${state.teams[teamIdx].score} – ${state.teams[oppIdx].score}`;
    const modeLabel = state.playMode === 'singles' ? 'Singles' : 'Doubles';
    el.winnerMeta.textContent = `${modeLabel} · ${getPlayersLabel(state.teams[teamIdx])} · ${formatTime(state.timerSeconds)}`;

    const list = playerGames || getMatchPlayerGamesList();
    el.winnerGamesPlayed.innerHTML = '';
    list.forEach((p) => {
      const li = document.createElement('li');
      li.className = 'winner-player-chip';
      li.textContent = `${p.name}: ${p.games} ${p.games === 1 ? 'game' : 'games'}`;
      el.winnerGamesPlayed.appendChild(li);
    });

    el.winnerDialog.showModal();
  }

  // Voice Recognition (SayScore + ScoreFox inspired)
  function flashVoiceHud(text, hudState = 'matched') {
    el.voiceHud.hidden = false;
    el.voiceHud.dataset.state = hudState;
    el.voiceHudText.textContent = text;
    if (hudResetTimer) clearTimeout(hudResetTimer);
    hudResetTimer = setTimeout(() => {
      if (voiceActive) {
        updateVoiceHudPrompt();
      } else {
        el.voiceHud.hidden = true;
      }
    }, 2200);
  }

  function matchVoiceCommand(rawTranscript) {
    const text = String(rawTranscript || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!text) return null;

    let query = text;
    if (state.requireWakeWord) {
      const wakeMatch = text.match(/\b(?:score|hey score|ok score|fox|point)\s+(.+)$/);
      if (!wakeMatch) return null;
      query = wakeMatch[1];
    }

    const tokens = query.split(' ');
    const hasWord = (w) => tokens.includes(w) || (w.includes(' ') && query.includes(w));

    // Utility commands
    if (hasWord('undo') || hasWord('take back') || hasWord('cancel point')) {
      return { type: 'undo', label: 'Undo' };
    }
    if (hasWord('swap') || hasWord('switch sides')) {
      return { type: 'swap', label: 'Swap sides' };
    }
    if (hasWord('reset game') || hasWord('new game')) {
      return { type: 'reset', label: 'Reset game' };
    }
    if (hasWord('whats the score') || hasWord('what score') || query === 'score') {
      return { type: 'read', label: 'Read score' };
    }

    // Dynamic team color matching (uses exact selected colors + phonetic aliases)
    for (let tIdx = 0; tIdx < 2; tIdx++) {
      const color = getColor(state.teams[tIdx].colorId);
      for (const alias of color.aliases) {
        if (hasWord(alias)) {
          return { type: 'point', teamIdx: tIdx, label: `${color.name} +1` };
        }
      }
    }

    // Player first-name matching
    for (let tIdx = 0; tIdx < 2; tIdx++) {
      const team = state.teams[tIdx];
      const count = state.playMode === 'singles' ? 1 : 2;
      for (let pIdx = 0; pIdx < count; pIdx++) {
        const full = (team.players[pIdx] || '').toLowerCase();
        if (!full || /^player \d+$/.test(full)) continue;
        const first = full.split(/\s+/)[0];
        if (first.length >= 2 && hasWord(first)) {
          return { type: 'point', teamIdx: tIdx, label: `${team.players[pIdx]} +1` };
        }
      }
    }

    // Positional ScoreFox-style fallback
    if (hasWord('left') || hasWord('top')) {
      const tIdx = slotToTeamIndex(0);
      return { type: 'point', teamIdx: tIdx, label: `${getColor(state.teams[tIdx].colorId).name} +1` };
    }
    if (hasWord('right') || hasWord('bottom')) {
      const tIdx = slotToTeamIndex(1);
      return { type: 'point', teamIdx: tIdx, label: `${getColor(state.teams[tIdx].colorId).name} +1` };
    }

    return null;
  }

  function getVoiceCommandKey(match) {
    if (!match) return '';
    return match.type === 'point' ? `point:${match.teamIdx}` : match.type;
  }

  function executeVoiceTranscript(transcript, bypassCooldown = false) {
    const match = matchVoiceCommand(transcript);
    if (!match) return false;

    const now = Date.now();
    const cmdKey = getVoiceCommandKey(match);
    if (!bypassCooldown) {
      // Prevent iOS Safari interim + final (or duplicate split results) from double-scoring one callout
      if (cmdKey === lastVoiceCommandKey && now - lastVoiceTriggerAt < 2600) {
        return false;
      }
      if (now - lastVoiceTriggerAt < 900) {
        return false;
      }
    }
    lastVoiceTriggerAt = now;
    lastVoiceCommandKey = cmdKey;

    if (match.type === 'point') {
      scorePoint(match.teamIdx, 'voice');
      flashVoiceHud(`Heard “${transcript.trim()}” → ${match.label}`, 'matched');
    } else if (match.type === 'undo') {
      undoLastPoint();
      flashVoiceHud(`Heard “${transcript.trim()}” → Undo`, 'matched');
    } else if (match.type === 'swap') {
      swapSides();
      flashVoiceHud(`Heard “${transcript.trim()}” → Swapped`, 'matched');
    } else if (match.type === 'reset') {
      el.resetDialog.showModal();
      flashVoiceHud('Heard “reset” → Confirm reset', 'matched');
    } else if (match.type === 'read') {
      const c0 = getColor(state.teams[0].colorId).name;
      const c1 = getColor(state.teams[1].colorId).name;
      const text = `${c0} ${state.teams[0].score}, ${c1} ${state.teams[1].score}`;
      speakText(text);
      flashVoiceHud(text, 'matched');
    }
    return true;
  }

  function tokenizeTranscript(text) {
    return String(text || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .split(' ')
      .filter(Boolean);
  }

  function startVoice() {
    if (!SpeechRec) {
      el.voiceHud.hidden = false;
      el.voiceHud.dataset.state = 'error';
      el.voiceHudText.textContent = 'Voice unavailable in this browser — use Safari on iPhone (HTTPS).';
      announce('Voice recognition is unavailable in this browser.');
      return;
    }

    if (voiceActive) return;
    voiceActive = true;
    consumedTokensByResult.clear();
    el.voiceBtn.setAttribute('aria-pressed', 'true');
    el.voiceBtnLabel.textContent = 'On';
    el.voiceHud.hidden = false;
    updateVoiceHudPrompt();
    requestWakeLock();

    recognition = new SpeechRec();
    recognition.lang = 'en-US';
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 3;

    recognition.onstart = () => {
      consumedTokensByResult.clear();
    };

    recognition.onresult = (event) => {
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const primaryTranscript = result[0]?.transcript || '';
        const primaryTokens = tokenizeTranscript(primaryTranscript);
        const alreadyConsumed = consumedTokensByResult.get(i) || 0;

        // Ignore microphone echo while the app is speaking score announcements aloud
        if (Date.now() < speakingUntil) {
          if (result.isFinal) {
            consumedTokensByResult.set(i, primaryTokens.length);
          }
          continue;
        }

        // Nothing new spoken in this result slot (blocks Safari interim -> final duplicate firing)
        if (primaryTokens.length <= alreadyConsumed) {
          continue;
        }

        let matched = false;
        // Prefer primary hypothesis first; only inspect alternatives on unconsumed tail words
        for (let a = 0; a < result.length; a++) {
          const altTokens = tokenizeTranscript(result[a]?.transcript || '');
          const tailTokens = altTokens.slice(alreadyConsumed);
          if (tailTokens.length === 0) continue;
          const tailPhrase = tailTokens.join(' ');
          const cmd = matchVoiceCommand(tailPhrase);
          if (cmd) {
            consumedTokensByResult.set(i, Math.max(primaryTokens.length, altTokens.length));
            executeVoiceTranscript(tailPhrase, false);
            matched = true;
            break;
          }
        }

        if (result.isFinal && !matched) {
          consumedTokensByResult.set(i, primaryTokens.length);
        }

        if (!matched && primaryTranscript) {
          const snippet = primaryTranscript.trim().slice(-28);
          if (snippet && Date.now() - lastVoiceTriggerAt > 1500) {
            el.voiceHud.dataset.state = 'listening';
            el.voiceHudText.textContent = `Heard: “${snippet}”`;
          }
        }
      }
    };

    recognition.onerror = (event) => {
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        stopVoice();
        el.voiceHud.hidden = false;
        el.voiceHud.dataset.state = 'error';
        el.voiceHudText.textContent = 'Microphone permission denied. Allow mic access in Safari settings.';
      }
    };

    recognition.onend = () => {
      if (!voiceActive) return;
      // iOS Safari ends continuous sessions periodically — restart automatically
      if (voiceRestartTimer) clearTimeout(voiceRestartTimer);
      voiceRestartTimer = setTimeout(() => {
        if (!voiceActive) return;
        try {
          recognition.start();
        } catch {
          // Ignore invalid state race
        }
      }, 260);
    };

    try {
      recognition.start();
    } catch {
      stopVoice();
      el.voiceHud.hidden = false;
      el.voiceHud.dataset.state = 'error';
      el.voiceHudText.textContent = 'Could not start microphone. Tap Voice to retry.';
    }
  }

  function stopVoice() {
    voiceActive = false;
    el.voiceBtn.setAttribute('aria-pressed', 'false');
    el.voiceBtnLabel.textContent = 'Voice';
    if (voiceRestartTimer) {
      clearTimeout(voiceRestartTimer);
      voiceRestartTimer = null;
    }
    if (recognition) {
      try { recognition.onend = null; recognition.stop(); } catch {}
      recognition = null;
    }
    el.voiceHud.hidden = true;
  }

  function toggleVoice() {
    if (voiceActive) {
      stopVoice();
      announce('Voice scoring turned off.');
    } else {
      startVoice();
      announce('Voice scoring turned on.');
    }
  }

  // Settings Panel Rendering
  function renderTeamSettings() {
    el.teamConfigContainer.innerHTML = '';
    const slotsCount = state.playMode === 'singles' ? 1 : 2;

    state.teams.forEach((team, tIdx) => {
      const color = getColor(team.colorId);
      const card = document.createElement('div');
      card.className = 'team-config-card';

      const head = document.createElement('div');
      head.className = 'team-config-head';
      const title = document.createElement('div');
      title.className = 'team-config-title';
      title.innerHTML = `<span class="dot-chip" style="background:${color.hex}" aria-hidden="true"></span><span>Team ${tIdx + 1} · ${color.name}</span>`;
      head.appendChild(title);
      card.appendChild(head);

      // Color Swatch Picker
      const swatchGrid = document.createElement('div');
      swatchGrid.className = 'swatch-grid';
      swatchGrid.setAttribute('role', 'group');
      swatchGrid.setAttribute('aria-label', `Team ${tIdx + 1} color`);

      TEAM_COLORS.forEach((swatch) => {
        const otherIdx = tIdx === 0 ? 1 : 0;
        const isTakenByOther = state.teams[otherIdx].colorId === swatch.id;
        const isSelected = team.colorId === swatch.id;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'swatch-btn';
        btn.disabled = isTakenByOther;
        btn.setAttribute('aria-pressed', String(isSelected));
        btn.setAttribute(
          'aria-label',
          isTakenByOther
            ? `${swatch.name} already selected for Team ${otherIdx + 1}`
            : `Select ${swatch.name} for Team ${tIdx + 1}`
        );
        btn.innerHTML = `<span class="swatch-circle" style="background:${swatch.hex}" aria-hidden="true"></span><span>${swatch.name}</span>${isTakenByOther ? `<span class="swatch-status">Team ${otherIdx + 1}</span>` : ''}`;
        btn.addEventListener('click', () => {
          if (state.teams[otherIdx].colorId === swatch.id) return;
          team.colorId = swatch.id;
          saveState();
          renderScoreboard();
          renderTeamSettings();
        });
        swatchGrid.appendChild(btn);
      });
      card.appendChild(swatchGrid);

      // Player Slots
      const slotList = document.createElement('div');
      slotList.className = 'player-slots';
      for (let pIdx = 0; pIdx < slotsCount; pIdx++) {
        const slotBtn = document.createElement('button');
        slotBtn.type = 'button';
        slotBtn.className = 'player-slot-btn';
        const playerLabel = team.players[pIdx] || `Player ${tIdx * 2 + pIdx + 1}`;
        slotBtn.innerHTML = `
          <div>
            <div class="player-slot-meta">${state.playMode === 'singles' ? 'Player' : `Member ${pIdx + 1}`}</div>
            <div class="player-slot-name"></div>
          </div>
          <span class="player-slot-chevron">Change ›</span>
        `;
        slotBtn.querySelector('.player-slot-name').textContent = playerLabel;
        slotBtn.addEventListener('click', () => openRosterPicker(tIdx, pIdx));
        slotList.appendChild(slotBtn);
      }
      card.appendChild(slotList);

      el.teamConfigContainer.appendChild(card);
    });
  }

  function renderSavedRoster() {
    el.rosterCount.textContent = `${roster.length} saved`;
    el.savedRosterList.innerHTML = '';
    if (roster.length === 0) {
      const li = document.createElement('li');
      li.className = 'field-hint';
      li.textContent = 'No saved players yet. Import from Contacts or WhatsApp Group.';
      el.savedRosterList.appendChild(li);
      return;
    }

    roster.forEach((entry, idx) => {
      const li = document.createElement('li');
      li.className = 'roster-chip';
      const label = document.createElement('span');
      label.textContent = entry.name;
      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'chip-remove';
      removeBtn.setAttribute('aria-label', `Remove ${entry.name} from saved roster`);
      removeBtn.textContent = '×';
      removeBtn.addEventListener('click', () => {
        roster.splice(idx, 1);
        saveRoster();
        renderSavedRoster();
        renderPickerList();
      });
      li.append(label, removeBtn);
      el.savedRosterList.appendChild(li);
    });
  }

  function syncSettingsUI() {
    const modeInput = document.querySelector(`input[name="playMode"][value="${state.playMode}"]`);
    if (modeInput) modeInput.checked = true;
    const targetInput = document.querySelector(`input[name="targetScore"][value="${state.targetScore}"]`);
    if (targetInput) targetInput.checked = true;
    const minusPosInput = document.querySelector(`input[name="minusPosition"][value="${state.minusPosition === 'left' ? 'left' : 'right'}"]`);
    if (minusPosInput) minusPosInput.checked = true;
    const animInput = document.querySelector(`input[name="scoreAnimation"][value="${state.scoreAnimation === 'dissolve' ? 'dissolve' : 'flip'}"]`);
    if (animInput) animInput.checked = true;
    el.winByTwoToggle.checked = state.winByTwo;
    el.sideOutToggle.checked = state.sideOutMode;
    el.speakScoreToggle.checked = state.speakScore;
    el.clickSoundToggle.checked = state.clickSound;
    el.wakeWordToggle.checked = state.requireWakeWord;
    el.voiceSupportNote.textContent = SpeechRec
      ? 'Live Web Speech API is supported on this device.'
      : 'Live mic API requires Safari on iPhone over HTTPS (or Chrome). You can still test phrase matching above.';
    renderTeamSettings();
    renderSavedRoster();
  }

  // Contacts (.vcf + Contact Picker API) & WhatsApp Group Import
  function parseVCard(text) {
    const names = [];
    const unfolded = String(text || '').replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '');
    const blocks = unfolded.split(/BEGIN:VCARD/i).slice(1);
    for (const block of blocks) {
      const fnMatch = block.match(/^FN(?:;[^:]*)?:(.+)$/im);
      if (fnMatch && fnMatch[1].trim()) {
        names.push(decodeVCardValue(fnMatch[1].trim()));
        continue;
      }
      const nMatch = block.match(/^N(?:;[^:]*)?:([^;\r\n]*);([^;\r\n]*)/im);
      if (nMatch) {
        const full = `${nMatch[2]} ${nMatch[1]}`.trim();
        if (full) names.push(decodeVCardValue(full));
      }
    }
    return names;
  }

  function decodeVCardValue(val) {
    return val
      .replace(/\\,/g, ',')
      .replace(/\\;/g, ';')
      .replace(/\\n/gi, ' ')
      .trim();
  }

  function parseWhatsAppText(text) {
    const raw = String(text || '').trim();
    if (!raw) return [];

    // Pattern 1: Exported WhatsApp chat log lines ([date, time] Sender: message OR date, time - Sender: message)
    const chatSenders = [];
    const lineRegex = /^(?:\[?\d{1,4}[\/.\-]\d{1,2}[\/.\-]\d{1,4}[,\s]+\d{1,2}:\d{2}(?::\d{2})?(?:\s*[ap]\.?m\.?)?\]?\s*[-–]?\s*)([^:\n]{2,40}):\s+/i;
    const systemIgnore = /encrypted|created group|added |removed |left$|changed the|security code|group icon/i;

    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || systemIgnore.test(trimmed)) continue;
      const m = trimmed.match(lineRegex);
      if (m && m[1]) {
        const sender = m[1].trim();
        if (!/^\+?\d[\d\s\-()]+$/.test(sender)) {
          chatSenders.push(sender);
        } else {
          chatSenders.push(sender);
        }
      }
    }
    if (chatSenders.length > 0) return chatSenders;

    // Pattern 2: Comma/semicolon/newline-separated member list (copied from WhatsApp Group Info)
    return raw
      .split(/[,\n;]+/)
      .map((s) => s.replace(/^[-•*\d.)\s]+/, '').trim())
      .filter((s) => s && !/^you$/i.test(s) && !systemIgnore.test(s) && s.length <= 36);
  }

  async function pickFromContactApi() {
    if ('contacts' in navigator && typeof navigator.contacts.select === 'function') {
      try {
        const selected = await navigator.contacts.select(['name'], { multiple: true });
        const names = selected.flatMap((c) => c.name || []).filter(Boolean);
        const added = addRosterEntries(names, 'Contacts');
        el.pickerStatus.textContent = added > 0
          ? `Added ${added} contact${added === 1 ? '' : 's'} to roster.`
          : 'No new contacts selected.';
        renderSavedRoster();
        renderPickerList();
      } catch {
        el.pickerStatus.textContent = 'Contact selection cancelled or blocked.';
      }
    } else {
      el.pickerStatus.textContent = 'Direct Contact Picker requires enabling Safari’s Contact Picker flag on iOS. Opening .vcf import instead…';
      el.vcfFileInput.click();
    }
  }

  function renderPickerList() {
    el.pickerRosterList.innerHTML = '';
    if (roster.length === 0) {
      const li = document.createElement('li');
      li.className = 'field-hint';
      li.textContent = 'Import contacts, paste a WhatsApp group list, or type a name above.';
      el.pickerRosterList.appendChild(li);
      return;
    }

    roster.forEach((entry) => {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'picker-item-btn';
      btn.innerHTML = `<span class="picker-name"></span><span class="picker-item-source"></span>`;
      btn.querySelector('.picker-name').textContent = entry.name;
      btn.querySelector('.picker-item-source').textContent = entry.source || 'Saved';
      btn.addEventListener('click', () => {
        if (activePickTarget) {
          state.teams[activePickTarget.teamIndex].players[activePickTarget.playerIndex] = entry.name;
          saveState();
          renderScoreboard();
          renderTeamSettings();
          el.rosterDialog.close();
          announce(`Assigned ${entry.name}.`);
        } else {
          // If opened from general roster button, assign to next open slot
          el.pickerStatus.textContent = `Tap a team member slot above to assign ${entry.name}.`;
        }
      });
      li.appendChild(btn);
      el.pickerRosterList.appendChild(li);
    });
  }

  function openRosterPicker(teamIndex = null, playerIndex = null, showWhatsApp = false) {
    activePickTarget = teamIndex === null ? null : { teamIndex, playerIndex };
    if (activePickTarget) {
      const color = getColor(state.teams[teamIndex].colorId).name;
      el.rosterTitle.textContent = `${color} · ${state.playMode === 'singles' ? 'Player' : `Member ${playerIndex + 1}`}`;
    } else {
      el.rosterTitle.textContent = 'Import Players';
    }
    el.waImportPanel.hidden = !showWhatsApp;
    el.pickerStatus.textContent = '';
    renderPickerList();
    el.rosterDialog.showModal();
  }

  function shuffleTeamsFromRoster() {
    const needed = state.playMode === 'singles' ? 2 : 4;
    const pool = roster.length >= needed
      ? roster.map((r) => r.name)
      : [...state.teams[0].players.slice(0, needed / 2), ...state.teams[1].players.slice(0, needed / 2)];
    const shuffled = [...pool];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    if (state.playMode === 'singles') {
      state.teams[0].players[0] = shuffled[0];
      state.teams[1].players[0] = shuffled[1];
    } else {
      state.teams[0].players = [shuffled[0], shuffled[1]];
      state.teams[1].players = [shuffled[2], shuffled[3]];
    }
    saveState();
    renderScoreboard();
    renderTeamSettings();
    announce('Shuffled team players.');
  }

  // Light-dismiss fallback for Safari (which does not yet support <dialog closedby="any">)
  function installDialogLightDismissFallback() {
    if ('closedBy' in HTMLDialogElement.prototype) return;
    const isOutside = (e, dialog) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    document.querySelectorAll('dialog[closedby="any"]').forEach((dialog) => {
      let pressedOutside = false;
      dialog.addEventListener('pointerdown', (e) => { pressedOutside = isOutside(e, dialog); });
      dialog.addEventListener('pointerup', (e) => {
        if (pressedOutside && isOutside(e, dialog)) dialog.close();
      });
    });
  }

  // Touch swipe-down to decrement (Flip Scoreboard gesture)
  function bindScoreGestures(slot) {
    const stage = document.getElementById(`scoreBtn${slot}`);
    let startY = null;
    let swipedDown = false;

    stage.addEventListener('pointerdown', (e) => {
      startY = e.clientY;
      swipedDown = false;
    }, { passive: true });

    stage.addEventListener('pointermove', (e) => {
      if (startY === null || swipedDown) return;
      if (e.clientY - startY > 56) {
        swipedDown = true;
        decrementPoint(slotToTeamIndex(slot));
      }
    }, { passive: true });

    stage.addEventListener('click', (e) => {
      if (swipedDown) {
        e.preventDefault();
        swipedDown = false;
        return;
      }
      scorePoint(slotToTeamIndex(slot), 'tap');
    });

    stage.addEventListener('pointerup', () => { startY = null; });
    stage.addEventListener('pointercancel', () => { startY = null; swipedDown = false; });
  }

  // Bind Event Listeners
  function bindEvents() {
    for (let slot = 0; slot < 2; slot++) {
      bindScoreGestures(slot);
      const minusBtn = document.querySelector(`.corner-minus-btn[data-slot="${slot}"]`);
      minusBtn.addEventListener('click', () => decrementPoint(slotToTeamIndex(slot)));
    }

    el.statsBtn.addEventListener('click', () => {
      renderStatsDialog();
      el.statsDialog.showModal();
    });

    el.openStatsFromSettingsBtn.addEventListener('click', () => {
      el.settingsDialog.close();
      renderStatsDialog();
      el.statsDialog.showModal();
    });

    el.clearStatsBtn.addEventListener('click', () => el.clearStatsDialog.showModal());

    el.clearStatsDialog.addEventListener('close', () => {
      if (el.clearStatsDialog.returnValue === 'confirm') {
        clearAllStats();
      }
      el.clearStatsDialog.returnValue = '';
    });

    el.startupStatsDialog.addEventListener('close', () => {
      if (el.startupStatsDialog.returnValue === 'reset') {
        clearAllStats();
      }
      el.startupStatsDialog.returnValue = '';
    });

    el.timerBtn.addEventListener('click', () => {
      if (state.gameOver) return;
      state.timerPaused = !state.timerPaused;
      if (!state.timerRunning) {
        state.timerRunning = true;
        state.timerPaused = false;
      }
      syncTimerInterval();
      saveState();
    });

    el.undoBtn.addEventListener('click', undoLastPoint);
    el.swapBtn.addEventListener('click', swapSides);
    el.voiceBtn.addEventListener('click', toggleVoice);
    el.resetBtn.addEventListener('click', () => el.resetDialog.showModal());

    el.resetDialog.addEventListener('close', () => {
      if (el.resetDialog.returnValue === 'confirm') {
        resetGame(false);
      }
      el.resetDialog.returnValue = '';
    });

    el.settingsBtn.addEventListener('click', () => {
      syncSettingsUI();
      el.settingsDialog.showModal();
    });

    document.querySelectorAll('input[name="playMode"]').forEach((radio) => {
      radio.addEventListener('change', (e) => {
        state.playMode = e.target.value;
        state.serverNum = state.playMode === 'doubles' ? 2 : 1;
        saveState();
        renderScoreboard();
        renderTeamSettings();
      });
    });

    document.querySelectorAll('input[name="targetScore"]').forEach((radio) => {
      radio.addEventListener('change', (e) => {
        state.targetScore = Number(e.target.value);
        state.gameOver = hasWon(0) || hasWon(1);
        saveState();
        renderScoreboard();
      });
    });

    el.winByTwoToggle.addEventListener('change', (e) => {
      state.winByTwo = e.target.checked;
      saveState();
      renderScoreboard();
    });

    el.sideOutToggle.addEventListener('change', (e) => {
      state.sideOutMode = e.target.checked;
      saveState();
      renderScoreboard();
    });

    document.querySelectorAll('input[name="minusPosition"]').forEach((radio) => {
      radio.addEventListener('change', (e) => {
        state.minusPosition = e.target.value === 'left' ? 'left' : 'right';
        saveState();
        renderScoreboard();
      });
    });

    document.querySelectorAll('input[name="scoreAnimation"]').forEach((radio) => {
      radio.addEventListener('change', (e) => {
        state.scoreAnimation = e.target.value === 'dissolve' ? 'dissolve' : 'flip';
        saveState();
      });
    });

    el.speakScoreToggle.addEventListener('change', (e) => {
      state.speakScore = e.target.checked;
      saveState();
    });

    el.clickSoundToggle.addEventListener('change', (e) => {
      state.clickSound = e.target.checked;
      saveState();
    });

    el.wakeWordToggle.addEventListener('change', (e) => {
      state.requireWakeWord = e.target.checked;
      saveState();
      updateVoiceHudPrompt();
    });

    el.voiceTestBtn.addEventListener('click', () => {
      const phrase = el.voiceTestInput.value.trim();
      if (!phrase) return;
      const ok = executeVoiceTranscript(phrase, true);
      el.voiceSupportNote.textContent = ok
        ? `Matched “${phrase}” successfully!`
        : `No team color, player name, or command matched “${phrase}”.`;
      el.voiceTestInput.value = '';
    });

    el.voiceTestInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        el.voiceTestBtn.click();
      }
    });

    el.shuffleTeamsBtn.addEventListener('click', shuffleTeamsFromRoster);
    el.openContactsBtn.addEventListener('click', () => openRosterPicker(null, null, false));
    el.openWhatsAppBtn.addEventListener('click', () => openRosterPicker(null, null, true));

    el.pickerContactsApiBtn.addEventListener('click', pickFromContactApi);
    el.pickerVcfBtn.addEventListener('click', () => el.vcfFileInput.click());
    el.pickerWaToggleBtn.addEventListener('click', () => {
      el.waImportPanel.hidden = !el.waImportPanel.hidden;
      if (!el.waImportPanel.hidden) el.waTextArea.focus();
    });

    el.vcfFileInput.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const text = await file.text();
      const names = parseVCard(text);
      const added = addRosterEntries(names, 'Contacts');
      el.pickerStatus.textContent = added > 0
        ? `Imported ${added} contact${added === 1 ? '' : 's'} from ${file.name}.`
        : 'No new contact names found in that .vcf file.';
      renderSavedRoster();
      renderPickerList();
      e.target.value = '';
    });

    el.waUploadTxtBtn.addEventListener('click', () => el.waFileInput.click());
    el.waFileInput.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const text = await file.text();
      const names = parseWhatsAppText(text);
      const added = addRosterEntries(names, 'WhatsApp');
      el.pickerStatus.textContent = added > 0
        ? `Extracted ${added} member${added === 1 ? '' : 's'} from ${file.name}.`
        : 'No names found in that WhatsApp export.';
      renderSavedRoster();
      renderPickerList();
      e.target.value = '';
    });

    el.waParseBtn.addEventListener('click', () => {
      const names = parseWhatsAppText(el.waTextArea.value);
      const added = addRosterEntries(names, 'WhatsApp');
      el.pickerStatus.textContent = added > 0
        ? `Added ${added} WhatsApp member${added === 1 ? '' : 's'} to roster.`
        : 'No new names detected. Separate names with commas or new lines.';
      if (added > 0) el.waTextArea.value = '';
      renderSavedRoster();
      renderPickerList();
    });

    el.manualAddBtn.addEventListener('click', () => {
      const clean = cleanPlayerName(el.manualPlayerInput.value);
      if (!clean) return;
      addRosterEntries([clean], 'Roster');
      if (activePickTarget) {
        state.teams[activePickTarget.teamIndex].players[activePickTarget.playerIndex] = clean;
        saveState();
        renderScoreboard();
        renderTeamSettings();
        el.manualPlayerInput.value = '';
        el.rosterDialog.close();
        return;
      }
      el.manualPlayerInput.value = '';
      el.pickerStatus.textContent = `Saved ${clean} to Court Roster.`;
      renderSavedRoster();
      renderPickerList();
    });

    el.manualPlayerInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        el.manualAddBtn.click();
      }
    });

    el.winnerRematchBtn.addEventListener('click', () => resetGame(true));
    el.winnerNewBtn.addEventListener('click', () => resetGame(false));
    el.winnerViewStatsBtn.addEventListener('click', () => {
      el.winnerDialog.close();
      renderStatsDialog();
      el.statsDialog.showModal();
    });
    el.winnerUndoBtn.addEventListener('click', undoLastPoint);

    // Keyboard shortcuts (great for Bluetooth presenter remotes or Mac preview)
    document.addEventListener('keydown', (e) => {
      if (e.target.matches('input, textarea') || document.querySelector('dialog[open]')) return;
      if (e.key === '1' || e.key === 'ArrowLeft') scorePoint(slotToTeamIndex(0), 'key');
      if (e.key === '2' || e.key === 'ArrowRight') scorePoint(slotToTeamIndex(1), 'key');
      if (e.key.toLowerCase() === 'z') undoLastPoint();
      if (e.key.toLowerCase() === 's') swapSides();
      if (e.key.toLowerCase() === 'v') toggleVoice();
    });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && (state.timerRunning || voiceActive)) {
        requestWakeLock();
      }
    });
  }

  // Generate fallback iOS icon / SW registration
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  // Boot
  installDialogLightDismissFallback();
  bindEvents();
  renderScoreboard();

  // Prompt to reset cumulative statistics on app startup when previous stats exist
  const hasSavedStats =
    stats.games.length > 0 ||
    Object.keys(stats.players).length > 0 ||
    Object.keys(stats.teams).length > 0;
  if (hasSavedStats && el.startupStatsDialog) {
    const count = stats.games.length;
    el.startupStatsCopy.textContent = count > 0
      ? `You have ${count} saved ${count === 1 ? 'game' : 'games'} from an earlier session. Reset statistics so they do not carry over?`
      : 'Reset cumulative game statistics so previous games do not carry over to this session?';
    el.startupStatsDialog.showModal();
  }
})();
