import { expect, test } from '@playwright/test';
import { areaSlug } from '../../src/lib/slug';

test.describe('台灣吸菸區地圖', () => {
  test('首頁載入並顯示找吸菸區', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: '台灣吸菸區地圖' })).toBeVisible();
    // demo 模式地圖上應有吸菸區標記（桌機/手機皆可見）
    await expect(page.getByRole('button', { name: '市民廣場旁吸菸區', exact: true })).toBeVisible();
  });

  test('可切換到回報煙味並看到表單', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: '回報煙味' }).click();
    await expect(page.getByRole('heading', { name: '回報你聞到的煙味' })).toBeVisible();
    await expect(page.getByText('我看到有人在抽菸')).toBeVisible();
    await expect(page.getByText('我聞到濃烈煙味')).toBeVisible();
    await expect(page.getByText('我聞到些微煙味')).toBeVisible();
  });

  test('完成一次煙味回報流程', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: '回報煙味' }).click();
    await page.getByText('我看到有人在抽菸').click();
    await page.getByRole('button', { name: '送出回報' }).click();
    const dialog = page.getByRole('dialog', { name: '感謝你的回報！' });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('視情況提交給有關單位處理');
    await dialog.getByRole('button', { name: '知道了' }).click();
    await expect(dialog).toBeHidden();
    // 關掉提示後留在回報頁，可以再回報
    await expect(page.getByRole('button', { name: '送出回報' })).toBeVisible();
  });

  test('可切換到吸菸規則並看到法規重點', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: '選單' }).click();
    await page.getByRole('link', { name: '吸菸規則' }).click();
    await expect(page.getByRole('heading', { name: '吸菸規則小百科' })).toBeVisible();
    await expect(page.getByText('哪裡禁菸？')).toBeVisible();
  });

  test('點選吸菸區顯示詳情、導航連結為走路模式', async ({ page }) => {
    await page.goto('/');
    // 點地圖上的標記（桌機/手機清單顯示方式不同，標記在兩者皆可點）
    await page.getByRole('button', { name: '市民廣場旁吸菸區', exact: true }).click();
    const nav = page.getByRole('link', { name: '以 Google Maps 導航' });
    await expect(nav).toBeVisible();
    await expect(nav).toHaveAttribute('href', /google\.com\/maps\/dir/);
    await expect(nav).toHaveAttribute('href', /travelmode=walking/);
  });

  test('聯繫開發者可送出訊息', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: '選單' }).click();
    await page.getByRole('link', { name: '聯繫開發者' }).click();
    await expect(page.getByRole('heading', { name: '聯繫開發者' })).toBeVisible();
    await page.getByLabel('你想說的話').fill('這是一則測試建議');
    await page.getByRole('button', { name: '送出訊息' }).click();
    await expect(page.getByRole('heading', { name: '感謝你的訊息！' })).toBeVisible();
  });

  test('各分頁有自己的網址，可直接開啟、也支援上一頁', async ({ page }) => {
    await page.goto('/rules');
    await expect(page.getByRole('heading', { name: '吸菸規則小百科' })).toBeVisible();
    await expect(page).toHaveTitle(/吸菸規則/);

    await page.getByRole('link', { name: '回報煙味' }).click();
    await expect(page).toHaveURL(/\/report$/);
    await expect(page.getByRole('heading', { name: '回報你聞到的煙味' })).toBeVisible();

    await page.goBack();
    await expect(page).toHaveURL(/\/rules$/);
    await expect(page.getByRole('heading', { name: '吸菸規則小百科' })).toBeVisible();
  });

  test('吸菸區網址直接顯示該地點，且不跳出定位引導', async ({ page }) => {
    const name = '市民廣場旁吸菸區';
    await page.goto(`/area/${areaSlug(name)}`);
    await expect(page.getByRole('heading', { name, level: 3 })).toBeVisible();
    await expect(page.getByRole('link', { name: '以 Google Maps 導航' })).toBeVisible();
    await expect(page).toHaveTitle(new RegExp(name));
    await expect(page.getByRole('dialog', { name: '位置權限說明' })).toBeHidden();
    // 尚未定位：不顯示從預設中心算出的「步行時間」（附近捷運站的「從出口步行…」不算）
    await expect(page.getByText(/^步行/)).toHaveCount(0);
  });

  test('點選吸菸區後網址變成該地點，關閉後回首頁網址', async ({ page }) => {
    const name = '市民廣場旁吸菸區';
    await page.goto('/');
    await page.getByRole('button', { name: '稍後' }).click();
    await page.getByRole('button', { name, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/area/${areaSlug(name)}$`));
    await expect(page).toHaveTitle(new RegExp(name));
    await page.getByRole('button', { name: '關閉' }).click();
    await expect(page).toHaveURL(/\/$/);
  });

  test('不存在的吸菸區網址回到首頁', async ({ page }) => {
    await page.goto('/area/zzzzzzz');
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('dialog', { name: '位置權限說明' })).toBeVisible();
  });

  test('未授權定位時顯示引導卡', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('dialog', { name: '位置權限說明' })).toBeVisible();
    await expect(page.getByRole('button', { name: '開啟定位' })).toBeVisible();
    await page.getByRole('button', { name: '稍後' }).click();
    await expect(page.getByRole('dialog', { name: '位置權限說明' })).toBeHidden();
    // 尚未定位：不可把台北市中心誤標成「你的位置」
    await expect(page.getByTestId('user-location')).toHaveCount(0);
  });

  test('已授權定位時不顯示引導卡', async ({ page, context }) => {
    await context.grantPermissions(['geolocation']);
    await context.setGeolocation({ latitude: 25.04, longitude: 121.56 });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: '台灣吸菸區地圖' })).toBeVisible();
    await expect(page.getByRole('dialog', { name: '位置權限說明' })).toBeHidden();
    // 定位成功：顯示「你的位置」藍點
    await expect(page.getByTestId('user-location')).toBeVisible();
  });
});

test.describe('iPhone 定位被拒', () => {
  test.use({
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  });

  test('顯示 iOS Safari 開啟位置步驟', async ({ page }) => {
    await page.addInitScript(() => {
      const denied = { code: 1, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3, message: 'denied' };
      navigator.geolocation.getCurrentPosition = (_ok, fail) => fail?.(denied as GeolocationPositionError);
    });
    await page.goto('/');
    await page.getByRole('button', { name: '開啟定位' }).click();
    const dialog = page.getByRole('dialog', { name: '位置權限說明' });
    await expect(dialog.getByText('iPhone / iPad（Safari）')).toBeVisible();
    await expect(dialog.getByText(/網站設定/)).toBeVisible();
    await expect(dialog.getByRole('button', { name: '再試一次' })).toBeVisible();
    // 定位被拒：不顯示「你的位置」藍點
    await expect(page.getByTestId('user-location')).toHaveCount(0);
  });
});

test.describe('日文版', () => {
  test('/ja 顯示日文介面', async ({ page }) => {
    await page.goto('/ja');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
    await expect(page.getByRole('heading', { name: '台湾喫煙所マップ' })).toBeVisible();
    await expect(page.getByRole('link', { name: '地図で探す' })).toBeVisible();
    await expect(page.getByRole('dialog', { name: '位置情報の説明' })).toBeVisible();
    await expect(page.getByRole('button', { name: '位置情報をオンにする' })).toBeVisible();
  });

  test('日文分頁切換維持 /ja 前綴', async ({ page }) => {
    await page.goto('/ja');
    await page.getByRole('button', { name: 'メニュー' }).click();
    await page.getByRole('link', { name: '喫煙ルール' }).click();
    await expect(page).toHaveURL(/\/ja\/rules$/);
    await expect(page.getByRole('heading', { name: '台湾の喫煙ルール' })).toBeVisible();
    await expect(page.getByText('禁煙場所での喫煙：2,000〜10,000 台湾ドルの罰金。')).toBeVisible();
    await expect(page).toHaveTitle(/喫煙ルール/);
  });

  test('日文吸菸區頁顯示日文按鈕與網址', async ({ page }) => {
    const name = '市民廣場旁吸菸區';
    await page.goto(`/ja/area/${areaSlug(name)}`);
    await expect(page.getByRole('heading', { name, level: 3 })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Google マップで徒歩ルート' })).toBeVisible();
    await page.getByRole('button', { name: '閉じる' }).click();
    await expect(page).toHaveURL(/\/ja$/);
  });

  test('語言切換連到另一語言的同一頁', async ({ page }) => {
    await page.goto('/rules');
    await page.getByRole('button', { name: '選單' }).click();
    await page.getByRole('link', { name: '日本語' }).click();
    await expect(page).toHaveURL(/\/ja\/rules$/);
    await expect(page.getByRole('heading', { name: '台湾の喫煙ルール' })).toBeVisible();
    await page.getByRole('button', { name: 'メニュー' }).click();
    await page.getByRole('link', { name: '中文' }).click();
    await expect(page).toHaveURL(/\/rules$/);
    await expect(page.getByRole('heading', { name: '吸菸規則小百科' })).toBeVisible();
  });

  test('選取中的吸菸區切換語言後仍是同一個地點', async ({ page }) => {
    const name = '市民廣場旁吸菸區';
    await page.goto(`/area/${areaSlug(name)}`);
    await expect(page.getByRole('heading', { name, level: 3 })).toBeVisible();
    await page.getByRole('button', { name: '選單' }).click();
    await page.getByRole('link', { name: '日本語' }).click();
    await expect(page).toHaveURL(new RegExp(`/ja/area/${areaSlug(name)}$`));
    await expect(page.getByRole('heading', { name, level: 3 })).toBeVisible();
  });
});

test.describe('我的位置全站共用', () => {
  // 模擬實際手機：每次向裝置要位置，回傳的座標都略有不同（室內定位飄移）
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { __geoCalls: number };
      w.__geoCalls = 0;
      navigator.permissions.query = (async () => ({ state: 'granted' })) as never;
      navigator.geolocation.getCurrentPosition = (ok) => {
        w.__geoCalls += 1;
        const drift = w.__geoCalls * 0.002; // 每次偏移約 200 公尺
        ok({
          coords: { latitude: 25.04 + drift, longitude: 121.56, accuracy: 30 },
          timestamp: Date.now(),
        } as GeolocationPosition);
      };
    });
  });

  const geoCalls = (page: import('@playwright/test').Page) =>
    page.evaluate(() => (window as unknown as { __geoCalls: number }).__geoCalls);

  test('切換分頁沿用同一個位置，不重新定位', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('user-location')).toBeVisible();
    expect(await geoCalls(page)).toBe(1);

    await page.getByRole('link', { name: '回報煙味' }).click();
    await expect(page.getByRole('heading', { name: '回報你聞到的煙味' })).toBeVisible();
    await expect(page.getByTestId('user-location')).toBeVisible();
    expect(await geoCalls(page)).toBe(1);

    await page.getByRole('link', { name: '用地圖找' }).click();
    await expect(page.getByTestId('user-location')).toBeVisible();
    expect(await geoCalls(page)).toBe(1);
  });

  test('回報頁的回報點預設放在使用者位置（與藍點重疊）', async ({ page }) => {
    const pos = (testId: string) =>
      page.getByTestId(testId).evaluate((el) => {
        const s = (el as HTMLElement).style;
        return `${s.left},${s.top}`;
      });
    // 直接進回報頁：定位完成後回報點要在使用者位置
    await page.goto('/report');
    await expect(page.getByTestId('user-location')).toBeVisible();
    await expect.poll(() => pos('picked-point')).toBe(await pos('user-location'));

    // 從找吸菸區切過來（已定位）：回報點也在使用者位置
    await page.goto('/');
    await expect(page.getByTestId('user-location')).toBeVisible();
    await page.getByRole('link', { name: '回報煙味' }).click();
    await expect(page.getByTestId('user-location')).toBeVisible();
    await expect.poll(() => pos('picked-point')).toBe(await pos('user-location'));
  });

  test('在任一頁重新定位，其他頁也用新位置', async ({ page }) => {
    await page.goto('/report');
    await expect(page.getByTestId('user-location')).toBeVisible();
    expect(await geoCalls(page)).toBe(1);
    await page.getByRole('button', { name: '📍 用我目前的位置' }).click();
    await expect.poll(() => geoCalls(page)).toBe(2);

    await page.getByRole('link', { name: '用地圖找' }).click();
    await expect(page.getByTestId('user-location')).toBeVisible();
    // 回到找吸菸區不再要位置；藍點在地圖中央（地圖以共用的使用者位置為中心）
    expect(await geoCalls(page)).toBe(2);
    const map = await page.getByTestId('user-location').evaluate((el) => (el as HTMLElement).style.cssText);
    expect(map).toContain('left: 50%');
    expect(map).toContain('top: 50%');
  });
});

test.describe('導覽選單', () => {
  test('主要功能常駐、規則與聯繫收在選單，Esc 可關閉', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('link', { name: '用地圖找' })).toBeVisible();
    await expect(page.getByRole('link', { name: '回報煙味' })).toBeVisible();
    // 選單關閉時看不到次要頁面
    await expect(page.getByRole('link', { name: '吸菸規則' })).toBeHidden();
    await page.getByRole('button', { name: '選單' }).click();
    await expect(page.getByRole('link', { name: '吸菸規則' })).toBeVisible();
    await expect(page.getByRole('link', { name: '聯繫開發者' })).toBeVisible();
    await expect(page.getByRole('link', { name: '日本語' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('link', { name: '吸菸規則' })).toBeHidden();
  });

  test('選單關閉時，規則頁連結仍在頁面上（搜尋引擎可找到）', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('a[href="/rules"]')).toHaveCount(1);
    await expect(page.locator('a[href="/contact"]')).toHaveCount(1);
  });

  test('手機版沒有底部導覽列', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', '只檢查手機版');
    await page.goto('/');
    // 主要功能在頁首，頁面上只有一組「找吸菸區」連結
    await expect(page.getByRole('link', { name: '用地圖找' })).toHaveCount(1);
  });
});

test.describe('最近的吸菸區', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      navigator.permissions.query = (async () => ({ state: 'granted' })) as never;
      navigator.geolocation.getCurrentPosition = (ok) =>
        ok({ coords: { latitude: 25.0478, longitude: 121.5173, accuracy: 20 }, timestamp: Date.now() } as GeolocationPosition);
    });
  });

  test('定位後顯示最近的吸菸區與步行時間，點了顯示詳情', async ({ page }) => {
    await page.goto('/');
    const card = page.getByTestId('nearest-area').filter({ visible: true });
    await expect(card).toBeVisible();
    await expect(card).toContainText('最近的吸菸區');
    await expect(card).toContainText(/步行/);
    // 範例資料中，台北車站東三門外吸菸區就在定位點上
    await expect(card).toContainText('台北車站東三門外吸菸區');
    await card.click();
    await expect(page.getByRole('heading', { name: '台北車站東三門外吸菸區', level: 3 })).toBeVisible();
    await expect(page.getByRole('link', { name: '以 Google Maps 導航' })).toBeVisible();
  });

  test('未定位時不顯示', async ({ page }) => {
    await page.addInitScript(() => {
      navigator.permissions.query = (async () => ({ state: 'prompt' })) as never;
    });
    await page.goto('/');
    await expect(page.getByRole('dialog', { name: '位置權限說明' })).toBeVisible();
    await expect(page.getByTestId('nearest-area')).toHaveCount(0);
  });
});

test.describe('👍 位置正確', () => {
  test('按下後票數 +1、記住這台裝置已投過', async ({ page }) => {
    const name = '市民廣場旁吸菸區';
    await page.goto(`/area/${areaSlug(name)}`);
    const vote = page.getByRole('button', { name: /👍 位置正確 · \d+/ });
    await expect(vote).toBeVisible();
    const before = Number((await vote.innerText()).match(/(\d+)$/)?.[1]);
    await vote.click();
    const done = page.getByRole('button', { name: `✓ 已回報 · ${before + 1}` });
    await expect(done).toBeVisible();
    await expect(done).toBeDisabled();

    // 重新整理後再開同一個地點：仍顯示已回報，不能再按
    await page.reload();
    await expect(page.getByRole('button', { name: /✓ 已回報/ })).toBeDisabled();
  });
});

test.describe('定位誤差圈', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      navigator.permissions.query = (async () => ({ state: 'granted' })) as never;
      navigator.geolocation.getCurrentPosition = (ok) =>
        ok({ coords: { latitude: 25.04, longitude: 121.56, accuracy: 300 }, timestamp: Date.now() } as GeolocationPosition);
    });
  });

  test('定位後在藍點周圍顯示誤差範圍，找吸菸區與回報頁都有', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByTestId('user-location')).toBeVisible();
    const circle = page.getByTestId('user-accuracy');
    await expect(circle).toBeVisible();
    // 誤差圈以藍點為中心
    const pos = (id: string) =>
      page.getByTestId(id).evaluate((el) => `${(el as HTMLElement).style.left},${(el as HTMLElement).style.top}`);
    expect(await pos('user-accuracy')).toBe(await pos('user-location'));
    // 300 公尺的誤差圈比藍點大得多
    const box = await circle.boundingBox();
    expect(box!.width).toBeGreaterThan(30);

    await page.getByRole('link', { name: '回報煙味' }).click();
    await expect(page.getByTestId('user-accuracy')).toBeVisible();
  });

  test('未定位時不顯示誤差圈', async ({ page }) => {
    await page.addInitScript(() => {
      navigator.permissions.query = (async () => ({ state: 'prompt' })) as never;
    });
    await page.goto('/');
    await expect(page.getByRole('dialog', { name: '位置權限說明' })).toBeVisible();
    await expect(page.getByTestId('user-accuracy')).toHaveCount(0);
  });
});

test.describe('用捷運找（路線圖）', () => {
  test('頁首三個頁簽：用地圖找、用捷運找、回報煙味；進站預設用地圖找', async ({ page }) => {
    await page.goto('/');
    const nav = page.getByRole('navigation', { name: '主要功能' });
    await expect(nav.getByRole('link')).toHaveText(['用地圖找', '用捷運找', '回報煙味']);
    await expect(nav.getByRole('link', { name: '用地圖找' })).toHaveAttribute('aria-current', 'page');
  });

  test('從頁簽進入路線圖，搜尋並打開台北車站', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: '用捷運找' }).click();
    await expect(page).toHaveURL(/\/stations$/);
    await expect(page.getByRole('heading', { name: '用捷運路線圖找吸菸區' })).toBeVisible();
    await expect(page.getByTestId('mrt-map')).toBeVisible();

    await page.getByRole('searchbox', { name: '搜尋車站' }).fill('台北車');
    await page.getByRole('button', { name: /台北車站/ }).click();

    await expect(page).toHaveURL(/\/station\/[a-z0-9]+$/);
    await expect(page.getByRole('heading', { name: '台北車站 附近的吸菸區' })).toBeVisible();
    await expect(page).toHaveTitle(/^台北車站吸菸區・吸煙區｜/);
    await expect(page.getByTestId('landmark')).toBeVisible();
    // 範例資料中，台北車站東三門外吸菸區就在車站旁
    const item = page.getByRole('link', { name: /台北車站東三門外吸菸區/ });
    await expect(item).toContainText(/M\d 出口/);
    await item.click();
    await expect(page).toHaveURL(/\/area\/[a-z0-9]+$/);
    await expect(page.getByRole('heading', { name: '台北車站東三門外吸菸區', level: 3 })).toBeVisible();
  });

  test('點路線圖上的車站進入車站頁', async ({ page }) => {
    await page.goto('/stations');
    await page.getByRole('link', { name: /^台北車站：附近/ }).click();
    await expect(page.getByRole('heading', { name: '台北車站 附近的吸菸區' })).toBeVisible();
    await page.getByRole('link', { name: '← 所有車站' }).click();
    await expect(page.getByTestId('mrt-map')).toBeVisible();
  });

  test('附近沒有吸菸區的車站：說明最近的在哪', async ({ page }) => {
    await page.goto('/stations');
    await page.getByRole('button', { name: /^淡水：/ }).click();
    await expect(page.getByRole('status')).toContainText('淡水站附近 800 公尺內沒有吸菸區');
    await page.getByRole('button', { name: '關閉' }).click();
    await expect(page.getByRole('status')).toHaveCount(0);
  });

  test('搜尋不到時顯示提示', async ({ page }) => {
    await page.goto('/stations');
    await page.getByRole('searchbox', { name: '搜尋車站' }).fill('不存在的站');
    await expect(page.getByText('找不到符合的車站。')).toBeVisible();
  });

  test('可以用按鈕縮放路線圖', async ({ page }) => {
    await page.goto('/stations');
    const svg = page.getByTestId('mrt-map').locator('svg');
    const before = Number(await svg.getAttribute('width'));
    await page.getByRole('button', { name: '放大' }).click();
    expect(Number(await svg.getAttribute('width'))).toBeGreaterThan(before);
    await page.getByRole('button', { name: '縮小' }).click();
    await page.getByRole('button', { name: '縮小' }).click();
    expect(Number(await svg.getAttribute('width'))).toBeLessThan(before);
  });

  test('手機：兩指捏合縮放路線圖，以兩指中點為中心', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile', '觸控手勢只在手機版測');
    await page.goto('/stations');
    const svg = page.getByTestId('mrt-map').locator('svg');
    const before = Number(await svg.getAttribute('width'));

    // 捏合：兩指從相距 80px 張開到 160px（距離 2 倍），回傳縮放前後兩指中點下的內容座標
    const result = await page.evaluate(async () => {
      const el = document.querySelector('[data-testid="mrt-map"]') as HTMLElement;
      const svgEl = el.querySelector('svg') as SVGSVGElement;
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const zoomOf = () => svgEl.width.baseVal.value / svgEl.viewBox.baseVal.width;
      const under = () => ({
        x: (el.scrollLeft + (cx - r.left)) / zoomOf(),
        y: (el.scrollTop + (cy - r.top)) / zoomOf(),
      });
      const touch = (id: number, x: number) =>
        new Touch({ identifier: id, target: el, clientX: x, clientY: cy });
      const fire = (type: string, half: number | null) => {
        const list = half === null ? [] : [touch(1, cx - half), touch(2, cx + half)];
        el.dispatchEvent(
          new TouchEvent(type, {
            touches: list,
            targetTouches: list,
            changedTouches: list.length ? list : [touch(1, cx)],
            bubbles: true,
            cancelable: true,
          }),
        );
      };
      const startPoint = under();
      fire('touchstart', 40);
      fire('touchmove', 60);
      await new Promise((ok) => requestAnimationFrame(() => ok(null)));
      fire('touchmove', 80);
      await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok(null))));
      fire('touchend', null);
      return { startPoint, endPoint: under() };
    });

    const after = Number(await svg.getAttribute('width'));
    // 靈敏度 0.8：兩指距離變 2 倍 → 縮放約 2^0.8 ≈ 1.74 倍
    expect(after / before).toBeGreaterThan(1.68);
    expect(after / before).toBeLessThan(1.8);
    // 兩指中點下的那一點，縮放後仍在原處（容許 2px 誤差）
    expect(Math.abs(result.endPoint.x - result.startPoint.x)).toBeLessThan(2);
    expect(Math.abs(result.endPoint.y - result.startPoint.y)).toBeLessThan(2);
  });

  test('電腦：Ctrl＋滾輪（觸控板捏合）縮放路線圖', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', '只在桌機版測');
    await page.goto('/stations');
    const map = page.getByTestId('mrt-map');
    const svg = map.locator('svg');
    const before = Number(await svg.getAttribute('width'));
    const box = (await map.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.keyboard.down('Control');
    await page.mouse.wheel(0, -100);
    await page.keyboard.up('Control');
    await expect.poll(async () => Number(await svg.getAttribute('width'))).toBeGreaterThan(before);
  });

  test('日文路線圖與車站頁', async ({ page }) => {
    await page.goto('/ja/stations');
    await expect(page.getByRole('heading', { name: 'MRT路線図から喫煙所を探す' })).toBeVisible();
    await page.getByRole('link', { name: /^台北車站：/ }).click();
    await expect(page.getByRole('heading', { name: '台北車站周辺の喫煙所' })).toBeVisible();
    await expect(page.getByRole('link', { name: /台北車站東三門外吸菸區/ })).toContainText(/M\d出口/);
  });
});

test.describe('韓文版', () => {
  test('/ko 顯示韓文介面', async ({ page }) => {
    await page.goto('/ko');
    await expect(page.locator('html')).toHaveAttribute('lang', 'ko');
    await expect(page.getByRole('heading', { name: '대만 흡연구역 지도' })).toBeVisible();
    await expect(page.getByRole('link', { name: '지도로 찾기' })).toBeVisible();
    await expect(page.getByRole('dialog', { name: '위치 권한 안내' })).toBeVisible();
    await expect(page.getByRole('button', { name: '위치 켜기' })).toBeVisible();
  });

  test('韓文規則頁與語言切換', async ({ page }) => {
    await page.goto('/ko');
    await page.getByRole('button', { name: '메뉴' }).click();
    await page.getByRole('link', { name: '흡연 규칙' }).click();
    await expect(page).toHaveURL(/\/ko\/rules$/);
    await expect(page.getByRole('heading', { name: '대만의 흡연 규칙' })).toBeVisible();
    await expect(page).toHaveTitle(/벌금/);
    // 選單列出另外兩種語言
    await page.getByRole('button', { name: '메뉴' }).click();
    await expect(page.getByRole('link', { name: '中文' })).toBeVisible();
    await page.getByRole('link', { name: '日本語' }).click();
    await expect(page).toHaveURL(/\/ja\/rules$/);
  });

  test('韓文吸菸區頁', async ({ page }) => {
    const name = '市民廣場旁吸菸區';
    await page.goto(`/ko/area/${areaSlug(name)}`);
    await expect(page.getByRole('heading', { name, level: 3 })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Google 지도로 길찾기' })).toBeVisible();
    await page.getByRole('button', { name: '닫기' }).click();
    await expect(page).toHaveURL(/\/ko$/);
  });

  test('韓文路線圖：站名用繁體中文、可用韓文發音搜尋，車站頁顯示韓文出口', async ({ page }) => {
    await page.goto('/ko/stations');
    await expect(page.getByRole('heading', { name: 'MRT 노선도에서 흡연구역 찾기' })).toBeVisible();
    await page.getByRole('searchbox', { name: '역 검색' }).fill('타이베이역');
    await page.getByRole('button', { name: /台北車站/ }).click();
    await expect(page).toHaveURL(new RegExp(`/ko/station/${areaSlug('台北車站')}$`));
    await expect(page.getByRole('heading', { name: '台北車站 주변 흡연구역' })).toBeVisible();
    await expect(page.getByRole('link', { name: /台北車站東三門外吸菸區/ })).toContainText(/M\d 출구 · 도보 약 \d+분/);
  });
});

test.describe('選單按鈕與語言切換', () => {
  test('右上角選單按鈕是齒輪圖示', async ({ page }) => {
    await page.goto('/');
    const btn = page.getByRole('button', { name: '選單' });
    await expect(btn.locator('svg path')).toHaveCount(1);
    await expect(btn).not.toContainText('☰');
  });

  test('車站頁切換語言後仍是同一個車站', async ({ page }) => {
    const slug = areaSlug('台北車站');
    await page.goto(`/station/${slug}`);
    await expect(page.getByRole('heading', { name: '台北車站 附近的吸菸區' })).toBeVisible();
    await page.getByRole('button', { name: '選單' }).click();
    await page.getByRole('link', { name: '日本語' }).click();
    await expect(page).toHaveURL(new RegExp(`/ja/station/${slug}$`));
    await expect(page.getByRole('heading', { name: '台北車站周辺の喫煙所' })).toBeVisible();
  });
});

test('吸菸區卡片的附近捷運站連到車站頁（站內切換、不重新載入）', async ({ page }) => {
  await page.goto(`/area/${areaSlug('市民廣場旁吸菸區')}`);
  const line = page.getByText('附近捷運站');
  await expect(line).toBeVisible();
  const link = line.getByRole('link').first();
  const href = await link.getAttribute('href');
  expect(href).toMatch(/^\/station\//);
  await link.click();
  await expect(page).toHaveURL(new RegExp(`${href}$`));
  await expect(page.getByRole('heading', { level: 2 }).first()).toBeVisible();
});
