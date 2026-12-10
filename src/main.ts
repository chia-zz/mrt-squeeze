import Phaser from 'phaser';
import { CONFIG } from './data';
import { BootScene } from './scenes/BootScene';
import { GameScene } from './scenes/GameScene';
import { Identity } from './systems/Identity';
import { PlatformBridge } from './systems/PlatformBridge';

// 啟動平台 SDK（判斷是否在平台外框裡、通知外框 ready）
PlatformBridge.init();
// 先跟平台要商品清單（名稱、價格），開商店時就不用等
void PlatformBridge.loadProducts();
// 接收平台帶來的玩家身分（#token=…）；BootScene 會等它驗完
Identity.init();

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: '#1f2a44',
  width: CONFIG.layout.width,
  height: CONFIG.layout.height,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  input: { activePointers: 2 },
  physics: {
    default: 'matter',
    matter: {
      gravity: { x: 0, y: 0 },
      enableSleeping: false,
      positionIterations: 10,
      velocityIterations: 8,
      debug: false,
    },
  },
  scene: [BootScene, GameScene],
});

// 開發時方便在 console 檢查狀態
if (import.meta.env.DEV) (window as unknown as { __game: Phaser.Game }).__game = game;
