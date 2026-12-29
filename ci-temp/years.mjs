import { save, sleep, UA } from "../scripts/streams/common.mjs";
for (const y of ["2025", "2024", "2023", "2022", "2021", "2020", "2019", "2018", "2017", "2016", "2015", "2014", "2013", "2012", "2011", "2010", "2005", "2000", "1990", "1980", "1970", "1960", "1950", "2026"]) {
  const r = await fetch(`https://kworb.net/spotify/songs_${y}.html`, { headers: { "User-Agent": UA } });
  const h = r.ok ? await r.text() : "";
  console.log(y, r.status, h.length);
  if (h) save(`year-${y}.html.gz`, h);
  await sleep(1000);
}
