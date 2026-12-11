import typescript from '@rollup/plugin-typescript';
import terser from '@rollup/plugin-terser';
import dts from 'rollup-plugin-dts';

const tsPlugin = () => typescript({ tsconfig: './tsconfig.json' });

const config = [
  // ESM — preserves original directory structure
  {
    input: 'src/index.ts',
    output: {
      dir: 'dist',
      format: 'es',
      preserveModules: true,
      preserveModulesRoot: 'src',
      entryFileNames: '[name].js',
      sourcemap: true,
    },
    plugins: [tsPlugin()],
  },
  // CJS — same structure, .cjs extension
  {
    input: 'src/index.ts',
    output: {
      dir: 'dist',
      format: 'cjs',
      preserveModules: true,
      preserveModulesRoot: 'src',
      entryFileNames: '[name].cjs',
      chunkFileNames: '[name]-[hash].cjs',
      exports: 'named',
      sourcemap: true,
    },
    plugins: [tsPlugin()],
  },
  // UMD — single bundle for CDN / script tag (minified)
  {
    input: 'src/index.ts',
    output: {
      file: 'dist/index.umd.js',
      format: 'umd',
      name: 'LiteLog',
      exports: 'named',
      sourcemap: true,
      plugins: [
        terser({
          format: { comments: false },
          compress: { passes: 2 },
        }),
      ],
    },
    plugins: [tsPlugin()],
  },
  // Type declarations
  {
    input: 'src/index.ts',
    output: { file: 'dist/index.d.ts', format: 'es' },
    plugins: [dts()],
  },
];

export default config;
