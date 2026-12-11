/**
 * 构建收尾：
 * 1. 生成 `dist/index.d.cts`
 *    package.json 是 `"type": "module"`，`require` 侧在 `moduleResolution: node16`
 *    下会去找 `.d.cts`；缺失时报 "Masquerading as ESM"。
 * 2. 打印产物体积，避免“测试全绿但包发歪了”。
 */
import { copyFileSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';

const dist = join(process.cwd(), 'dist');
const required = ['index.js', 'index.cjs', 'index.umd.js', 'index.d.ts'];
const missing = required.filter((file) => !existsSync(join(dist, file)));

if (missing.length > 0) {
  console.error(`[finalize-dist] missing build output: ${missing.join(', ')}`);
  process.exit(1);
}

copyFileSync(join(dist, 'index.d.ts'), join(dist, 'index.d.cts'));

const files = [...required, 'index.d.cts'];
for (const file of files) {
  const { size } = statSync(join(dist, file));
  console.log(`  dist/${file.padEnd(16)} ${(size / 1024).toFixed(1).padStart(6)} KB`);
}
