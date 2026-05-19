'use strict';

// ─── Canvas setup ────────────────────────────────────────────────────────────
const canvas = document.getElementById('gameCanvas');
const ctx    = canvas.getContext('2d');
const CW = canvas.width;   // 1000
const CH = canvas.height;  // 580

// ─── Table geometry ──────────────────────────────────────────────────────────
const RAIL   = 54;          // Width of rail (wood + cushion)
const CUSH   = 10;          // Cushion rubber thickness inside rail
const PL = RAIL, PR = CW - RAIL;   // Playing area left/right
const PT = RAIL, PB = CH - RAIL;   // Playing area top/bottom
const PW = PR - PL;
const PH = PB - PT;
const HEAD_X = PL + PW * 0.25;     // Head string X
const FOOT_X = PL + PW * 0.75;     // Foot spot X
const MID_Y  = (PT + PB) / 2;

// ─── Physics constants ────────────────────────────────────────────────────────
const BALL_R   = 13;
const POCKET_R = 24;
const FRICTION  = 0.9882;   // Per-frame rolling friction
const BALL_REST = 0.93;     // Ball-ball restitution
const CUSH_REST = 0.76;     // Cushion restitution
const MIN_VEL   = 0.06;
const MAX_POWER = 22;
const SUBSTEPS  = 4;        // Physics substeps per frame

// ─── Pocket positions ─────────────────────────────────────────────────────────
const POCKETS = [
    { x: PL - 4,       y: PT - 4       },   // TL
    { x: (PL+PR) / 2,  y: PT - 7       },   // TC
    { x: PR + 4,       y: PT - 4       },   // TR
    { x: PL - 4,       y: PB + 4       },   // BL
    { x: (PL+PR) / 2,  y: PB + 7       },   // BC
    { x: PR + 4,       y: PB + 4       },   // BR
];

// ─── Ball colour data ─────────────────────────────────────────────────────────
const BALL_COLOR = [
    '#F0F0F0',  // 0  cue
    '#F5C500',  // 1  yellow
    '#1A52C0',  // 2  blue
    '#C82020',  // 3  red
    '#7A1A98',  // 4  purple
    '#E06010',  // 5  orange
    '#127030',  // 6  green
    '#5A2008',  // 7  maroon
    '#181818',  // 8  black
    '#F5C500',  // 9  yellow (stripe)
];

// ─── Audio ────────────────────────────────────────────────────────────────────
let audioCtx  = null;
let soundEnabled = false;

function enableAudio() {
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        soundEnabled = true;
        document.getElementById('soundBtn').textContent = '🔊 Sound On';
    }
}

function playClick(volume, pitch = 900) {
    if (!audioCtx || !soundEnabled) return;
    const t = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.type = 'sine';
    osc.frequency.setValueAtTime(pitch, t);
    osc.frequency.exponentialRampToValueAtTime(pitch * 0.25, t + 0.12);
    gain.gain.setValueAtTime(Math.min(1, volume), t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    osc.start(t);
    osc.stop(t + 0.13);
}

function playPocket() {
    if (!audioCtx || !soundEnabled) return;
    const t = audioCtx.currentTime;
    const len = audioCtx.sampleRate * 0.35;
    const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (audioCtx.sampleRate * 0.04));
    const src = audioCtx.createBufferSource();
    const flt = audioCtx.createBiquadFilter();
    const gain = audioCtx.createGain();
    flt.type = 'lowpass'; flt.frequency.value = 350;
    src.buffer = buf;
    src.connect(flt); flt.connect(gain); gain.connect(audioCtx.destination);
    gain.gain.setValueAtTime(0.7, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    src.start(t);
}

// ─── Ball class ────────────────────────────────────────────────────────────────
class Ball {
    constructor(num, x, y) {
        this.num    = num;
        this.x      = x;
        this.y      = y;
        this.vx     = 0;
        this.vy     = 0;
        this.spin   = 0;   // anglular velocity (rad/frame) — visual only
        this.angle  = 0;   // accumulated rotation
        this.active = true;
        this.r      = BALL_R;
    }

    get color()    { return BALL_COLOR[this.num]; }
    get isStripe() { return this.num === 9; }

    speed()    { return Math.hypot(this.vx, this.vy); }
    isMoving() { return this.speed() > MIN_VEL; }

    update(dt) {
        if (!this.active) return;
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        this.vx *= FRICTION;
        this.vy *= FRICTION;
        if (Math.abs(this.vx) < MIN_VEL) this.vx = 0;
        if (Math.abs(this.vy) < MIN_VEL) this.vy = 0;
        // Update visual roll angle
        this.angle += this.speed() * dt / this.r;
    }

    checkCushions() {
        if (!this.active) return;
        const bounds = [
            { cond: this.x - this.r < PL + CUSH, fix: () => { this.x = PL + CUSH + this.r; this.vx =  Math.abs(this.vx) * CUSH_REST; playClick(Math.min(1, Math.abs(this.vx) * 0.055), 550); } },
            { cond: this.x + this.r > PR - CUSH, fix: () => { this.x = PR - CUSH - this.r; this.vx = -Math.abs(this.vx) * CUSH_REST; playClick(Math.min(1, Math.abs(this.vx) * 0.055), 550); } },
            { cond: this.y - this.r < PT + CUSH, fix: () => { this.y = PT + CUSH + this.r; this.vy =  Math.abs(this.vy) * CUSH_REST; playClick(Math.min(1, Math.abs(this.vy) * 0.055), 550); } },
            { cond: this.y + this.r > PB - CUSH, fix: () => { this.y = PB - CUSH - this.r; this.vy = -Math.abs(this.vy) * CUSH_REST; playClick(Math.min(1, Math.abs(this.vy) * 0.055), 550); } },
        ];
        for (const b of bounds) if (b.cond) b.fix();
    }

    checkPocket() {
        if (!this.active) return false;
        for (const p of POCKETS) {
            if ((this.x-p.x)**2 + (this.y-p.y)**2 < POCKET_R ** 2) {
                this.active = false;
                this.vx = this.vy = 0;
                playPocket();
                return true;
            }
        }
        return false;
    }

    draw() {
        if (!this.active) return;
        const { x, y, r } = this;

        // Shadow
        ctx.save();
        ctx.globalAlpha = 0.22;
        ctx.fillStyle = '#000';
        ctx.beginPath();
        ctx.ellipse(x + 3, y + 5, r * 0.88, r * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Clip circle
        ctx.save();
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.clip();

        // Base sphere gradient
        const sph = ctx.createRadialGradient(x - r*0.28, y - r*0.32, r*0.05, x + r*0.1, y + r*0.15, r * 1.05);
        sph.addColorStop(0,   lighten(this.color, 62));
        sph.addColorStop(0.45, this.color);
        sph.addColorStop(1,   darken(this.color, 45));
        ctx.fillStyle = sph;
        ctx.fillRect(x - r, y - r, r*2, r*2);

        // Stripe for 9-ball
        if (this.isStripe) {
            ctx.fillStyle = 'rgba(255,255,255,0.92)';
            ctx.fillRect(x - r, y - r*0.42, r*2, r*0.84);
        }

        // Number backing circle (white)
        if (this.num > 0) {
            ctx.fillStyle = 'rgba(255,255,255,0.93)';
            ctx.beginPath();
            ctx.arc(x, y, r * 0.53, 0, Math.PI * 2);
            ctx.fill();
        }

        ctx.restore();

        // Ball outline
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(0,0,0,0.28)';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // Number text
        if (this.num > 0) {
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.font = `bold ${Math.round(r * 1.05)}px Arial`;
            ctx.fillStyle = '#1a1a1a';
            ctx.fillText(this.num, x, y + 0.5);
        }

        // Specular highlight
        const hi = ctx.createRadialGradient(x - r*0.38, y - r*0.42, 0, x - r*0.38, y - r*0.42, r*0.55);
        hi.addColorStop(0,   'rgba(255,255,255,0.72)');
        hi.addColorStop(0.6, 'rgba(255,255,255,0.12)');
        hi.addColorStop(1,   'rgba(255,255,255,0)');
        ctx.save();
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.clip();
        ctx.fillStyle = hi;
        ctx.fillRect(x - r, y - r, r*2, r*2);
        ctx.restore();
    }
}

// ─── Colour helpers ───────────────────────────────────────────────────────────
function lighten(hex, amt) {
    const n = parseInt(hex.replace('#',''), 16);
    return `rgb(${Math.min(255,(n>>16)+amt)},${Math.min(255,((n>>8)&0xFF)+amt)},${Math.min(255,(n&0xFF)+amt)})`;
}
function darken(hex, amt) {
    const n = parseInt(hex.replace('#',''), 16);
    return `rgb(${Math.max(0,(n>>16)-amt)},${Math.max(0,((n>>8)&0xFF)-amt)},${Math.max(0,(n&0xFF)-amt)})`;
}

// ─── Ball-ball collision ──────────────────────────────────────────────────────
function resolvePair(a, b) {
    if (!a.active || !b.active) return;
    const dx = b.x - a.x, dy = b.y - a.y;
    const dist2 = dx*dx + dy*dy;
    const minD  = a.r + b.r;
    if (dist2 >= minD * minD || dist2 === 0) return;

    const dist = Math.sqrt(dist2);
    const nx = dx / dist, ny = dy / dist;

    // Positional correction
    const overlap = (minD - dist) * 0.5;
    a.x -= nx * overlap; a.y -= ny * overlap;
    b.x += nx * overlap; b.y += ny * overlap;

    // Velocity along normal
    const dvn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
    if (dvn >= 0) return;  // Already separating

    const imp = dvn * BALL_REST;
    a.vx += imp * nx; a.vy += imp * ny;
    b.vx -= imp * nx; b.vy -= imp * ny;

    const vol = Math.min(1, Math.abs(dvn) / MAX_POWER);
    playClick(vol * 0.9, 750 + vol * 350);
}

// ─── Aim-line ray cast ────────────────────────────────────────────────────────
function castAimRay(cx, cy, angle) {
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const playL = PL + CUSH + BALL_R;
    const playR = PR - CUSH - BALL_R;
    const playT = PT + CUSH + BALL_R;
    const playB = PB - CUSH - BALL_R;

    // Check each object ball
    let hitBall = null, hitT = Infinity;
    for (const b of G.balls) {
        if (!b.active || b.num === 0) continue;
        const ex = b.x - cx, ey = b.y - cy;
        const proj = ex * cos + ey * sin;
        if (proj <= 0) continue;
        const perp2 = ex*ex + ey*ey - proj*proj;
        const diam = BALL_R * 2;
        if (perp2 >= diam*diam) continue;
        const t = proj - Math.sqrt(diam*diam - perp2);
        if (t > BALL_R && t < hitT) { hitT = t; hitBall = b; }
    }

    // Cushion T values
    let cushT = Infinity, cushAxis = null;
    const ts = [
        cos > 0 ? (playR - cx) / cos : (cos < 0 ? (playL - cx) / cos : Infinity),
        sin > 0 ? (playB - cy) / sin : (sin < 0 ? (playT - cy) / sin : Infinity),
    ];
    const ax = ['H', 'V'];
    for (let i = 0; i < 2; i++) {
        if (ts[i] > 0 && ts[i] < cushT) { cushT = ts[i]; cushAxis = ax[i]; }
    }

    if (hitBall && hitT < cushT) {
        const gx = cx + cos * hitT;
        const gy = cy + sin * hitT;
        // Normal from ghost ball to target ball
        const bnx = (hitBall.x - gx) / (BALL_R*2);
        const bny = (hitBall.y - gy) / (BALL_R*2);
        return { type: 'ball', t: hitT, ball: hitBall, gx, gy, bnx, bny, cos, sin };
    } else {
        const ex = cx + cos * Math.min(cushT, 600);
        const ey = cy + sin * Math.min(cushT, 600);
        return { type: 'cushion', t: Math.min(cushT, 600), ex, ey, axis: cushAxis, cos, sin };
    }
}

// ─── Game state ────────────────────────────────────────────────────────────────
const G = {
    balls: [],
    cue: null,

    // Input
    state: 'aim',   // 'aim' | 'charging' | 'moving' | 'ball_in_hand' | 'over'
    mx: 500, my: 300,
    chargeX: 0, chargeY: 0,
    power: 0,

    // Rules
    player: 1,
    target: 1,
    hitTargetThisTurn: false,
    pocketedThisTurn: [],
    pocketedBalls: [],   // for display tray

    msg: 'Break! Aim your shot and hold click to charge power.',

    init() {
        this.setupBalls();
        this.bindEvents();
        this.loop();
    },

    setupBalls() {
        this.balls = [];
        this.pocketedBalls = [];

        // Cue ball behind head string
        this.cue = new Ball(0, HEAD_X - 60, MID_Y);
        this.balls.push(this.cue);

        // 9-ball diamond rack at foot spot
        const sp = BALL_R * 2 + 1.5;
        const rk = [
            { n:1,  dx:0,              dy:0        },
            { n:2,  dx: sp*0.866,      dy:-sp*0.5  },
            { n:3,  dx: sp*0.866,      dy: sp*0.5  },
            { n:4,  dx: sp*1.732,      dy:-sp      },
            { n:9,  dx: sp*1.732,      dy:0        },  // 9-ball in centre
            { n:5,  dx: sp*1.732,      dy: sp      },
            { n:6,  dx: sp*2.598,      dy:-sp*0.5  },
            { n:7,  dx: sp*2.598,      dy: sp*0.5  },
            { n:8,  dx: sp*3.464,      dy:0        },
        ];
        for (const r of rk) this.balls.push(new Ball(r.n, FOOT_X + r.dx - sp*1.732, MID_Y + r.dy));
    },

    bindEvents() {
        canvas.addEventListener('mousedown',  e => this.onDown(e));
        canvas.addEventListener('mousemove',  e => this.onMove(e));
        canvas.addEventListener('mouseup',    e => this.onUp(e));
        canvas.addEventListener('contextmenu', e => e.preventDefault());
        document.getElementById('newBtn').addEventListener('click', () => this.reset());
        document.getElementById('soundBtn').addEventListener('click', () => {
            enableAudio();
            soundEnabled = !soundEnabled || true;
        });
    },

    pos(e) {
        const r = canvas.getBoundingClientRect();
        return {
            x: (e.clientX - r.left) * (CW / r.width),
            y: (e.clientY - r.top)  * (CH / r.height),
        };
    },

    onDown(e) {
        enableAudio();
        const { x, y } = this.pos(e);
        if (this.state === 'ball_in_hand') {
            this.placeCueBall(x, y);
            return;
        }
        if (this.state !== 'aim') return;
        this.state   = 'charging';
        this.chargeX = x;
        this.chargeY = y;
        this.power   = 0;
    },

    onMove(e) {
        const { x, y } = this.pos(e);
        this.mx = x; this.my = y;

        if (this.state === 'charging') {
            // Power = distance dragged from where mouse was pressed
            const dx = x - this.chargeX, dy = y - this.chargeY;
            this.power = Math.min(Math.sqrt(dx*dx + dy*dy) / 3.8, MAX_POWER);
            document.getElementById('powerFill').style.width = (this.power / MAX_POWER * 100) + '%';
        }
    },

    onUp(e) {
        if (this.state !== 'charging') return;
        if (this.power > 0.8) {
            this.shoot();
        } else {
            this.state = 'aim';
            document.getElementById('powerFill').style.width = '0%';
        }
    },

    shoot() {
        const angle = Math.atan2(this.my - this.cue.y, this.mx - this.cue.x);
        this.cue.vx = Math.cos(angle) * this.power;
        this.cue.vy = Math.sin(angle) * this.power;
        this.hitTargetThisTurn = false;
        this.pocketedThisTurn  = [];
        this.state = 'moving';
        document.getElementById('powerFill').style.width = '0%';
        this.power = 0;
    },

    placeCueBall(x, y) {
        if (!this.validPlacement(x, y)) return;
        this.cue.x = x; this.cue.y = y;
        this.cue.vx = 0; this.cue.vy = 0;
        this.cue.active = true;
        this.state = 'aim';
        this.msg = `Player ${this.player}: Your shot!`;
        this.updateHUD();
    },

    validPlacement(x, y) {
        if (x < PL + CUSH + BALL_R || x > PR - CUSH - BALL_R) return false;
        if (y < PT + CUSH + BALL_R || y > PB - CUSH - BALL_R) return false;
        for (const b of this.balls) {
            if (!b.active || b === this.cue) continue;
            if ((b.x-x)**2 + (b.y-y)**2 < (BALL_R*2+2)**2) return false;
        }
        return true;
    },

    anyMoving() { return this.balls.some(b => b.active && b.isMoving()); },

    lowestActive() {
        let min = 10;
        for (const b of this.balls) if (b.active && b.num > 0 && b.num < min) min = b.num;
        return min === 10 ? null : min;
    },

    // ── Physics update ────────────────────────────────────────────────────────
    update() {
        if (this.state !== 'moving') return;

        for (let s = 0; s < SUBSTEPS; s++) {
            const dt = 1 / SUBSTEPS;
            for (const b of this.balls) b.update(dt);

            // Ball-ball collisions
            for (let i = 0; i < this.balls.length; i++) {
                const a = this.balls[i];
                if (!a.active) continue;
                for (let j = i+1; j < this.balls.length; j++) {
                    const b = this.balls[j];
                    if (!b.active) continue;

                    // Track if cue hit the target ball first
                    if (!this.hitTargetThisTurn && (a.num === 0 || b.num === 0)) {
                        const other = a.num === 0 ? b : a;
                        if (other.num === this.target) {
                            const dx = b.x-a.x, dy = b.y-a.y;
                            if (dx*dx+dy*dy < (BALL_R*2+1)**2) this.hitTargetThisTurn = true;
                        }
                    }
                    resolvePair(a, b);
                }
            }

            // Cushion bounce
            for (const b of this.balls) b.checkCushions();

            // Pocket check
            for (const b of this.balls) {
                if (b.checkPocket()) this.onBallPocketed(b);
            }
        }

        if (!this.anyMoving()) this.turnEnd();
    },

    onBallPocketed(ball) {
        this.pocketedThisTurn.push(ball.num);
        if (ball.num > 0) {
            this.pocketedBalls.push(ball.num);
            this.msg = `Ball ${ball.num} pocketed!`;
        }
    },

    turnEnd() {
        const scratched = this.pocketedThisTurn.includes(0);
        const got9      = this.pocketedThisTurn.includes(9);

        // Win condition: legally pocketed 9-ball
        if (got9 && !scratched && this.hitTargetThisTurn) {
            this.state = 'over';
            this.msg = `🏆  Player ${this.player} wins! 🏆`;
            this.updateHUD();
            return;
        }

        // 9 pocketed illegally — spot it
        if (got9) {
            this.spotBall(9);
            this.pocketedBalls = this.pocketedBalls.filter(n => n !== 9);
        }

        // Scratch or foul
        if (scratched || !this.hitTargetThisTurn) {
            this.cue.active = false;
            const whom = 3 - this.player;
            this.msg = scratched
                ? `Scratch! Player ${whom} gets ball-in-hand.`
                : `Foul — must hit ball ${this.target} first! Player ${whom} gets ball-in-hand.`;
            this.switchPlayer();
            this.state = 'ball_in_hand';
            this.updateHUD();
            return;
        }

        // Legal shot — did player pocket any numbered ball?
        this.updateTarget();
        const madeBall = this.pocketedThisTurn.some(n => n > 0);
        if (madeBall) {
            // Continue shooting
            this.state = 'aim';
            this.msg = `Nice shot, Player ${this.player}! Keep going — target: ${this.target}`;
        } else {
            // Miss — switch
            this.switchPlayer();
            this.state = 'aim';
            this.msg = `Player ${this.player}'s turn. Hit ball ${this.target} first!`;
        }

        this.pocketedThisTurn = [];
        this.updateHUD();
    },

    spotBall(num) {
        const b = this.balls.find(b => b.num === num);
        if (!b) return;
        b.active = true; b.vx = 0; b.vy = 0;
        b.x = FOOT_X; b.y = MID_Y;
    },

    switchPlayer() {
        this.player = 3 - this.player;
    },

    updateTarget() {
        const low = this.lowestActive();
        this.target = low || 9;
    },

    reset() {
        this.state  = 'aim';
        this.player = 1;
        this.target = 1;
        this.power  = 0;
        this.hitTargetThisTurn = false;
        this.pocketedThisTurn  = [];
        this.msg = 'New game! Break — hold click and drag back to charge.';
        this.setupBalls();
        document.getElementById('powerFill').style.width = '0%';
        this.updateHUD();
    },

    updateHUD() {
        document.getElementById('playerVal').textContent = this.player;
        document.getElementById('targetVal').textContent = this.target;
        document.getElementById('msgBar').textContent    = this.msg;
    },

    // ── Rendering ─────────────────────────────────────────────────────────────
    draw() {
        this.drawTable();
        this.drawMarkings();
        this.drawPockets();
        if ((this.state === 'aim' || this.state === 'charging') && this.cue.active) {
            this.drawAimLine();
            this.drawCueStick();
        }
        for (const b of this.balls) b.draw();
        if (this.state === 'ball_in_hand') this.drawBallInHand();
        if (this.state === 'over') this.drawWinOverlay();
        this.drawPocketedTray();
    },

    drawTable() {
        // Outer rail fill
        const rg = ctx.createLinearGradient(0, 0, CW, CH);
        rg.addColorStop(0,   '#7c3f18');
        rg.addColorStop(0.5, '#8f4820');
        rg.addColorStop(1,   '#5a2a08');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.roundRect(0, 0, CW, CH, 14);
        ctx.fill();

        // Wood grain
        ctx.save();
        ctx.globalAlpha = 0.12;
        ctx.strokeStyle = '#2a1000';
        ctx.lineWidth = 1;
        for (let i = -CH; i < CW + CH; i += 14) {
            ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + CH, CH); ctx.stroke();
        }
        ctx.restore();

        // Inner rail highlight
        ctx.strokeStyle = 'rgba(255,200,100,0.18)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(3, 3, CW-6, CH-6, 12);
        ctx.stroke();

        // Playing surface felt
        const felt = ctx.createRadialGradient(CW/2, CH/2, 0, CW/2, CH/2, Math.max(PW,PH)*0.7);
        felt.addColorStop(0,   '#1d8c2a');
        felt.addColorStop(0.6, '#177022');
        felt.addColorStop(1,   '#0f5218');
        ctx.fillStyle = felt;
        ctx.fillRect(PL, PT, PW, PH);

        // Cushion rubber strips
        ctx.fillStyle = '#1fa830';
        const CK = CUSH;
        ctx.fillRect(PL + 18, PT,      PW - 36, CK);       // top
        ctx.fillRect(PL + 18, PB - CK, PW - 36, CK);       // bottom
        ctx.fillRect(PL,      PT + 18, CK,      PH - 36);  // left
        ctx.fillRect(PR - CK, PT + 18, CK,      PH - 36);  // right

        // Felt texture — subtle diagonal weave
        ctx.save();
        ctx.globalAlpha = 0.035;
        ctx.fillStyle = '#000';
        for (let x = PL; x < PR; x += 7) {
            for (let y = PT; y < PB; y += 7) {
                if (((x + y) / 7 | 0) % 2 === 0) ctx.fillRect(x, y, 3, 3);
            }
        }
        ctx.restore();

        // Inner border shadow
        ctx.strokeStyle = 'rgba(0,0,0,0.45)';
        ctx.lineWidth   = 2.5;
        ctx.strokeRect(PL, PT, PW, PH);
    },

    drawMarkings() {
        // Head string dashed line
        ctx.save();
        ctx.globalAlpha = 0.22;
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1;
        ctx.setLineDash([5, 6]);
        ctx.beginPath();
        ctx.moveTo(HEAD_X, PT + CUSH + 6);
        ctx.lineTo(HEAD_X, PB - CUSH - 6);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        // Foot spot
        const dotR = 3;
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.beginPath(); ctx.arc(FOOT_X, MID_Y, dotR, 0, Math.PI*2); ctx.fill();
        // Head spot
        ctx.beginPath(); ctx.arc(HEAD_X, MID_Y, dotR, 0, Math.PI*2); ctx.fill();
        // Center spot
        ctx.beginPath(); ctx.arc((PL+PR)/2, MID_Y, dotR, 0, Math.PI*2); ctx.fill();
    },

    drawPockets() {
        for (const p of POCKETS) {
            // Dark void
            const vg = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, POCKET_R);
            vg.addColorStop(0,   '#000');
            vg.addColorStop(0.7, '#0a0a0a');
            vg.addColorStop(1,   '#1a0e05');
            ctx.fillStyle = vg;
            ctx.beginPath(); ctx.arc(p.x, p.y, POCKET_R, 0, Math.PI*2); ctx.fill();

            // Leather rim
            ctx.strokeStyle = '#3a1f08';
            ctx.lineWidth = 5;
            ctx.beginPath(); ctx.arc(p.x, p.y, POCKET_R + 2, 0, Math.PI*2); ctx.stroke();

            // Metal ring highlight
            ctx.strokeStyle = 'rgba(180,120,30,0.6)';
            ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(p.x, p.y, POCKET_R + 5, Math.PI*0.9, Math.PI*1.7); ctx.stroke();
        }
    },

    drawAimLine() {
        if (!this.cue.active) return;
        const cx = this.cue.x, cy = this.cue.y;
        const angle = Math.atan2(this.my - cy, this.mx - cx);
        const aim = castAimRay(cx, cy, angle);
        const isCharging = this.state === 'charging';

        // Main dotted aim line
        ctx.strokeStyle = isCharging ? 'rgba(255,230,60,0.78)' : 'rgba(255,255,255,0.5)';
        ctx.lineWidth   = 1.5;
        ctx.setLineDash([9, 6]);
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        if (aim.type === 'ball') {
            ctx.lineTo(aim.gx, aim.gy);
        } else {
            ctx.lineTo(aim.ex, aim.ey);
        }
        ctx.stroke();
        ctx.setLineDash([]);

        if (aim.type === 'ball') {
            const isTarget = aim.ball.num === this.target;

            // Ghost ball
            ctx.beginPath();
            ctx.arc(aim.gx, aim.gy, BALL_R, 0, Math.PI*2);
            ctx.fillStyle   = isTarget ? 'rgba(60,255,80,0.12)' : 'rgba(255,80,60,0.1)';
            ctx.strokeStyle = isTarget ? 'rgba(60,255,80,0.85)' : 'rgba(255,80,60,0.8)';
            ctx.lineWidth   = 1.5;
            ctx.fill();
            ctx.stroke();

            // Target ball deflection arrow
            const deflLen = 90;
            ctx.strokeStyle = isTarget ? 'rgba(60,255,80,0.7)' : 'rgba(255,80,60,0.6)';
            ctx.lineWidth   = 1.5;
            ctx.setLineDash([6, 4]);
            ctx.beginPath();
            ctx.moveTo(aim.ball.x, aim.ball.y);
            ctx.lineTo(aim.ball.x + aim.bnx * deflLen, aim.ball.y + aim.bny * deflLen);
            ctx.stroke();
            ctx.setLineDash([]);

            // Arrow head
            const ax = aim.ball.x + aim.bnx * deflLen;
            const ay = aim.ball.y + aim.bny * deflLen;
            const ha = Math.atan2(aim.bny, aim.bnx);
            ctx.fillStyle = isTarget ? 'rgba(60,255,80,0.7)' : 'rgba(255,80,60,0.6)';
            ctx.beginPath();
            ctx.moveTo(ax, ay);
            ctx.lineTo(ax - 9*Math.cos(ha-0.4), ay - 9*Math.sin(ha-0.4));
            ctx.lineTo(ax - 9*Math.cos(ha+0.4), ay - 9*Math.sin(ha+0.4));
            ctx.closePath();
            ctx.fill();
        }
    },

    drawCueStick() {
        if (!this.cue.active) return;
        const cx = this.cue.x, cy = this.cue.y;
        const angle = Math.atan2(this.my - cy, this.mx - cx);
        const backA  = angle + Math.PI;

        // Pull-back distance proportional to power when charging
        const pullBack = this.state === 'charging' ? BALL_R + 6 + this.power * 2.8 : BALL_R + 6;
        const cueLen   = 230;

        const tx = cx + Math.cos(backA) * pullBack;
        const ty = cy + Math.sin(backA) * pullBack;

        ctx.save();
        ctx.translate(tx, ty);
        ctx.rotate(backA);

        // Butt wrap (dark band)
        ctx.fillStyle = '#3a1a08';
        ctx.fillRect(cueLen - 30, -6.5, 30, 13);

        // Body gradient (light maple → dark)
        const bg = ctx.createLinearGradient(0, -5, 0, 5);
        bg.addColorStop(0, '#e8d49a');
        bg.addColorStop(0.5, '#c8a860');
        bg.addColorStop(1,   '#a87840');

        // Draw tapered cue (wide at butt, thin at tip)
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.moveTo(0,          -2.2);   // tip top
        ctx.lineTo(cueLen - 30, -6);    // butt top
        ctx.lineTo(cueLen - 30,  6);    // butt bottom
        ctx.lineTo(0,           2.2);   // tip bottom
        ctx.closePath();
        ctx.fill();

        // Cue outline
        ctx.strokeStyle = 'rgba(0,0,0,0.3)';
        ctx.lineWidth = 0.8;
        ctx.stroke();

        // Ferrule (white collar)
        ctx.fillStyle = '#e8e8e8';
        ctx.fillRect(-2, -2.5, 10, 5);

        // Tip (blue chalk)
        ctx.fillStyle = '#3a5fcc';
        ctx.fillRect(-6, -2.2, 6, 4.4);

        // Wood grain lines on cue
        ctx.save();
        ctx.globalAlpha = 0.15;
        ctx.strokeStyle = '#7a4010';
        ctx.lineWidth = 0.6;
        for (let i = 15; i < cueLen - 30; i += 22) {
            ctx.beginPath(); ctx.moveTo(i, -4); ctx.lineTo(i+6, 4); ctx.stroke();
        }
        ctx.restore();

        ctx.restore();
    },

    drawBallInHand() {
        const valid = this.validPlacement(this.mx, this.my);
        ctx.save();
        ctx.globalAlpha = 0.72;
        // Ghost cue ball
        const gr = ctx.createRadialGradient(this.mx - 4, this.my - 5, 1, this.mx, this.my, BALL_R);
        gr.addColorStop(0,   'rgba(255,255,255,0.95)');
        gr.addColorStop(1,   'rgba(200,200,200,0.8)');
        ctx.fillStyle = gr;
        ctx.beginPath(); ctx.arc(this.mx, this.my, BALL_R, 0, Math.PI*2); ctx.fill();
        ctx.strokeStyle = valid ? 'rgba(60,220,80,0.9)' : 'rgba(220,60,60,0.9)';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.restore();

        // Instruction text
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.font = '13px Georgia';
        ctx.textAlign = 'center';
        ctx.fillText(valid ? 'Click to place cue ball' : 'Cannot place here', CW/2, PT - 18);
    },

    drawWinOverlay() {
        ctx.save();
        ctx.fillStyle = 'rgba(0,0,0,0.68)';
        ctx.fillRect(PL, PT, PW, PH);
        // Glow
        const gg = ctx.createRadialGradient(CW/2, CH/2, 0, CW/2, CH/2, 200);
        gg.addColorStop(0, 'rgba(240,180,30,0.25)'); gg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = gg;
        ctx.fillRect(PL, PT, PW, PH);
        // Trophy emoji + text
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = 'bold 52px Georgia';
        ctx.fillStyle = '#FFD700';
        ctx.shadowBlur = 30; ctx.shadowColor = '#FFD700';
        ctx.fillText('PLAYER ' + this.player + ' WINS!', CW/2, CH/2 - 22);
        ctx.shadowBlur = 0;
        ctx.font = '20px Georgia';
        ctx.fillStyle = 'rgba(255,220,100,0.85)';
        ctx.fillText('Press "New Game" to play again', CW/2, CH/2 + 28);
        ctx.restore();
    },

    drawPocketedTray() {
        if (this.pocketedBalls.length === 0) return;
        const y    = PB + (CH - PB) / 2;
        const size = BALL_R * 0.8;
        const gap  = size * 2.2;
        const startX = CW/2 - (this.pocketedBalls.length * gap) / 2;

        ctx.save();
        ctx.font = '10px Georgia';
        ctx.fillStyle = 'rgba(180,130,50,0.5)';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText('Pocketed:', startX - 8, y);

        for (let i = 0; i < this.pocketedBalls.length; i++) {
            const n  = this.pocketedBalls[i];
            const bx = startX + i * gap;
            ctx.fillStyle = BALL_COLOR[n];
            ctx.beginPath(); ctx.arc(bx, y, size, 0, Math.PI*2); ctx.fill();
            ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 0.8;
            ctx.stroke();
            ctx.fillStyle = n === 8 ? '#fff' : '#111';
            ctx.font = `bold ${Math.round(size * 0.95)}px Arial`;
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText(n, bx, y);
        }
        ctx.restore();
    },

    loop() {
        this.update();
        this.draw();
        if (this.state === 'moving' && !this.anyMoving()) {
            // Handled in update → turnEnd
        }
        // Update message live while moving
        if (this.state !== 'over') {
            document.getElementById('msgBar').textContent = this.msg;
        }
        requestAnimationFrame(() => this.loop());
    },
};

G.init();
