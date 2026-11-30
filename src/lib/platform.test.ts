import { describe, expect, it } from 'vitest';
import { detectBrowserEnv, locationSteps } from './platform';

const IOS_SAFARI =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const IOS_CHROME =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0 Mobile/15E148 Safari/604.1';
const IOS_LINE = `${IOS_SAFARI} Line/14.0.0`;
const ANDROID =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36';

describe('detectBrowserEnv', () => {
  it('辨識 iOS Safari / Chrome / LINE / Android', () => {
    expect(detectBrowserEnv(IOS_SAFARI)).toBe('ios-safari');
    expect(detectBrowserEnv(IOS_CHROME)).toBe('ios-chrome');
    expect(detectBrowserEnv(IOS_LINE)).toBe('in-app');
    expect(detectBrowserEnv(ANDROID)).toBe('android');
  });

  it('iOS Safari 步驟提到「網站設定」與「Safari 網站」', () => {
    const text = locationSteps('ios-safari').steps.join('');
    expect(text).toContain('網站設定');
    expect(text).toContain('Safari 網站');
  });
});
