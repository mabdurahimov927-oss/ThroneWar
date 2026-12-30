import * as THREE from 'three';
import './style.css';

const WORLD_SIZE = 500;
const ATTACK_RANGE = 9;
const ATTACK_COOLDOWN = 420;
const PLAYER_CASTLE_POSITION = new THREE.Vector2(-220, 0);
const ENEMY_CASTLE_POSITION = new THREE.Vector2(220, 0);

const textureLoader = new THREE.TextureLoader();
const [heroTexture, enemyTexture, castleTexture, enemyCastleTexture] = await Promise.all([
  textureLoader.loadAsync('./hero.png'),
  textureLoader.loadAsync('./enemy.png'),
  textureLoader.loadAsync('./qala.png'),
  textureLoader.loadAsync('./dushman_qala.png')
]);

for (const texture of [heroTexture, enemyTexture, castleTexture, enemyCastleTexture]) {
  texture.colorSpace = THREE.SRGBColorSpace;
}

const ui = {
  joystick: document.querySelector('#joystick'),
  stick: document.querySelector('#joystick-stick'),
  attack: document.querySelector('#attack')
};

const move = new THREE.Vector2();
let joystickPointer = null;
let attackCooldown = false;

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

  const mountainNorth = Math.max(0, 1 - Math.hypot(x - 150, z + 125) / 185);
  const mountainWest = Math.max(0, 1 - Math.hypot(x + 155, z - 20) / 145);
  const mountainEast = Math.max(0, 1 - Math.hypot(x - 95, z - 150) / 125);
  const hills = mountainNorth ** 3 * 34 + mountainWest ** 3 * 26 + mountainEast ** 3 * 31;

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
const trunks = new THREE.InstancedMesh(trunkGeometry, trunkMaterial, 230);
const crowns = new THREE.InstancedMesh(crownGeometry, crownMaterial, 230);
trunks.castShadow = true;
crowns.castShadow = true;
trunks.receiveShadow = true;
crowns.receiveShadow = true;

const transform = new THREE.Object3D();
let treeIndex = 0;
for (let i = 0; i < 420 && treeIndex < 230; i += 1) {
  const x = (random() - 0.5) * 450;
  const z = (random() - 0.5) * 450;
  if (Math.hypot(x, z) < 38) continue;
  if (terrainHeight(x, z) > 25) continue;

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

const playerCastle = makeImageSprite(castleTexture, 30);
setSpriteOnTerrain(playerCastle, PLAYER_CASTLE_POSITION.x, PLAYER_CASTLE_POSITION.y);
scene.add(playerCastle);

const enemyCastle = makeImageSprite(enemyCastleTexture, 30);
setSpriteOnTerrain(enemyCastle, ENEMY_CASTLE_POSITION.x, ENEMY_CASTLE_POSITION.y);
scene.add(enemyCastle);

const player = makeImageSprite(heroTexture, 5);
player.position.set(
  PLAYER_CASTLE_POSITION.x + 18,
  terrainHeight(PLAYER_CASTLE_POSITION.x + 18, PLAYER_CASTLE_POSITION.y) + player.userData.height / 2,
  PLAYER_CASTLE_POSITION.y
);
scene.add(player);

const enemies = [];
let wave = 1;
let health = 100;
let defeated = 0;
let lastDamageTime = -Infinity;

const status = document.createElement('div');
status.id = 'status';
status.textContent = 'To‘lqin 1 | Salomatlik 100';
document.body.appendChild(status);

function spawnWave() {
  const count = 3 + wave * 2;
  defeated = 0;
  for (let i = 0; i < count; i += 1) {
    const angle = (Math.PI * 2 * i) / count + Math.random() * 0.35;
    const distance = 7 + Math.random() * 11;
    const x = THREE.MathUtils.clamp(ENEMY_CASTLE_POSITION.x + Math.cos(angle) * distance, -240, 240);
    const z = THREE.MathUtils.clamp(ENEMY_CASTLE_POSITION.y + Math.sin(angle) * distance, -240, 240);

    const enemy = makeImageSprite(enemyTexture, 4.5);
    setSpriteOnTerrain(enemy, x, z);
    enemy.userData.health = 50;
    enemy.userData.speed = 4.5;
    enemy.userData.lastAttack = 0;
    scene.add(enemy);
    enemies.push(enemy);
  }
  updateStatus();
}

function updateStatus(extra = '') {
  status.textContent = `To‘lqin ${wave} | Salomatlik ${Math.max(0, health)} | Dushmanlar ${enemies.filter((enemy) => enemy.parent).length}${extra}`;
}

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
  if (attackCooldown) return;
  attackCooldown = true;

  for (const enemy of [...enemies]) {
    if (!enemy.parent) continue;
    const offset = enemy.position.clone().sub(player.position);
    const distance = offset.length();
    if (distance <= ATTACK_RANGE && offset.normalize().dot(playerFacing) > 0.15) {
      enemy.userData.health -= 25;
      if (enemy.userData.health <= 0) {
        scene.remove(enemy);
        defeated += 1;
        if (enemies.every((item) => !item.parent)) {
          wave += 1;
          health = Math.min(100, health + 20);
          updateStatus(' | Yangi to‘lqin!');
          setTimeout(spawnWave, 1200);
        }
      }
    }
  }
  const slash = new THREE.Mesh(
    new THREE.TorusGeometry(5, 0.16, 6, 32, Math.PI * 0.9),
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
  setTimeout(() => {
    attackCooldown = false;
  }, ATTACK_COOLDOWN);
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
    player.position.addScaledVector(direction, 12 * delta);
    player.position.x = THREE.MathUtils.clamp(player.position.x, -245, 245);
    player.position.z = THREE.MathUtils.clamp(player.position.z, -245, 245);
    player.rotation.y = Math.atan2(direction.x, direction.z);
  }
  player.position.y = THREE.MathUtils.lerp(
    player.position.y,
    terrainHeight(player.position.x, player.position.z) + player.userData.height / 2,
    0.18
  );

  for (const enemy of enemies) {
    if (!enemy.parent) continue;
    const now = performance.now();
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
        health -= 8;
        updateStatus();
        player.rotation.z = 0.08;
        setTimeout(() => {
          player.rotation.z = 0;
        }, 100);
        if (health <= 0) {
          health = 100;
          wave = 1;
          const respawnX = PLAYER_CASTLE_POSITION.x + 18;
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
