import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import postcss from 'postcss';
import tailwind from 'tailwindcss';
import { prepareThreeTransmissionRegion } from './three-transmission-region.mjs';

export async function buildPlayer(root) {
  const three = await prepareThreeTransmissionRegion(root);
  const { outputFiles } = await build({
    absWorkingDir: root,
    bundle: true,
    write: false,
    minify: true,
    jsx: 'automatic',
    target: 'es2022',
    stdin: {
      contents: `import React from 'react';import {createRoot} from 'react-dom/client';
      import Player from '@/components/ClassicExperience';
      createRoot(document.getElementById('reader')).render(React.createElement(Player));`,
      resolveDir: root,
    },
    define: {
      'process.env.NODE_ENV': '"production"',
      'process.env.NEXT_PUBLIC_BASE_PATH': 'window.studioBase',
      'process.env.NEXT_PUBLIC_ASSET_BASE': '""',
      'process.env.NEXT_PUBLIC_MEDIA_BASE': '""',
    },
    plugins: [
      {
        name: 'preview',
        setup(b) {
          b.onResolve({ filter: /^three$/ }, () => ({ path: three }));
          b.onResolve({ filter: /^\.\/catalog\.json$/ }, (args) =>
            args.resolveDir === join(root, 'src/config')
              ? { path: 'catalog', namespace: 'studio' }
              : undefined,
          );
          b.onLoad({ filter: /.*/, namespace: 'studio' }, () => ({
            contents: 'export default window.studioCatalog',
          }));
        },
      },
    ],
  });
  const input = join(root, 'src/app/globals.css');
  const css = await postcss([tailwind(join(root, 'tailwind.config.ts'))]).process(
    await readFile(input, 'utf8'),
    { from: input },
  );
  return { js: outputFiles[0].contents, css: css.css };
}
const safe = (value) => JSON.stringify(value).replace(/</g, '\\u003c');
export function playerPage(base, snapshot) {
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <link rel="icon" href="data:,"><title>草稿试播 · CoScroll</title><link rel="stylesheet" href="./player.css">
  <style>@font-face{font-family:RunZhiJiaKangXiZidian;src:url('./fonts/润植家康熙字典美化体.woff2')}@font-face{font-family:RunZhiJiaKangXiZidian;src:url('./fonts/lotus-supplement.woff2');unicode-range:U+6834}</style>
  <body class="bg-night text-slateText"><div id="reader"></div><script>window.studioBase=${safe(base)};window.studioCatalog=${safe([snapshot.entry])};
  const u=new URL(location.href);u.searchParams.set('project',window.studioCatalog[0].id);history.replaceState(null,'',u);</script><script src="./player.js"></script></body></html>`;
}
