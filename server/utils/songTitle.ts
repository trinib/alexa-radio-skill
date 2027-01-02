// Stations that support it slip the song name into the stream every few thousand bytes ("ICY" metadata)
export const songTitle = async (url: string): Promise<string | undefined> => {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 4000);
  try {
    const res = await globalThis.fetch(url, { signal: stop.signal, headers: { "Icy-MetaData": "1", "User-Agent": "MyRadio/1.0" } });
    const every = Number(res.headers.get("icy-metaint"));
    if (!res.ok || !res.body || !every || every > 200000) return;

    const reader = res.body.getReader();
    let data = Buffer.alloc(0);
    const have = async (size: number) => {
      while (data.length < size) {
        const { done, value } = await reader.read();
        if (done) return false;
        data = Buffer.concat([data, value]);
      }
      return true;
    };
    // the first block can be empty, so look at a few
    for (let i = 0; i < 3; i++) {
      if (!(await have(every + 1))) return;
      const size = data[every] * 16;
      if (!(await have(every + 1 + size))) return;
      const title = readTitle(data.subarray(every + 1, every + 1 + size));
      if (title) return title;
      data = data.subarray(every + 1 + size);
    }
  } catch {
    // too slow or not reachable: there is no title to give
  } finally {
    clearTimeout(timer);
    stop.abort();
  }
};

const readTitle = (block: Buffer) => {
  let text = block.toString("utf8");
  if (text.includes("\uFFFD")) text = block.toString("latin1");
  const title = text.match(/StreamTitle='(.*?)';/s)?.[1]
    .replace(/&amp;/g, "&").replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"')
    .replace(/\s+/g, " ").trim().slice(0, 200);
  return title && /[\p{L}\p{N}]/u.test(title) ? title : undefined;
};
