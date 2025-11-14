# 🎱 9-Ball Pool Game

A fun and realistic 9-ball pool game with accurate physics and smooth gameplay!

## Features

### Realistic Physics
- **Accurate ball collisions** with momentum transfer
- **Friction and damping** for realistic ball movement
- **Cushion bounces** with proper restitution
- **Ball-to-ball physics** using mass and velocity calculations

### Working Pockets
- **6 pockets** positioned correctly (4 corners + 2 middle pockets)
- **Precise pocket detection** using distance calculations
- **Ball removal** when pocketed
- **Cue ball respawn** on scratches
- **Win detection** when 9-ball is legally pocketed

### Great Gameplay
- **Intuitive controls**: Drag to aim and set power
- **Visual cue stick** showing aim direction and power
- **Power bar** indicating shot strength
- **9-ball rules** enforcement (must hit lowest ball first)
- **Two-player turn-based** gameplay
- **Target ball indicator** shows which ball to hit

### Visual Polish
- **Gradient balls** with realistic shine effects
- **Numbered balls** with official 9-ball colors
- **3D cushions** with rail highlights
- **Felt texture** on playing surface
- **Pocket shadows** and rim details
- **Smooth animations** at 60 FPS

## How to Play

### Controls
1. **Aim**: Move your mouse around the cue ball
2. **Set Power**: Click and drag away from your target direction
3. **Shoot**: Release the mouse button to strike

### Rules
1. Players must hit the **lowest numbered ball** on the table first
2. If you pocket a ball legally, you **continue shooting**
3. If you **scratch** (pocket the cue ball), it's the opponent's turn
4. **First player to legally pocket the 9-ball wins!**
5. Pocketing the 9-ball on the break or combo shot from the lowest ball is a legal win

### Tips
- **Longer drag** = more power
- **Angle your shots** to position for the next ball
- **Plan ahead** - think about where the cue ball will end up
- **Corner pockets** are easier targets than middle pockets
- Watch the **target ball indicator** to ensure legal shots

## Game Setup

The balls are racked in a **diamond formation**:
- Ball 1 at the front
- Ball 9 in the center
- Remaining balls randomly placed
- Cue ball starts on the left side

## Technical Details

- **Canvas-based** rendering for smooth performance
- **Collision detection** using circle-to-circle distance calculations
- **Physics simulation** running at display refresh rate
- **Responsive UI** with real-time updates

## Running the Game

Simply open `index.html` in a modern web browser. No build tools or dependencies required!

## Browser Compatibility

Works best in modern browsers:
- Chrome/Edge (recommended)
- Firefox
- Safari

Enjoy the game! 🎱
