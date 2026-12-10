import handler from "../../api/resolve.js";
import { adapt } from "../../cf/adapter.js";

export const onRequest = adapt(handler);
