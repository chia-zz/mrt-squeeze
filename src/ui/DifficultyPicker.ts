import Phaser from 'phaser';
import { CONFIG, DIFFICULTY, difficultyText, t, type DifficultyLevel } from '../data';
import { Settings } from '../systems/Settings';
import { Button } from './Button';

const L = CONFIG.layout;
const FONT = '"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif';
const ON = 0x2f80d1;
const OFF = 0x94a3b8;

/** 開局前選難度：預設帶入上次的選擇，按「出發！」才開始 */
export class DifficultyPicker extends Phaser.GameObjects.Container {
  private selected: DifficultyLevel;
  private buttons = new Map<DifficultyLevel, Button>();

  constructor(scene: Phaser.Scene, onPick: (level: DifficultyLevel) => void, onBoard: ((level: DifficultyLevel) => void) | null) {
    super(scene, 0, 0);
    scene.add.existing(this);
    this.setDepth(200);
    this.selected = Settings.difficulty;

    const shade = scene.add.rectangle(0, 0, L.width, L.height, 0x0b1222, 0.82).setOrigin(0);
    shade.setInteractive(); // 擋住後面的遊戲操作
    const W = 600;
    const H = 900;
    const top = (L.height - H) / 2;
    const px = (L.width - W) / 2;
    const cx = L.width / 2;
    const panel = scene.add.graphics();
    panel.fillStyle(0x000000, 0.3);
    panel.fillRoundedRect(px, top + 8, W, H, 32);
    panel.fillStyle(0xfdfaf3);
    panel.fillRoundedRect(px, top, W, H, 32);

    const text = (y: number, s: string, size: number, color = '#1f2a44', bold = true) =>
      scene.add
        .text(cx, y, s, { fontFamily: FONT, fontSize: `${size}px`, color, fontStyle: bold ? 'bold' : 'normal' })
        .setOrigin(0.5);

    const items: Phaser.GameObjects.GameObject[] = [shade, panel];
    items.push(text(top + 70, t('title'), 52, '#d64045'));
    items.push(text(top + 140, t('difficultyTitle'), 30, '#475569'));

    DIFFICULTY.order.forEach((level, i) => {
      const y = top + 250 + i * 170;
      const info = difficultyText(level);
      const btn = new Button(scene, cx, y, 480, 92, info.name, OFF, () => this.select(level), 34);
      this.buttons.set(level, btn);
      items.push(btn);
      items.push(text(y + 66, info.desc, 20, '#64748b', false));
      const best = Settings.getBest(level);
      if (best > 0) items.push(text(y - 62, t('difficultyBest', { s: best }), 18, '#94a3b8', false));
    });

    items.push(new Button(scene, cx, top + H - 90, 400, 100, t('startGame'), 0x16a34a, () => onPick(this.selected), 38));
    // 訪客沒有線上排行榜，不顯示入口
    if (onBoard) items.push(new Button(scene, cx, top + H + 70, 300, 80, t('board'), 0xd97706, () => onBoard(this.selected), 30));
    this.add(items);
    this.select(this.selected);
  }

  private select(level: DifficultyLevel) {
    this.selected = level;
    for (const [k, b] of this.buttons) b.setColor(k === level ? ON : OFF);
  }
}
