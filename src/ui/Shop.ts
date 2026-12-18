import Phaser from 'phaser';
import { CONFIG, PRODUCTS, priceText, productName, t, type Product, type ProductOverride } from '../data';
import { PlatformBridge, type PaymentOutcome, type PaymentStatus } from '../systems/PlatformBridge';
import { Wallet } from '../systems/Wallet';
import { Button } from './Button';

const L = CONFIG.layout;
const FONT = '"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif';
const ITEM = 0x2f80d1;
const MSG = { ok: '#16a34a', bad: '#dc2626', info: '#475569' };

/** 品項按鈕文字：名稱、鑽石數量、價格 */
function itemLabel(p: Product, platform?: ProductOverride): string {
  return [productName(p, platform), t('shopItem', { n: p.diamonds.toLocaleString() }), priceText(p, platform)]
    .filter(Boolean)
    .join('\n');
}

/**
 * 遊戲內商店：餘額、儲值品項（2 欄）。點品項 → PlatformBridge 叫平台的儲值視窗。
 * 等結果時顯示「付款處理中…」，品項與關閉鈕都不能按；遊戲維持暫停（由開商店的人負責）。
 * 儲值成功不自動關（讓玩家看到餘額、可以再買），改出現〔繼續遊戲〕。
 */
export class Shop extends Phaser.GameObjects.Container {
  private balance: Phaser.GameObjects.Text;
  private message: Phaser.GameObjects.Text;
  private items: Button[] = [];
  private closeBtn: Button;
  private mockRow: Phaser.GameObjects.Container;
  private resumeBtn: Button;
  private waiting: string | null = null;
  private unsubs: (() => void)[] = [];

  constructor(scene: Phaser.Scene, private onClose: () => void) {
    super(scene, 0, 0);
    scene.add.existing(this);
    this.setDepth(200);

    const shade = scene.add.rectangle(0, 0, L.width, L.height, 0x0b1222, 0.78).setOrigin(0);
    shade.setInteractive(); // 擋住後面的遊戲操作
    const W = 640;
    const H = 960;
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
        .text(cx, y, s, { fontFamily: FONT, fontSize: `${size}px`, color, fontStyle: bold ? 'bold' : 'normal', align: 'center' })
        .setOrigin(0.5);

    const title = text(top + 70, t('shopTitle'), 42);
    this.balance = text(top + 132, '', 28, '#475569');
    this.closeBtn = new Button(scene, px + W - 56, top + 56, 72, 72, t('close'), 0x94a3b8, () => this.close(), 34);

    // 6 個品項，排成 2 欄
    const colX = [cx - 148, cx + 148];
    PRODUCTS.forEach((p, i) => {
      const x = colX[i % 2];
      const y = top + 260 + Math.floor(i / 2) * 170;
      this.items.push(new Button(scene, x, y, 272, 148, itemLabel(p), ITEM, () => this.buy(p.id), 28));
    });
    // 先顯示 config.json 的價格；平台的商品清單回來後換成平台的名稱與價格
    void PlatformBridge.loadProducts().then((map) => {
      if (!this.active || map.size === 0) return;
      PRODUCTS.forEach((p, i) => this.items[i].setText(itemLabel(p, map.get(p.id))));
    });

    this.message = text(top + 770, '', 28, MSG.info);

    // 模擬付款（?mockPay=1）：等結果時才出現
    const mockLabel = text(0, t('mockTitle'), 20, '#94a3b8', false).setPosition(0, -58);
    const mk = (x: number, label: string, color: number, status: PaymentStatus) =>
      new Button(scene, x, 0, 168, 72, label, color, () => this.mock(status), 28);
    this.mockRow = scene.add.container(cx, top + 880, [
      mockLabel,
      mk(-184, t('mockSuccess'), 0x16a34a, 'success'),
      mk(0, t('mockFailed'), 0xdc2626, 'failed'),
      mk(184, t('mockCancelled'), 0x64748b, 'cancelled'),
    ]);
    this.mockRow.setVisible(false);

    // 儲值成功才出現，位置跟模擬付款那一列相同（兩個不會同時出現）
    this.resumeBtn = new Button(scene, cx, top + 866, 340, 92, t('shopResume'), 0x16a34a, () => this.close(), 32);
    this.resumeBtn.setVisible(false);

    this.add([shade, panel, title, this.balance, this.closeBtn, ...this.items, this.message, this.mockRow, this.resumeBtn]);

    this.setBalance(Wallet.diamonds);
    void Wallet.refresh();
    this.unsubs.push(Wallet.onChange((n) => this.setBalance(n)));
    this.unsubs.push(PlatformBridge.onResult((o) => this.onResult(o)));
    this.once(Phaser.GameObjects.Events.DESTROY, () => this.unsubs.forEach((u) => u()));
  }

  private setBalance(n: number) {
    this.balance.setText(t('shopBalance', { n: n.toLocaleString() }));
  }

  private say(s: string, color: string) {
    this.message.setText(s).setColor(color);
  }

  private setWaiting(requestId: string | null) {
    this.waiting = requestId;
    const busy = requestId !== null;
    this.items.forEach((b) => b.setEnabled(!busy));
    this.closeBtn.setEnabled(!busy);
    this.mockRow.setVisible(busy && PlatformBridge.mode === 'mock');
    if (busy) {
      this.resumeBtn.setVisible(false);
      this.say(t('payProcessing'), MSG.info);
    }
  }

  private buy(productId: string) {
    if (this.waiting) return; // 處理中不能重複點
    if (PlatformBridge.mode === 'none') {
      this.say(t('payNeedPlatform'), MSG.bad);
      return;
    }
    const requestId = PlatformBridge.requestPayment(productId);
    if (requestId) this.setWaiting(requestId);
  }

  private mock(status: PaymentStatus) {
    if (this.waiting) PlatformBridge.mockRespond(this.waiting, status);
  }

  private onResult(o: PaymentOutcome) {
    if (o.requestId === this.waiting) this.setWaiting(null);
    // 另一筆還在處理中時，舊請求（逾時後才回來的、剛入帳的）只報成功，不蓋掉「處理中」
    else if (this.waiting && o.status !== 'success') return;
    if (o.status === 'success') {
      this.say(t('paySuccess', { n: o.diamonds.toLocaleString() }), MSG.ok);
      // 另一筆還在付款時不能關商店，先不給按鈕
      this.resumeBtn.setVisible(!this.waiting);
    } else if (o.status === 'failed') this.say(t('payFailed'), MSG.bad);
    else if (o.status === 'cancelled') this.say(t('payCancelled'), MSG.info);
    else if (o.status === 'crediting') this.say(t('payCrediting'), MSG.info);
    else if (o.status === 'delayed') this.say(t('payDelayed'), MSG.info);
    else if (o.status === 'pending') this.say(t('payPending'), MSG.info);
    else this.say(t('payTimeout'), MSG.bad);
  }

  private close() {
    if (this.waiting) return;
    this.onClose();
  }
}
