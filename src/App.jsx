import { useState, useEffect, useCallback, useRef } from "react";

// ─── Ad Configuration (replace with real values after AdSense approval) ───────
const AD_CONFIG = {
  client: import.meta?.env?.VITE_ADSENSE_CLIENT || "",
  slots: {
    top: import.meta?.env?.VITE_AD_SLOT_TOP || "",
    bottom: import.meta?.env?.VITE_AD_SLOT_BOTTOM || "",
    stats: import.meta?.env?.VITE_AD_SLOT_STATISTICS || "",
    modal: import.meta?.env?.VITE_AD_SLOT_MODAL || "",
  },
  isDev: !import.meta?.env?.VITE_ADSENSE_CLIENT,
};

// ─── Storage Utilities ────────────────────────────────────────────────────────
const storage = {
  get: (key, fallback) => {
    try {
      const v = localStorage.getItem(key);
      return v !== null ? JSON.parse(v) : fallback;
    } catch { return fallback; }
  },
  set: (key, value) => {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
  },
};

// ─── Sound Engine ─────────────────────────────────────────────────────────────
const sounds = {
  ctx: null,
  getCtx() {
    if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    return this.ctx;
  },
  play(type) {
    try {
      const ctx = this.getCtx();
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.connect(g); g.connect(ctx.destination);
      const now = ctx.currentTime;
      switch (type) {
        case "flip":
          o.frequency.setValueAtTime(440, now);
          o.frequency.exponentialRampToValueAtTime(880, now + 0.08);
          g.gain.setValueAtTime(0.15, now);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
          o.start(now); o.stop(now + 0.12);
          break;
        case "match":
          o.type = "sine";
          o.frequency.setValueAtTime(523, now);
          g.gain.setValueAtTime(0.2, now);
          o.start(now);
          setTimeout(() => {
            try {
              const o2 = ctx.createOscillator();
              const g2 = ctx.createGain();
              o2.connect(g2); g2.connect(ctx.destination);
              o2.frequency.setValueAtTime(784, ctx.currentTime);
              g2.gain.setValueAtTime(0.2, ctx.currentTime);
              g2.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
              o2.start(ctx.currentTime); o2.stop(ctx.currentTime + 0.3);
            } catch {}
          }, 100);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
          o.stop(now + 0.25);
          break;
        case "miss":
          o.type = "sawtooth";
          o.frequency.setValueAtTime(220, now);
          o.frequency.exponentialRampToValueAtTime(110, now + 0.15);
          g.gain.setValueAtTime(0.1, now);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
          o.start(now); o.stop(now + 0.18);
          break;
        case "win":
          [523, 659, 784, 1047].forEach((freq, i) => {
            const wo = ctx.createOscillator();
            const wg = ctx.createGain();
            wo.connect(wg); wg.connect(ctx.destination);
            const t = now + i * 0.15;
            wo.frequency.setValueAtTime(freq, t);
            wg.gain.setValueAtTime(0.2, t);
            wg.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
            wo.start(t); wo.stop(t + 0.4);
          });
          break;
      }
    } catch {}
  }
};

// ─── Game Logic ───────────────────────────────────────────────────────────────
const EMOJIS = ["🍎","🍕","🚀","🐱","⚽","🌈","🎮","🦄","🐼","🦊","🍔","🎸","🚗","⭐","🌙","🔥","🦋","🎯"];
const DIFFICULTY = {
  Easy:   { cols: 4, pairs: 8,  label: "4×4" },
  Medium: { cols: 4, pairs: 10, label: "5×4" },
  Hard:   { cols: 6, pairs: 18, label: "6×6" },
};

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function createCards(pairs) {
  const emojis = EMOJIS.slice(0, pairs);
  return shuffle([...emojis, ...emojis].map((emoji, i) => ({
    id: i, emoji, flipped: false, matched: false,
  })));
}

function calcScore(moves, seconds, pairs, accuracy) {
  const base = pairs * 100;
  const movePenalty = Math.max(0, (moves - pairs) * 5);
  const timePenalty = Math.max(0, (seconds - pairs * 3) * 2);
  const accuracyBonus = Math.round(accuracy * 50);
  return Math.max(0, Math.round(base - movePenalty - timePenalty + accuracyBonus));
}

function formatTime(s) {
  const m = Math.floor(s / 60).toString().padStart(2, "0");
  const sec = (s % 60).toString().padStart(2, "0");
  return `${m}:${sec}`;
}

// ─── AdBanner Component ───────────────────────────────────────────────────────
function AdBanner({ slot, format = "auto", label = "Advertisement", className = "" }) {
  const ref = useRef(null);
  const pushed = useRef(false);

  useEffect(() => {
    if (!AD_CONFIG.isDev && AD_CONFIG.client && slot && ref.current && !pushed.current) {
      pushed.current = true;
      try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch {}
    }
  }, [slot]);

  if (AD_CONFIG.isDev || !AD_CONFIG.client || !slot) {
    return (
      <div className={`ad-placeholder ${className}`} aria-hidden="true">
        <span>{label}</span>
      </div>
    );
  }

  return (
    <div className={`ad-container ${className}`}>
      <ins
        ref={ref}
        className="adsbygoogle"
        style={{ display: "block" }}
        data-ad-client={AD_CONFIG.client}
        data-ad-slot={slot}
        data-ad-format={format}
        data-full-width-responsive="true"
      />
    </div>
  );
}

// ─── Memory Card Component ────────────────────────────────────────────────────
function MemoryCard({ card, onClick, disabled }) {
  const isActive = card.flipped || card.matched;
  return (
    <button
      className={`card ${isActive ? "card--flipped" : ""} ${card.matched ? "card--matched" : ""} ${disabled && !isActive ? "card--disabled" : ""}`}
      onClick={() => !disabled && !card.flipped && !card.matched && onClick(card.id)}
      aria-label={card.matched ? `Matched: ${card.emoji}` : card.flipped ? `Flipped: ${card.emoji}` : "Face-down card"}
      aria-pressed={isActive}
      tabIndex={disabled && !isActive ? -1 : 0}
    >
      <div className="card__inner">
        <div className="card__back" aria-hidden="true">
          <div className="card__back-pattern">
            <svg viewBox="0 0 60 60" width="40" height="40" opacity="0.6">
              {[...Array(9)].map((_, i) => (
                <circle key={i} cx={10 + (i % 3) * 20} cy={10 + Math.floor(i / 3) * 20}
                  r="3" fill="currentColor" opacity={0.4 + (i % 3) * 0.2} />
              ))}
              <circle cx="30" cy="30" r="8" fill="none" stroke="currentColor" strokeWidth="2" opacity="0.7" />
            </svg>
          </div>
        </div>
        <div className="card__front" aria-hidden={!isActive}>
          <span className="card__emoji">{card.emoji}</span>
        </div>
      </div>
    </button>
  );
}

// ─── Stat Card ────────────────────────────────────────────────────────────────
function StatCard({ label, value, icon }) {
  return (
    <div className="stat-card">
      <div className="stat-card__icon">{icon}</div>
      <div className="stat-card__value">{value}</div>
      <div className="stat-card__label">{label}</div>
    </div>
  );
}

// ─── Win Modal ────────────────────────────────────────────────────────────────
function WinModal({ score, time, moves, accuracy, bestScore, difficulty, onPlayAgain, onChangeDiff, soundOn }) {
  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="Game complete">
      <div className="modal">
        <div className="modal__confetti" aria-hidden="true">
          {[...Array(20)].map((_, i) => (
            <div key={i} className="confetti-piece" style={{
              left: `${Math.random() * 100}%`,
              animationDelay: `${Math.random() * 2}s`,
              background: ["#7C3AED","#10B981","#F59E0B","#EC4899","#3B82F6"][i % 5]
            }} />
          ))}
        </div>
        <div className="modal__emoji">🎉</div>
        <h2 className="modal__title">Congratulations!</h2>
        <p className="modal__subtitle">You matched all the cards!</p>
        <div className="modal__stats">
          <div className="modal__stat"><span className="modal__stat-label">Score</span><span className="modal__stat-value score-highlight">{score}</span></div>
          <div className="modal__stat"><span className="modal__stat-label">Time</span><span className="modal__stat-value">{formatTime(time)}</span></div>
          <div className="modal__stat"><span className="modal__stat-label">Moves</span><span className="modal__stat-value">{moves}</span></div>
          <div className="modal__stat"><span className="modal__stat-label">Accuracy</span><span className="modal__stat-value">{accuracy}%</span></div>
          <div className="modal__stat"><span className="modal__stat-label">Best Score</span><span className="modal__stat-value">{bestScore}</span></div>
        </div>
        <AdBanner slot={AD_CONFIG.slots.modal} label="Advertisement" className="ad--modal" />
        <div className="modal__actions">
          <button className="btn btn--primary" onClick={onPlayAgain}>Play Again</button>
          <button className="btn btn--ghost" onClick={onChangeDiff}>Change Difficulty</button>
        </div>
      </div>
    </div>
  );
}

// ─── Statistics Panel ─────────────────────────────────────────────────────────
function StatisticsPanel({ onClose }) {
  const stats = {
    played: storage.get("gamesPlayed", 0),
    won: storage.get("gamesWon", 0),
    total: storage.get("totalMatches", 0),
    moves: storage.get("totalMoves", 0),
  };
  const winRate = stats.played > 0 ? Math.round((stats.won / stats.played) * 100) : 0;
  const avgMoves = stats.played > 0 ? Math.round(stats.moves / stats.played) : 0;

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="Statistics">
      <div className="modal modal--panel">
        <button className="modal__close" onClick={onClose} aria-label="Close statistics">✕</button>
        <h2 className="modal__title">📊 Statistics</h2>
        <div className="stats-grid">
          {[
            { label: "Games Played", value: stats.played, icon: "🎮" },
            { label: "Games Won", value: stats.won, icon: "🏆" },
            { label: "Win Rate", value: `${winRate}%`, icon: "📈" },
            { label: "Total Matches", value: stats.total, icon: "✨" },
            { label: "Avg Moves", value: avgMoves, icon: "🔄" },
            { label: "Best (Easy)", value: storage.get("bestScoreEasy", "—"), icon: "⭐" },
            { label: "Best (Medium)", value: storage.get("bestScoreMedium", "—"), icon: "⭐" },
            { label: "Best (Hard)", value: storage.get("bestScoreHard", "—"), icon: "⭐" },
          ].map(s => (
            <div key={s.label} className="stat-card stat-card--panel">
              <div className="stat-card__icon">{s.icon}</div>
              <div className="stat-card__value">{s.value}</div>
              <div className="stat-card__label">{s.label}</div>
            </div>
          ))}
        </div>
        <AdBanner slot={AD_CONFIG.slots.stats} label="Advertisement" className="ad--panel" />
        <button className="btn btn--ghost" style={{marginTop:"1rem",width:"100%"}} onClick={onClose}>Close</button>
      </div>
    </div>
  );
}

// ─── Settings Panel ───────────────────────────────────────────────────────────
function SettingsPanel({ theme, sound, difficulty, onTheme, onSound, onDifficulty, onClose }) {
  const [confirmReset, setConfirmReset] = useState(false);

  function handleReset() {
    ["gamesPlayed","gamesWon","totalMatches","totalMoves",
     "bestScoreEasy","bestScoreMedium","bestScoreHard",
     "bestTimeEasy","bestTimeMedium","bestTimeHard"]
      .forEach(k => localStorage.removeItem(k));
    setConfirmReset(false);
    onClose();
  }

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="Settings">
      <div className="modal modal--panel">
        <button className="modal__close" onClick={onClose} aria-label="Close settings">✕</button>
        <h2 className="modal__title">⚙️ Settings</h2>

        <div className="settings-section">
          <div className="settings-label">Theme</div>
          <div className="pill-group">
            {["light","dark"].map(t => (
              <button key={t} className={`pill ${theme === t ? "pill--active" : ""}`}
                onClick={() => onTheme(t)}>{t === "light" ? "☀️ Light" : "🌙 Dark"}</button>
            ))}
          </div>
        </div>

        <div className="settings-section">
          <div className="settings-label">Sound</div>
          <div className="pill-group">
            {[true, false].map(v => (
              <button key={String(v)} className={`pill ${sound === v ? "pill--active" : ""}`}
                onClick={() => onSound(v)}>{v ? "🔊 On" : "🔇 Off"}</button>
            ))}
          </div>
        </div>

        <div className="settings-section">
          <div className="settings-label">Difficulty</div>
          <div className="pill-group">
            {Object.keys(DIFFICULTY).map(d => (
              <button key={d} className={`pill ${difficulty === d ? "pill--active" : ""}`}
                onClick={() => onDifficulty(d)}>{d}</button>
            ))}
          </div>
        </div>

        <div className="settings-section">
          <div className="settings-label">Data</div>
          {confirmReset ? (
            <div className="confirm-box">
              <p>Are you sure? This cannot be undone.</p>
              <div className="confirm-box__actions">
                <button className="btn btn--ghost btn--sm" onClick={() => setConfirmReset(false)}>Cancel</button>
                <button className="btn btn--danger btn--sm" onClick={handleReset}>Reset</button>
              </div>
            </div>
          ) : (
            <button className="btn btn--ghost btn--danger-ghost" onClick={() => setConfirmReset(true)}>
              🗑️ Reset Statistics
            </button>
          )}
        </div>

        <button className="btn btn--primary" style={{width:"100%",marginTop:"1rem"}} onClick={onClose}>Done</button>
      </div>
    </div>
  );
}

// ─── Confirm Dialog ───────────────────────────────────────────────────────────
function ConfirmDialog({ message, onConfirm, onCancel }) {
  return (
    <div className="modal-overlay" role="alertdialog" aria-modal="true">
      <div className="modal modal--confirm">
        <p className="modal__message">{message}</p>
        <div className="modal__actions">
          <button className="btn btn--ghost" onClick={onCancel}>Cancel</button>
          <button className="btn btn--primary" onClick={onConfirm}>Continue</button>
        </div>
      </div>
    </div>
  );
}

// ─── Main App ─────────────────────────────────────────────────────────────────
export default function App() {
  const [theme, setTheme] = useState(() => storage.get("theme", "dark"));
  const [soundOn, setSoundOn] = useState(() => storage.get("soundEnabled", false));
  const [difficulty, setDifficulty] = useState(() => storage.get("difficulty", "Easy"));
  const [cards, setCards] = useState(() => createCards(DIFFICULTY["Easy"].pairs));
  const [flipped, setFlipped] = useState([]);
  const [matched, setMatched] = useState([]);
  const [moves, setMoves] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [started, setStarted] = useState(false);
  const [gameOver, setGameOver] = useState(false);
  const [score, setScore] = useState(0);
  const [panel, setPanel] = useState(null); // "stats" | "settings" | null
  const [confirm, setConfirm] = useState(null); // { action }
  const timerRef = useRef(null);
  const lockRef = useRef(false);

  const bestKey = `bestScore${difficulty}`;
  const bestScore = storage.get(bestKey, 0);

  // Theme on body
  useEffect(() => {
    document.body.dataset.theme = theme;
    storage.set("theme", theme);
  }, [theme]);

  useEffect(() => { storage.set("soundEnabled", soundOn); }, [soundOn]);
  useEffect(() => { storage.set("difficulty", difficulty); }, [difficulty]);

  // Timer
  useEffect(() => {
    if (started && !gameOver) {
      timerRef.current = setInterval(() => setSeconds(s => s + 1), 1000);
    } else {
      clearInterval(timerRef.current);
    }
    return () => clearInterval(timerRef.current);
  }, [started, gameOver]);

  const startNewGame = useCallback((diff = difficulty) => {
    clearInterval(timerRef.current);
    lockRef.current = false;
    const cfg = DIFFICULTY[diff];
    setCards(createCards(cfg.pairs));
    setFlipped([]);
    setMatched([]);
    setMoves(0);
    setSeconds(0);
    setStarted(false);
    setGameOver(false);
    setScore(0);
  }, [difficulty]);

  const handleDifficultyChange = useCallback((d) => {
    if (started && !gameOver && matched.length < cards.length) {
      setConfirm({ action: () => { setDifficulty(d); startNewGame(d); } });
    } else {
      setDifficulty(d);
      startNewGame(d);
    }
  }, [started, gameOver, matched.length, cards.length, startNewGame]);

  const handleCardClick = useCallback((id) => {
    if (lockRef.current) return;
    if (flipped.length === 1 && flipped[0].id === id) return;

    if (!started) setStarted(true);
    if (soundOn) sounds.play("flip");

    const card = cards.find(c => c.id === id);
    const newFlipped = [...flipped, card];

    setCards(prev => prev.map(c => c.id === id ? { ...c, flipped: true } : c));
    setFlipped(newFlipped);

    if (newFlipped.length === 2) {
      lockRef.current = true;
      setMoves(m => m + 1);
      const [a, b] = newFlipped;

      if (a.emoji === b.emoji) {
        // Match!
        if (soundOn) setTimeout(() => sounds.play("match"), 100);
        const newMatched = [...matched, a.id, b.id];
        setMatched(newMatched);
        setCards(prev => prev.map(c =>
          c.id === a.id || c.id === b.id ? { ...c, matched: true, flipped: true } : c
        ));
        setFlipped([]);
        lockRef.current = false;

        if (newMatched.length === cards.length) {
          // Win!
          setTimeout(() => {
            const totalMoves = moves + 1;
            const acc = Math.round((cards.length / 2 / (moves + 1)) * 100);
            const finalScore = calcScore(totalMoves, seconds, cards.length / 2, acc / 100);
            setScore(finalScore);
            setGameOver(true);
            if (soundOn) sounds.play("win");

            const prevBest = storage.get(bestKey, 0);
            if (finalScore > prevBest) storage.set(bestKey, finalScore);

            // Update global stats
            storage.set("gamesPlayed", storage.get("gamesPlayed", 0) + 1);
            storage.set("gamesWon", storage.get("gamesWon", 0) + 1);
            storage.set("totalMatches", storage.get("totalMatches", 0) + cards.length / 2);
            storage.set("totalMoves", storage.get("totalMoves", 0) + totalMoves);
          }, 300);
        }
      } else {
        // Mismatch
        if (soundOn) setTimeout(() => sounds.play("miss"), 100);
        setTimeout(() => {
          setCards(prev => prev.map(c =>
            c.id === a.id || c.id === b.id ? { ...c, flipped: false } : c
          ));
          setFlipped([]);
          lockRef.current = false;
        }, 800);
      }
    }
  }, [flipped, cards, matched, moves, seconds, started, soundOn, bestKey]);

  const pairs = DIFFICULTY[difficulty].pairs;
  const matchedPairs = matched.length / 2;
  const accuracy = moves > 0 ? Math.round((matchedPairs / moves) * 100) : 0;
  const finalBest = Math.max(storage.get(bestKey, 0), score);

  const handleNewGame = () => {
    if (started && !gameOver && matched.length > 0) {
      setConfirm({ action: () => startNewGame() });
    } else { startNewGame(); }
  };

  return (
    <>
      <style>{CSS}</style>

      {/* Modals */}
      {gameOver && (
        <WinModal
          score={score} time={seconds} moves={moves} accuracy={accuracy}
          bestScore={finalBest} difficulty={difficulty}
          onPlayAgain={() => startNewGame()}
          onChangeDiff={() => { setGameOver(false); setPanel("settings"); }}
          soundOn={soundOn}
        />
      )}
      {panel === "stats" && <StatisticsPanel onClose={() => setPanel(null)} />}
      {panel === "settings" && (
        <SettingsPanel
          theme={theme} sound={soundOn} difficulty={difficulty}
          onTheme={setTheme} onSound={setSoundOn}
          onDifficulty={(d) => { setDifficulty(d); startNewGame(d); }}
          onClose={() => setPanel(null)}
        />
      )}
      {confirm && (
        <ConfirmDialog
          message="You have an active game. Start a new one?"
          onConfirm={() => { confirm.action(); setConfirm(null); }}
          onCancel={() => setConfirm(null)}
        />
      )}

      {/* Header */}
      <header className="header">
        <div className="header__inner container">
          <div className="header__logo">
            <span className="header__logo-icon">🧠</span>
            <span className="header__logo-text">Memory Match</span>
          </div>
          <div className="header__actions">
            <button className="icon-btn" onClick={() => setSoundOn(s => !s)}
              aria-label={soundOn ? "Mute sound" : "Enable sound"} title={soundOn ? "Sound On" : "Sound Off"}>
              {soundOn ? "🔊" : "🔇"}
            </button>
            <button className="icon-btn" onClick={() => setTheme(t => t === "dark" ? "light" : "dark")}
              aria-label="Toggle theme" title="Toggle theme">
              {theme === "dark" ? "☀️" : "🌙"}
            </button>
            <button className="icon-btn" onClick={() => setPanel("stats")}
              aria-label="View statistics" title="Statistics">
              📊
            </button>
            <button className="icon-btn" onClick={() => setPanel("settings")}
              aria-label="Open settings" title="Settings">
              ⚙️
            </button>
          </div>
        </div>
      </header>

      <main className="main container">
        {/* Top Ad */}
        <AdBanner slot={AD_CONFIG.slots.top} className="ad--top" />

        {/* Hero */}
        <section className="hero">
          <h1 className="hero__title">Memory Match</h1>
          <p className="hero__sub">Flip the cards, find every pair, beat your best score.</p>
          <div className="difficulty-selector" role="group" aria-label="Select difficulty">
            {Object.keys(DIFFICULTY).map(d => (
              <button key={d}
                className={`pill pill--lg ${difficulty === d ? "pill--active" : ""}`}
                onClick={() => handleDifficultyChange(d)}
                aria-pressed={difficulty === d}>
                {d}
                <span className="pill__sub">{DIFFICULTY[d].label} · {DIFFICULTY[d].pairs} pairs</span>
              </button>
            ))}
          </div>
        </section>

        {/* Game Stats */}
        <section className="game-stats" aria-label="Game statistics">
          <StatCard label="Moves" value={moves} icon="🔄" />
          <StatCard label="Pairs" value={`${matchedPairs} / ${pairs}`} icon="🃏" />
          <StatCard label="Time" value={formatTime(seconds)} icon="⏱️" />
          <StatCard label="Best Score" value={finalBest || "—"} icon="🏆" />
        </section>

        {/* Accuracy pill */}
        {moves > 0 && (
          <div className="accuracy-bar">
            <span>Accuracy: <strong>{accuracy}%</strong></span>
          </div>
        )}

        {/* Game Board */}
        <section className="board-wrapper" aria-label="Game board">
          <div
            className="board"
            style={{ "--cols": DIFFICULTY[difficulty].cols }}
            role="grid"
            aria-label={`Memory card grid, ${difficulty} difficulty`}
          >
            {cards.map(card => (
              <MemoryCard
                key={card.id}
                card={card}
                onClick={handleCardClick}
                disabled={lockRef.current}
              />
            ))}
          </div>
        </section>

        {/* Controls */}
        <div className="controls">
          <button className="btn btn--primary" onClick={handleNewGame}>🎲 New Game</button>
          <button className="btn btn--ghost" onClick={() => startNewGame()}>↺ Restart</button>
        </div>

        {/* Bottom Ad */}
        <AdBanner slot={AD_CONFIG.slots.bottom} className="ad--bottom" />
      </main>

      <footer className="footer">
        <p>Memory Match · <a href="#" onClick={e => { e.preventDefault(); setPanel("stats"); }}>Statistics</a> · <a href="#" onClick={e => { e.preventDefault(); setPanel("settings"); }}>Settings</a></p>
      </footer>
    </>
  );
}

// ─── CSS ───────────────────────────────────────────────────────────────────────
const CSS = `
/* === Reset & Root === */
*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

:root {
  --accent: #7C3AED;
  --accent-glow: rgba(124,58,237,0.35);
  --match: #10B981;
  --amber: #F59E0B;
  --danger: #EF4444;
  --radius: 14px;
  --radius-sm: 8px;
  --transition: 0.2s ease;
  --font: -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif;
}

[data-theme="dark"] {
  --bg: #0D0F1A;
  --surface: #1A1D2E;
  --surface2: #252840;
  --border: rgba(255,255,255,0.08);
  --text: #F0F0FF;
  --text-muted: rgba(240,240,255,0.5);
  --shadow: 0 4px 24px rgba(0,0,0,0.4);
  --card-back: linear-gradient(135deg, #252840 0%, #1A1D2E 100%);
  --card-front: #1E2135;
  --card-color: #7C3AED;
}
[data-theme="light"] {
  --bg: #F0F0FA;
  --surface: #FFFFFF;
  --surface2: #F5F5FF;
  --border: rgba(0,0,0,0.08);
  --text: #1A1D2E;
  --text-muted: rgba(26,29,46,0.5);
  --shadow: 0 4px 24px rgba(124,58,237,0.1);
  --card-back: linear-gradient(135deg, #E8E0FF 0%, #D4C8FF 100%);
  --card-front: #FFFFFF;
  --card-color: #7C3AED;
}

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; }
}

body {
  font-family: var(--font);
  background: var(--bg);
  color: var(--text);
  min-height: 100vh;
  transition: background var(--transition), color var(--transition);
}

/* === Layout === */
.container { max-width: 860px; margin: 0 auto; padding: 0 1rem; }

/* === Header === */
.header {
  background: var(--surface);
  border-bottom: 1px solid var(--border);
  position: sticky; top: 0; z-index: 100;
  box-shadow: var(--shadow);
}
.header__inner {
  display: flex; align-items: center; justify-content: space-between;
  padding-top: 0.75rem; padding-bottom: 0.75rem;
}
.header__logo { display: flex; align-items: center; gap: 0.5rem; }
.header__logo-icon { font-size: 1.4rem; }
.header__logo-text { font-size: 1.1rem; font-weight: 700; letter-spacing: -0.01em; color: var(--accent); }
.header__actions { display: flex; gap: 0.25rem; }
.icon-btn {
  background: none; border: none; cursor: pointer; font-size: 1.2rem;
  padding: 0.45rem; border-radius: var(--radius-sm);
  transition: background var(--transition);
  color: var(--text);
}
.icon-btn:hover { background: var(--surface2); }
.icon-btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

/* === Main === */
.main { padding-bottom: 2rem; }

/* === Hero === */
.hero { text-align: center; padding: 2rem 1rem 1.5rem; }
.hero__title {
  font-size: clamp(1.8rem, 5vw, 2.8rem);
  font-weight: 800; letter-spacing: -0.03em;
  background: linear-gradient(135deg, var(--accent), #A855F7);
  -webkit-background-clip: text; -webkit-text-fill-color: transparent; background-clip: text;
  margin-bottom: 0.4rem;
}
.hero__sub { color: var(--text-muted); font-size: 0.95rem; margin-bottom: 1.5rem; }

/* === Difficulty Selector === */
.difficulty-selector { display: flex; gap: 0.6rem; justify-content: center; flex-wrap: wrap; }

/* === Pills === */
.pill {
  background: var(--surface2); border: 1.5px solid var(--border);
  color: var(--text); border-radius: 999px; cursor: pointer;
  font-size: 0.9rem; font-weight: 600;
  padding: 0.45rem 1.1rem;
  transition: all var(--transition);
  display: flex; flex-direction: column; align-items: center; gap: 0.1rem;
}
.pill:hover { border-color: var(--accent); color: var(--accent); }
.pill--active { background: var(--accent); border-color: var(--accent); color: #fff; box-shadow: 0 0 0 3px var(--accent-glow); }
.pill--lg { padding: 0.6rem 1.4rem; }
.pill__sub { font-size: 0.7rem; font-weight: 400; opacity: 0.75; }
.pill:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

.pill-group { display: flex; gap: 0.5rem; flex-wrap: wrap; }

/* === Game Stats === */
.game-stats {
  display: grid; grid-template-columns: repeat(4, 1fr);
  gap: 0.6rem; margin: 1rem 0 0.5rem;
}
.stat-card {
  background: var(--surface); border: 1px solid var(--border);
  border-radius: var(--radius); padding: 0.75rem 0.5rem;
  text-align: center; box-shadow: var(--shadow);
}
.stat-card__icon { font-size: 1rem; margin-bottom: 0.2rem; }
.stat-card__value { font-size: 1.1rem; font-weight: 800; letter-spacing: -0.02em; color: var(--accent); }
.stat-card__label { font-size: 0.65rem; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.05em; margin-top: 0.1rem; }

.stat-card--panel { padding: 1rem; }

/* === Accuracy Bar === */
.accuracy-bar {
  text-align: center; font-size: 0.85rem; color: var(--text-muted); margin-bottom: 0.75rem;
}
.accuracy-bar strong { color: var(--match); }

/* === Board === */
.board-wrapper { margin: 0.5rem 0; }
.board {
  display: grid;
  grid-template-columns: repeat(var(--cols), 1fr);
  gap: clamp(6px, 1.5vw, 12px);
  width: 100%; max-width: 100%;
}

/* === Memory Card === */
.card {
  background: none; border: none; padding: 0; cursor: pointer;
  aspect-ratio: 3/4;
  perspective: 700px;
  border-radius: var(--radius);
  position: relative;
}
.card:focus-visible { outline: 3px solid var(--accent); outline-offset: 3px; }
.card--disabled { cursor: not-allowed; }
.card--matched { pointer-events: none; }

.card__inner {
  width: 100%; height: 100%;
  position: relative;
  transform-style: preserve-3d;
  transition: transform 0.45s cubic-bezier(0.4,0,0.2,1);
  border-radius: var(--radius);
}
.card--flipped .card__inner { transform: rotateY(180deg); }

.card__back, .card__front {
  position: absolute; width: 100%; height: 100%;
  backface-visibility: hidden;
  border-radius: var(--radius);
  display: flex; align-items: center; justify-content: center;
  border: 1.5px solid var(--border);
}
.card__back {
  background: var(--card-back);
  color: var(--card-color);
  box-shadow: var(--shadow);
  transition: box-shadow var(--transition);
}
.card:not(.card--disabled):not(.card--flipped):hover .card__back {
  box-shadow: 0 0 0 2px var(--accent), var(--shadow);
}
.card__back-pattern { display: flex; align-items: center; justify-content: center; }
.card__front {
  background: var(--card-front);
  transform: rotateY(180deg);
  box-shadow: var(--shadow);
}
.card__emoji {
  font-size: clamp(1.2rem, 4vw, 2rem);
  line-height: 1;
  filter: drop-shadow(0 2px 4px rgba(0,0,0,0.15));
}
.card--matched .card__front {
  background: linear-gradient(135deg, rgba(16,185,129,0.15), rgba(16,185,129,0.05));
  border-color: rgba(16,185,129,0.4);
  animation: matchPulse 0.5s ease;
}
@keyframes matchPulse {
  0% { transform: rotateY(180deg) scale(1); }
  40% { transform: rotateY(180deg) scale(1.06); }
  100% { transform: rotateY(180deg) scale(1); }
}

/* === Controls === */
.controls { display: flex; gap: 0.75rem; justify-content: center; margin: 1.25rem 0; }

/* === Buttons === */
.btn {
  border: none; border-radius: 999px; cursor: pointer;
  font-size: 0.9rem; font-weight: 600;
  padding: 0.6rem 1.5rem;
  transition: all var(--transition);
  display: inline-flex; align-items: center; gap: 0.4rem;
}
.btn--primary { background: var(--accent); color: #fff; box-shadow: 0 0 0 0 var(--accent-glow); }
.btn--primary:hover { box-shadow: 0 0 0 4px var(--accent-glow); transform: translateY(-1px); }
.btn--ghost { background: var(--surface2); color: var(--text); border: 1.5px solid var(--border); }
.btn--ghost:hover { border-color: var(--accent); color: var(--accent); }
.btn--danger { background: var(--danger); color: #fff; }
.btn--danger-ghost { color: var(--danger); }
.btn--sm { padding: 0.4rem 1rem; font-size: 0.8rem; }
.btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

/* === Modal === */
.modal-overlay {
  position: fixed; inset: 0; z-index: 200;
  background: rgba(0,0,0,0.6); backdrop-filter: blur(4px);
  display: flex; align-items: center; justify-content: center; padding: 1rem;
}
.modal {
  background: var(--surface); border-radius: 20px; padding: 2rem;
  max-width: 420px; width: 100%; position: relative;
  box-shadow: 0 24px 64px rgba(0,0,0,0.4);
  max-height: 90vh; overflow-y: auto;
  border: 1px solid var(--border);
}
.modal--panel { max-width: 480px; }
.modal--confirm { max-width: 340px; text-align: center; }
.modal__close {
  position: absolute; top: 1rem; right: 1rem;
  background: var(--surface2); border: 1px solid var(--border);
  border-radius: 50%; width: 2rem; height: 2rem;
  cursor: pointer; font-size: 0.8rem; color: var(--text);
  display: flex; align-items: center; justify-content: center;
}
.modal__close:hover { background: var(--accent); color: #fff; border-color: var(--accent); }
.modal__emoji { font-size: 3rem; text-align: center; margin-bottom: 0.5rem; }
.modal__title { font-size: 1.5rem; font-weight: 800; text-align: center; margin-bottom: 0.3rem; }
.modal__subtitle { color: var(--text-muted); text-align: center; margin-bottom: 1.5rem; font-size: 0.9rem; }
.modal__message { font-size: 1rem; margin-bottom: 1.25rem; color: var(--text); }
.modal__stats { display: grid; grid-template-columns: 1fr 1fr; gap: 0.6rem; margin-bottom: 1rem; }
.modal__stat { background: var(--surface2); border-radius: var(--radius-sm); padding: 0.6rem 0.75rem; display: flex; flex-direction: column; }
.modal__stat-label { font-size: 0.65rem; text-transform: uppercase; letter-spacing: 0.05em; color: var(--text-muted); }
.modal__stat-value { font-size: 1.1rem; font-weight: 800; color: var(--text); margin-top: 0.1rem; }
.score-highlight { color: var(--accent) !important; font-size: 1.3rem !important; }
.modal__actions { display: flex; gap: 0.6rem; justify-content: center; flex-wrap: wrap; margin-top: 1rem; }

/* === Settings === */
.settings-section { margin-bottom: 1.25rem; }
.settings-label { font-size: 0.75rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.07em; color: var(--text-muted); margin-bottom: 0.5rem; }
.confirm-box { background: var(--surface2); border-radius: var(--radius-sm); padding: 0.75rem; border: 1px solid rgba(239,68,68,0.3); }
.confirm-box p { font-size: 0.85rem; color: var(--text); margin-bottom: 0.6rem; }
.confirm-box__actions { display: flex; gap: 0.5rem; }

/* === Stats Grid === */
.stats-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 0.6rem; margin-bottom: 1rem; }

/* === Confetti === */
.modal__confetti { position: absolute; inset: 0; overflow: hidden; pointer-events: none; border-radius: 20px; }
.confetti-piece {
  position: absolute; width: 8px; height: 8px; border-radius: 2px;
  top: -10px; opacity: 0;
  animation: confettiFall 2.5s ease-in forwards;
}
@keyframes confettiFall {
  0% { opacity: 1; transform: translateY(0) rotate(0deg); }
  100% { opacity: 0; transform: translateY(400px) rotate(720deg); }
}

/* === Ads === */
.ad-placeholder {
  background: var(--surface2); border: 1.5px dashed var(--border);
  border-radius: var(--radius-sm); padding: 0.6rem;
  text-align: center; color: var(--text-muted); font-size: 0.7rem;
  letter-spacing: 0.05em; text-transform: uppercase;
}
.ad-container { overflow: hidden; border-radius: var(--radius-sm); }
.ad--top { min-height: 60px; margin: 0.75rem 0 0; }
.ad--bottom { min-height: 90px; margin-top: 0.5rem; }
.ad--panel { min-height: 60px; margin: 0.75rem 0; }
.ad--modal { min-height: 50px; margin: 0.5rem 0; }

/* === Footer === */
.footer { text-align: center; padding: 1.5rem 1rem; color: var(--text-muted); font-size: 0.8rem; }
.footer a { color: var(--accent); text-decoration: none; }
.footer a:hover { text-decoration: underline; }

/* === Responsive === */
@media (max-width: 600px) {
  .game-stats { grid-template-columns: repeat(2, 1fr); }
  .stat-card__value { font-size: 0.95rem; }
  .hero__title { font-size: 1.6rem; }
  .modal { padding: 1.5rem 1.25rem; }
  .controls { flex-wrap: wrap; }
}
@media (max-width: 360px) {
  .board { gap: 5px; }
  .pill--lg { padding: 0.5rem 0.9rem; font-size: 0.8rem; }
}
`;
