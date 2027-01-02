import { getAuth } from "firebase/auth";

const KEEP_MS = 30 * 60 * 1000;
const STORE = "station-checks-2";

// Results of testing each link, by link. Kept for half an hour so the page doesn't test them all every time.
export const useStationCheck = () => {
  const checks = useState("checks", () => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(STORE) || "{}");
      return Object.fromEntries(Object.entries(saved).filter(([, c]) => Date.now() - c.at < KEEP_MS));
    } catch {
      return {};
    }
  });
  const checking = useState("checking", () => false);

  const checkOne = async (url) => {
    try {
      const token = await getAuth().currentUser.getIdToken();
      const res = await fetch("/api/check", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ url }),
      });
      if (!res.ok) throw new Error(res.status);
      // read the answer first: other checks finish while this one waits
      const result = await res.json();
      checks.value = { ...checks.value, [url]: { ...result, at: Date.now() } };
    } catch {
      checks.value = { ...checks.value, [url]: { state: "unknown", detail: "Couldn't test this one", at: 0 } };
    }
  };

  const checkAll = async (urls, again = false) => {
    if (checking.value) return;
    const queue = [...new Set(urls)].filter((url) => again || !checks.value[url]?.at);
    if (!queue.length) return;
    checking.value = true;
    await Promise.all([1, 2, 3, 4].map(async () => { while (queue.length) await checkOne(queue.shift()); }));
    checking.value = false;
    try { sessionStorage.setItem(STORE, JSON.stringify(checks.value)); } catch { }
  };

  return { checks, checking, checkAll };
};
