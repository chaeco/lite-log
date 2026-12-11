/**
 * 生成 `llms-full.txt`：把面向 AI 的文档按固定顺序拼成单个纯文本文件。
 *
 * 确定性要求（CI 会校验重复运行结果一致）：
 * - 不含时间戳、commit hash、机器名、绝对路径；
 * - 换行统一为 `\n`，避免 Windows / Linux 输出字节不同；
 * - 文件顺序由下方的 `FILES` 常量固定，不读目录、不排序。
 *
 * 用法：
 *   node scripts/build-llms.mjs           # 写 llms-full.txt
 *   node scripts/build-llms.mjs --check   # 只校验，不一致时退出码 1（写入 build 前的门禁）
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

/** 仓库根目录（本文件位于 <root>/scripts/） */
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/** 输出路径（相对仓库根目录） */
const OUTPUT = 'llms-full.txt';

/**
 * 拼接顺序，固定。
 * 新增对外文档时在这里追加一行即可（例如 `'API.md'`），不要依赖目录扫描。
 */
const FILES = ['llms.txt', 'README.md', 'ARCHITECTURE.md'];

/** 文件头。相对路径一律使用 `/`，保证跨平台字节一致。 */
const header = (path) => `# ===== FILE: ${path} =====`;

/** 去掉 CRLF 与尾部空行，统一以一个 `\n` 结尾 */
function normalize(text) {
  return `${text.replace(/\r\n/g, '\n').replace(/\s+$/, '')}\n`;
}

/** 依次读取 FILES，缺失文件直接失败——宁可报错也不要产出残缺的 llms-full.txt */
function build() {
  const blocks = [];
  const missing = [];

  for (const file of FILES) {
    let source;
    try {
      source = readFileSync(join(ROOT, file), 'utf8');
    } catch {
      missing.push(file);
      continue;
    }
    blocks.push(`${header(file)}\n\n${normalize(source)}`);
  }

  if (missing.length > 0) {
    throw new Error(`[build-llms] missing source document(s): ${missing.join(', ')}`);
  }

  // 块之间空两行（块本身以单个 `\n` 结尾，join 再补两个）
  return blocks.join('\n\n');
}

const outPath = join(ROOT, OUTPUT);
const content = build();
const check = process.argv.includes('--check');

if (check) {
  let current = '';
  try {
    current = readFileSync(outPath, 'utf8');
  } catch {
    console.error(`[build-llms] ${OUTPUT} is missing — run "npm run docs:llms"`);
    process.exit(1);
  }
  if (current !== content) {
    console.error(`[build-llms] ${OUTPUT} is stale — run "npm run docs:llms"`);
    process.exit(1);
  }
  console.log(`[build-llms] ${OUTPUT} is up to date (${FILES.length} files)`);
  process.exit(0);
}

writeFileSync(outPath, content, 'utf8');
console.log(
  `[build-llms] wrote ${relative(ROOT, outPath).split(sep).join('/')} — ${FILES.length} files, ${content.length} bytes`
);
