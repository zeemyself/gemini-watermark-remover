const esbuild = require('esbuild');

const banner = `// ==UserScript==
// @name         Gemini NanoBanana Watermark Remover
// @name:zh-CN   Gemini NanoBanana 图片水印移除
// @namespace    https://github.com/zeemyself/gemini-watermark-remover
// @version      0.1.7
// @description  Automatically removes watermarks from Gemini AI generated images
// @description:zh-CN 自动移除 Gemini AI 生成图像中的水印
// @icon         https://www.google.com/s2/favicons?domain=gemini.google.com
// @author       journey-ad
// @license      MIT
// @match        https://gemini.google.com/*
// @connect      googleusercontent.com
// @grant        GM_xmlhttpRequest
// @run-at       document-end
// @updateURL    https://raw.githubusercontent.com/zeemyself/gemini-watermark-remover/refs/heads/main/userscript.user.js
// @downloadURL  https://raw.githubusercontent.com/zeemyself/gemini-watermark-remover/refs/heads/main/userscript.user.js
// ==/UserScript==
`;

esbuild.build({
  entryPoints: ['src/userscript/index.js'],
  bundle: true,
  outfile: 'userscript.user.js',
  loader: {
    '.png': 'dataurl'
  },
  banner: {
    js: banner
  },
  minify: false,
  format: 'iife'
}).then(() => {
  console.log('Build completed successfully!');
}).catch(() => process.exit(1));
