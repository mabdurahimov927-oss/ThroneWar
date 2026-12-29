import Phaser from 'phaser';
import './style.css';

class ThroneWarScene extends Phaser.Scene {
  constructor() {
    super('ThroneWar');
    this.moveVector = { x: 0, y: 0 };
    this.wave = 1;
    this.score = 0;
  }

  create() {
    this.createTextures();
    this.cameras.main.setBackgroundColor('#111827');
    this.physics.world.setBounds(-300, -300, 600, 600);

    const arena = this.add.rectangle(0, 0, 600, 600, 0x1f2937);
    arena.setStrokeStyle(8, 0x6b7280);

    this.add.grid(0, 0, 600, 600, 50, 50, 0x374151, 0, 0x4b5563, 0.25);

    this.player = this.physics.add.sprite(0, 0, 'player');
    this.player.setCircle(20);
    this.player.setCollideWorldBounds(true);
    this.player.setMaxVelocity(240);
    this.player.setDepth(10);

    this.cursors = this.input.keyboard.createCursorKeys();
    this.wasd = this.input.keyboard.addKeys({
      up: 'W',
      down: 'S',
      left: 'A',
      right: 'D'
    });

    this.enemies = this.physics.add.group();
    this.spawnWave();

    this.physics.add.collider(this.enemies, this.enemies);
    this.physics.add.overlap(this.player, this.enemies, () => this.damagePlayer(), undefined, this);

    this.scoreText = this.add.text(0, -270, 'Wave 1  |  Foes 0', {
      fontFamily: 'system-ui, sans-serif',
      fontSize: '22px',
      color: '#ffffff',
      backgroundColor: 'rgba(17,24,39,0.75)',
      padding: { x: 12, y: 8 }
    }).setOrigin(0.5).setScrollFactor(1);

    this.healthText = this.add.text(-280, -270, '❤️ 100', {
      fontFamily: 'system-ui, sans-serif',
      fontSize: '22px',
      color: '#ffffff'
    }).setOrigin(0, 0.5);

    this.health = 100;
    this.attackCooldown = false;
    this.playerFacing = new Phaser.Math.Vector2(0, -1);
    this.cameras.main.startFollow(this.player, true, 0.12, 0.12);
    this.cameras.main.setZoom(Math.min(window.innerWidth / 700, window.innerHeight / 700));
  }

  createTextures() {
    if (this.textures.exists('player')) return;

    const player = this.make.graphics({ x: 0, y: 0, add: false });
    player.fillStyle(0x3b82f6);
    player.fillCircle(24, 24, 20);
    player.fillStyle(0xdbeafe);
    player.fillTriangle(24, 8, 34, 24, 14, 24);
    player.generateTexture('player', 48, 48);

    const enemy = this.make.graphics({ x: 0, y: 0, add: false });
    enemy.fillStyle(0xdc2626);
    enemy.fillCircle(22, 22, 18);
    enemy.fillStyle(0xfca5a5);
    enemy.fillRect(10, 8, 24, 6);
    enemy.generateTexture('enemy', 44, 44);

    const sword = this.make.graphics({ x: 0, y: 0, add: false });
    sword.fillStyle(0xf8fafc);
    sword.fillRect(5, 0, 7, 38);
    sword.fillStyle(0xfbbf24);
    sword.fillRect(0, 35, 17, 6);
    sword.generateTexture('sword', 17, 41);
  }

  spawnWave() {
    const enemyCount = 3 + this.wave * 2;
    for (let i = 0; i < enemyCount; i += 1) {
      const angle = (Math.PI * 2 * i) / enemyCount + Phaser.Math.FloatBetween(-0.25, 0.25);
      const distance = Phaser.Math.Between(220, 260);
      const enemy = this.enemies.create(
        Math.cos(angle) * distance,
        Math.sin(angle) * distance,
        'enemy'
      );
      enemy.setCircle(16);
      enemy.setCollideWorldBounds(true);
      enemy.health = 50 + this.wave * 8;
      enemy.speed = 42 + this.wave * 5;
      enemy.lastAttack = 0;
      enemy.setDepth(5);
    }
  }

  update(time) {
    let x = this.moveVector.x;
    let y = this.moveVector.y;

    if (this.cursors.left.isDown || this.wasd.left.isDown) x -= 1;
    if (this.cursors.right.isDown || this.wasd.right.isDown) x += 1;
    if (this.cursors.up.isDown || this.wasd.up.isDown) y -= 1;
    if (this.cursors.down.isDown || this.wasd.down.isDown) y += 1;

    const vector = new Phaser.Math.Vector2(x, y);
    if (vector.length() > 0) {
      vector.normalize();
      this.playerFacing.copy(vector);
      this.player.setVelocity(vector.x * 220, vector.y * 220);
    } else {
      this.player.setVelocity(0, 0);
    }

    const angle = Phaser.Math.Angle.Between(0, 0, this.playerFacing.x, this.playerFacing.y);
    this.player.setRotation(angle + Math.PI / 2);

    this.enemies.children.each((enemy) => {
      if (!enemy.active) return;
      const dx = this.player.x - enemy.x;
      const dy = this.player.y - enemy.y;
      const distance = Math.hypot(dx, dy);
      if (distance > 42) {
        enemy.setVelocity((dx / distance) * enemy.speed, (dy / distance) * enemy.speed);
      } else {
        enemy.setVelocity(0, 0);
        if (time - enemy.lastAttack > 850) {
          enemy.lastAttack = time;
          this.damagePlayer();
        }
      }
    });

    const remaining = this.enemies.countActive(true);
    this.scoreText.setText(`Wave ${this.wave}  |  Foes ${remaining}`);
  }

  attack() {
    if (this.attackCooldown || !this.player?.active) return;
    this.attackCooldown = true;

    const facingAngle = this.playerFacing.angle();
    const sword = this.add.sprite(
      this.player.x + this.playerFacing.x * 34,
      this.player.y + this.playerFacing.y * 34,
      'sword'
    );
    sword.setRotation(facingAngle + Math.PI / 2);
    sword.setDepth(9);
    this.tweens.add({
      targets: sword,
      angle: sword.angle + 100,
      scaleX: 1.25,
      scaleY: 1.25,
      duration: 180,
      yoyo: true,
      onComplete: () => sword.destroy()
    });

    this.enemies.children.each((enemy) => {
      if (!enemy.active) return;
      const dx = enemy.x - this.player.x;
      const dy = enemy.y - this.player.y;
      const distance = Math.hypot(dx, dy);
      if (distance > 82) return;

      const toEnemy = new Phaser.Math.Vector2(dx, dy).normalize();
      if (toEnemy.dot(this.playerFacing) > 0.25) {
        enemy.health -= 34;
        enemy.setVelocity(dx * 2.2, dy * 2.2);
        if (enemy.health <= 0) {
          enemy.disableBody(true, true);
          this.score += 1;
          this.time.delayedCall(100, () => this.checkWave());
        }
      }
    });

    this.time.delayedCall(360, () => {
      this.attackCooldown = false;
    });
  }

  checkWave() {
    if (this.enemies.countActive(true) !== 0) return;
    this.wave += 1;
    this.health = Math.min(100, this.health + 20);
    this.healthText.setText(`❤️ ${this.health}`);
    this.scoreText.setText(`Wave ${this.wave}`);
    this.time.delayedCall(700, () => this.spawnWave());
  }

  damagePlayer() {
    if (!this.player.active || this.player.invulnerable) return;
    this.health -= 10;
    this.healthText.setText(`❤️ ${Math.max(0, this.health)}`);

    if (this.health <= 0) {
      this.player.disableBody(true, false);
      this.add.text(0, 0, 'O’yin tugadi', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '44px',
        color: '#ffffff',
        backgroundColor: 'rgba(17,24,39,0.9)',
        padding: { x: 20, y: 14 }
      }).setOrigin(0.5).setDepth(20);

      this.time.delayedCall(1800, () => this.scene.restart());
      return;
    }

    this.player.invulnerable = true;
    this.player.setTint(0xffa8a8);
    this.time.delayedCall(650, () => {
      this.player.clearTint();
      this.player.invulnerable = false;
    });
  }
}

const config = {
  type: Phaser.AUTO,
  parent: 'game',
  width: window.innerWidth,
  height: window.innerHeight,
  backgroundColor: '#111827',
  physics: {
    default: 'arcade',
    arcade: {
      debug: false
    }
  },
  scene: ThroneWarScene,
  scale: {
    mode: Phaser.Scale.RESIZE,
    autoCenter: Phaser.Scale.CENTER_BOTH
  }
};

const game = new Phaser.Game(config);
const scene = () => game.scene.getScene('ThroneWar');

const joystick = document.querySelector('#joystick');
const stick = document.querySelector('#joystick-stick');
const attackButton = document.querySelector('#attack');
let joystickPointer = null;

function setJoystick(event) {
  const rect = joystick.getBoundingClientRect();
  const dx = event.clientX - (rect.left + rect.width / 2);
  const dy = event.clientY - (rect.top + rect.height / 2);
  const distance = Math.hypot(dx, dy);
  const radius = rect.width * 0.34;
  const scale = distance > radius ? radius / distance : 1;
  const x = dx * scale;
  const y = dy * scale;
  stick.style.transform = `translate(calc(-50% + ${x}px), calc(-50% + ${y}px))`;

  const activeScene = scene();
  if (activeScene) activeScene.moveVector = { x: x / radius, y: y / radius };
}

function resetJoystick() {
  joystickPointer = null;
  stick.style.transform = 'translate(-50%, -50%)';
  const activeScene = scene();
  if (activeScene) activeScene.moveVector = { x: 0, y: 0 };
}

joystick.addEventListener('pointerdown', (event) => {
  joystickPointer = event.pointerId;
  joystick.setPointerCapture(event.pointerId);
  setJoystick(event);
});

joystick.addEventListener('pointermove', (event) => {
  if (event.pointerId === joystickPointer) setJoystick(event);
});

joystick.addEventListener('pointerup', (event) => {
  if (event.pointerId === joystickPointer) resetJoystick();
});

joystick.addEventListener('pointercancel', resetJoystick);

attackButton.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  scene()?.attack();
});

window.addEventListener('keydown', (event) => {
  if (event.code === 'Space') scene()?.attack();
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
