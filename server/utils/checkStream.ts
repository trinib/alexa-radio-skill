// ok: playing, and Alexa can play it. alexa: playing, but not for Alexa. dead: not playing.
export interface StreamCheck { state: "ok" | "alexa" | "dead"; detail: string }

// Amazon's rules also ask for port 443, but Echos do play https links on other ports
const alexaProblem = (url: URL) => {
  if (url.protocol !== "https:") return "Alexa can't play http links";
};

const reason = (error: any) => {
  const code = String(error?.cause?.code || error?.code || "");
  if (error?.name === "AbortError") return "No answer from the station";
  if (code === "ENOTFOUND") return "The address doesn't exist";
  if (/CERT|SELF_SIGNED|ALTNAME/.test(code)) return "Its https certificate isn't valid";
  if (/SSL|EPROTO/.test(code)) return "https doesn't work on this link";
  return "Can't connect to the station";
};

export const checkStream = async (address: string): Promise<StreamCheck> => {
  let url: URL;
  try {
    url = new URL(address.trim());
  } catch {
    return { state: "dead", detail: "Not a valid link" };
  }

  let problem: string | undefined;
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 8000);
  try {
    for (let hop = 0; hop < 6; hop++) {
      if (!/^https?:$/.test(url.protocol)) return { state: "dead", detail: "Not a web link" };
      problem = problem || alexaProblem(url);
      const res = await globalThis.fetch(url.href, {
        redirect: "manual", signal: stop.signal, headers: { "User-Agent": "MyRadio/1.0" },
      });
      const next = res.headers.get("location");
      if (res.status >= 300 && res.status < 400 && next) {
        await res.body?.cancel();
        url = new URL(next, url);
        continue;
      }
      if (!res.ok) return { state: "dead", detail: `The station answered with error ${res.status}` };

      const type = (res.headers.get("content-type") || "").toLowerCase();
      if (type.includes("html")) return { state: "dead", detail: "This is a web page, not a stream" };
      const first = await res.body?.getReader().read();
      if (!first?.value?.length) return { state: "dead", detail: "Connected, but no sound" };
      if (/ogg|opus|flac/.test(type)) problem = problem || "Alexa can't play this format";
      return problem ? { state: "alexa", detail: problem } : { state: "ok", detail: "Working" };
    }
    return { state: "dead", detail: "The link goes round in circles" };
  } catch (error: any) {
    // old Shoutcast servers answer in a way that web tools don't understand
    if ((String(error?.cause?.code).startsWith("HPE_") || error?.cause?.name === "HTTPParserError")) return { state: "alexa", detail: problem || "Alexa can't play this old type of server" };
    return { state: "dead", detail: reason(error) };
  } finally {
    clearTimeout(timer);
    stop.abort();
  }
};
