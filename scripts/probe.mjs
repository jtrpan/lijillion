import { createRequire } from "node:module";
const { webkit } = createRequire(import.meta.url)(process.env.PW);
const b = await webkit.launch(), page = await b.newPage();
for (const [name, body] of Object.entries({
  same: "x.focus({preventScroll:true}); x.setSelectionRange(0, x.value.length);",
  sameNoFocus: "x.setSelectionRange(0, x.value.length);",
  changed: "x.value = 'Matthew Tkachuk'; x.focus({preventScroll:true}); x.setSelectionRange(0, 7);",
  later: "x.setSelectionRange(0, x.value.length); setTimeout(() => x.selectionStart === x.selectionEnd && x.setSelectionRange(0, x.value.length));",
})) {
  await page.setContent(`<form onsubmit="event.preventDefault(); const x = document.querySelector('input'); ${body} log.push('in ' + x.selectionStart + '-' + x.selectionEnd); setTimeout(() => log.push('0ms ' + x.selectionStart + '-' + x.selectionEnd)); setTimeout(() => log.push('100ms ' + x.selectionStart + '-' + x.selectionEnd), 100);"><input autofocus><button>Go</button></form>`);
  await page.evaluate(() => { window.log = []; document.addEventListener("selectionchange", () => log.push("change " + document.querySelector("input").selectionStart + "-" + document.querySelector("input").selectionEnd)); });
  await page.locator("input").fill("Tkachuk"); await page.locator("input").press("Enter"); await page.waitForTimeout(500);
  console.log(name, (await page.evaluate(() => log)).join(", "));
}
await b.close();
