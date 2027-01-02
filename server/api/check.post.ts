// Tests one link for the site. Only for you, so nobody can use your site to probe other servers.
import { isOwner } from "~~/server/utils/requireOwner";
import { checkStream } from "~~/server/utils/checkStream";

export default defineEventHandler(async (event) => {
  if (!(await isOwner(event.node.req.headers.authorization))) {
    event.node.res.statusCode = 401;
    return { error: "Sign in first" };
  }
  const { url } = (await readBody(event)) || {};
  return checkStream(String(url || ""));
});
