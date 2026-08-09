import fs from 'fs';
import path from 'path';
import { NOTIFICATION_TEMPLATES } from '../../src/seed/notification-template.seed';

/**
 * BUG-AVI 1 — BİLDİRİM ŞABLONU SÖZLEŞMESİ (2026-08-09).
 *
 * Sınıf: "iki taraf hiç karşılaştırılmıyor" (H6). Runtime 7 templateKey
 * gönderiyordu, şablon tablosunda YOKTU; notification.service "Template
 * not found" loglayıp SESSİZCE düşüyordu — marketplace/sinyal/pozisyon
 * bildirimleri oyuncuya hiç ulaşmadı ve kimse görmedi.
 *
 * Bu test karşılaştırmanın kendisini otomatikleştirir (kalkan felsefesi):
 * kaynak koddaki HER `templateKey: '<literal>'` seed kataloğunda olmak
 * zorunda. Yeni bir bildirim ekleyen, şablonunu da eklemeden yeşil göremez.
 */

// HÜKÜM SÜPÜRMESİ (2026-08-09): yalnız src/features taranıyordu — workers/ ve
// jobs/ içindeki 3 gönderim (trade_order_filled + marketplace_order_filled/
// expired) sözleşmenin körlüğünde şablonsuz kalmıştı. Tarama artık src/ TAMAMI.
const SRC_DIR = path.join(__dirname, '../../src');

function collectRuntimeTemplateKeys(dir: string, into: Set<string>): void {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectRuntimeTemplateKeys(full, into);
      continue;
    }
    if (!entry.name.endsWith('.ts') || entry.name.endsWith('.test.ts')) continue;
    const content = fs.readFileSync(full, 'utf-8');
    for (const m of content.matchAll(/templateKey:\s*'([^']+)'/g)) {
      into.add(m[1]);
    }
  }
}

describe('bildirim şablonu sözleşmesi — runtime ↔ seed', () => {
  it("runtime'ın gönderdiği her templateKey seed kataloğunda VAR", () => {
    const runtimeKeys = new Set<string>();
    collectRuntimeTemplateKeys(SRC_DIR, runtimeKeys);

    const seeded = new Set(NOTIFICATION_TEMPLATES.map(t => t.key));
    const missing = [...runtimeKeys].filter(k => !seeded.has(k)).sort();

    expect({ missingTemplates: missing }).toEqual({ missingTemplates: [] });
    // Tarama gerçekten bir şey buldu mu (yol kayması sessiz yeşil üretmesin)?
    expect(runtimeKeys.size).toBeGreaterThan(5);
  });
});
