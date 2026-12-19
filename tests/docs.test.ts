import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Logger } from '../src/core/logger';

const read = (path: string): string => readFileSync(path, 'utf8');

const readmeEn = read('README.md');
const readmeZh = read('README.zh-CN.md');
const websiteZh = read('website/index.html');
const websiteEn = read('website/index.en.html');
const architecture = read('ARCHITECTURE.md');
const pkg = JSON.parse(read('package.json')) as {
  version: string;
  dependencies?: Record<string, string>;
  exports?: Record<string, unknown>;
};

/**
 * 公共 API 契约
 * @remarks 新增/删除公共方法时，同步这里、两份 README 的 API 表和两个语言版本的网站 API 表。
 * 这个列表就是“文档必须提到什么”的唯一来源。
 */
const PUBLIC_METHODS = [
  'debug',
  'info',
  'warn',
  'error',
  'isLevelEnabled',
  'setLevel',
  'getLevel',
  'child',
  'on',
  'off',
  'addSink',
  'formatEntry',
  'updateConfig',
  'configureFormat',
  'configureErrorHandling',
] as const;

/** 文档中不应再出现的旧 API */
const REMOVED_API = ['LoggerDependencies', 'additionalData', 'MemoryTransport', 'LogFormatter'];

function websiteApiSection(html: string): string {
  const start = html.indexOf('id="api"');
  const end = html.indexOf('id="install"');
  if (start < 0 || end <= start) throw new Error('website API section not found');
  return html.slice(start, end);
}

/** 收集 HTML 里 <code> 标签内的标识符（按非字母切分，支持 `a / b` 写法） */
function codeTokens(html: string): Set<string> {
  const tokens = new Set<string>();
  for (const match of html.matchAll(/<code>([\s\S]*?)<\/code>/g)) {
    for (const token of match[1].replace(/<[^>]+>/g, ' ').split(/[^A-Za-z]+/)) {
      if (token) tokens.add(token);
    }
  }
  return tokens;
}

function terminalSteps(html: string): Record<string, unknown>[] {
  const match = html.match(
    /<script type="application\/json" id="terminalSteps">([\s\S]*?)<\/script>/
  );
  if (!match) throw new Error('website terminalSteps json not found');
  const parsed: unknown = JSON.parse(match[1]);
  if (!Array.isArray(parsed)) throw new Error('terminalSteps must be an array');
  return parsed as Record<string, unknown>[];
}

const idsOf = (html: string): string[] => [...html.matchAll(/id="([^"]+)"/g)].map((m) => m[1]);
const hrefsOf = (html: string): string[] => [...html.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]);

describe('public API is documented everywhere', () => {
  it('keeps the documented method list in sync with Logger', () => {
    for (const method of PUBLIC_METHODS) {
      expect(typeof (Logger.prototype as unknown as Record<string, unknown>)[method]).toBe(
        'function'
      );
    }
  });

  it('documents every public method in README.md', () => {
    for (const method of PUBLIC_METHODS) {
      expect(readmeEn).toContain(`\`${method}\``);
    }
  });

  it('documents every public method in README.zh-CN.md', () => {
    for (const method of PUBLIC_METHODS) {
      expect(readmeZh).toContain(`\`${method}\``);
    }
  });

  it.each([
    ['zh', websiteZh],
    ['en', websiteEn],
  ])('documents every public method in the %s website API table', (_lang, html) => {
    const tokens = codeTokens(websiteApiSection(html));
    for (const method of PUBLIC_METHODS) {
      expect(tokens).toContain(method);
    }
  });

  it('does not mention removed APIs', () => {
    const websiteApi = websiteApiSection(websiteZh) + websiteApiSection(websiteEn);
    for (const removed of REMOVED_API) {
      expect(readmeEn).not.toContain(removed);
      expect(readmeZh).not.toContain(removed);
      expect(websiteApi).not.toContain(removed);
    }
  });
});

describe('README parity', () => {
  it.each([
    ['en', readmeEn],
    ['zh', readmeZh],
  ])('keeps setup and architecture visible without nested disclosures (%s)', (_lang, md) => {
    let depth = 0;
    for (const tag of md.matchAll(/<\/?details(?: open)?>/g)) {
      depth += tag[0] === '</details>' ? -1 : 1;
      expect(depth).toBeGreaterThanOrEqual(0);
      expect(depth).toBeLessThanOrEqual(1);
    }
    expect(depth).toBe(0);
    const expanded = [...md.matchAll(/<details open>([\s\S]*?)<\/details>/g)].map(
      (match) => match[1]
    );
    for (const snippet of [
      'npm install @chaeco/lite-log',
      "logger.info('App started')",
      '```mermaid',
    ]) {
      expect(expanded.some((body) => body.includes(snippet))).toBe(true);
    }
  });

  it('keeps the same section structure in both languages', () => {
    const headings = (md: string): string[] =>
      md
        .split('\n')
        .filter((line) => line.startsWith('## '))
        .map((line) => line.replace(/^## /, ''));
    expect(headings(readmeZh)).toHaveLength(headings(readmeEn).length);
  });

  it('keeps the same number of table rows in both languages', () => {
    const rows = (md: string): number =>
      md.split('\n').filter((line) => /^\|\s*`/.test(line)).length;
    expect(rows(readmeZh)).toBe(rows(readmeEn));
  });

  it('still claims zero runtime dependencies and actually has none', () => {
    expect(pkg.dependencies ?? {}).toEqual({});
    expect(readmeEn).toContain('zero runtime dependencies');
    expect(readmeZh).toContain('零运行时依赖');
  });
});

describe('website i18n parity', () => {
  it('declares the right language for each page', () => {
    expect(websiteZh).toContain('<html lang="zh-CN">');
    expect(websiteEn).toContain('<html lang="en">');
  });

  it('links the two language versions to each other', () => {
    expect(websiteZh).toContain('href="./index.en.html"');
    expect(websiteZh).toContain('hreflang="en"');
    expect(websiteEn).toContain('href="./index.html"');
    expect(websiteEn).toContain('hreflang="zh-CN"');
  });

  it('loads the language detector only on the default (zh) page', () => {
    const langScript = read('website/lang.js');
    expect(websiteZh).toContain('src="lang.js"');
    expect(websiteEn).not.toContain('lang.js');
    expect(langScript).toContain('lite-log:lang');
    expect(langScript).toContain('navigator.languages');
    expect(langScript).toContain('./index.en.html');
    expect(langScript).toContain("get('lang')");
  });

  it('actually translated the English page', () => {
    expect(websiteEn).toContain('Quick start');
    expect(websiteEn).toContain('Runtime config');
    expect(websiteEn).not.toContain('快速开始');
    expect(websiteEn).not.toContain('轻量前端日志库');
  });

  it('keeps the same structure in both languages', () => {
    expect([...idsOf(websiteEn)].sort()).toEqual([...idsOf(websiteZh)].sort());

    const tabs = (html: string): string[] =>
      [...html.matchAll(/data-tab="([^"]+)"/g)].map((m) => m[1]).sort();
    expect(tabs(websiteEn)).toEqual(tabs(websiteZh));

    const cards = (html: string): number =>
      (html.match(/<article class="card reveal">/g) ?? []).length;
    expect(cards(websiteEn)).toBe(cards(websiteZh));

    expect(terminalSteps(websiteEn)).toHaveLength(terminalSteps(websiteZh).length);
  });
});

describe('website demo', () => {
  it.each([
    ['zh', websiteZh],
    ['en', websiteEn],
  ])('ships valid terminal demo steps (%s)', (_lang, html) => {
    const steps = terminalSteps(html);
    expect(steps.length).toBeGreaterThanOrEqual(3);

    for (const step of steps) {
      for (const key of ['code', 'sql', 'params', 'result']) {
        expect(typeof step[key]).toBe('string');
        expect((step[key] as string).length).toBeGreaterThan(0);
      }
      expect(step.code).not.toContain('additionalData');
    }
  });

  it.each([
    ['zh', websiteZh],
    ['en', websiteEn],
  ])('has no broken internal anchors and every tab has a panel (%s)', (_lang, html) => {
    const ids = idsOf(html);
    expect([...new Set(ids)].sort()).toEqual([...ids].sort());
    expect(hrefsOf(html).filter((href) => !ids.includes(href))).toEqual([]);

    const tabs = [...html.matchAll(/data-tab="([^"]+)"/g)].map((m) => m[1]);
    for (const tab of tabs) {
      expect(ids).toContain(`tab-${tab}`);
    }
  });

  it('describes the current build output', () => {
    expect(architecture).toContain('index.d.cts');
    expect(architecture).toContain('index.umd.js');
    expect(architecture).toContain('addSink');
    expect(architecture).not.toContain('shouldLog');
    expect(architecture).not.toContain('createLogEntry');
  });
});

it('keeps both sites and public package docs on the package version', () => {
  const lock = JSON.parse(read('package-lock.json')) as {
    version: string;
    packages: Record<string, { version?: string }>;
  };
  expect(lock.version).toBe(pkg.version);
  expect(lock.packages[''].version).toBe(pkg.version);
  expect(read('CHANGELOG.md')).toContain(`## [${pkg.version}]`);
  expect(read('llms.txt')).toContain('- Version: `' + pkg.version + '`');
  for (const readme of [readmeEn, readmeZh])
    expect(readme).toContain(`badge/version-${pkg.version}-`);
  for (const html of [websiteEn, websiteZh]) expect(html).toContain(`cta__note">v${pkg.version} ·`);
});
