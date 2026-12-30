# Throne War

3D mountain-region action game for Android and desktop. The first playable map is 500 × 500 metres, uses procedural terrain, and supports offline PWA caching after the first successful visit.

## Features

- Three-dimensional mountain terrain
- Detailed procedural player and enemy warriors
- Custom hero, enemy, and castle artwork
- Player and enemy castles at opposite map edges
- Enemies spawn at the enemy castle
- Hero: 100 HP, 25 damage; enemy: 50 HP, 8 damage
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

- **Android:** Left joystick to move, Attack button to strike.
- **Desktop:** Arrow keys or WASD to move, Space to attack.
