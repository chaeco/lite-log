/* ==========================================================================
   首次访问语言识别（仅中文默认页加载）
   - ?lang=zh / ?lang=en 可强制选择并记住
   - 用户手动切换过语言（localStorage）优先于浏览器语言
   - 英文环境跳转到英文页；其它情况留在中文页
   ========================================================================== */

(() => {
  'use strict';

  const KEY = 'lite-log:lang';
  const EN_PAGE = './index.en.html';

  try {
    const forced = new URLSearchParams(location.search).get('lang');

    if (forced === 'zh' || forced === 'en') {
      localStorage.setItem(KEY, forced);
      if (forced === 'en') location.replace(EN_PAGE + location.search + location.hash);
      return;
    }

    const stored = localStorage.getItem(KEY);
    const browserLang = (navigator.languages && navigator.languages[0]) || navigator.language || '';
    const target = stored || (/^en\b/i.test(browserLang) ? 'en' : 'zh');

    if (target === 'en') location.replace(EN_PAGE + location.search + location.hash);
  } catch {
    /* 隐私模式或 file:// 限制时保持当前语言，不阻断页面 */
  }
})();
