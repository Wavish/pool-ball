// Game constants
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const TABLE_WIDTH = 1000;
const TABLE_HEIGHT = 600;
const BALL_RADIUS = 12;
const POCKET_RADIUS = 25;
const FRICTION = 0.985;
const MIN_VELOCITY = 0.05;
const CUSHION_MARGIN = 40;
const RESTITUTION = 0.9; // Bounciness

// Pocket positions (6 pockets in standard pool table)
const POCKETS = [
    { x: CUSHION_MARGIN - 10, y: CUSHION_MARGIN - 10 }, // Top left
    { x: TABLE_WIDTH / 2, y: CUSHION_MARGIN - 5 }, // Top middle
    { x: TABLE_WIDTH - CUSHION_MARGIN + 10, y: CUSHION_MARGIN - 10 }, // Top right
    { x: CUSHION_MARGIN - 10, y: TABLE_HEIGHT - CUSHION_MARGIN + 10 }, // Bottom left
    { x: TABLE_WIDTH / 2, y: TABLE_HEIGHT - CUSHION_MARGIN + 5 }, // Bottom middle
    { x: TABLE_WIDTH - CUSHION_MARGIN + 10, y: TABLE_HEIGHT - CUSHION_MARGIN + 10 } // Bottom right
];

// Ball class
class Ball {
    constructor(x, y, number, color, striped = false) {
        this.x = x;
        this.y = y;
        this.vx = 0;
        this.vy = 0;
        this.number = number;
        this.color = color;
        this.striped = striped;
        this.radius = BALL_RADIUS;
        this.active = true;
        this.mass = 1;
    }

    update() {
        if (!this.active) return;

        // Apply velocity
        this.x += this.vx;
        this.y += this.vy;

        // Apply friction
        this.vx *= FRICTION;
        this.vy *= FRICTION;

        // Stop if moving too slowly
        if (Math.abs(this.vx) < MIN_VELOCITY) this.vx = 0;
        if (Math.abs(this.vy) < MIN_VELOCITY) this.vy = 0;

        // Check pocket collisions
        this.checkPockets();

        // Cushion collisions with realistic bounce
        if (this.x - this.radius < CUSHION_MARGIN) {
            this.x = CUSHION_MARGIN + this.radius;
            this.vx = -this.vx * RESTITUTION;
        }
        if (this.x + this.radius > TABLE_WIDTH - CUSHION_MARGIN) {
            this.x = TABLE_WIDTH - CUSHION_MARGIN - this.radius;
            this.vx = -this.vx * RESTITUTION;
        }
        if (this.y - this.radius < CUSHION_MARGIN) {
            this.y = CUSHION_MARGIN + this.radius;
            this.vy = -this.vy * RESTITUTION;
        }
        if (this.y + this.radius > TABLE_HEIGHT - CUSHION_MARGIN) {
            this.y = TABLE_HEIGHT - CUSHION_MARGIN - this.radius;
            this.vy = -this.vy * RESTITUTION;
        }
    }

    checkPockets() {
        for (let pocket of POCKETS) {
            const dx = this.x - pocket.x;
            const dy = this.y - pocket.y;
            const distance = Math.sqrt(dx * dx + dy * dy);

            if (distance < POCKET_RADIUS) {
                this.active = false;
                game.ballPocketed(this);
                return;
            }
        }
    }

    draw() {
        if (!this.active) return;

        ctx.save();

        // Draw ball shadow
        ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
        ctx.beginPath();
        ctx.ellipse(this.x + 3, this.y + 3, this.radius, this.radius * 0.8, 0, 0, Math.PI * 2);
        ctx.fill();

        // Draw ball
        const gradient = ctx.createRadialGradient(
            this.x - this.radius / 3,
            this.y - this.radius / 3,
            this.radius / 4,
            this.x,
            this.y,
            this.radius
        );
        gradient.addColorStop(0, this.lightenColor(this.color, 40));
        gradient.addColorStop(1, this.color);

        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fill();

        // Draw stripe for striped balls
        if (this.striped) {
            ctx.fillStyle = 'white';
            ctx.beginPath();
            ctx.arc(this.x, this.y, this.radius * 0.6, 0, Math.PI * 2);
            ctx.fill();
        }

        // Draw number circle
        if (this.number !== 0) {
            ctx.fillStyle = 'white';
            ctx.beginPath();
            ctx.arc(this.x, this.y, this.radius * 0.5, 0, Math.PI * 2);
            ctx.fill();

            // Draw number
            ctx.fillStyle = 'black';
            ctx.font = 'bold 12px Arial';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(this.number, this.x, this.y);
        }

        // Draw shine
        ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
        ctx.beginPath();
        ctx.arc(this.x - this.radius / 3, this.y - this.radius / 3, this.radius / 4, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
    }

    lightenColor(color, percent) {
        const num = parseInt(color.replace("#", ""), 16);
        const amt = Math.round(2.55 * percent);
        const R = Math.min(255, (num >> 16) + amt);
        const G = Math.min(255, (num >> 8 & 0x00FF) + amt);
        const B = Math.min(255, (num & 0x0000FF) + amt);
        return "#" + (0x1000000 + R * 0x10000 + G * 0x100 + B).toString(16).slice(1);
    }

    isMoving() {
        return this.vx !== 0 || this.vy !== 0;
    }
}

// Game state
const game = {
    balls: [],
    cueBall: null,
    currentPlayer: 1,
    targetBall: 1,
    isAiming: false,
    isDragging: false,
    mouseX: 0,
    mouseY: 0,
    dragStartX: 0,
    dragStartY: 0,
    power: 0,
    maxPower: 20,
    gameOver: false,
    message: '',
    pocketedThisTurn: [],
    hitLowestFirst: false,

    init() {
        this.setupBalls();
        this.setupEventListeners();
        this.updateUI();
        this.gameLoop();
    },

    setupBalls() {
        this.balls = [];

        // Cue ball (white)
        this.cueBall = new Ball(TABLE_WIDTH / 4, TABLE_HEIGHT / 2, 0, '#FFFFFF');
        this.balls.push(this.cueBall);

        // 9-ball rack setup (diamond formation)
        const rackX = TABLE_WIDTH * 0.7;
        const rackY = TABLE_HEIGHT / 2;
        const spacing = BALL_RADIUS * 2 + 2;

        // Ball colors
        const ballColors = [
            null, // 0 index unused
            '#FFFF00', // 1 - Yellow (solid)
            '#0000FF', // 2 - Blue (solid)
            '#FF0000', // 3 - Red (solid)
            '#800080', // 4 - Purple (solid)
            '#FFA500', // 5 - Orange (solid)
            '#006400', // 6 - Green (solid)
            '#8B0000', // 7 - Maroon (solid)
            '#000000', // 8 - Black (solid)
            '#FFFF00', // 9 - Yellow striped
        ];

        // Diamond rack formation for 9-ball
        const positions = [
            { row: 0, col: 0, ball: 1 },  // Front
            { row: 1, col: -1, ball: 2 }, // Second row
            { row: 1, col: 1, ball: 3 },
            { row: 2, col: -2, ball: 4 }, // Third row
            { row: 2, col: 0, ball: 9 },  // 9-ball in center
            { row: 2, col: 2, ball: 5 },
            { row: 3, col: -1, ball: 6 }, // Fourth row
            { row: 3, col: 1, ball: 7 },
            { row: 4, col: 0, ball: 8 },  // Back
        ];

        positions.forEach(pos => {
            const x = rackX + pos.row * spacing * 0.866; // 0.866 ≈ cos(30°)
            const y = rackY + pos.col * spacing * 0.5;
            const isStriped = pos.ball === 9;
            this.balls.push(new Ball(x, y, pos.ball, ballColors[pos.ball], isStriped));
        });
    },

    setupEventListeners() {
        canvas.addEventListener('mousedown', (e) => this.onMouseDown(e));
        canvas.addEventListener('mousemove', (e) => this.onMouseMove(e));
        canvas.addEventListener('mouseup', (e) => this.onMouseUp(e));
        document.getElementById('resetBtn').addEventListener('click', () => this.reset());
    },

    onMouseDown(e) {
        if (this.gameOver || this.anyBallMoving()) return;

        const rect = canvas.getBoundingClientRect();
        this.mouseX = e.clientX - rect.left;
        this.mouseY = e.clientY - rect.top;

        this.isDragging = true;
        this.dragStartX = this.mouseX;
        this.dragStartY = this.mouseY;
    },

    onMouseMove(e) {
        const rect = canvas.getBoundingClientRect();
        this.mouseX = e.clientX - rect.left;
        this.mouseY = e.clientY - rect.top;

        if (this.isDragging) {
            const dx = this.dragStartX - this.mouseX;
            const dy = this.dragStartY - this.mouseY;
            const distance = Math.sqrt(dx * dx + dy * dy);
            this.power = Math.min(distance / 5, this.maxPower);
            this.updatePowerBar();
        }
    },

    onMouseUp(e) {
        if (!this.isDragging || this.gameOver || this.anyBallMoving()) return;

        const dx = this.dragStartX - this.mouseX;
        const dy = this.dragStartY - this.mouseY;
        const distance = Math.sqrt(dx * dx + dy * dy);

        if (distance > 5) {
            const angle = Math.atan2(dy, dx);
            const power = Math.min(distance / 5, this.maxPower);

            this.cueBall.vx = Math.cos(angle) * power;
            this.cueBall.vy = Math.sin(angle) * power;

            this.pocketedThisTurn = [];
            this.hitLowestFirst = false;
        }

        this.isDragging = false;
        this.power = 0;
        this.updatePowerBar();
    },

    ballPocketed(ball) {
        this.pocketedThisTurn.push(ball.number);

        if (ball.number === 0) {
            // Cue ball pocketed (scratch)
            this.message = 'Scratch! Player ' + (3 - this.currentPlayer) + '\'s turn';
            setTimeout(() => {
                ball.active = true;
                ball.x = TABLE_WIDTH / 4;
                ball.y = TABLE_HEIGHT / 2;
                ball.vx = 0;
                ball.vy = 0;
                this.switchPlayer();
            }, 1000);
        } else if (ball.number === 9) {
            // 9-ball pocketed
            if (this.hitLowestFirst) {
                this.gameOver = true;
                this.message = '🏆 Player ' + this.currentPlayer + ' wins! 🏆';
            } else {
                this.message = '9-ball pocketed early! Player ' + (3 - this.currentPlayer) + ' wins!';
                this.gameOver = true;
            }
        } else {
            this.message = 'Ball ' + ball.number + ' pocketed!';
            // Update target ball
            this.updateTargetBall();
        }

        this.updateUI();
    },

    updateTargetBall() {
        // Find the lowest numbered ball still on table
        let lowest = 10;
        for (let ball of this.balls) {
            if (ball.active && ball.number > 0 && ball.number < lowest) {
                lowest = ball.number;
            }
        }
        this.targetBall = lowest === 10 ? 9 : lowest;
    },

    switchPlayer() {
        this.currentPlayer = 3 - this.currentPlayer; // Toggle between 1 and 2
        this.message = 'Player ' + this.currentPlayer + '\'s turn';
        this.updateUI();
    },

    checkCollisions() {
        for (let i = 0; i < this.balls.length; i++) {
            for (let j = i + 1; j < this.balls.length; j++) {
                const ball1 = this.balls[i];
                const ball2 = this.balls[j];

                if (!ball1.active || !ball2.active) continue;

                const dx = ball2.x - ball1.x;
                const dy = ball2.y - ball1.y;
                const distance = Math.sqrt(dx * dx + dy * dy);

                if (distance < ball1.radius + ball2.radius) {
                    // Check if cue ball hit the lowest ball first
                    if (ball1.number === 0 && !this.hitLowestFirst && ball1.isMoving()) {
                        if (ball2.number === this.targetBall) {
                            this.hitLowestFirst = true;
                        }
                    }

                    // Resolve collision
                    this.resolveCollision(ball1, ball2, dx, dy, distance);
                }
            }
        }
    },

    resolveCollision(ball1, ball2, dx, dy, distance) {
        // Normalize collision vector
        const nx = dx / distance;
        const ny = dy / distance;

        // Separate balls
        const overlap = ball1.radius + ball2.radius - distance;
        ball1.x -= nx * overlap / 2;
        ball1.y -= ny * overlap / 2;
        ball2.x += nx * overlap / 2;
        ball2.y += ny * overlap / 2;

        // Calculate relative velocity
        const dvx = ball2.vx - ball1.vx;
        const dvy = ball2.vy - ball1.vy;

        // Calculate relative velocity in collision normal direction
        const dvn = dvx * nx + dvy * ny;

        // Don't resolve if balls are separating
        if (dvn > 0) return;

        // Calculate impulse
        const impulse = (2 * dvn) / (ball1.mass + ball2.mass);

        // Apply impulse with restitution
        ball1.vx += impulse * ball2.mass * nx * RESTITUTION;
        ball1.vy += impulse * ball2.mass * ny * RESTITUTION;
        ball2.vx -= impulse * ball1.mass * nx * RESTITUTION;
        ball2.vy -= impulse * ball1.mass * ny * RESTITUTION;
    },

    anyBallMoving() {
        return this.balls.some(ball => ball.active && ball.isMoving());
    },

    update() {
        if (this.gameOver) return;

        // Update all balls
        this.balls.forEach(ball => ball.update());

        // Check collisions
        this.checkCollisions();

        // Check if turn is over
        if (!this.anyBallMoving() && this.pocketedThisTurn.length > 0) {
            // Turn is over, check if player continues
            if (!this.pocketedThisTurn.includes(0) &&
                !this.pocketedThisTurn.includes(9) &&
                this.hitLowestFirst) {
                // Player made a legal shot and pocketed a ball, continue
                this.message = 'Nice shot! Shoot again.';
            } else if (!this.pocketedThisTurn.includes(0) &&
                       !this.pocketedThisTurn.includes(9)) {
                // Legal shot but no ball pocketed or hit wrong ball first
                if (!this.hitLowestFirst && this.pocketedThisTurn.length > 0) {
                    this.message = 'Wrong ball hit first!';
                }
                this.switchPlayer();
            }
            this.pocketedThisTurn = [];
            this.updateUI();
        }
    },

    draw() {
        // Clear canvas
        ctx.fillStyle = '#0a5f0a';
        ctx.fillRect(0, 0, TABLE_WIDTH, TABLE_HEIGHT);

        // Draw table felt pattern
        ctx.strokeStyle = '#085808';
        ctx.lineWidth = 1;
        for (let i = 0; i < TABLE_WIDTH; i += 20) {
            for (let j = 0; j < TABLE_HEIGHT; j += 20) {
                if ((i + j) % 40 === 0) {
                    ctx.strokeRect(i, j, 10, 10);
                }
            }
        }

        // Draw cushions
        ctx.fillStyle = '#8B4513';
        ctx.fillRect(0, 0, TABLE_WIDTH, CUSHION_MARGIN);
        ctx.fillRect(0, TABLE_HEIGHT - CUSHION_MARGIN, TABLE_WIDTH, CUSHION_MARGIN);
        ctx.fillRect(0, 0, CUSHION_MARGIN, TABLE_HEIGHT);
        ctx.fillRect(TABLE_WIDTH - CUSHION_MARGIN, 0, CUSHION_MARGIN, TABLE_HEIGHT);

        // Draw cushion rails with 3D effect
        ctx.strokeStyle = '#654321';
        ctx.lineWidth = 3;
        ctx.strokeRect(CUSHION_MARGIN, CUSHION_MARGIN,
                      TABLE_WIDTH - CUSHION_MARGIN * 2,
                      TABLE_HEIGHT - CUSHION_MARGIN * 2);

        // Draw pockets
        POCKETS.forEach(pocket => {
            // Pocket shadow
            ctx.fillStyle = '#000000';
            ctx.beginPath();
            ctx.arc(pocket.x, pocket.y, POCKET_RADIUS, 0, Math.PI * 2);
            ctx.fill();

            // Pocket rim
            ctx.strokeStyle = '#654321';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(pocket.x, pocket.y, POCKET_RADIUS + 2, 0, Math.PI * 2);
            ctx.stroke();

            // Pocket highlight
            ctx.strokeStyle = '#8B7355';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(pocket.x, pocket.y, POCKET_RADIUS + 5, Math.PI, Math.PI * 1.5);
            ctx.stroke();
        });

        // Draw aiming guide (always visible when not moving)
        if (!this.anyBallMoving() && !this.gameOver) {
            const dx = this.isDragging ? (this.dragStartX - this.mouseX) : (this.cueBall.x - this.mouseX);
            const dy = this.isDragging ? (this.dragStartY - this.mouseY) : (this.cueBall.y - this.mouseY);
            const angle = Math.atan2(dy, dx);

            // Extended sight line with trajectory prediction
            const maxLength = 1000;
            let aimX = this.cueBall.x + Math.cos(angle) * maxLength;
            let aimY = this.cueBall.y + Math.sin(angle) * maxLength;

            // Find first ball in path
            let closestBall = null;
            let closestDist = Infinity;

            for (let ball of this.balls) {
                if (!ball.active || ball.number === 0) continue;

                // Calculate distance from ball to aim line
                const dx = ball.x - this.cueBall.x;
                const dy = ball.y - this.cueBall.y;
                const dot = dx * Math.cos(angle) + dy * Math.sin(angle);

                if (dot > 0) {
                    const projX = this.cueBall.x + Math.cos(angle) * dot;
                    const projY = this.cueBall.y + Math.sin(angle) * dot;
                    const distToLine = Math.sqrt((ball.x - projX) ** 2 + (ball.y - projY) ** 2);

                    if (distToLine < BALL_RADIUS * 2 && dot < closestDist) {
                        closestDist = dot;
                        closestBall = ball;
                    }
                }
            }

            // Draw main sight line
            const sightLength = closestBall ? closestDist - BALL_RADIUS * 2 : 400;
            ctx.strokeStyle = this.isDragging ? 'rgba(255, 255, 100, 0.8)' : 'rgba(255, 255, 255, 0.5)';
            ctx.lineWidth = 3;
            ctx.setLineDash([10, 5]);
            ctx.beginPath();
            ctx.moveTo(this.cueBall.x, this.cueBall.y);
            ctx.lineTo(
                this.cueBall.x + Math.cos(angle) * sightLength,
                this.cueBall.y + Math.sin(angle) * sightLength
            );
            ctx.stroke();
            ctx.setLineDash([]);

            // Draw aim point dot
            const dotX = this.cueBall.x + Math.cos(angle) * Math.min(sightLength, 400);
            const dotY = this.cueBall.y + Math.sin(angle) * Math.min(sightLength, 400);
            ctx.fillStyle = this.isDragging ? 'rgba(255, 255, 100, 0.8)' : 'rgba(255, 255, 255, 0.6)';
            ctx.beginPath();
            ctx.arc(dotX, dotY, 4, 0, Math.PI * 2);
            ctx.fill();

            // Draw ghost ball at contact point if a ball is in range
            if (closestBall) {
                const contactDist = closestDist - BALL_RADIUS * 2;
                const ghostX = this.cueBall.x + Math.cos(angle) * contactDist;
                const ghostY = this.cueBall.y + Math.sin(angle) * contactDist;

                // Ghost ball outline
                ctx.strokeStyle = closestBall.number === this.targetBall ?
                    'rgba(50, 255, 50, 0.8)' : 'rgba(255, 255, 255, 0.5)';
                ctx.lineWidth = 2;
                ctx.setLineDash([5, 3]);
                ctx.beginPath();
                ctx.arc(ghostX, ghostY, BALL_RADIUS, 0, Math.PI * 2);
                ctx.stroke();
                ctx.setLineDash([]);

                // Fill ghost ball
                ctx.fillStyle = closestBall.number === this.targetBall ?
                    'rgba(50, 255, 50, 0.2)' : 'rgba(255, 255, 255, 0.15)';
                ctx.beginPath();
                ctx.arc(ghostX, ghostY, BALL_RADIUS, 0, Math.PI * 2);
                ctx.fill();

                // Draw arrow to target ball
                ctx.strokeStyle = closestBall.number === this.targetBall ?
                    'rgba(50, 255, 50, 0.6)' : 'rgba(255, 100, 100, 0.6)';
                ctx.lineWidth = 2;
                ctx.setLineDash([5, 3]);
                ctx.beginPath();
                ctx.moveTo(ghostX, ghostY);
                ctx.lineTo(closestBall.x, closestBall.y);
                ctx.stroke();
                ctx.setLineDash([]);
            }
        }

        // Draw cue stick when dragging
        if (this.isDragging && !this.anyBallMoving()) {
            const dx = this.dragStartX - this.mouseX;
            const dy = this.dragStartY - this.mouseY;
            const angle = Math.atan2(dy, dx);
            const cueDistance = 40 + this.power * 3;
            const cueLength = 200;

            ctx.strokeStyle = '#D2691E';
            ctx.lineWidth = 8;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(
                this.cueBall.x - Math.cos(angle) * cueDistance,
                this.cueBall.y - Math.sin(angle) * cueDistance
            );
            ctx.lineTo(
                this.cueBall.x - Math.cos(angle) * (cueDistance + cueLength),
                this.cueBall.y - Math.sin(angle) * (cueDistance + cueLength)
            );
            ctx.stroke();

            // Cue tip
            ctx.strokeStyle = '#4169E1';
            ctx.lineWidth = 8;
            ctx.beginPath();
            ctx.moveTo(
                this.cueBall.x - Math.cos(angle) * cueDistance,
                this.cueBall.y - Math.sin(angle) * cueDistance
            );
            ctx.lineTo(
                this.cueBall.x - Math.cos(angle) * (cueDistance - 15),
                this.cueBall.y - Math.sin(angle) * (cueDistance - 15)
            );
            ctx.stroke();
        }

        // Draw all balls
        this.balls.forEach(ball => ball.draw());
    },

    updatePowerBar() {
        const powerPercent = (this.power / this.maxPower) * 100;
        document.getElementById('powerFill').style.width = powerPercent + '%';
    },

    updateUI() {
        document.getElementById('currentPlayer').textContent = this.currentPlayer;
        document.getElementById('targetBall').textContent = this.targetBall;
        if (this.message) {
            document.getElementById('message').textContent = this.message;
        }
    },

    reset() {
        this.gameOver = false;
        this.currentPlayer = 1;
        this.targetBall = 1;
        this.pocketedThisTurn = [];
        this.hitLowestFirst = false;
        this.message = 'Aim with mouse, hold and drag to set power, release to shoot!';
        this.setupBalls();
        this.updateUI();
        this.updatePowerBar();
    },

    gameLoop() {
        this.update();
        this.draw();
        requestAnimationFrame(() => this.gameLoop());
    }
};

// Start the game
game.init();
