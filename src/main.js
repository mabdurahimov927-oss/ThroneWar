import * as THREE from 'three';
import './style.css';

const WORLD_SIZE = 1200;
const PLAYER_CASTLE_POSITION = new THREE.Vector2(-24, 0);
const ENEMY_CASTLE_POSITION = new THREE.Vector2(24, 0);
const SAVE_KEY = 'throne-war-save-v2';
const weapons = [
  { id: 'sword', name: 'Qirollik qilichi', price: 0, damage: 25, range: 9, cooldown: 420 },
  { id: 'axe', name: 'Urush boltasi', price: 80, damage: 40, range: 8, cooldown: 620 },
  { id: 'spear', name: 'Uzun nayza', price: 120, damage: 20, range: 14, cooldown: 370 }
];
const characters = [
  { id: 'hero', name: 'Qirol jangchisi', price: 0, maxHealth: 100, speed: 12, tint: 0xffffff },
  { id: 'scout', name: 'Tezkor soqchi', price: 100, maxHealth: 85, speed: 15, tint: 0xc3efce },
  { id: 'guardian', name: 'Temir qo‘riqchi', price: 150, maxHealth: 140, speed: 9.5, tint: 0xffdf9a }
];

function readSave() {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}');
    return {
      coins: Number.isFinite(saved.coins) ? Math.max(0, saved.coins) : 0,
      unlockedWeapons: Array.isArray(saved.unlockedWeapons) ? saved.unlockedWeapons : ['sword'],
      equippedWeapon: typeof saved.equippedWeapon === 'string' ? saved.equippedWeapon : 'sword',
      unlockedCharacters: Array.isArray(saved.unlockedCharacters) ? saved.unlockedCharacters : ['hero'],
      equippedCharacter: typeof saved.equippedCharacter === 'string' ? saved.equippedCharacter : 'hero'
    };
  } catch {
    return {
      coins: 0,
      unlockedWeapons: ['sword'],
      equippedWeapon: 'sword',
      unlockedCharacters: ['hero'],
      equippedCharacter: 'hero'
    };
  }
}

const save = readSave();
let coins = save.coins;
let equippedWeapon = weapons.find((weapon) => weapon.id === save.equippedWeapon) || weapons[0];
let equippedCharacter = characters.find((character) => character.id === save.equippedCharacter) || characters[0];
let maxHealth = equippedCharacter.maxHealth;
let shopOpen = false;
let gameStarted = false;
let gameTime = 0;

const textureLoader = new THREE.TextureLoader();
const [heroTexture, enemyTexture, castleTexture, enemyCastleTexture, archerTexture] = await Promise.all([
  textureLoader.loadAsync('./hero.png'),
  textureLoader.loadAsync('./enemy.png'),
  textureLoader.loadAsync('./qala.png'),
  textureLoader.loadAsync('./dushman_qala.png'),
  textureLoader.loadAsync('./archer.svg')
]);

for (const texture of [heroTexture, enemyTexture, castleTexture, enemyCastleTexture, archerTexture]) {
  texture.colorSpace = THREE.SRGBColorSpace;
}

const ui = {
  joystick: document.querySelector('#joystick'),
  stick: document.querySelector('#joystick-stick'),
  attack: document.querySelector('#attack'),
  portraitGate: document.querySelector('#portrait-gate'),
  startScreen: document.querySelector('#start-screen'),
  startButton: document.querySelector('#start-button'),
  workshopButton: document.querySelector('#workshop-button'),
  shopOverlay: document.querySelector('#shop-overlay'),
  shopClose: document.querySelector('#shop-close'),
  shopCoins: document.querySelector('#shop-coins'),
  shopItems: document.querySelector('#shop-items'),
  startMessage: document.querySelector('#start-message')
};

const move = new THREE.Vector2();
let joystickPointer = null;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x88b8de);
scene.fog = new THREE.FogExp2(0x9ab6c8, 0.0042);

const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 700);
camera.position.set(18, 24, 28);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
document.querySelector('#game').appendChild(renderer.domElement);

const hemisphere = new THREE.HemisphereLight(0xd9efff, 0x4a553c, 2.1);
scene.add(hemisphere);

const sunlight = new THREE.DirectionalLight(0xfff1d2, 3.2);
sunlight.position.set(-90, 130, 45);
sunlight.castShadow = true;
sunlight.shadow.mapSize.set(2048, 2048);
sunlight.shadow.camera.left = -90;
sunlight.shadow.camera.right = 90;
sunlight.shadow.camera.top = 90;
sunlight.shadow.camera.bottom = -90;
sunlight.shadow.camera.near = 1;
sunlight.shadow.camera.far = 280;
scene.add(sunlight);

function terrainHeight(x, z) {
  const ridges =
    Math.sin(x * 0.018) * 3.2 +
    Math.cos(z * 0.014) * 2.7 +
    Math.sin((x + z) * 0.028) * 1.5 +
    Math.cos((x - z) * 0.047) * 0.8;

  const mountainNorth = Math.max(0, 1 - Math.hypot(x - 330, z + 290) / 360);
  const mountainWest = Math.max(0, 1 - Math.hypot(x + 365, z - 40) / 320);
  const mountainEast = Math.max(0, 1 - Math.hypot(x - 240, z - 340) / 270);
  const hills = mountainNorth ** 3 * 55 + mountainWest ** 3 * 46 + mountainEast ** 3 * 48;

  const valley = Math.exp(-(x * x + z * z) / 18000) * 2.5;
  return ridges + hills - valley;
}

const terrainGeometry = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, 180, 180);
terrainGeometry.rotateX(-Math.PI / 2);
const terrainPositions = terrainGeometry.attributes.position;
for (let i = 0; i < terrainPositions.count; i += 1) {
  const x = terrainPositions.getX(i);
  const z = terrainPositions.getZ(i);
  terrainPositions.setY(i, terrainHeight(x, z));
}
terrainGeometry.computeVertexNormals();

const terrain = new THREE.Mesh(
  terrainGeometry,
  new THREE.MeshStandardMaterial({
    color: 0x66864a,
    roughness: 0.96,
    metalness: 0
  })
);
terrain.receiveShadow = true;
scene.add(terrain);

function seededRandom(seed) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

const random = seededRandom(92841);
const trunkGeometry = new THREE.CylinderGeometry(0.22, 0.38, 2.8, 7);
const crownGeometry = new THREE.ConeGeometry(1.8, 5.2, 8);
const trunkMaterial = new THREE.MeshStandardMaterial({ color: 0x4d351f, roughness: 1 });
const crownMaterial = new THREE.MeshStandardMaterial({ color: 0x31592f, roughness: 0.9 });
const trunks = new THREE.InstancedMesh(trunkGeometry, trunkMaterial, 850);
const crowns = new THREE.InstancedMesh(crownGeometry, crownMaterial, 850);
trunks.castShadow = true;
crowns.castShadow = true;
trunks.receiveShadow = true;
crowns.receiveShadow = true;

const transform = new THREE.Object3D();
let treeIndex = 0;
for (let i = 0; i < 1500 && treeIndex < 850; i += 1) {
  const x = (random() - 0.5) * 1080;
  const z = (random() - 0.5) * 1080;
  if (Math.hypot(x, z) < 58) continue;
  if (terrainHeight(x, z) > 42) continue;

  const scale = 0.75 + random() * 1.05;
  const y = terrainHeight(x, z);
  transform.position.set(x, y + 1.4 * scale, z);
  transform.rotation.y = random() * Math.PI * 2;
  transform.scale.set(scale, scale, scale);
  transform.updateMatrix();
  trunks.setMatrixAt(treeIndex, transform.matrix);

  transform.position.set(x, y + 4.6 * scale, z);
  transform.updateMatrix();
  crowns.setMatrixAt(treeIndex, transform.matrix);
  treeIndex += 1;
}
trunks.count = treeIndex;
crowns.count = treeIndex;
scene.add(trunks, crowns);

function makeImageSprite(texture, height) {
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    alphaTest: 0.04,
    depthWrite: false
  }));
  const imageAspect = texture.image.width / texture.image.height;
  sprite.scale.set(height * imageAspect, height, 1);
  sprite.userData.height = height;
  return sprite;
}

function setSpriteOnTerrain(sprite, x, z) {
  sprite.position.set(x, terrainHeight(x, z) + sprite.userData.height / 2, z);
}

const playerCastle = makeImageSprite(castleTexture, 19);
setSpriteOnTerrain(playerCastle, PLAYER_CASTLE_POSITION.x, PLAYER_CASTLE_POSITION.y);
scene.add(playerCastle);

const enemyCastle = makeImageSprite(enemyCastleTexture, 19);
setSpriteOnTerrain(enemyCastle, ENEMY_CASTLE_POSITION.x, ENEMY_CASTLE_POSITION.y);
scene.add(enemyCastle);

const player = makeImageSprite(heroTexture, 5);
player.material.color.setHex(equippedCharacter.tint);
player.position.set(
  PLAYER_CASTLE_POSITION.x + 10,
  terrainHeight(PLAYER_CASTLE_POSITION.x + 10, PLAYER_CASTLE_POSITION.y) + player.userData.height / 2,
  PLAYER_CASTLE_POSITION.y
);
scene.add(player);

const enemies = [];
const archers = [];
const arrows = [];
for (let index = 0; index < 3; index += 1) {
  const archer = makeImageSprite(archerTexture, 4.3);
  archer.userData.homeX = PLAYER_CASTLE_POSITION.x + (index - 1) * 6;
  archer.userData.homeZ = PLAYER_CASTLE_POSITION.y + 5;
  archer.userData.phase = index * 1.8;
  archer.userData.nextShot = 0;
  setSpriteOnTerrain(archer, archer.userData.homeX, archer.userData.homeZ);
  scene.add(archer);
  archers.push(archer);
}
let wave = 1;
let health = maxHealth;
let lastDamageTime = -Infinity;
let wavePending = false;
let attackCooldownUntil = 0;
const workshopRaycaster = new THREE.Raycaster();
const pointerNdc = new THREE.Vector2();

const status = document.createElement('div');
status.id = 'status';
status.textContent = `To‘lqin 1 | Salomatlik ${health} | Tanga ${coins}`;
document.body.appendChild(status);

function spawnWave() {
  if (shopOpen) {
    setTimeout(spawnWave, 500);
    return;
  }
  wavePending = false;
  const count = 3 + wave * 2;
  for (let i = 0; i < count; i += 1) {
    const angle = (Math.PI * 2 * i) / count + Math.random() * 0.35;
    const distance = 4 + Math.random() * 4;
    const x = THREE.MathUtils.clamp(ENEMY_CASTLE_POSITION.x + Math.cos(angle) * distance, -WORLD_SIZE / 2 + 5, WORLD_SIZE / 2 - 5);
    const z = THREE.MathUtils.clamp(ENEMY_CASTLE_POSITION.y + Math.sin(angle) * distance, -WORLD_SIZE / 2 + 5, WORLD_SIZE / 2 - 5);

    const enemy = makeImageSprite(enemyTexture, 4.5);
    setSpriteOnTerrain(enemy, x, z);
    enemy.userData.health = 50;
    enemy.userData.speed = 4.5;
    enemy.userData.damage = 8;
    enemy.userData.lastAttack = 0;
    scene.add(enemy);
    enemies.push(enemy);
  }
  updateStatus();
}

function updateStatus(extra = '') {
  status.textContent = `To‘lqin ${wave} | ❤️ ${Math.max(0, health)} | 🪙 ${coins} | Dushman ${enemies.filter((enemy) => enemy.parent).length}${extra}`;
}

function persistProgress() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      coins,
      unlockedWeapons: save.unlockedWeapons,
      equippedWeapon: equippedWeapon.id,
      unlockedCharacters: save.unlockedCharacters,
      equippedCharacter: equippedCharacter.id
    }));
  } catch {
    status.textContent = 'Saqlash imkoni yo‘q | Brauzer xotirasini tekshiring';
  }
}

function renderShop() {
  ui.shopCoins.textContent = `🪙 Tangalar: ${coins}`;
  ui.shopItems.replaceChildren();

  const entries = [
    ...weapons.map((item) => ({ ...item, category: 'weapon' })),
    ...characters.map((item) => ({ ...item, category: 'character' }))
  ];

  for (const item of entries) {
    const unlockedList = item.category === 'weapon' ? save.unlockedWeapons : save.unlockedCharacters;
    const equipped = item.category === 'weapon'
      ? equippedWeapon.id === item.id
      : equippedCharacter.id === item.id;
    const unlocked = unlockedList.includes(item.id);

    const card = document.createElement('article');
    card.className = 'shop-item';
    const details = document.createElement('div');
    const title = document.createElement('h3');
    title.textContent = item.name;
    const description = document.createElement('p');
    description.textContent = item.category === 'weapon'
      ? `Zarba ${item.damage} · Masofa ${item.range}m`
      : `HP ${item.maxHealth} · Tezlik ${item.speed}`;
    details.append(title, description);

    const button = document.createElement('button');
    if (equipped) {
      button.textContent = 'Tanlangan';
      button.disabled = true;
    } else if (unlocked) {
      button.textContent = 'Tanlash';
      button.addEventListener('click', () => equipShopItem(item));
    } else {
      button.textContent = `🪙 ${item.price}`;
      button.disabled = coins < item.price;
      button.addEventListener('click', () => buyShopItem(item));
    }

    card.append(details, button);
    ui.shopItems.append(card);
  }
}

function equipShopItem(item) {
  if (item.category === 'weapon') {
    equippedWeapon = weapons.find((weapon) => weapon.id === item.id);
  } else {
    equippedCharacter = characters.find((character) => character.id === item.id);
    maxHealth = equippedCharacter.maxHealth;
    health = maxHealth;
    player.material.color.setHex(equippedCharacter.tint);
  }
  persistProgress();
  updateStatus();
  renderShop();
}

function buyShopItem(item) {
  const unlockedList = item.category === 'weapon' ? save.unlockedWeapons : save.unlockedCharacters;
  if (unlockedList.includes(item.id) || coins < item.price) return;
  coins -= item.price;
  unlockedList.push(item.id);
  persistProgress();
  equipShopItem(item);
}

function openWorkshop() {
  shopOpen = true;
  move.set(0, 0);
  ui.stick.style.transform = 'translate(-50%, -50%)';
  renderShop();
  ui.shopOverlay.hidden = false;
}

function closeWorkshop() {
  shopOpen = false;
  ui.shopOverlay.hidden = true;
}

function defeatEnemy(enemy) {
  if (!enemy.parent || enemy.userData.defeated) return;
  enemy.userData.defeated = true;
  scene.remove(enemy);
  coins += 10;
  persistProgress();
  updateStatus();

  if (!wavePending && enemies.every((item) => !item.parent)) {
    wavePending = true;
    wave += 1;
    health = Math.min(maxHealth, health + 20);
    updateStatus(' | Yangi to‘lqin!');
    setTimeout(spawnWave, 1200);
  }
}

function fireArrow(archer, enemy, now) {
  const direction = enemy.position.clone().sub(archer.position);
  direction.normalize();

  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.055, 1.4, 6),
    new THREE.MeshStandardMaterial({ color: 0xb7824c, roughness: 0.7 })
  );
  const arrowHead = new THREE.Mesh(
    new THREE.ConeGeometry(0.15, 0.34, 6),
    new THREE.MeshStandardMaterial({ color: 0xd5d9dc, metalness: 0.65, roughness: 0.35 })
  );
  arrowHead.position.y = 0.82;
  const arrow = new THREE.Group();
  arrow.add(shaft, arrowHead);
  arrow.position.copy(archer.position);
  arrow.position.y += 0.25;
  arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
  arrow.userData.velocity = direction.multiplyScalar(40);
  arrow.userData.target = enemy;
  arrow.userData.expires = now + 2400;
  scene.add(arrow);
  arrows.push(arrow);
}

function updateArchers(now) {
  for (const [index, archer] of archers.entries()) {
    const patrol = Math.sin(now / 1300 + archer.userData.phase) * 1.8;
    const x = archer.userData.homeX + patrol;
    setSpriteOnTerrain(archer, x, archer.userData.homeZ);

    if (now < archer.userData.nextShot) continue;
    let target = null;
    let nearestDistance = 18;
    for (const enemy of enemies) {
      if (!enemy.parent) continue;
      const distance = Math.hypot(enemy.position.x - x, enemy.position.z - archer.userData.homeZ);
      if (distance < nearestDistance) {
        target = enemy;
        nearestDistance = distance;
      }
    }

    if (target) {
      archer.userData.nextShot = now + 1450 + index * 120;
      fireArrow(archer, target, now);
    }
  }
}

function updateArrows(delta, now) {
  for (let index = arrows.length - 1; index >= 0; index -= 1) {
    const arrow = arrows[index];
    arrow.position.addScaledVector(arrow.userData.velocity, delta);
    const target = arrow.userData.target;
    if (!target.parent || now >= arrow.userData.expires ||
        arrow.position.distanceTo(target.position) < 1.8) {
      if (target.parent && now < arrow.userData.expires) {
        target.userData.health -= 15;
        if (target.userData.health <= 0) defeatEnemy(target);
      }
      scene.remove(arrow);
      arrow.traverse((object) => {
        object.geometry?.dispose();
        if (object.material) object.material.dispose();
      });
      arrows.splice(index, 1);
    }
  }
}

function updateOrientation() {
  const landscape = window.innerWidth >= window.innerHeight;
  ui.portraitGate.hidden = landscape;
  return landscape;
}

ui.startButton.addEventListener('click', async () => {
  ui.startButton.disabled = true;
  try {
    if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
    }
    if (screen.orientation?.lock) {
      try {
        await screen.orientation.lock('landscape');
      } catch {
        // Some mobile browsers only permit orientation changes through device settings.
      }
    }
    gameStarted = true;
    ui.startScreen.hidden = true;
    updateStatus();
  } catch {
    ui.startMessage.textContent = 'To‘liq ekran ruxsati berilmadi. Brauzer sozlamasidan ruxsat bering.';
    ui.startButton.disabled = false;
  }
  updateOrientation();
});

window.addEventListener('resize', updateOrientation);
window.addEventListener('orientationchange', () => {
  updateOrientation();
  move.set(0, 0);
  ui.stick.style.transform = 'translate(-50%, -50%)';
});
updateOrientation();

ui.workshopButton.addEventListener('click', openWorkshop);
ui.shopClose.addEventListener('click', closeWorkshop);
ui.shopOverlay.addEventListener('pointerdown', (event) => {
  if (event.target === ui.shopOverlay) closeWorkshop();
});

renderer.domElement.addEventListener('pointerdown', (event) => {
  if (!gameStarted || shopOpen || !updateOrientation()) return;
  const bounds = renderer.domElement.getBoundingClientRect();
  pointerNdc.set(
    ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
    -((event.clientY - bounds.top) / bounds.height) * 2 + 1
  );
  workshopRaycaster.setFromCamera(pointerNdc, camera);
  if (workshopRaycaster.intersectObject(playerCastle).length > 0) openWorkshop();
});

const keys = new Set();
window.addEventListener('keydown', (event) => {
  keys.add(event.code);
  if (event.code === 'Space') attack();
});
window.addEventListener('keyup', (event) => keys.delete(event.code));

function setJoystick(event) {
  const rect = ui.joystick.getBoundingClientRect();
  const dx = event.clientX - (rect.left + rect.width / 2);
  const dy = event.clientY - (rect.top + rect.height / 2);
  const radius = rect.width * 0.34;
  const length = Math.hypot(dx, dy);
  const scale = length > radius ? radius / length : 1;
  const x = dx * scale;
  const y = dy * scale;
  ui.stick.style.transform = `translate(calc(-50% + ${x}px), calc(-50% + ${y}px))`;
  move.set(x / radius, y / radius);
}

function resetJoystick() {
  joystickPointer = null;
  ui.stick.style.transform = 'translate(-50%, -50%)';
  move.set(0, 0);
}

ui.joystick.addEventListener('pointerdown', (event) => {
  joystickPointer = event.pointerId;
  ui.joystick.setPointerCapture(event.pointerId);
  setJoystick(event);
});
ui.joystick.addEventListener('pointermove', (event) => {
  if (event.pointerId === joystickPointer) setJoystick(event);
});
ui.joystick.addEventListener('pointerup', (event) => {
  if (event.pointerId === joystickPointer) resetJoystick();
});
ui.joystick.addEventListener('pointercancel', resetJoystick);

let playerFacing = new THREE.Vector3(0, 0, 1);
function attack() {
  if (!gameStarted || shopOpen || !updateOrientation() || gameTime < attackCooldownUntil) return;
  attackCooldownUntil = gameTime + equippedWeapon.cooldown;

  for (const enemy of [...enemies]) {
    if (!enemy.parent) continue;
    const offset = enemy.position.clone().sub(player.position);
    const distance = offset.length();
    if (distance <= equippedWeapon.range && offset.normalize().dot(playerFacing) > 0.15) {
      enemy.userData.health -= equippedWeapon.damage;
      if (enemy.userData.health <= 0) defeatEnemy(enemy);
    }
  }
  const slash = new THREE.Mesh(
    new THREE.TorusGeometry(equippedWeapon.range * 0.55, 0.16, 6, 32, Math.PI * 0.9),
    new THREE.MeshBasicMaterial({ color: 0xe8f5ff, transparent: true, opacity: 0.9 })
  );
  slash.position.copy(player.position);
  slash.position.y = terrainHeight(player.position.x, player.position.z) + 1.2;
  slash.rotation.x = Math.PI / 2;
  slash.rotation.z = Math.atan2(playerFacing.z, playerFacing.x) - Math.PI / 2;
  scene.add(slash);
  setTimeout(() => {
    scene.remove(slash);
    slash.geometry.dispose();
    slash.material.dispose();
  }, 180);
  updateStatus();
}
ui.attack.addEventListener('pointerdown', (event) => {
  event.preventEvent?.();
  event.preventDefault();
  attack();
});

spawnWave();

const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const delta = Math.min(clock.getDelta(), 0.04);
  if (!gameStarted || shopOpen || !updateOrientation()) {
    renderer.render(scene, camera);
    return;
  }
  gameTime += delta * 1000;

  let x = move.x;
  let z = move.y;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) z -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) z += 1;

  const direction = new THREE.Vector3(x, 0, z);
  if (direction.lengthSq() > 0.01) {
    direction.normalize();
    playerFacing.copy(direction);
    player.position.addScaledVector(direction, equippedCharacter.speed * delta);
    player.position.x = THREE.MathUtils.clamp(player.position.x, -WORLD_SIZE / 2 + 5, WORLD_SIZE / 2 - 5);
    player.position.z = THREE.MathUtils.clamp(player.position.z, -WORLD_SIZE / 2 + 5, WORLD_SIZE / 2 - 5);
    player.rotation.y = Math.atan2(direction.x, direction.z);
  }
  player.position.y = THREE.MathUtils.lerp(
    player.position.y,
    terrainHeight(player.position.x, player.position.z) + player.userData.height / 2,
    0.18
  );

  for (const enemy of enemies) {
    if (!enemy.parent) continue;
    const now = gameTime;
    const offset = player.position.clone().sub(enemy.position);
    const distance = offset.length();
    if (distance > 3.1) {
      offset.y = 0;
      offset.normalize();
      enemy.position.addScaledVector(offset, enemy.userData.speed * delta);
      enemy.rotation.y = Math.atan2(offset.x, offset.z);
    } else if (now - enemy.userData.lastAttack > 850) {
      enemy.userData.lastAttack = now;
      if (now - lastDamageTime > 650) {
        lastDamageTime = now;
        health -= enemy.userData.damage;
        updateStatus();
        player.rotation.z = 0.08;
        setTimeout(() => {
          player.rotation.z = 0;
        }, 100);
        if (health <= 0) {
          health = maxHealth;
          wave = 1;
          const respawnX = PLAYER_CASTLE_POSITION.x + 10;
          player.position.set(
            respawnX,
            terrainHeight(respawnX, PLAYER_CASTLE_POSITION.y) + player.userData.height / 2,
            PLAYER_CASTLE_POSITION.y
          );
          for (const item of [...enemies]) {
            if (item.parent) scene.remove(item);
          }
          enemies.length = 0;
          spawnWave();
        }
      }
    }
    enemy.position.y = THREE.MathUtils.lerp(
      enemy.position.y,
      terrainHeight(enemy.position.x, enemy.position.z) + enemy.userData.height / 2,
      0.18
    );
  }

  updateArchers(gameTime);
  updateArrows(delta, gameTime);

  const cameraTarget = player.position.clone();
  const desiredCamera = cameraTarget.clone().add(new THREE.Vector3(18, 22, 26));
  camera.position.lerp(desiredCamera, 1 - Math.pow(0.002, delta));
  camera.lookAt(cameraTarget.clone().add(new THREE.Vector3(0, 2.2, 0)));
  sunlight.target.position.copy(player.position);
  scene.add(sunlight.target);

  renderer.render(scene, camera);
}
animate();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
