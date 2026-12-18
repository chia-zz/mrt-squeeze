import Phaser from 'phaser';
import { CONFIG, DIFFICULTY, difficultyText, t, type DifficultyLevel } from '../data';
import type { BoardData, BoardPeriod } from '../systems/GameServer';
import { Leaderboard } from '../systems/Leaderboard';
import { Button } from './Button';

const L = CONFIG.layout;
const B = CONFIG.leaderboard;
const FONT = '"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif';
const ON = 0x2f80d1;
const OFF = 0x94a3b8;
const W = 640;
const H = 1160;
const ROW_H = 60;
const PERIODS: { key: BoardPeriod; label: 'boardWeek' | 'boardAll' }[] = [
  { key: 'week', label: 'boardWeek' },
  { key: 'all', label: 'boardAll' },
];

function displayName(no: number): string {
  return t('boardName', { emoji: B.avatars[no % B.avatars.length], no });
}

/** 排行榜：難度分頁、本週／總榜、前幾名（一頁 pageSize 人）、最下面固定顯示自己的名次 */
export class LeaderboardPanel extends Phaser.GameObjects.Container {
  private top = (L.height - H) / 2;
  private left = (L.width - W) / 2;
  private period: BoardPeriod = 'week';
  private board: BoardData | null = null;
  private page = 0;
  /** 切分頁時換號，晚回來的舊結果就不會蓋掉新的 */
  private request = 0;
  private levelBtns = new Map<DifficultyLevel, Button>();
  private periodBtns = new Map<BoardPeriod, Button>();
  private rows: Phaser.GameObjects.Container;
  private message: Phaser.GameObjects.Text;
  private mine: Phaser.GameObjects.Text;
  private pageText: Phaser.GameObjects.Text;
  private prevBtn: Button;
  private nextBtn: Button;

  constructor(scene: Phaser.Scene, private level: DifficultyLevel, onClose: () => void) {
    super(scene, 0, 0);
    scene.add.existing(this);
    this.setDepth(210); // 蓋在選難度（200）上面

    const { top, left } = this;
    const cx = L.width / 2;
    const shade = scene.add.rectangle(0, 0, L.width, L.height, 0x0b1222, 0.82).setOrigin(0);
    shade.setInteractive(); // 擋住後面的操作
    const panel = scene.add.graphics();
    panel.fillStyle(0xfdfaf3);
    panel.fillRoundedRect(left, top, W, H, 32);
    panel.fillStyle(0xe8eef7);
    panel.fillRoundedRect(left + 24, top + 1052, W - 48, 80, 18);

    const title = this.text(cx, top + 60, t('board'), 42);
    const close = new Button(scene, left + W - 56, top + 56, 72, 72, t('close'), OFF, onClose, 34);
    DIFFICULTY.order.forEach((lv, i) => {
      const btn = new Button(scene, cx + (i - 1) * 196, top + 146, 184, 68, difficultyText(lv).name, OFF, () => {
        this.level = lv;
        this.load();
      });
      this.levelBtns.set(lv, btn);
    });
    PERIODS.forEach(({ key, label }, i) => {
      const btn = new Button(scene, cx + (i - 0.5) * 196, top + 228, 184, 60, t(label), OFF, () => {
        this.period = key;
        this.load();
      });
      this.periodBtns.set(key, btn);
    });

    this.rows = scene.add.container(0, 0);
    this.message = this.text(cx, top + 560, '', 28, '#64748b');
    this.prevBtn = new Button(scene, cx - 150, top + 972, 100, 72, t('boardPrev'), ON, () => this.turn(-1), 40);
    this.nextBtn = new Button(scene, cx + 150, top + 972, 100, 72, t('boardNext'), ON, () => this.turn(1), 40);
    this.pageText = this.text(cx, top + 972, '', 26, '#475569');
    this.mine = this.text(cx, top + 1092, '', 26);
    this.add([
      shade, panel, title, close, ...this.levelBtns.values(), ...this.periodBtns.values(),
      this.rows, this.message, this.prevBtn, this.nextBtn, this.pageText, this.mine,
    ]);
    this.load();
  }

  private text(x: number, y: number, s: string, size: number, color = '#1f2a44') {
    return this.scene.add
      .text(x, y, s, { fontFamily: FONT, fontSize: `${size}px`, color, fontStyle: 'bold', align: 'center' })
      .setOrigin(0.5);
  }

  private load() {
    for (const [k, b] of this.levelBtns) b.setColor(k === this.level ? ON : OFF);
    for (const [k, b] of this.periodBtns) b.setColor(k === this.period ? ON : OFF);
    this.board = null;
    this.page = 0;
    this.render(t('boardLoading'));
    const request = ++this.request;
    Leaderboard.load(this.level, this.period).then(
      (d) => {
        if (!this.active || request !== this.request) return;
        this.board = d;
        this.render(d.entries.length ? '' : t('boardEmpty'));
      },
      (e) => {
        console.warn('[leaderboard] load failed', e);
        if (this.active && request === this.request) this.render(t('boardFailed'));
      },
    );
  }

  private turn(step: number) {
    this.page += step;
    this.render('');
  }

  private render(message: string) {
    this.message.setText(message);
    this.rows.removeAll(true);
    const entries = this.board?.entries ?? [];
    const pages = Math.ceil(entries.length / B.pageSize);
    entries.slice(this.page * B.pageSize, (this.page + 1) * B.pageSize).forEach((e, i) => {
      const y = this.top + 312 + i * ROW_H;
      if (e.me) {
        this.rows.add(this.scene.add.rectangle(L.width / 2, y, W - 48, ROW_H - 6, 0xffe9a8));
      }
      this.rows.add([
        this.text(this.left + 84, y, ['🥇', '🥈', '🥉'][e.rank - 1] ?? `${e.rank}`, 28, '#475569'),
        this.text(this.left + 150, y, displayName(e.no), 26).setOrigin(0, 0.5),
        this.text(this.left + W - 48, y, e.score.toLocaleString(), 28, '#d64045').setOrigin(1, 0.5),
      ]);
    });
    const paged = pages > 1;
    this.prevBtn.setVisible(paged).setEnabled(this.page > 0);
    this.nextBtn.setVisible(paged).setEnabled(this.page < pages - 1);
    this.pageText.setText(paged ? t('boardPage', { n: this.page + 1, total: pages }) : '');

    const me = this.board?.me;
    if (!this.board) this.mine.setText('');
    else if (!me) this.mine.setText(t('boardMeNone'));
    else {
      const name = t('boardMe', { name: displayName(me.no) });
      this.mine.setText(`${name}　${t('boardRank', { n: me.rank })}　${me.score.toLocaleString()}`);
    }
  }
}
