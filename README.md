# Throne War

3D mountain-region action game for Android and desktop. The playable map is 1,200 × 1,200 metres, with opposing castles 48 metres apart so combat begins within about 5–10 seconds. The game supports offline PWA caching after the first successful visit.

## Features

- Three-dimensional mountain terrain
- Detailed procedural player and enemy warriors
- Custom hero, enemy, and castle artwork
- Player and enemy castles at opposite map edges
- Enemies spawn at the enemy castle
- Hero: 100 HP, 25 damage; enemy: 50 HP, 8 damage
- Landscape-only mobile play with fullscreen start
- Workshop shop pauses the game; coin, character, and weapon unlocks persist
- Three patrolling castle archers fire arrows at nearby enemies
- Coins earned from enemy kills unlock stronger weapons and alternate characters
- Instanced 3D forest
- Virtual joystick and sword attack button
- Enemy chase and melee AI
- Increasing enemy waves
- Android and desktop keyboard support
- Offline service-worker cache

## Run locally

```bash
npm install
npm run dev
```

Production build:

```bash
npm run build
npm run preview
```

## Controls

- **Android:** Turn the phone sideways, press Start, use the left joystick and Attack button. Tap the castle or Workshop to open the shop.
- **Desktop:** Arrow keys or WASD to move, Space to attack.
