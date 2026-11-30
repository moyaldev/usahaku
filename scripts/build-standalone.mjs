import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { build } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const tmpOutDir = path.resolve(rootDir, '.tmp-standalone');
const templatePath = path.resolve(rootDir, 'index.template.html');
const outputHtmlPath = path.resolve(rootDir, 'index.html');
const outputCssPath = path.resolve(rootDir, 'app.css');
const outputJsPath = path.resolve(rootDir, 'app.js');

async function buildStandaloneHtml() {
  if (!fs.existsSync(templatePath)) {
    throw new Error('index.template.html not found');
  }

  fs.rmSync(tmpOutDir, { recursive: true, force: true });

  try {
    await build({
      root: rootDir,
      base: './',
      mode: 'production',
      configFile: false,
      plugins: [
        {
          name: 'standalone-pwa-stub',
          resolveId(id) {
            if (id === 'virtual:pwa-register') {
              return '\0virtual:pwa-register';
            }
          },
          load(id) {
            if (id === '\0virtual:pwa-register') {
              return 'export function registerSW() { return function () { return Promise.resolve(); }; }';
            }
          },
        },
        react(),
        tailwindcss(),
      ],
      resolve: {
        alias: {
          '@': rootDir,
        },
      },
      build: {
        outDir: tmpOutDir,
        emptyOutDir: true,
        minify: true,
        sourcemap: false,
        cssCodeSplit: false,
        rollupOptions: {
          input: templatePath,
          output: {
            format: 'iife',
            codeSplitting: false,
          },
        },
      },
    });

    const assetsDir = path.join(tmpOutDir, 'assets');
    const assetFiles = fs.existsSync(assetsDir) ? fs.readdirSync(assetsDir) : [];
    const cssFile = assetFiles.find((f) => f.endsWith('.css'));
    const jsFile = assetFiles.find((f) => f.endsWith('.js'));

    if (!jsFile) {
      throw new Error('Compiled JS bundle was not generated');
    }

    const publicAssetsSrc = path.resolve(rootDir, 'public', 'assets', 'empty-business.png');
    if (fs.existsSync(publicAssetsSrc)) {
      const rootAssetsDir = path.resolve(rootDir, 'assets');
      fs.mkdirSync(rootAssetsDir, { recursive: true });
      fs.copyFileSync(publicAssetsSrc, path.join(rootAssetsDir, 'empty-business.png'));
    }

    const cssContent = cssFile ? fs.readFileSync(path.join(assetsDir, cssFile), 'utf8') : '';
    const jsContent = fs.readFileSync(path.join(assetsDir, jsFile), 'utf8');

    if (jsContent.includes('import.meta')) {
      throw new Error('Standalone bundle contains import.meta which fails outside ES modules');
    }

    fs.writeFileSync(outputCssPath, cssContent, 'utf8');
    fs.writeFileSync(outputJsPath, `${jsContent}\n`, 'utf8');

    let html = fs.readFileSync(templatePath, 'utf8');
    html = html.replace(
      /\s*<script\s+type="module"\s+src="\/src\/main\.tsx"><\/script>\s*/i,
      '\n'
    );

    if (cssContent) {
      html = html.replace(
        '</head>',
        () => '    <link rel="stylesheet" href="./app.css" />\n  </head>'
      );
    }

    html = html.replace(
      '</body>',
      () => '    <script defer src="./app.js"></script>\n  </body>'
    );

    fs.writeFileSync(outputHtmlPath, html, 'utf8');
    console.log(
      `Static GitHub-ready bundle generated: index.html (${(Buffer.byteLength(html, 'utf8') / 1024).toFixed(1)} KB), app.css (${(Buffer.byteLength(cssContent, 'utf8') / 1024).toFixed(1)} KB), app.js (${(Buffer.byteLength(jsContent, 'utf8') / 1024).toFixed(1)} KB)`
    );
  } finally {
    fs.rmSync(tmpOutDir, { recursive: true, force: true });
  }
}

buildStandaloneHtml().catch((err) => {
  console.error(err);
  process.exit(1);
});
