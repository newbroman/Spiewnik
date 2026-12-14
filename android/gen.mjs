// RETIRED 14 Dec 2026: Martin chose the Kotlin app (android-native/, task 23 option 2). Kept for reference; it no longer makes Play builds.
// Generates the Android (Bubblewrap TWA) project for uk.newbroman.spiewnik from the live
// web manifest. Usage: npm i @bubblewrap/core@1 && VC=3 VN=1.3.1 node gen.mjs
// Output: ./project (Gradle). See hq/TAKEOVER.md, "How to make a release".
import {TwaManifest, TwaGenerator, ConsoleLog} from '@bubblewrap/core';
const url='https://spiewnik-72w.pages.dev/manifest.webmanifest';
const wm=await (await fetch(url)).json();
const m=TwaManifest.fromWebManifestJson(new URL(url), wm);
m.packageId='uk.newbroman.spiewnik';
m.name='Śpiewnik – Learn by Song';
m.launcherName='Śpiewnik';
// Raise both for every Play upload: Play refuses a version code it has seen.
m.appVersionCode=Number(process.env.VC||3); m.appVersionName=process.env.VN||'1.3.1';
// From 1.3.1 (code 3) the app opens /?twa_vc=<code>, so Settings can show the wrapper's version.
m.startUrl='/?twa_vc='+m.appVersionCode;
m.enableNotifications=false;
// Play Billing (Digital Goods API + Payment Request) from 1.3.0 (code 2): task 22, stage A.
m.features={playBilling:{enabled:true}};
m.generatorApp='bubblewrap-core';
await m.saveToFile('./project/twa-manifest.json').catch(async e=>{const fs=await import('fs');fs.mkdirSync('project',{recursive:true});await m.saveToFile('./project/twa-manifest.json');});
await new TwaGenerator().createTwaProject('./project', m, new ConsoleLog('gen'));
console.log('ok', m.packageId, m.host, m.startUrl);
