/**
 * Going Balls Inspired 3D Game
 * Complete Production-Ready Game Script
 * Libraries: Three.js & Cannon-es (via ES modules CDN)
 */

import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
import * as CANNON from 'https://cdn.jsdelivr.net/npm/cannon-es@0.20.0/dist/cannon-es.js';

// ============================================================================
// LOGGING SYSTEM
// ============================================================================
const Logger = {
    info: (msg, ...args) => console.log(`%c[INFO] ${msg}`, 'color: #00ffcc; font-weight: bold;', ...args),
    warn: (msg, ...args) => console.warn(`%c[WARN] ${msg}`, 'color: #ffaa00; font-weight: bold;', ...args),
    error: (msg, ...args) => console.error(`%c[ERROR] ${msg}`, 'color: #ff3333; font-weight: bold;', ...args),
    perf: (msg, ...args) => console.log(`%c[PERF] ${msg}`, 'color: #ff00ff;', ...args)
};

Logger.info("Initializing Going Balls 3D Core Game Engine...");

// ============================================================================
// GAME CONFIGURATION AND CONSTANTS
// ============================================================================
const CONFIG = {
    WORLD: {
        GRAVITY: -19.81,
        TIME_STEP: 1 / 60,
        MAX_SUB_STEPS: 3,
        TRACK_WIDTH: 14,
        SEGMENT_LENGTH: 30,
        TOTAL_SEGMENTS: 25, // 25 * 30 = 750 meters total length
        FINISH_SEGMENT: 23
    },
    BALL: {
        RADIUS: 1.0,
        MASS: 5.0,
        MATERIAL_FRICTION: 0.2,
        MATERIAL_RESTITUTION: 0.4,
        FORWARD_FORCE: 25,
        STEER_FORCE: 35,
        MAX_VELOCITY_X: 15,
        MAX_VELOCITY_Z: 40,
        LINEAR_DAMPING: 0.2,
        ANGULAR_DAMPING: 0.2
    },
    CAMERA: {
        OFFSET_Z: 12,
        OFFSET_Y: 5,
        LOOK_AT_OFFSET_Y: 1,
        LERP_FACTOR: 0.08
    },
    COLORS: {
        BALL: 0xff3366,
        TRACK_LIGHT: 0x22252a,
        TRACK_DARK: 0x1a1c20,
        ACCENT_BLUE: 0x00d2ff,
        ACCENT_ORANGE: 0xff9900,
        COIN: 0xffd700,
        GEM: 0x00ffcc,
        DANGER: 0xff3333,
        FINISH: 0x33ff33
    }
};

// ============================================================================
// STATE MANAGEMENT
// ============================================================================
class GameState {
    constructor() {
        this.score = 0;
        this.coins = 0;
        this.gems = 0;
        this.multiplier = 1;
        this.lives = 5;
        this.distance = 0;
        this.highScore = parseInt(localStorage.getItem('gb_high_score')) || 0;
        
        this.isMenu = true;
        this.isPlaying = false;
        this.isPaused = false;
        this.isGameOver = false;
        this.isVictory = false;
        
        this.infiniteMode = false;
        this.lastCheckpointPosition = new THREE.Vector3(0, 2, 0);
        this.lastCheckpointSegment = 0;
        
        this.settings = {
            sfxVolume: 0.8,
            bgmVolume: 0.5,
            shadowsEnabled: true,
            postProcessing: false
        };
    }

    reset() {
        Logger.info("Resetting operational game state.");
        this.score = 0;
        this.coins = 0;
        this.gems = 0;
        this.multiplier = 1;
        this.lives = 5;
        this.distance = 0;
        this.isMenu = false;
        this.isPlaying = true;
        this.isPaused = false;
        this.isGameOver = false;
        this.isVictory = false;
        this.lastCheckpointPosition.set(0, 2, 0);
        this.lastCheckpointSegment = 0;
        this.updateUI();
    }

    addCoin() {
        this.coins++;
        this.score += 100 * this.multiplier;
        this.updateUI();
    }

    addGem() {
        this.gems++;
        this.score += 500 * this.multiplier;
        this.updateUI();
    }

    addMultiplier(amount) {
        this.multiplier += amount;
        this.updateUI();
        setTimeout(() => {
            this.multiplier = Math.max(1, this.multiplier - amount);
            this.updateUI();
        }, 8000);
    }

    loseLife() {
        this.lives--;
        Logger.warn(`Life lost! Remaining lives: ${this.lives}`);
        this.updateUI();
        if (this.lives <= 0) {
            this.triggerGameOver();
            return true;
        }
        return false;
    }

    updateDistance(zPos) {
        if (zPos > this.distance) {
            this.distance = Math.floor(zPos);
            this.score += Math.floor(zPos / 10) * this.multiplier;
            if (this.score > this.highScore) {
                this.highScore = this.score;
                localStorage.setItem('gb_high_score', this.highScore);
            }
            this.updateUI();
        }
    }

    triggerGameOver() {
        this.isPlaying = false;
        this.isGameOver = true;
        Logger.info("Game Over triggered.");
        UI.showScreen('gameover-screen');
    }

    triggerVictory() {
        this.isPlaying = false;
        this.isVictory = true;
        Logger.info("Victory reached!");
        UI.showScreen('victory-screen');
    }

    updateUI() {
        UI.setText('ui-score', this.score);
        UI.setText('ui-coins', this.coins);
        UI.setText('ui-gems', this.gems);
        UI.setText('ui-lives', this.lives);
        UI.setText('ui-distance', `${this.distance}m`);
        UI.setText('ui-multiplier', `x${this.multiplier}`);
        UI.setText('go-score', this.score);
        UI.setText('vic-score', this.score);
        UI.setText('menu-highscore', this.highScore);
        
        const multBadge = document.getElementById('ui-multiplier');
        if (multBadge) {
            multBadge.style.display = this.multiplier > 1 ? 'block' : 'none';
        }
    }
}

const state = new GameState();

// ============================================================================
// AUDIO SYNTHESIZER SIMULATOR (No external files dependency)
// ============================================================================
class AudioEngine {
    constructor() {
        this.ctx = null;
    }

    init() {
        if (this.ctx) return;
        try {
            this.ctx = new (window.AudioContext || window.webkitAudioContext)();
            Logger.info("Web Audio Context successfully spawned.");
        } catch(e) {
            Logger.error("Failed to construct audio context infrastructure.", e);
        }
    }

    playCoin() {
        if (!this.ctx || state.settings.sfxVolume === 0) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(587.33, now); // D5
        osc.frequency.setValueAtTime(880, now + 0.08); // A5
        gain.gain.setValueAtTime(0.3 * state.settings.sfxVolume, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.3);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.3);
    }

    playJump() {
        if (!this.ctx || state.settings.sfxVolume === 0) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(150, now);
        osc.frequency.exponentialRampToValueAtTime(400, now + 0.2);
        gain.gain.setValueAtTime(0.4 * state.settings.sfxVolume, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.25);
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 0.25);
    }

    playCrash() {
        if (!this.ctx || state.settings.sfxVolume === 0) return;
        const now = this.ctx.currentTime;
        // Synthesizing white noise buffer for dynamic physical impacts
        const bufferSize = this.ctx.sampleRate * 0.4;
        const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            data[i] = Math.random() * 2 - 1;
        }
        const noise = this.ctx.createBufferSource();
        noise.buffer = buffer;
        
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(300, now);
        
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.6 * state.settings.sfxVolume, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.35);
        
        noise.connect(filter);
        filter.connect(gain);
        gain.connect(this.ctx.destination);
        noise.start(now);
        noise.stop(now + 0.4);
    }

    playBGM() {
        // Procedural rhythmic synth baseline for continuous track immersion without external assets
        if (!this.ctx || state.settings.bgmVolume === 0) return;
        if (this.bgmLoop) return;

        Logger.info("Starting procedural background synthesized music tracker.");
        this.bgmSequence = 0;
        this.bgmInterval = setInterval(() => {
            if (!state.isPlaying || state.isPaused) return;
            const now = this.ctx.currentTime;
            const notes = [110, 130.81, 146.83, 164.81]; // A2, C3, D3, E3 melodic structures
            const freq = notes[this.bgmSequence % notes.length];
            
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(freq, now);
            
            const filter = this.ctx.createBiquadFilter();
            filter.type = 'lowpass';
            filter.frequency.setValueAtTime(600, now);
            
            gain.gain.setValueAtTime(0.08 * state.settings.bgmVolume, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
            
            osc.connect(filter);
            filter.connect(gain);
            gain.connect(this.ctx.destination);
            
            osc.start(now);
            osc.stop(now + 0.3);
            this.bgmSequence++;
        }, 250);
        this.bgmLoop = true;
    }

    stopBGM() {
        if (this.bgmInterval) {
            clearInterval(this.bgmInterval);
            this.bgmInterval = null;
            this.bgmLoop = false;
            Logger.info("Stopped background music generation.");
        }
    }
}

const sound = new AudioEngine();

// ============================================================================
// DOM INTERFACE LAYER (UI DESIGN)
// ============================================================================
class UIController {
    constructor() {
        this.activeScreen = 'main-menu';
    }

    init() {
        this.buildLayout();
        this.bindEvents();
        state.updateUI();
        Logger.info("UI Management Interface setup completed.");
    }

    setText(id, txt) {
        const el = document.getElementById(id);
        if (el) el.innerText = txt;
    }

    showScreen(screenId) {
        const screens = ['main-menu', 'pause-screen', 'gameover-screen', 'victory-screen', 'settings-screen', 'hud-overlay'];
        screens.forEach(s => {
            const el = document.getElementById(s);
            if (el) el.style.display = (s === screenId) ? 'flex' : 'none';
        });
        if (screenId === 'hud-overlay') {
            const hud = document.getElementById('hud-overlay');
            if (hud) hud.style.display = 'block';
        }
        this.activeScreen = screenId;
        Logger.info(`Interface transitioned to window stack context: ${screenId}`);
    }

    buildLayout() {
        const css = `
            #game-ui-container { position: absolute; top:0; left:0; width:100%; height:100%; font-family: 'Segoe UI', Roboto, sans-serif; pointer-events: none; user-select: none; color: #fff; }
            .ui-screen { position: absolute; top:0; left:0; width:100%; height:100%; background: rgba(15,22,33,0.85); display: flex; flex-direction: column; justify-content: center; align-items: center; pointer-events: auto; backdrop-filter: blur(8px); transition: all 0.3s; }
            .btn-group { display: flex; flex-direction: column; gap: 15px; width: 280px; }
            .ui-btn { background: linear-gradient(135deg, #ff0055, #ff5500); border: none; padding: 14px 28px; color:#fff; font-size:18px; font-weight:bold; border-radius:30px; cursor:pointer; box-shadow: 0 5px 15px rgba(255,0,85,0.4); transition: transform 0.1s, box-shadow 0.2s; text-align:center; }
            .ui-btn:hover { transform: translateY(-2px); box-shadow: 0 8px 25px rgba(255,0,85,0.6); }
            .ui-btn:active { transform: translateY(1px); }
            .ui-title { font-size: 54px; font-weight: 900; letter-spacing: 2px; margin-bottom: 5px; text-transform: uppercase; background: linear-gradient(#fff, #888); -webkit-background-clip: text; -webkit-text-fill-color: transparent; drop-shadow: 0 4px 10px rgba(0,0,0,0.5); }
            .ui-subtitle { font-size: 16px; color: #00ffcc; margin-bottom: 40px; letter-spacing: 4px; text-transform: uppercase; }
            #hud-overlay { position:absolute; top:0; left:0; width:100%; height:100%; pointer-events:none; display:none; }
            .hud-card { position:absolute; background: rgba(20,30,45,0.75); padding: 10px 20px; border-radius: 15px; border-left: 4px solid #00ffcc; backdrop-filter: blur(4px); box-shadow: 0 4px 10px rgba(0,0,0,0.3); font-weight: bold; font-size: 20px; pointer-events: none; }
            #hud-left { top: 20px; left: 20px; display:flex; flex-direction:column; gap:8px; }
            #hud-right { top: 20px; right: 20px; text-align: right; display:flex; flex-direction:column; gap:8px; }
            #ui-multiplier { background: #ffaa00; color:#000; padding:2px 8px; border-radius:5px; font-size:14px; animation: pulse 1s infinite alternate; display:none; text-align:center;}
            .setting-row { display:flex; justify-content: space-between; align-items:center; width: 320px; margin-bottom: 20px; font-size:18px; background: rgba(255,255,255,0.05); padding: 10px 15px; border-radius:10px;}
            .setting-row input[type=range] { accent-color: #00ffcc; width: 120px; }
            .setting-row input[type=checkbox] { width:22px; height:22px; accent-color: #00ffcc; }
            #mobile-controls { position:absolute; bottom:30px; left:0; width:100%; display:flex; justify-content:space-between; padding: 0 40px; box-sizing:border-box; pointer-events:none; }
            .touch-btn { width: 85px; height: 85px; background: rgba(255,255,255,0.15); border: 2px solid rgba(255,255,255,0.3); border-radius:50%; pointer-events:auto; display:flex; justify-content:center; align-items:center; font-size:32px; font-weight:bold; backdrop-filter:blur(5px); transition: background 0.1s; -webkit-user-select:none; }
            .touch-btn:active { background: rgba(0,255,204,0.4); border-color: #00ffcc; }
            @keyframes pulse { from { transform: scale(1); } to { transform: scale(1.1); } }
            .stat-display { font-size: 22px; margin-bottom: 25px; color:#aaa; }
            .stat-display span { color: #fff; font-weight:bold; }
        `;
        const styleEl = document.createElement('style');
        styleEl.innerHTML = css;
        document.head.appendChild(styleEl);

        const container = document.createElement('div');
        container.id = 'game-ui-container';
        container.innerHTML = `
            <div id="main-menu" class="ui-screen">
                <div class="ui-title">Going Balls 3D</div>
                <div class="ui-subtitle">Hyper Velocity Physics Engine</div>
                <div class="stat-display">Personal High Score: <span id="menu-highscore">0</span></div>
                <div class="btn-group">
                    <button class="ui-btn" id="btn-start-campaign">START CAMPAIGN</button>
                    <button class="ui-btn" id="btn-start-infinite" style="background: linear-gradient(135deg, #00d2ff, #0066ff); box-shadow: 0 5px 15px rgba(0,102,255,0.4);">INFINITE MODE</button>
                    <button class="ui-btn" id="btn-open-settings" style="background: #444; box-shadow:none;">SETTINGS</button>
                </div>
            </div>

            <div id="settings-screen" class="ui-screen" style="display:none;">
                <div class="ui-title" style="font-size:36px;">Engine Configurations</div>
                <div class="ui-subtitle">Calibrate Systems</div>
                <div style="margin-bottom: 20px;">
                    <div class="setting-row"><span>SFX Volume</span><input type="range" id="cfg-sfx" min="0" max="1" step="0.1" value="0.8"></div>
                    <div class="setting-row"><span>Music Volume</span><input type="range" id="cfg-bgm" min="0" max="1" step="0.1" value="0.5"></div>
                    <div class="setting-row"><span>Dynamic Shadows</span><input type="checkbox" id="cfg-shadows" checked></div>
                </div>
                <div class="btn-group">
                    <button class="ui-btn" id="btn-close-settings" style="background:#444; box-shadow:none;">BACK TO MENU</button>
                </div>
            </div>

            <div id="pause-screen" class="ui-screen" style="display:none;">
                <div class="ui-title">Simulation Paused</div>
                <div class="ui-subtitle">System Status Nominal</div>
                <div class="btn-group">
                    <button class="ui-btn" id="btn-resume">RESUME RUN</button>
                    <button class="ui-btn" id="btn-pause-abort" style="background:#444; box-shadow:none;">ABORT RUN</button>
                </div>
            </div>

            <div id="gameover-screen" class="ui-screen" style="display:none;">
                <div class="ui-title" style="color:#ff3333;">Ball Destroyed</div>
                <div class="ui-subtitle">Kinetic Force Terminal</div>
                <div class="stat-display">Final Score: <span id="go-score">0</span></div>
                <div class="btn-group">
                    <button class="ui-btn" id="btn-retry">RE-MATERIALIZE</button>
                    <button class="ui-btn" id="btn-go-menu" style="background:#444; box-shadow:none;">MAIN MENU</button>
                </div>
            </div>

            <div id="victory-screen" class="ui-screen" style="display:none;">
                <div class="ui-title" style="color:#00ffcc; background: linear-gradient(#fff, #00ffcc); -webkit-background-clip: text;">Goal Reached</div>
                <div class="ui-subtitle">Destination Matrix Achieved</div>
                <div class="stat-display">Final Score: <span id="vic-score">0</span></div>
                <div class="btn-group">
                    <button class="ui-btn" id="btn-vic-continue">PLAY AGAIN</button>
                    <button class="ui-btn" id="btn-vic-menu" style="background:#444; box-shadow:none;">MAIN MENU</button>
                </div>
            </div>

            <div id="hud-overlay">
                <div id="hud-left" class="hud-card">
                    <div>SCORE: <span id="ui-score" style="color:#00ffcc;">0</span></div>
                    <div>DIST: <span id="ui-distance" style="color:#ffaa00;">0m</span></div>
                    <div id="ui-multiplier">x1</div>
                </div>
                <div id="hud-right" class="hud-card" style="border-left:none; border-right:4px solid #ff3366;">
                    <div>SPHERES: <span id="ui-lives" style="color:#ff3366;">5</span></div>
                    <div>COINS: <span id="ui-coins" style="color:#ffd700;">0</span></div>
                    <div>GEMS: <span id="ui-gems" style="color:#00e5ff;">0</span></div>
                </div>
                <div style="position:absolute; top:20px; left:50%; transform:translateX(-50%); pointer-events:auto;">
                    <button id="btn-hud-pause" style="background:rgba(20,30,45,0.8); border:1px solid rgba(255,255,255,0.2); padding:8px 16px; border-radius:10px; color:#fff; cursor:pointer; font-weight:bold;">PAUSE</button>
                </div>
                
                <div id="mobile-controls">
                    <div class="touch-btn" id="touch-left">←</div>
                    <div class="touch-btn" id="touch-right">→</div>
                </div>
            </div>
        `;
        document.body.appendChild(container);
        
        // Auto-hide mobile overlay layout context if standard mouse paradigm detected
        if (!('ontouchstart' in window)) {
            const mc = document.getElementById('mobile-controls');
            if (mc) mc.style.display = 'none';
        }
    }

    bindEvents() {
        document.getElementById('btn-start-campaign').addEventListener('click', () => {
            sound.init();
            state.infiniteMode = false;
            game.startRun();
        });
        document.getElementById('btn-start-infinite').addEventListener('click', () => {
            sound.init();
            state.infiniteMode = true;
            game.startRun();
        });
        document.getElementById('btn-open-settings').addEventListener('click', () => {
            this.showScreen('settings-screen');
        });
        document.getElementById('btn-close-settings').addEventListener('click', () => {
            this.showScreen('main-menu');
        });
        document.getElementById('btn-hud-pause').addEventListener('click', () => {
            game.pause();
        });
        document.getElementById('btn-resume').addEventListener('click', () => {
            game.resume();
        });
        document.getElementById('btn-pause-abort').addEventListener('click', () => {
            game.abortToMenu();
        });
        document.getElementById('btn-retry').addEventListener('click', () => {
            game.startRun();
        });
        document.getElementById('btn-go-menu').addEventListener('click', () => {
            game.abortToMenu();
        });
        document.getElementById('btn-vic-continue').addEventListener('click', () => {
            game.startRun();
        });
        document.getElementById('btn-vic-menu').addEventListener('click', () => {
            game.abortToMenu();
        });

        // Config real-time input mappings
        document.getElementById('cfg-sfx').addEventListener('input', (e) => {
            state.settings.sfxVolume = parseFloat(e.target.value);
        });
        document.getElementById('cfg-bgm').addEventListener('input', (e) => {
            state.settings.bgmVolume = parseFloat(e.target.value);
            sound.stopBGM();
            sound.playBGM();
        });
        document.getElementById('cfg-shadows').addEventListener('change', (e) => {
            state.settings.shadowsEnabled = e.target.checked;
            game.toggleShadows(e.target.checked);
        });
    }
}

const UI = new UIController();

// ============================================================================
// INPUT SYSTEMS INTERFACE
// ============================================================================
class InputController {
    constructor() {
        this.keys = { w: false, a: false, s: false, d: false, ArrowLeft: false, ArrowRight: false, ArrowUp: false, ArrowDown: false };
        this.touchSteer = 0; // -1 Left, 1 Right, 0 None
    }

    init() {
        window.addEventListener('keydown', (e) => this.handleKey(e, true));
        window.addEventListener('keyup', (e) => this.handleKey(e, false));

        // Explicit touch listener context maps for high performance physical emulation
        const tLeft = document.getElementById('touch-left');
        const tRight = document.getElementById('touch-right');
        
        if (tLeft && tRight) {
            tLeft.addEventListener('touchstart', (e) => { e.preventDefault(); this.touchSteer = -1; });
            tLeft.addEventListener('touchend', (e) => { e.preventDefault(); this.touchSteer = (this.touchSteer === -1) ? 0 : this.touchSteer; });
            tRight.addEventListener('touchstart', (e) => { e.preventDefault(); this.touchSteer = 1; });
            tRight.addEventListener('touchend', (e) => { e.preventDefault(); this.touchSteer = (this.touchSteer === 1) ? 0 : this.touchSteer; });
        }
        Logger.info("Asynchronous multi-platform event key input engine loaded.");
    }

    handleKey(e, isDown) {
        if (this.keys.hasOwnProperty(e.key)) {
            this.keys[e.key] = isDown;
        }
        if (e.key === 'a' || e.key === 'A') this.keys['a'] = isDown;
        if (e.key === 'd' || e.key === 'D') this.keys['d'] = isDown;
        if (e.key === 'w' || e.key === 'W') this.keys['w'] = isDown;
        if (e.key === 's' || e.key === 'S') this.keys['s'] = isDown;
        
        // Escape dynamic trigger for rapid pausing cycles
        if (isDown && e.key === 'Escape' && state.isPlaying) {
            game.pause();
        }
    }

    getSteer() {
        let steer = 0;
        if (this.keys['a'] || this.keys['ArrowLeft']) steer -= 1.0;
        if (this.keys['d'] || this.keys['ArrowRight']) steer += 1.0;
        if (this.touchSteer !== 0) steer = this.touchSteer;
        return steer;
    }

    getForward() {
        let fwd = 1.0; // Automatic constant baseline kinetic advance acceleration
        if (this.keys['w'] || this.keys['ArrowUp']) fwd += 0.5;
        if (this.keys['s'] || this.keys['ArrowDown']) fwd -= 1.0; // Dynamic active braking matrix
        return fwd;
    }
}

const input = new InputController();

// ============================================================================
// STRUCTURAL ENTITY OBJECT POOLING INFRASTRUCTURE
// ============================================================================
class ObjectPool {
    constructor(createFn, resetFn, initialSize = 20) {
        this.createFn = createFn;
        this.resetFn = resetFn;
        this.pool = [];
        for (let i = 0; i < initialSize; i++) {
            this.pool.push(this.createFn());
        }
    }

    acquire(...args) {
        let obj = this.pool.pop();
        if (!obj) obj = this.createFn();
        this.resetFn(obj, ...args);
        return obj;
    }

    release(obj) {
        this.pool.push(obj);
    }
}

// ============================================================================
// PARTICLE ENGINE FX ARCHITECTURE
// ============================================================================
class ParticleSystemEngine {
    constructor(scene) {
        this.scene = scene;
        this.particles = [];
        this.geometry = new THREE.BoxGeometry(0.2, 0.2, 0.2);
        
        // Instantiating memory pools for fast vector transformations without garbage collections overheads
        this.pool = new ObjectPool(
            () => new THREE.Mesh(this.geometry, new THREE.MeshBasicMaterial()),
            (mesh, color, pos) => {
                mesh.material.color.setHex(color);
                mesh.position.copy(pos);
                mesh.visible = true;
                this.scene.add(mesh);
            },
            150
        );
    }

    spawnBurst(pos, color, count = 15, speed = 8) {
        for(let i=0; i<count; i++) {
            const mesh = this.pool.acquire(color, pos);
            const velocity = new THREE.Vector3(
                (Math.random() - 0.5) * speed,
                (Math.random() * 0.7 + 0.3) * speed,
                (Math.random() - 0.5) * speed
            );
            this.particles.push({
                mesh: mesh,
                velocity: velocity,
                life: 1.0,
                decay: Math.random() * 0.04 + 0.02
            });
        }
    }

    update(dt) {
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            p.mesh.position.addScaledVector(p.velocity, dt);
            p.velocity.y -= 9.8 * dt; // Gravity effect inside system simulation
            p.life -= p.decay;
            p.mesh.scale.setScalar(p.life);
            
            if (p.life <= 0) {
                p.mesh.visible = false;
                this.scene.remove(p.mesh);
                this.pool.release(p.mesh);
                this.particles.splice(i, 1);
            }
        }
    }

    clearAll() {
        this.particles.forEach(p => {
            p.mesh.visible = false;
            this.scene.remove(p.mesh);
            this.pool.release(p.mesh);
        });
        this.particles = [];
        Logger.info("Particle systems allocation indexes completely purged.");
    }
}

// ============================================================================
// PROCEDURAL TRACK ALGORITHMIC SEGMENT BUILDER
// ============================================================================
class TrackGenerator {
    constructor(scene, world, fx) {
        this.scene = scene;
        this.world = world;
        this.fx = fx;
        
        this.segments = [];
        this.activeEntities = [];
        this.materials = {};
        this.physicsMaterials = {};
        
        this.initMaterials();
    }

    initMaterials() {
        this.materials.trackLight = new THREE.MeshStandardMaterial({ color: CONFIG.COLORS.TRACK_LIGHT, roughness: 0.4, metalness: 0.1 });
        this.materials.trackDark = new THREE.MeshStandardMaterial({ color: CONFIG.COLORS.TRACK_DARK, roughness: 0.4, metalness: 0.1 });
        this.materials.checkpoint = new THREE.MeshStandardMaterial({ color: CONFIG.COLORS.ACCENT_BLUE, transparent: true, opacity: 0.4, wireframe: false });
        this.materials.finish = new THREE.MeshStandardMaterial({ color: CONFIG.COLORS.FINISH, roughness: 0.2 });
        this.materials.obstacle = new THREE.MeshStandardMaterial({ color: CONFIG.COLORS.DANGER, roughness: 0.5 });
        this.materials.booster = new THREE.MeshStandardMaterial({ color: CONFIG.COLORS.ACCENT_ORANGE, emissive: CONFIG.COLORS.ACCENT_ORANGE, emissiveIntensity: 0.6 });
        this.materials.coin = new THREE.MeshStandardMaterial({ color: CONFIG.COLORS.COIN, metalness: 0.9, roughness: 0.1 });
        this.materials.gem = new THREE.MeshStandardMaterial({ color: CONFIG.COLORS.GEM, metalness: 0.2, roughness: 0.0, transparent:true, opacity:0.9 });
        this.materials.bridge = new THREE.MeshStandardMaterial({ color: 0x5a4225, roughness: 0.9 }); // Wooden plank visuals

        this.physicsMaterials.ground = new CANNON.Material('ground');
        this.physicsMaterials.obstacle = new CANNON.Material('obstacle');
    }

    generateLevel(totalSegments, isInfinite = false) {
        Logger.info(`Beginning track asset production compilation. Size: ${totalSegments} zones.`);
        this.clearLevel();

        // Safe starter block configuration zone
        this.buildSegment(0, 'SAFE_START');
        this.buildSegment(1, 'SAFE_START');
        
        for (let i = 2; i < totalSegments; i++) {
            if (!isInfinite && i === CONFIG.WORLD.FINISH_SEGMENT) {
                this.buildSegment(i, 'FINISH_ZONE');
                continue;
            }
            if (!isInfinite && i > CONFIG.WORLD.FINISH_SEGMENT) {
                this.buildSegment(i, 'EMPTY_SPACE');
                continue;
            }

            // Procedural distribution matrices via difficulty scales
            let type = 'STANDARD';
            const roll = Math.random();

            if (i % 4 === 0) {
                type = 'CHECKPOINT';
            } else {
                if (i < 6) {
                    // Zone 1: Basic introductory obstacles 
                    type = roll < 0.4 ? 'ROTATING_BARS' : (roll < 0.7 ? 'SPINNER_TRAPS' : 'STANDARD');
                } else if (i < 12) {
                    // Zone 2: Medium threat vectors
                    type = roll < 0.25 ? 'SWINGING_HAMMERS' : (roll < 0.5 ? 'MOVING_WALLS' : (roll < 0.75 ? 'NARROW_BRIDGE' : 'JUMP_PADS'));
                } else {
                    // Zone 3: Maximum algorithmic complexity architectures
                    const types = ['CRUSHERS', 'FALLING_PLATFORMS', 'ROTATING_CYLINDERS', 'SWINGING_HAMMERS', 'MOVING_WALLS', 'NARROW_BRIDGE'];
                    type = types[Math.floor(Math.random() * types.length)];
                }
            }
            this.buildSegment(i, type);
        }
        
        // Contact mechanics definition matrix configuration
        const ballGroundContact = new CANNON.ContactMaterial(
            game.ballPhysicsMaterial,
            this.physicsMaterials.ground,
            { friction: CONFIG.BALL.MATERIAL_FRICTION, restitution: CONFIG.BALL.MATERIAL_RESTITUTION }
        );
        this.world.addContactMaterial(ballGroundContact);
    }

    clearLevel() {
        this.activeEntities.forEach(ent => {
            if (ent.mesh) this.scene.remove(ent.mesh);
            if (ent.body) this.world.removeBody(ent.body);
        });
        this.activeEntities = [];
        this.segments = [];
        Logger.info("Active visual scene graphs and tracking physics grids cleared.");
    }

    buildSegment(index, type) {
        const zOffset = index * CONFIG.WORLD.SEGMENT_LENGTH;
        const width = (type === 'NARROW_BRIDGE') ? 3.5 : CONFIG.WORLD.TRACK_WIDTH;
        const length = CONFIG.WORLD.SEGMENT_LENGTH;
        const thickness = 1.5;

        // Visual alternations configurations (checker boards aesthetics)
        const mat = (index % 2 === 0) ? this.materials.trackLight : this.materials.trackDark;
        const trackMat = (type === 'NARROW_BRIDGE') ? this.materials.bridge : mat;

        if (type === 'EMPTY_SPACE') return;

        // Physical track element structure
        const geo = new THREE.BoxGeometry(width, thickness, length);
        const mesh = new THREE.Mesh(geo, trackMat);
        mesh.position.set(0, -thickness/2, zOffset + length/2);
        mesh.receiveShadow = true;
        this.scene.add(mesh);

        const shape = new CANNON.Box(new CANNON.Vec3(width/2, thickness/2, length/2));
        const body = new CANNON.Body({
            mass: 0,
            shape: shape,
            position: new CANNON.Vec3(0, -thickness/2, zOffset + length/2),
            material: this.physicsMaterials.ground
        });
        this.world.addBody(body);

        this.activeEntities.push({ type: 'TRACK', mesh: mesh, body: body, segmentIndex: index });

        // Component Population Context Parser Engine Injection
        const centerZ = zOffset + length / 2;
        this.spawnCollectibles(centerZ, width, type);

        switch(type) {
            case 'CHECKPOINT':
                this.spawnCheckpoint(centerZ, index);
                break;
            case 'ROTATING_BARS':
                this.spawnRotatingBar(centerZ);
                break;
            case 'SWINGING_HAMMERS':
                this.spawnSwingingHammer(centerZ);
                break;
            case 'MOVING_WALLS':
                this.spawnMovingWall(centerZ, width);
                break;
            case 'JUMP_PADS':
                this.spawnJumpPad(centerZ);
                break;
            case 'FALLING_PLATFORMS':
                // Mutation replacement structure inside specific block frames
                this.modifyToFallingPlatform(this.activeEntities[this.activeEntities.length - 1]);
                break;
            case 'ROTATING_CYLINDERS':
                this.spawnRotatingCylinder(centerZ);
                break;
            case 'CRUSHERS':
                this.spawnCrusher(centerZ);
                break;
            case 'SPINNER_TRAPS':
                this.spawnSpinnerTrap(centerZ);
                break;
            case 'FINISH_ZONE':
                this.spawnFinishLine(centerZ);
                break;
        }
    }

    spawnCollectibles(centerZ, width, type) {
        if (type === 'EMPTY_SPACE' || type === 'FINISH_ZONE') return;

        const count = 3;
        const spacing = CONFIG.WORLD.SEGMENT_LENGTH / (count + 1);
        const startZ = centerZ - CONFIG.WORLD.SEGMENT_LENGTH / 2;

        for (let i = 1; i <= count; i++) {
            const z = startZ + i * spacing;
            const x = (Math.sin(z * 0.1) * (width * 0.3)); // Linear curving wave path placement paths
            
            const itemRoll = Math.random();
            if (itemRoll < 0.65) {
                // Spawn typical Coin geometry
                const geo = new THREE.CylinderGeometry(0.5, 0.5, 0.15, 12);
                geo.rotateX(Math.PI / 2);
                const mesh = new THREE.Mesh(geo, this.materials.coin);
                mesh.position.set(x, 0.8, z);
                mesh.castShadow = true;
                this.scene.add(mesh);
                this.activeEntities.push({ type: 'COIN', mesh: mesh, collected: false, radius: 0.7, pos: new THREE.Vector3(x, 0.8, z) });
            } else if (itemRoll < 0.82) {
                // Spawn high fidelity Gem structures
                const geo = new THREE.OctahedronGeometry(0.4, 0);
                const mesh = new THREE.Mesh(geo, this.materials.gem);
                mesh.position.set(x, 0.9, z);
                mesh.castShadow = true;
                this.scene.add(mesh);
                this.activeEntities.push({ type: 'GEM', mesh: mesh, collected: false, radius: 0.7, pos: new THREE.Vector3(x, 0.9, z) });
            } else if (itemRoll < 0.92) {
                // Spawn Dynamic Speed Booster tracks
                const geo = new THREE.ConeGeometry(0.6, 1.2, 4);
                geo.rotateX(Math.PI / 2);
                const mesh = new THREE.Mesh(geo, this.materials.booster);
                mesh.position.set(x, 0.05, z);
                this.scene.add(mesh);
                this.activeEntities.push({ type: 'BOOSTER', mesh: mesh, triggered: false, radius: 1.0, pos: new THREE.Vector3(x, 0.05, z) });
            }
        }
    }

    spawnCheckpoint(centerZ, segmentIndex) {
        const geo = new THREE.BoxGeometry(CONFIG.WORLD.TRACK_WIDTH, 4, 0.4);
        const mesh = new THREE.Mesh(geo, this.materials.checkpoint);
        mesh.position.set(0, 2, centerZ);
        this.scene.add(mesh);
        
        // Secondary visual framework indicator posts
        const postGeo = new THREE.CylinderGeometry(0.2, 0.2, 4, 8);
        const leftPost = new THREE.Mesh(postGeo, this.materials.obstacle);
        leftPost.position.set(-CONFIG.WORLD.TRACK_WIDTH/2, 2, centerZ);
        const rightPost = leftPost.clone();
        rightPost.position.set(CONFIG.WORLD.TRACK_WIDTH/2, 2, centerZ);
        this.scene.add(leftPost, rightPost);

        this.activeEntities.push({
            type: 'CHECKPOINT',
            mesh: mesh,
            segmentIndex: segmentIndex,
            pos: new THREE.Vector3(0, 1, centerZ),
            triggered: false,
            extraMeshes: [leftPost, rightPost]
        });
    }

    spawnRotatingBar(centerZ) {
        const length = CONFIG.WORLD.TRACK_WIDTH - 2;
        const geo = new THREE.BoxGeometry(length, 0.6, 0.6);
        const mesh = new THREE.Mesh(geo, this.materials.obstacle);
        mesh.position.set(0, 0.3, centerZ);
        mesh.castShadow = true;
        this.scene.add(mesh);

        const shape = new CANNON.Box(new CANNON.Vec3(length/2, 0.3, 0.3));
        const body = new CANNON.Body({
            mass: 0, 
            shape: shape,
            position: new CANNON.Vec3(0, 0.3, centerZ),
            type: CANNON.Body.KINEMATIC
        });
        this.world.addBody(body);

        this.activeEntities.push({
            type: 'ROTATING_BAR',
            mesh: mesh,
            body: body,
            speed: (Math.random() > 0.5 ? 1 : -1) * (1.5 + Math.random() * 1.5),
            angle: 0
        });
    }

    spawnSwingingHammer(centerZ) {
        const pivotHeight = 7.0;
        const armLength = 5.0;
        
        const group = new THREE.Group();
        group.position.set(0, pivotHeight, centerZ);
        
        const armGeo = new THREE.CylinderGeometry(0.1, 0.1, armLength, 8);
        const arm = new THREE.Mesh(armGeo, this.materials.trackLight);
        arm.position.y = -armLength / 2;
        
        const headGeo = new THREE.CylinderGeometry(1.2, 1.2, 2.5, 12);
        headGeo.rotateZ(Math.PI / 2);
        const head = new THREE.Mesh(headGeo, this.materials.obstacle);
        head.position.y = -armLength;
        head.castShadow = true;
        
        group.add(arm, head);
        this.scene.add(group);

        const shape = new CANNON.Cylinder(1.2, 1.2, 2.5, 12);
        // Align cannon cylinder shape vectors internally
        const q = new CANNON.Quaternion();
        q.setFromAxisAngle(new CANNON.Vec3(0,0,1), Math.PI/2);
        
        const body = new CANNON.Body({
            mass: 0,
            type: CANNON.Body.KINEMATIC,
            position: new CANNON.Vec3(0, pivotHeight - armLength, centerZ)
        });
        body.addShape(shape, new CANNON.Vec3(), q);
        this.world.addBody(body);

        this.activeEntities.push({
            type: 'SWINGING_HAMMER',
            mesh: group,
            body: body,
            pivotY: pivotHeight,
            armLen: armLength,
            centerZ: centerZ,
            timeOffset: Math.random() * Math.PI * 2,
            speed: 2.2 + Math.random() * 1.0
        });
    }

    spawnMovingWall(centerZ, trackWidth) {
        const wallW = 5.0;
        const geo = new THREE.BoxGeometry(wallW, 2.5, 1.0);
        const mesh = new THREE.Mesh(geo, this.materials.obstacle);
        mesh.position.set(0, 1.25, centerZ);
        mesh.castShadow = true;
        this.scene.add(mesh);

        const shape = new CANNON.Box(new CANNON.Vec3(wallW/2, 1.25, 0.5));
        const body = new CANNON.Body({
            mass: 0,
            type: CANNON.Body.KINEMATIC,
            shape: shape,
            position: new CANNON.Vec3(0, 1.25, centerZ)
        });
        this.world.addBody(body);

        this.activeEntities.push({
            type: 'MOVING_WALL',
            mesh: mesh,
            body: body,
            centerZ: centerZ,
            range: (trackWidth - wallW) / 2,
            timeOffset: Math.random() * Math.PI,
            speed: 2.0 + Math.random() * 1.5
        });
    }

    spawnJumpPad(centerZ) {
        const geo = new THREE.BoxGeometry(4, 0.2, 4);
        const mesh = new THREE.Mesh(geo, this.materials.booster);
        mesh.position.set(0, 0.1, centerZ);
        this.scene.add(mesh);

        this.activeEntities.push({
            type: 'JUMP_PAD',
            mesh: mesh,
            radius: 2.5,
            pos: new THREE.Vector3(0, 0.1, centerZ),
            force: 28
        });
    }

    modifyToFallingPlatform(trackSegmentEntity) {
        // Mutates a standard tracking deck architecture into simulated physics blocks responding to impacts
        trackSegmentEntity.type = 'FALLING_PLATFORM';
        trackSegmentEntity.mesh.material = this.materials.trackDark.clone();
        trackSegmentEntity.mesh.material.color.setHex(0x554455);
        trackSegmentEntity.triggered = false;
        trackSegmentEntity.timer = 0.8; // Time delay mechanics structural frame metrics
    }

    spawnRotatingCylinder(centerZ) {
        const rad = 2.0;
        const len = CONFIG.WORLD.TRACK_WIDTH - 1;
        const geo = new THREE.CylinderGeometry(rad, rad, len, 16);
        geo.rotateZ(Math.PI / 2);
        
        const mesh = new THREE.Mesh(geo, this.materials.trackLight);
        mesh.position.set(0, 0.2, centerZ);
        mesh.castShadow = true;
        this.scene.add(mesh);

        const shape = new CANNON.Cylinder(rad, rad, len, 16);
        const q = new CANNON.Quaternion();
        q.setFromAxisAngle(new CANNON.Vec3(0,0,1), Math.PI/2);
        
        const body = new CANNON.Body({
            mass: 0,
            type: CANNON.Body.KINEMATIC,
            position: new CANNON.Vec3(0, 0.2, centerZ)
        });
        body.addShape(shape, new CANNON.Vec3(), q);
        this.world.addBody(body);

        this.activeEntities.push({
            type: 'ROTATING_CYLINDER',
            mesh: mesh,
            body: body,
            speed: (Math.random() > 0.5 ? 2.5 : -2.5)
        });
    }

    spawnCrusher(centerZ) {
        const w = CONFIG.WORLD.TRACK_WIDTH - 1;
        const geo = new THREE.BoxGeometry(w, 2.0, 4.0);
        const mesh = new THREE.Mesh(geo, this.materials.obstacle);
        mesh.position.set(0, 5.0, centerZ);
        mesh.castShadow = true;
        this.scene.add(mesh);

        const shape = new CANNON.Box(new CANNON.Vec3(w/2, 1.0, 2.0));
        const body = new CANNON.Body({
            mass: 0,
            type: CANNON.Body.KINEMATIC,
            shape: shape,
            position: new CANNON.Vec3(0, 5.0, centerZ)
        });
        this.world.addBody(body);

        this.activeEntities.push({
            type: 'CRUSHER',
            mesh: mesh,
            body: body,
            centerZ: centerZ,
            state: 'UP', // UP, DROPPING, DOWN, RISING
            timer: Math.random() * 2.0,
            baseY: 5.0,
            crushY: 1.0
        });
    }

    spawnSpinnerTrap(centerZ) {
        const size = 1.8;
        const geo = new THREE.BoxGeometry(size, size, size);
        const mesh = new THREE.Mesh(geo, this.materials.obstacle);
        const xPos = (Math.random() - 0.5) * (CONFIG.WORLD.TRACK_WIDTH - 4);
        mesh.position.set(xPos, size/2 + 0.1, centerZ);
        mesh.castShadow = true;
        this.scene.add(mesh);

        const shape = new CANNON.Box(new CANNON.Vec3(size/2, size/2, size/2));
        const body = new CANNON.Body({
            mass: 0,
            type: CANNON.Body.KINEMATIC,
            shape: shape,
            position: new CANNON.Vec3(xPos, size/2 + 0.1, centerZ)
        });
        this.world.addBody(body);

        this.activeEntities.push({
            type: 'SPINNER',
            mesh: mesh,
            body: body,
            rotX: Math.random() * 3,
            rotY: Math.random() * 3,
            rotZ: Math.random() * 3
        });
    }

    spawnFinishLine(centerZ) {
        const geo = new THREE.BoxGeometry(CONFIG.WORLD.TRACK_WIDTH, 0.2, 4.0);
        
        // Checker pattern procedural compilation mappings
        const canvas = document.createElement('canvas');
        canvas.width = 64; canvas.height = 64;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff'; ctx.fillRect(0,0,64,64);
        ctx.fillStyle = '#000000'; ctx.fillRect(0,0,32,32); ctx.fillRect(32,32,32,32);
        const tex = new THREE.CanvasTexture(canvas);
        tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(4, 1);

        const finishMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 });
        const mesh = new THREE.Mesh(geo, finishMat);
        mesh.position.set(0, 0.05, centerZ);
        this.scene.add(mesh);

        // Arched structural framework definition systems
        const archGeo = new THREE.BoxGeometry(0.5, 6, 0.5);
        const leftP = new THREE.Mesh(archGeo, this.materials.trackDark); leftP.position.set(-CONFIG.WORLD.TRACK_WIDTH/2, 3, centerZ);
        const rightP = new THREE.Mesh(archGeo, this.materials.trackDark); rightP.position.set(CONFIG.WORLD.TRACK_WIDTH/2, 3, centerZ);
        
        const topGeo = new THREE.BoxGeometry(CONFIG.WORLD.TRACK_WIDTH, 0.8, 0.5);
        const topB = new THREE.Mesh(topGeo, this.materials.trackDark); topB.position.set(0, 6, centerZ);
        
        this.scene.add(leftP, rightP, topB);

        this.activeEntities.push({
            type: 'FINISH',
            mesh: mesh,
            pos: new THREE.Vector3(0, 0, centerZ),
            radius: 2.5,
            extraMeshes: [leftP, rightP, topB]
        });
    }

    updateObstacles(dt, ballPos) {
        this.activeEntities.forEach(ent => {
            // Processing optimization framework context filters
            if (ent.body && Math.abs(ent.body.position.z - ballPos.z) > 120) return;

            switch(ent.type) {
                case 'ROTATING_BAR':
                    ent.angle += ent.speed * dt;
                    ent.body.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), ent.angle);
                    ent.mesh.quaternion.copy(ent.body.quaternion);
                    break;

                case 'SWINGING_HAMMER':
                    const angle = Math.sin(game.clock.getElapsedTime() * ent.speed + ent.timeOffset) * (Math.PI / 3);
                    ent.mesh.rotation.z = angle;
                    
                    const nextX = Math.sin(angle) * ent.armLen;
                    const nextY = ent.pivotY - Math.cos(angle) * ent.armLen;
                    ent.body.position.set(nextX, nextY, ent.centerZ);
                    ent.body.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 0, 1), angle);
                    break;

                case 'MOVING_WALL':
                    const targetX = Math.sin(game.clock.getElapsedTime() * ent.speed + ent.timeOffset) * ent.range;
                    ent.body.position.x = targetX;
                    ent.mesh.position.x = targetX;
                    break;

                case 'ROTATING_CYLINDER':
                    // Kinematic structural transformations directly maps onto standard vectors
                    const rotQ = new CANNON.Quaternion();
                    rotQ.setFromAxisAngle(new CANNON.Vec3(1, 0, 0), ent.speed * dt);
                    ent.body.quaternion = ent.body.quaternion.mult(rotQ);
                    ent.mesh.quaternion.copy(ent.body.quaternion);
                    break;

                case 'SPINNER':
                    ent.mesh.rotation.x += ent.rotX * dt;
                    ent.mesh.rotation.y += ent.rotY * dt;
                    ent.mesh.rotation.z += ent.rotZ * dt;
                    ent.body.quaternion.copy(ent.mesh.quaternion);
                    break;

                case 'CRUSHER':
                    ent.timer -= dt;
                    if (ent.timer <= 0) {
                        if (ent.state === 'UP') { ent.state = 'DROPPING'; ent.timer = 0.15; }
                        else if (ent.state === 'DROPPING') { ent.state = 'DOWN'; ent.timer = 0.8; game.cameraShake = 0.4; sound.playCrash(); }
                        else if (ent.state === 'DOWN') { ent.state = 'RISING'; ent.timer = 1.5; }
                        else if (ent.state === 'RISING') { ent.state = 'UP'; ent.timer = Math.random() * 1.5 + 0.5; }
                    }

                    let curY = ent.body.position.y;
                    if (ent.state === 'DROPPING') {
                        curY -= (ent.baseY - ent.crushY) * (dt / 0.15);
                    } else if (ent.state === 'RISING') {
                        curY += (ent.baseY - ent.crushY) * (dt / 1.5);
                    }
                    curY = Math.max(ent.crushY, Math.min(ent.baseY, curY));
                    ent.body.position.y = curY;
                    ent.mesh.position.y = curY;
                    break;

                case 'FALLING_PLATFORM':
                    if (ent.triggered) {
                        ent.timer -= dt;
                        // Visual oscillations representing architectural fatigue before release
                        ent.mesh.position.x = (Math.random() - 0.5) * 0.15;
                        ent.mesh.material.color.setHex(0xff3333);
                        
                        if (ent.timer <= 0) {
                            // Convert static architecture structural grids to active dynamics rigid bodies matrix
                            ent.body.type = CANNON.Body.DYNAMIC;
                            ent.body.mass = 200;
                            ent.body.updateMassProperties();
                            ent.type = 'FALLEN_DEBRIS'; // Avoid multi re-triggers loop contexts
                        }
                    }
                    break;
                case 'COIN':
                case 'GEM':
                    ent.mesh.rotation.y += 2.0 * dt;
                    break;
            }
        });

        // Procedural runtime expansions handling matrices inside Infinite Engine state
        if (state.infiniteMode && ballPos.z > (this.segments.length - 8) * CONFIG.WORLD.SEGMENT_LENGTH) {
            const nextIdx = this.segments.length;
            this.segments.push(nextIdx);
            const types = ['STANDARD', 'ROTATING_BARS', 'SWINGING_HAMMERS', 'MOVING_WALLS', 'JUMP_PADS', 'CRUSHERS', 'SPINNER_TRAPS'];
            const chosen = types[Math.floor(Math.random() * types.length)];
            this.buildSegment(nextIdx, chosen);
            Logger.perf(`Infinite Engine appended running computational segment layout context index ${nextIdx}`);
            
            // Garbage cleanup performance scaling architecture routines
            this.cleanupPassedSegments(ballPos.z - 90);
        }
    }

    cleanupPassedSegments(zThreshold) {
        for (let i = this.activeEntities.length - 1; i >= 0; i--) {
            const ent = this.activeEntities[i];
            let zPos = 0;
            if (ent.body) zPos = ent.body.position.z;
            else if (ent.mesh) zPos = ent.mesh.position.z;
            else if (ent.pos) zPos = ent.pos.z;

            if (zPos < zThreshold) {
                if (ent.mesh) this.scene.remove(ent.mesh);
                if (ent.body) this.world.removeBody(ent.body);
                if (ent.extraMeshes) ent.extraMeshes.forEach(m => this.scene.remove(m));
                this.activeEntities.splice(i, 1);
            }
        }
    }
}

// ============================================================================
// MAIN CORE INTERACTION GAME ENGINE
// ============================================================================
class GameEngine {
    constructor() {
        this.container = null;
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.world = null;
        this.clock = null;
        
        // Physics components definitions
        this.ballBody = null;
        this.ballMesh = null;
        this.ballPhysicsMaterial = new CANNON.Material('ball');
        
        this.trackGen = null;
        this.fx = null;
        
        // FX tracking contexts
        this.cameraShake = 0.0;
        this.boostTimer = 0.0;
        this.invincibilityTimer = 0.0;
        
        this.isInitialized = false;
    }

    init() {
        if (this.isInitialized) return;
        Logger.info("Constructing Canvas Pipeline Viewports context matrices...");
        
        this.clock = new THREE.Clock();

        // Three.js Render Core Init
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x0f1621);
        this.scene.fog = new THREE.FogExp2(0x0f1621, 0.007);

        this.camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
        
        this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.shadowMap.enabled = CONFIG.WORLD.SHADOWS_ENABLED;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.0;
        document.body.appendChild(this.renderer.domElement);

        // Cannon-es Physics Simulation Init
        this.world = new CANNON.World();
        this.world.gravity.set(0, CONFIG.WORLD.GRAVITY, 0);
        this.world.broadphase = new CANNON.SAPBroadphase(this.world);
        this.world.solver.iterations = 10;
        this.world.defaultContactMaterial.friction = 0.1;

        // Visual and Environmental Architectures Compilation Injection
        this.setupEnvironment();
        
        // Local module instantiations mappings
        this.fx = new ParticleSystemEngine(this.scene);
        this.trackGen = new TrackGenerator(this.scene, this.world, this.fx);
        
        input.init();
        UI.init();

        this.buildPlayerBall();
        this.setupPhysicsCollisions();

        window.addEventListener('resize', () => this.onWindowResize());
        
        // Kickstart runtime engine loop infrastructure
        this.isInitialized = true;
        Logger.info("Core architecture boot sequence terminated successfully. System running.");
        this.animate();
    }

    setupEnvironment() {
        const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
        this.scene.add(ambientLight);

        this.dirLight = new THREE.DirectionalLight(0xffffff, 1.2);
        this.dirLight.position.set(30, 50, -20);
        this.dirLight.castShadow = true;
        this.dirLight.shadow.mapSize.width = 2048;
        this.dirLight.shadow.mapSize.height = 2048;
        this.dirLight.shadow.camera.near = 0.5;
        this.dirLight.shadow.camera.far = 150;
        const d = 25;
        this.dirLight.shadow.camera.left = -d;
        this.dirLight.shadow.camera.right = d;
        this.dirLight.shadow.camera.top = d;
        this.dirLight.shadow.camera.bottom = -d;
        this.dirLight.shadow.bias = -0.0005;
        this.scene.add(this.dirLight);

        // Procedural Skybox dome structure mapping
        const skyGeo = new THREE.SphereGeometry(500, 32, 15);
        const skyMat = new THREE.MeshBasicMaterial({
            color: 0x17223b,
            side: THREE.BackSide
        });
        const sky = new THREE.Mesh(skyGeo, skyMat);
        this.scene.add(sky);

        // Add cloud clusters inside atmospheric layer vectors
        this.cloudsGroup = new THREE.Group();
        const cloudGeo = new THREE.DodecahedronGeometry(5, 1);
        const cloudMat = new THREE.MeshLambertMaterial({ color: 0x2e3d52, transparent: true, opacity: 0.6 });
        for(let i=0; i<20; i++) {
            const m = new THREE.Mesh(cloudGeo, cloudMat);
            m.position.set((Math.random()-0.5)*300, 40 + Math.random()*20, Math.random()*600);
            m.scale.set(Math.random()*2+1, Math.random()*1+0.5, Math.random()*3+1);
            this.cloudsGroup.add(m);
        }
        this.scene.add(this.cloudsGroup);
    }

    toggleShadows(enabled) {
        if (this.renderer) {
            this.renderer.shadowMap.enabled = enabled;
            this.scene.traverse((node) => {
                if (node instanceof THREE.Mesh) {
                    node.castShadow = enabled;
                    node.receiveShadow = enabled;
                }
            });
            Logger.info(`Render tracking context shadow maps configured to: ${enabled}`);
        }
    }

    buildPlayerBall() {
        // High quality physical layout configuration sphere mapping
        const geo = new THREE.SphereGeometry(CONFIG.BALL.RADIUS, 32, 32);
        
        // Generate an administrative segmented stripe texture mapping context programmatically for visible rotation trackers
        const canvas = document.createElement('canvas');
        canvas.width = 128; canvas.height = 128;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ff3366'; ctx.fillRect(0,0,128,128);
        ctx.fillStyle = '#ffffff'; ctx.fillRect(0,48,128,32); ctx.fillRect(48,0,32,128);
        const tex = new THREE.CanvasTexture(canvas);

        const mat = new THREE.MeshStandardMaterial({
            map: tex,
            roughness: 0.2,
            metalness: 0.1
        });
        
        this.ballMesh = new THREE.Mesh(geo, mat);
        this.ballMesh.castShadow = true;
        this.ballMesh.receiveShadow = true;
        this.scene.add(this.ballMesh);

        const shape = new CANNON.Sphere(CONFIG.BALL.RADIUS);
        this.ballBody = new CANNON.Body({
            mass: CONFIG.BALL.MASS,
            shape: shape,
            linearDamping: CONFIG.BALL.LINEAR_DAMPING,
            angularDamping: CONFIG.BALL.ANGULAR_DAMPING,
            material: this.ballPhysicsMaterial
        });
        
        // Primary operational initialization coordinate placement vectors
        this.ballBody.position.set(0, 2, 0);
        this.world.addBody(this.ballBody);
    }

    setupPhysicsCollisions() {
        // High fidelity rapid collision dispatchers implementation matrix bindings
        this.ballBody.addEventListener('collide', (e) => {
            const target = e.body;
            if (!target) return;

            // Extract contact velocity thresholds to calibrate crash impact registers
            const impactVelocity = e.contact.getImpactVelocityAlongNormal();
            if (impactVelocity > 6.0) {
                sound.playCrash();
                this.cameraShake = Math.min(0.6, impactVelocity * 0.05);
                
                // Track down structural context definitions under contact frameworks
                this.trackGen.activeEntities.forEach(ent => {
                    if (ent.body === target && ent.type === 'FALLING_PLATFORM') {
                        ent.triggered = true;
                        Logger.info("Falling platform matrix structural decomposition cycle triggered.");
                    }
                });
            }
        });
    }

    startRun() {
        Logger.info(`Starting execution configuration instance sequence. Mode: ${state.infiniteMode ? 'INFINITE' : 'CAMPAIGN'}`);
        state.reset();
        
        this.fx.clearAll();
        this.trackGen.generateLevel(CONFIG.WORLD.TOTAL_SEGMENTS, state.infiniteMode);

        // Standard position reconfiguration vectors
        this.ballBody.position.set(0, 2, 0);
        this.ballBody.velocity.set(0, 0, 0);
        this.ballBody.angularVelocity.set(0, 0, 0);
        this.ballBody.quaternion.set(0, 0, 0, 1);
        
        this.boostTimer = 0;
        this.invincibilityTimer = 1.0; // Visual allocation grace periods protection buffer frames
        
        UI.showScreen('hud-overlay');
        sound.playBGM();
        this.clock.getDelta(); // Clear performance time step balance allocations
    }

    pause() {
        if (!state.isPlaying || state.isPaused) return;
        state.isPaused = true;
        UI.showScreen('pause-screen');
        Logger.info("Engine structural clock calculations paused.");
    }

    resume() {
        if (!state.isPlaying || !state.isPaused) return;
        state.isPaused = false;
        UI.showScreen('hud-overlay');
        this.clock.getDelta(); // Synchronize delta buffer mechanics step frames
        Logger.info("Engine clock physics loop active status recovered.");
    }

    abortToMenu() {
        state.isPlaying = false;
        state.isPaused = false;
        state.isGameOver = false;
        state.isVictory = false;
        state.isMenu = true;
        sound.stopBGM();
        this.fx.clearAll();
        this.trackGen.clearLevel();
        UI.showScreen('main-menu');
        Logger.info("Aborted simulation runs context instance safely. System state: MENU.");
    }

    respawn() {
        const failed = state.loseLife();
        if (failed) return;

        this.fx.spawnBurst(this.ballMesh.position, CONFIG.COLORS.DANGER, 30, 12);
        
        // Hard reset physics state vectors to zero points safely
        this.ballBody.position.copy(state.lastCheckpointPosition);
        this.ballBody.velocity.set(0, 0, 0);
        this.ballBody.angularVelocity.set(0, 0, 0);
        this.ballBody.quaternion.set(0, 0, 0, 1);
        
        this.boostTimer = 0;
        this.invincibilityTimer = 1.5;
        this.cameraShake = 0.5;

        // Perform programmatic clean up structures inside localized parameters
        this.fx.spawnBurst(state.lastCheckpointPosition, CONFIG.COLORS.ACCENT_BLUE, 20, 8);
        Logger.info(`Respawn dispatched context coordinate framework: [${state.lastCheckpointPosition.x}, ${state.lastCheckpointPosition.y}, ${state.lastCheckpointPosition.z}]`);
    }

    processTriggers() {
        const bPos = this.ballMesh.position;
        const ents = this.trackGen.activeEntities;

        for (let i = 0; i < ents.length; i++) {
            const ent = ents[i];
            if (ent.collected || ent.triggered) continue;

            // Matrix Euclidean space calculation parameters mappings
            if (ent.type === 'COIN' || ent.type === 'GEM' || ent.type === 'BOOSTER') {
                const dist = bPos.distanceTo(ent.pos);
                if (dist < (CONFIG.BALL.RADIUS + ent.radius)) {
                    if (ent.type === 'COIN') {
                        ent.collected = true;
                        this.scene.remove(ent.mesh);
                        state.addCoin();
                        sound.playCoin();
                        this.fx.spawnBurst(ent.pos, CONFIG.COLORS.COIN, 8, 4);
                    } else if (ent.type === 'GEM') {
                        ent.collected = true;
                        this.scene.remove(ent.mesh);
                        state.addGem();
                        sound.playCoin();
                        this.fx.spawnBurst(ent.pos, CONFIG.COLORS.GEM, 15, 6);
                    } else if (ent.type === 'BOOSTER') {
                        ent.triggered = true;
                        this.scene.remove(ent.mesh);
                        this.boostTimer = 2.0; // Two full seconds of structural maximum velocity thrust cycles
                        state.addMultiplier(1);
                        sound.playJump();
                        this.fx.spawnBurst(ent.pos, CONFIG.COLORS.ACCENT_ORANGE, 12, 7);
                        Logger.info("Applied speed booster core energy matrix acceleration.");
                    }
                }
            } else if (ent.type === 'CHECKPOINT') {
                if (bPos.z >= ent.pos.z && state.lastCheckpointSegment < ent.segmentIndex) {
                    ent.triggered = true;
                    state.lastCheckpointPosition.copy(ent.pos);
                    state.lastCheckpointSegment = ent.segmentIndex;
                    ent.mesh.material.color.setHex(CONFIG.COLORS.FINISH); // Visual feedback confirmation update
                    sound.playCoin();
                    this.fx.spawnBurst(ent.pos, CONFIG.COLORS.ACCENT_BLUE, 25, 5);
                    Logger.info(`Checkpoint verification secured. Registered segment slot index ID: ${ent.segmentIndex}`);
                }
            } else if (ent.type === 'JUMP_PAD') {
                const dist = bPos.distanceTo(ent.pos);
                if (dist < (CONFIG.BALL.RADIUS + ent.radius) && Math.abs(bPos.y - ent.pos.y) < 1.2) {
                    sound.playJump();
                    this.ballBody.velocity.y = ent.force;
                    ent.triggered = true;
                    setTimeout(() => ent.triggered = false, 500); // Reset local bounce configuration buffers
                    this.fx.spawnBurst(ent.pos, CONFIG.COLORS.ACCENT_ORANGE, 10, 8);
                }
            } else if (ent.type === 'FINISH') {
                const dist = bPos.distanceTo(ent.pos);
                if (dist < (CONFIG.BALL.RADIUS + ent.radius)) {
                    ent.triggered = true;
                    state.triggerVictory();
                    this.fx.spawnBurst(bPos, CONFIG.COLORS.FINISH, 60, 15);
                }
            }
        }
    }

    checkBoundaries() {
        // Fall zone threshold logic checking frameworks
        if (this.ballMesh.position.y < -12.0 && state.isPlaying) {
            this.respawn();
        }
    }

    updatePhysicsEngine(dt) {
        if (!state.isPlaying || state.isPaused) return;

        // Base structural input processing allocations matrices mapping
        const steer = input.getSteer();
        const fwdFactor = input.getForward();

        // Calculate current performance speed modifiers matrix vectors
        let appliedFwd = CONFIG.BALL.FORWARD_FORCE * fwdFactor;
        let appliedSteer = CONFIG.BALL.STEER_FORCE * steer;

        if (this.boostTimer > 0) {
            this.boostTimer -= dt;
            appliedFwd *= 2.2; // Kinetic energy booster calculations overrides
        }

        if (this.invincibilityTimer > 0) {
            this.invincibilityTimer -= dt;
        }

        // Apply physical rolling rotational engine torque force distributions inside system parameters
        // Force Z direction for forward rolling velocity axis tracking maps
        this.ballBody.applyForce(new CANNON.Vec3(0, 0, appliedFwd), this.ballBody.position);
        this.ballBody.applyForce(new CANNON.Vec3(appliedSteer, 0, 0), this.ballBody.position);

        // Clamp analytical operational velocities boundaries lists to maintain platform playabilities
        const vel = this.ballBody.velocity;
        const maxZ = this.boostTimer > 0 ? CONFIG.BALL.MAX_VELOCITY_Z * 1.6 : CONFIG.BALL.MAX_VELOCITY_Z;
        
        if (Math.abs(vel.x) > CONFIG.BALL.MAX_VELOCITY_X) {
            vel.x = Math.sign(vel.x) * CONFIG.BALL.MAX_VELOCITY_X;
        }
        if (vel.z > maxZ) vel.z = maxZ;
        if (vel.z < -10) vel.z = -10; // Avoid reversing endlessly backwards beyond parameters

        // Synchronize data states loops across processing interfaces engines frames
        this.world.step(CONFIG.WORLD.TIME_STEP, dt, CONFIG.WORLD.MAX_SUB_STEPS);
        
        this.ballMesh.position.copy(this.ballBody.position);
        this.ballMesh.quaternion.copy(this.ballBody.quaternion);

        // Update real-time distance progression evaluations
        state.updateDistance(this.ballMesh.position.z);
    }

    updateCameraEngine(dt) {
        // High fidelity procedural smoothly interpolated following systems
        const bPos = this.ballMesh.position;
        const targetCam = new THREE.Vector3(
            bPos.x * 0.4, // Slight linear tracking dampening on the side horizontal axis alignment
            bPos.y + CONFIG.CAMERA.OFFSET_Y,
            bPos.z - CONFIG.CAMERA.OFFSET_Z
        );

        // Active dynamic focal length zoom tracking variations responding to current velocities structures
        if (this.ballBody) {
            const speedZ = this.ballBody.velocity.z;
            const dynamicZoom = Math.max(0, speedZ * 0.12);
            targetCam.z -= dynamicZoom;
            targetCam.y += dynamicZoom * 0.2;
        }

        this.camera.position.lerp(targetCam, CONFIG.CAMERA.LERP_FACTOR);
        
        const lookTarget = new THREE.Vector3(bPos.x, bPos.y + CONFIG.CAMERA.LOOK_AT_OFFSET_Y, bPos.z);
        this.camera.lookAt(lookTarget);

        // Apply visual trauma screenshakes parameters variations
        if (this.cameraShake > 0) {
            this.camera.position.x += (Math.random() - 0.5) * this.cameraShake;
            this.camera.position.y += (Math.random() - 0.5) * this.cameraShake;
            this.camera.position.z += (Math.random() - 0.5) * this.cameraShake;
            this.cameraShake -= dt * 2.5; // Exponential speed mitigation decay cycle frames
        }

        // Align main light rig projection centers on the player grid coordinate allocations maps
        if (this.dirLight) {
            this.dirLight.position.set(bPos.x + 30, bPos.y + 50, bPos.z - 20);
            this.dirLight.target = this.ballMesh;
        }
        
        // Background environmental animation adjustments tracking loops
        if (this.cloudsGroup) {
            this.cloudsGroup.position.z = bPos.z * 0.95; // Parallex illusion implementation mechanics
        }
    }

    onWindowResize() {
        this.camera.aspect = window.innerWidth / window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        Logger.info(`Viewport resolution structural recalculation mapped: ${window.innerWidth}x${window.innerHeight}`);
    }

    animate() {
        requestAnimationFrame(() => this.animate());

        // Lock rendering step frameworks to calculate stable increments
        let dt = this.clock.getDelta();
        if (dt > 0.1) dt = 0.1; // Restrict system divergence loops from long frozen background tabs updates

        this.updatePhysicsEngine(dt);
        this.trackGen.updateObstacles(dt, this.ballMesh.position);
        this.processTriggers();
        this.checkBoundaries();
        this.fx.update(dt);
        this.updateCameraEngine(dt);

        this.renderer.render(this.scene, this.camera);
    }
}

// Instantiate Global Context Module Component Instance References
const game = new GameEngine();

// Primary standard asynchronous system initialization processing callback hook structure
window.addEventListener('DOMContentLoaded', () => {
    Logger.info("Asynchronous DOM architecture context parsing completed successfully.");
    game.init();
});