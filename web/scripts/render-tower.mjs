import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";
import { chromium } from "@playwright/test";
import sharp from "sharp";

// Use the bundler already installed with tsx. Render the production model itself.
const require=createRequire(import.meta.url);
const {build}=createRequire(require.resolve("tsx"))("esbuild");
const bundle=await build({entryPoints:["src/features/showcase/renderer.ts"],bundle:true,format:"iife",globalName:"hardware",write:false});
const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH ?? "C:/Program Files/Google/Chrome/Application/chrome.exe"});
try {
  const page=await browser.newPage();
  await page.setContent("<canvas></canvas>");
  await page.addScriptTag({content:bundle.outputFiles[0].text});
  await page.evaluate(()=>{ window.engine=window.hardware.createRenderer(document.querySelector("canvas"),true); });
  await mkdir("public/studio",{recursive:true});
  await mkdir("test-artifacts/industrial",{recursive:true});
  for(const [name,p,w,h] of [["tower",0,1600,1600],["open",.6,2100,1300]]){
    const {data,info}=await page.evaluate(([p,w,h])=>{
      window.engine.resize(w,h,1);
      const info=window.engine.draw(p,0,0,0,true);
      return {data:document.querySelector("canvas").toDataURL(),info};
    },[p,w,h]);
    const image=sharp(Buffer.from(data.split(",")[1],"base64"));
    const file=await image.clone().webp({quality:91}).toFile(`public/studio/${name}.webp`);
    await image.resize(780).flatten({background:"#213d61"}).png().toFile(`test-artifacts/industrial/${name}.png`);
    console.log(name,info,file.size);
  }
} finally { await browser.close(); }
