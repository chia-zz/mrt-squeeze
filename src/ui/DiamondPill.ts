import Phaser from 'phaser';
import { CONFIG, t } from '../data';
import { Settings } from '../systems/Settings';

const L = CONFIG.layout;
const H = 42;
const TOP = 22;

/** 頂列正中間的「💎 100 ＋」膠囊；整顆可點，點下去開商店 */
export class DiamondPill extends Phaser.GameObjects.Container {
  private bg: Phaser.GameObjects.Graphics;
  private label: Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene, onClick: () => void) {
    super(scene, L.width / 2, TOP + H / 2);
    this.bg = scene.add.graphics();
    this.label = scene.add
      .text(0, 0, '', { fontFamily: 'sans-serif', fontSize: '24px', color: '#ffffff', fontStyle: 'bold' })
      .setOrigin(0.5);
    this.add([this.bg, this.label]);
    scene.add.existing(this);
    // 比結算畫面（90～92）高，結算時也能點；比暫停選單、教學（200）低
    this.setDepth(95);

    let pressed = false;
    this.on('pointerdown', () => {
      pressed = true;
      this.setScale(0.95);
    });
    this.on('pointerup', () => {
      this.setScale(1);
      if (pressed) onClick();
      pressed = false;
    });
    this.on('pointerout', () => {
      pressed = false;
      this.setScale(1);
    });

    this.setValue(Settings.diamonds);
    const unsub = Settings.onDiamondsChange((n) => this.setValue(n));
    this.once(Phaser.GameObjects.Events.DESTROY, unsub);
  }

  private setValue(n: number) {
    this.label.setText(t('diamondPill', { n: n.toLocaleString() }));
    const w = Math.max(150, this.label.width + 36);
    const g = this.bg;
    g.clear();
    g.fillStyle(0x0f172a);
    g.fillRoundedRect(-w / 2, -H / 2, w, H, H / 2);
    g.lineStyle(2, 0x5b7bb8);
    g.strokeRoundedRect(-w / 2, -H / 2, w, H, H / 2);
    this.setSize(w, H);
    if (this.input) this.input.hitArea.setTo(0, 0, w, H);
    else this.setInteractive({ useHandCursor: true });
  }

  /** 扣鑽石浮字的位置（膠囊正下方） */
  get popupY(): number {
    return TOP + H + 20;
  }
}
